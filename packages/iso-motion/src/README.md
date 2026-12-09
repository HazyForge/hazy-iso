# @hazyforge/iso-motion

Descriptive animation components for `hazy-iso`: spotlights, flow arrows, code callouts with leaders, subtitles, a stage rail, chapter and title cards, and a camera, all layered over a live isometric canvas.

It depends only on React and connects to a host view through one adapter (`IsoMotionHost`), describing each sequence as plain data (`MotionSpec`).

## How it works

Everything is a **pure function of script time `t`**. `useIsoMotion` evaluates the spec at `t` each frame: it updates event cursors, text slots, and camera state, then publishes a `MotionFrame` that `<IsoMotionOverlay>` renders. Seeking, scrubbing, and rendering under a virtual clock all produce identical frames.

```tsx
const store = useIsoMotion({ spec, host, enabled, ready, autoplay, speed });
return <IsoMotionOverlay store={store} />;
```

`window.__isoMotion` exposes `play / pause / seek / time / duration / nodeRect / resolve / nodes` for stepping and debugging (`nodes()` uses the viewport's optional `listNodeIds`).

## The host contract (`IsoMotionHost`)

| Member | Required | Purpose |
|---|---|---|
| `viewport()` | yes | camera + node geometry (`IsoViewportHandle` satisfies it) |
| `canvas()` | yes | element the iso canvas renders into |
| `subtitleFloor()` | | subtitles sit above this element's top edge |
| `eventCount / seek / eventText` | | drive a recorded event stream from `spec.events` |
| `setText(slot, text)` | | typing cues into a named input slot |
| `toggle(action, on, args)` | | host actions for `toggles` windows (e.g. open a panel) |
| `onFrame({ t, dt, continuous })` | | host per-frame choreography hook |

## Spec tracks (`MotionSpec`)

All times are script seconds. Use `sequence()` to lay out beats so re-timing one shifts the rest:

```ts
const { beats: B, end } = sequence([["intro", 3.6], ["stageA", 5], ["stageB", 5.6]]);
B.stageA.at(1.0); // absolute time 1s into the stageA beat
```

| Track | Shows |
|---|---|
| `events` | event-cursor keys; large jumps ease smoothly |
| `text` | type or paste into a host slot, with optional submit ripple |
| `camera` | shots on `fit` or a node at a zoom and screen position, with drift |
| `captions` | `headline` cards or centered `subtitle`s, with an optional kicker line |
| `spotlight` | dims everything outside the focused nodes or DOM elements; keys crossfade |
| `flows` | animated arrows with travelling packets and a label between targets |
| `stageRail` | stage pills across the top; keys mark which stages are active |
| `callouts` | code cards; a line's `link` draws a leader and label to its target |
| `pointer` | cursor keys, clicks, and press-and-hold drags |
| `links`, `focusRings`, `toggles`, `domFades` | DOM-side emphasis and visibility choreography |
| `chapters` | interstitial cards showing a chain of steps with completed and focused states |
| `titleCard` | closing card with a flow line or numbered summary steps |

## Writing beats with `composeBeats`

`composeBeats` groups everything for one beat together (camera, captions, spotlight, rail, flows, code card, typing, pointer) with times relative to the beat's start, and flattens them into the absolute-time tracks a `MotionSpec` takes:

```ts
const beats = composeBeats(
  [
    {
      beat: B.stageA,
      camera: { move: 1.3, target: { kind: "node", node: "source", zoom: 1.2, fx: 0.63, fy: 0.56 }, drift: 0.01 },
      captions: [{ at: 0.15, text: "Data enters the first node." }],
      spotlight: [{ at: 0.1, focus: [spotNode("source")] }],
      flows: [{ at: 0.15, from: nodeAt("source"), to: nodeAt("sink"), label: "flow" }],
      card: { id: "stageA", title: "Step overview", sections: [codeSection({ label: "Code" }, ["…"])] },
    },
  ],
  { cardLayout: { x: 22, y: 64, width: 556 } }
);
const spec: MotionSpec = {
  id,
  title,
  duration,
  captionStyle: "subtitle",
  camera: [],
  ...beats.tracks,
  spotlight: { start, end, keys: beats.spotlightKeys },
  stageRail: { start, end, steps, keys: beats.railKeys },
};
```

Defaults: camera arrives at `+1.0`; captions end `0.15s` before the next caption (or beat end); flows and cards end `0.1s` before the beat end; cards appear at `+1.0`.

### Chapter cards

A beat with a `chapter` renders an interstitial card showing the step index, title, subtitle, and step chain (completed steps ticked, focused step highlighted). It wipes in from below and exits through the top over its final `0.45s`.

```ts
const STEPS = [{ name: "Stage A", verb: "ingests" }, { name: "Stage B", verb: "transforms" }];
{ beat: B.chStageB, chapter: { steps: STEPS, focus: 1, sub: "Stage B processes each item." } }
```

- `focus` takes one index or several (`[0, 1]`); `done` defaults to every step before the first focused index; `kicker` and `headline` override the defaults.
- `layout: "band"` draws a strip across the middle instead of covering the viewport; `tone: "light"` matches the light title card (default `"dark"`).

## Targets

Anything that points somewhere takes a `Target`:

- `{ kind: "node", node, fx, fy }`: a point in an iso node's footprint
- `{ kind: "dom", selector, fx, fy }`: a point in a DOM element
- `{ kind: "canvas", fx, fy }`, `{ kind: "primitive", primitiveId }`, `{ kind: "rangeThumb", selector }`

Spotlights take `SpotTarget`s (`node` or `dom`, with optional `pad`).

## Components

`IsoMotionOverlay` renders all tracks together. Each component is also exported individually: `Spotlight`, `Flow`, `FlowLabel`, `StageRail`, `Callout`, `Leader`, `PartLabel`, `FocusRing`, `Ripple`, `Pointer`, `Headline`, `Subtitle`, `RevealWords`, `ChapterCard` (+ `chapterKicker`), `TitleCard`, plus `highlightRust` for code lines. Styles live in `iso-motion.css` under the `im-` prefix.
