---
name: hazy-iso-motion
description: >-
  Author, retime, debug or capture scripted isometric walkthroughs with
  @hazyforge/iso-motion. Use for MotionSpec storyboards, camera moves,
  overlays, recorded event cues, stills or frame-by-frame rendering.
---

# Hazy Iso Motion

Decide what the viewer should understand and where the evidence is visible.
Start from the host's actual scene or recording. Match the requested output,
whether a timing change, preview, still or rendered cut.

## Choose the source

- **Scene tour** — frame stable geometry and explain relationships. Omit the
  event track. Freeze changing inputs for reproducible shots.
- **Recorded sequence** — inspect the exact ordered events the host will
  load. Map each claim to an event ID, zero-based index, resulting cursor
  and visible target. Cursor `k` applies `events[0..k)`. To show event `i`,
  use `i + 1`. Grouped timeline steps and source sequence numbers can differ.
- **Illustration or simulation** — label it. If evidence for an actual run
  is missing, describe the gap. Keep a timeout, failed step or unobserved
  outcome visible. Avoid inferring causation or concurrency from animation.

Isolate playback from live updates and commands. Text, pointer and toggle
cues may change presentation only. Use the host's existing entry point,
source loader and controls. For integration or capture, read the
[host and capture guide](references/host-and-capture.md).

## Compose the cut

Start with the existing spec or copy the [typed storyboard](templates/storyboard.ts).
It accepts a real node ID and an optional recording range. Resolve the ID at
the selected cursor before composing. Keep the spec stable across renders.

1. Use `sequence()` for beat lengths and `composeBeats()` for beat-relative
   cues. Give each beat one purpose. Establish context, show the change,
   then hold long enough to read its consequence. Space captions for the
   target playback speed. Check readability at output size.
2. Match camera and callout timing to **target existence**. A shot arrives
   at `at` and starts moving at `at - move`. Confirm the subject exists
   throughout the move. Hold two equal cursor keys across a pause. Between
   unequal keys the director interpolates integer cursors, including on rewind.
3. Use `spotNode` to isolate a subject, `nodeAt` or `domAt` for endpoints and
   stable attributes for host elements. Draw flows only for supported links.
   For code callouts use `codeSection` and `linked` with verifiable source
   excerpts. Mark omissions. Keep secrets and private payloads off screen.
4. Reserve space for labels, subtitles and controls. If using chapters, share
   step labels and hold the cursor through the transition. Pre-frame beneath
   a chapter only when the next subject already exists. Explicitly close or
   clear persistent tracks between unrelated beats.

## Check the result

Type-check the copied storyboard in the consumer. Inspect frames before,
during and after a change, at the densest overlay and just before the end.
Confirm the intended reveal falls inside the requested clip after trimming.
Seek backward and revisit the same time. Compare target geometry, cursor,
caption, panels and moving objects. When retiming, also check adjacent beats.

| Symptom | Check first |
| --- | --- |
| Camera falls back to fit or the spotlight is empty | Probe the ID and cursor at move start. Delay the move until the target exists. |
| Leader points at a stale row | Check the stable selector and committed DOM after seeking. Re-evaluate the same time once layout settles. |
| Arrow or label crosses the subject | Shift endpoint fractions, reverse `bend` or adjust framing. Check both ends of the shot. |
| Replay changes between visits | Look for live data, pending renders, elapsed-time effects or a schedule reused after retiming. |

Render video only when requested. Report the source, times checked, output
and any unresolved differences. A valid spec alone establishes neither a
correct picture nor a successful underlying run.
