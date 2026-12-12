# Host integration and capture

## Connect only the tracks in use

Check the installed `IsoMotionHost`, `MotionSpec` and `MotionControl` types. The
React hook needs a stable spec and a host. The only required host methods
are `viewport()` and `canvas()`. A compatible viewport supplies camera and
geometry methods. `IsoViewportHandle` satisfies this contract.

```tsx
import {
  IsoMotionOverlay, useIsoMotion, type IsoMotionHost, type MotionSpec,
} from "@hazyforge/iso-motion";
import "@hazyforge/iso-motion/styles.css";

export function MotionLayer({ spec, host, ready }: {
  spec: MotionSpec;
  host: IsoMotionHost;
  ready: boolean;
}) {
  const store = useIsoMotion({ spec, host, enabled: true, ready, autoplay: false });
  return <IsoMotionOverlay store={store} />;
}
```

Mount one director while the cut is active. `enabled` installs a window-level
control. Mark `ready` only after the selected input and viewport have loaded,
the canvas has size and initial auto-fit has settled. Recreating the spec on
every render restarts the director. Unmount on exit and restore any host
styles, presentation state and clock overrides.

| Track | Host wiring |
| --- | --- |
| Camera and overlays | Return the viewport handle and its actual canvas container. Geometry from the viewport is canvas-local. The director adds the container offset for client coordinates. Use `subtitleFloor()` for an obstruction below the subject. |
| Recorded events | Provide `eventCount()` and `seek(k)` over the same immutable input. Rebuild all panels at that prefix. Freeze incoming updates. Check indices before playback because the director clamps out-of-range cursors. |
| Text or toggles | Use `eventText(index)` for allowed excerpts. Map `setText` and `toggle` to reversible local presentation only. A scripted submission must never submit a real form. |
| Custom motion | In `onFrame({t, dt, continuous})` compute absolute state from script seconds `t`. On a seek, `continuous` is false. Avoid accumulated animation state. |

The director calls the host's seek only when the sampled cursor changes.
Camera and overlay resolution happen in the same pass. If the host commits
geometry asynchronously, wait for the expected cursor **and** DOM to commit,
then seek to the same time again to measure the new geometry. This also
helps with leaders that measure a newly rendered callout. Avoid relying on
a fixed sleep as evidence of readiness.

## Bind a storyboard to the source

For the [starter](../templates/storyboard.ts), supply `id`, `title`, `nodeId`
and `caption`. For playback, also pass `recording: { events, eventIndex }`.
Set `fromIndex` inside `recording` for an earlier opening frame. Both indices
are inclusive and zero-based. The template holds on the final selected
event while the camera moves. It does not load the data or verify that
the node exists.

Probe a known time with playback held. Check the active spec and the loaded
source independently. In a TypeScript host that imports the motion package,
first call `window.__isoMotion?.seek(t)` and wait for the desired cursor and
layout. This probe repeats the seek to refresh geometry before checking it.

```ts
export function checkSubject(id: string, t: number, nodeId: string) {
  const control = window.__isoMotion;
  if (!control || control.id !== id || control.status === "loading") {
    throw new Error("Expected cut is not ready");
  }
  if (!Number.isFinite(t) || t < 0 || t > control.scriptDuration) {
    throw new RangeError("Time outside cut");
  }
  control.seek(t);
  const rect = control.nodeRect(nodeId);
  if (!rect || !(rect.width > 0 && rect.height > 0)) {
    throw new Error(`Missing geometry for ${nodeId} at ${t}s`);
  }
  return { time: control.time(), rect };
}
```

Use `nodes()` for discovery if the viewport implements `listNodeIds`.
Use `resolve(target)` for DOM, primitive or pointer endpoints. A non-null
rectangle can still be off screen or obscured. Inspect a still.

### Additional beats

- A `BeatPlan` uses beat-relative seconds. A finished `MotionSpec` uses
  absolute seconds. `composeBeats` returns `tracks` and separate
  `spotlightKeys` and `railKeys`. Add the corresponding `spotlight` and
  `stageRail` windows explicitly. Supply `x`, `y` and `width` per card or via
  `cardLayout`. Allow time for line reveals before inspecting a leader.
- To add a chapter, give its beat `chapter: { steps, focus, sub }`. Use a
  zero-based focus index. Hold the cursor to either side of the chapter.
  Check the last 0.45 seconds of the wipe for an unintended camera move.
- For a rewind, key the smaller cursor explicitly. Compare the re-entered
  scene with a direct seek from a fresh load. Clear selections, text slots
  and panel state that belong to the later prefix.

## Optional conveyor timing

When the scene has moving parcels, schedule them in script time rather than
arrival time on the machine. The viewport's `setShowcaseConveyor` accepts a
`ShowcaseConveyorState` with `t`, `parcelLaunchSec`, optional
`parcelConsumeSec`, `beltCellsPerSec`, `dockHoldSec` and `entrySec`.

1. Map each launch and consumption event to the exact primitive ID. For
   zero-based event `i`, find when `sampleIntKeys(keys, t, easeAbove)` first
   reaches `i + 1` within that forward pass. A value already present at the
   start needs an explicit initial phase. An unreachable value has no launch.
2. Search only an increasing interval that brackets the target. Bisect with
   the package sampler down to sub-frame precision. It floors interpolated
   values and eases jumps above the configured threshold. A linear estimate
   can disagree with the actual cursor. Split rewinds into passes so a
   replayed parcel can launch again.
3. Cache by source revision, keys, easing and timing settings. In `onFrame`
   apply the schedule and current `t`. Call `setShowcaseConveyor(null)` on
   exit. Other effects, such as pulses and new-object animations, can still
   use a separate clock. Check them independently.

## Capture stills or video

Use the host's own way to load a fixed input with autoplay disabled. For a
final render, serve an immutable build with its required assets and data.
Avoid hot reload. Keep browser dimensions, pixel ratio, fonts and animation
settings fixed.

1. If using a virtual browser clock, install it before navigation. Allow
   initialization, fonts and initial layout to complete. Wait for the
   expected `window.__isoMotion.id` and `status === "ready"` with a bounded
   timeout. The control exists during loading, when `seek` is still a no-op.
   Stop on a load failure or a changed source.
2. **Time units matter.** `scriptDuration`, `duration` and `speed` are numeric
   properties. `duration` is wall seconds at the selected speed.
   `seek(t)` pauses and takes script seconds. `time()` returns script seconds.
3. For a still, seek, advance rendering until the intended scene, text and
   overlays settle, then capture. If the clock is paused, explicitly advance
   animation frames. Check the visible cursor and targets. Revisit the time
   after a later shot and compare. If autonomous effects still differ, fix
   or disclose them before claiming repeatability.
4. For video over script interval `[start, end)`, require
   `0 <= start < end <= scriptDuration`, positive `fps` and a positive
   playback multiplier `speed`. Capture exactly
   `ceil((end - start) * fps / speed)` frames starting at index zero.
   Seek each to `start + frame * speed / fps`. Repeat the still's settle,
   re-measure and paint checks on every frame. For example, four script
   seconds at 2× and 30 fps yield 60 frames. Confirm the sampled frames
   include the key change and enough time on either side to read it. A
   reveal at 2.7 seconds is already over in a clip starting at 4 seconds.
   Avoid applying speed again during encoding.
5. Encode in frame order at the chosen rate. When piping to an encoder,
   honor backpressure and check the exit code. Verify decoded frame count,
   dimensions, duration and representative frames including the last one.
   Keep partial captures distinguishable from a finished output.
