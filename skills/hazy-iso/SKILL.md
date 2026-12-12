---
name: hazy-iso
description: >-
  Build, debug or review isometric scenes with hazy-iso or
  @hazyforge/iso-viewport. Use for layout, routing, inspection, pan and
  zoom, live updates, recording or replay. For scripted camera cuts and
  video capture, use hazy-iso-motion.
---

# Hazy Iso

Start with the question the view must answer. Pick one representative item
and follow it from the host's source data into a visible object and its
inspector. Use that path to decide what the scene needs to show.

## Choose only the relevant pieces

| Requested outcome | Start here |
| --- | --- |
| Draw a snapshot, fix overlap, route a connection or export a diagram | [Scene construction and integration](references/setup-architecture.md) |
| Embed a viewport, fix navigation, inspect a path or diagnose clipped controls | [Viewport and interaction](references/scrolling-live-viewport.md) |
| Follow a stream, reconnect, save a run, scrub history or verify a simulation | [Live data and replay](references/replayable-real-runs.md) |

Read the host's actual data contract and the installed package exports first.
Adapt its existing projection, transport, storage and navigation. A static
scene can be a single `RenderScene`. Add a timeline, service, WASM bridge or
second view only if the feature needs it.

## Make the view explainable

- Give each selectable object a stable ID. Map source IDs to nodes, primitives
  and flows so a selection can reveal its inputs, observed change and evidence.
  Trace relationships using recorded links. Keep inferred links distinct.
- Keep the floor readable at fit scale. Pair color with shape, pattern or text.
  Move detailed values, timestamps, failures and provenance into inspection.
  Show missing, stale or conflicting observations explicitly. Reserve zero for
  a measured zero.
- Keep domain decisions in the host. Derive the scene and panels from the same
  snapshot or event prefix. Keep camera, selection and layout edits separate
  from operational state.
- Where sources can change, display the actual source and mode. **Playback
  cannot issue live commands.** This includes keyboard shortcuts, inspector
  actions and queued callbacks. A simulation that writes needs an isolated
  target. Changing a label or locking node drag provides no such isolation.

## Verify the requested behavior

Compare the representative item with its source. Inspect the rendered scene
at the intended size, including the busiest relevant state. Exercise the
changed interaction and one failure case from the matching guide. For a
review, report the reproduction, consequence and a regression check. For an
implementation, run the affected build and tests and state which user-visible
behavior you actually observed. Identify fixtures, untested devices and gaps
in the evidence.
