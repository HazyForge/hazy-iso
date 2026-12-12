# Viewport, navigation and inspection

## Separate source, interaction and permissions

Decide these independently. A replay can be pannable and a live view can be
read-only. A saved diagram can allow local layout edits with no operational
commands. Use existing navigation and show the actual source identity and
mode wherever confusion could direct an action at the wrong target.

| Concern | Host decision |
| --- | --- |
| What is visible? | A snapshot, live head, selected event prefix or isolated simulation |
| What does a drag do? | Move the camera or reposition an editable group |
| What can change? | Local presentation, explicitly permitted layout storage or authorized live state |

Check the resolved `IsoViewportProps`. In versions that expose `panOnly`,
enable it for pan-first navigation. Still supply the required `onSnapNode`
callback and reject layout writes when locked. Where that prop is missing,
use the version's actual gestures and describe any missing capability. A
no-op snap handler alone can still show a drag preview.

Treat `onIsoAction`, `onClickNode`, `renderInspectActions`, toolbar commands
and keyboard shortcuts as separate entry points. Check action chips on
pointer-down as well as release, even in pan-first mode. Route mutations
through a shared permission check at dispatch and enforce permissions at
the receiving service. Apply [replay isolation](replayable-real-runs.md) even if a locked
view appears to have no controls.

## Fit the usable area

- Give the canvas a measured, nonzero size. In a grid or flex shell let its
  cell shrink with `min-width: 0` and `min-height: 0`. Place persistent toolbars,
  panels and playback controls in their own tracks when possible. If they
  overlay the scene, account for their covered area when framing.
- `fitView()` uses scene node bounds and the viewport container. Check the
  first populated frame before adding auto-fit logic. Respect the user's
  pan and zoom during data updates. Offer a reachable Fit action after
  resizing. Avoid fighting a scripted camera.
- Keep source, mode, connection freshness, primary action and any exit from
  playback visible. Move secondary actions into an accessible menu before the
  header clips. Show how to reach hidden tabs. Test long labels and counters.
- With the largest panel and timeline open, check the first and last items
  and the lowest node after Fit. Compare control bounds with the visible
  container and check focus order and hit testing. A control behind an
  overlay can pass a width check. Repeat at a narrow width and increased text
  size, using the host's supported breakpoints.

## Make selection useful

Resolve a selected ID against the current source and cursor. Show what changed,
when, the last confirmed outcome and any missing evidence in `InspectInfo`
or a synchronized detail view. Use `focusNode(id)` to locate a selected record
and `onSelectFlow` / `selectedFlowId` to follow a connection. Highlight linked
IDs and dim unrelated objects without losing context. Time adjacency alone
does not establish a link.

Provide a keyboard route to the same details as hover or tap. If a custom
click handler returns `true`, check that it actually shows the intended detail
since it can consume built-in pinning. The built-in pin holds a copy of the
selected information. For changing values, store the selected ID in the host
and resolve details against the displayed prefix. Clear stale pins, selected
flows and cached geometry when switching sources or rewinding past creation.
Test two sources that reuse the same local ID.

## Gesture checks

Use the rows supported by the target surface. Verify behavior in the actual
host before promising OS or device support.

| Input | What to verify |
| --- | --- |
| Drag a node, then empty space | Editing emits one correct snap. A pan-first view changes only the camera. No click fires after a drag. |
| Wheel or trackpad | The intended axis pans or zooms without scrolling both the canvas and its parent. Scrolling an inspector stays inside it. |
| Modified wheel or pinch | Zoom stays anchored. A moving pinch midpoint also pans. Releasing one finger resumes pan without a jump. |
| Tap, cancel, lose capture | A tap can inspect. A cancelled gesture cannot select, move an object or leave the next drag stuck. |
| Keyboard | Fit, selection and playback are reachable. Shortcuts leave typing, editable content and native range controls alone. |

When implementing gestures, work in canvas-local CSS pixels. For an old
pointer or midpoint `p` and new midpoint `q`, compute each axis as
`world = (p - oldPan) / oldZoom`, then `newPan = q - world * clampedZoom`.
For wheel zoom, `q = p`. Normalize line and page wheel deltas. Prevent browser
defaults only for consumed gestures with a non-passive listener. Limit
`touch-action` changes to the gesture surface. Track pointer IDs, reset on
cancellation and rebase the remaining drag when a finger lifts.

## Embedded and always-on views

Check safe-area insets, native scroll interception and access to page content
outside the canvas. Keep zoom and fit controls available without a pinch.
On background resume, verify freshness even with an apparently open socket.
Recover from the last confirmed position for the active live source. A
visibility event must leave a paused cursor or recording in place. Check
offline, reconnect and source switch during a delayed refresh.
