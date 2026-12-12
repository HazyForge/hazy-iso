# From source data to a scene

## Find the integration boundary

Find a real input, the code that turns it into geometry and the code that
consumes the result. Check versions in the host's lockfiles and inspect the
resolved exports. In the library checkout, the Rust public surface is in
`crates/hazy-iso/src/lib.rs`. The React package exports types, the component
and a separate stylesheet from `@hazyforge/iso-viewport`. It ships TypeScript
source in this workspace, so check how the host resolves and compiles it.

Choose a path that matches the output.

- **Still diagram or export** — project the current data once. Rust can build a
  scene and export directly without a browser.
- **Interactive snapshot** — pass a typed scene to the viewport. A host with
  scene JSON can validate and display it directly.
- **Changing data** — project each coherent snapshot or reduce ordered events
  in the host. Reuse that projection for inspection and export. For history or
  reconnects, see [live data and replay](replayable-real-runs.md).

The library supplies geometry, rendering and interaction. A domain event
schema, persistence, a bridge, network endpoints and routes belong to the
consumer. Look for existing implementations before adding any of them.

## Minimal React integration

This example accepts an already projected scene. The host supplies a container
with a real height. The callback intentionally leaves the supplied layout
unchanged. A drag preview may still appear on versions with editable nodes.

```tsx
import { IsoViewport, type RenderScene } from "@hazyforge/iso-viewport";
import "@hazyforge/iso-viewport/styles.css";

export function SceneView({ scene }: { scene: RenderScene }) {
  return (
    <div style={{ height: "min(70dvh, 720px)", minHeight: 240 }}>
      <IsoViewport scene={scene} onSnapNode={() => {}} />
    </div>
  );
}
```

A scene has `show_grid`, a positive `snap_step`, `nodes` and `primitives`.
Include `flows` and `active_flow_id` where applicable. For example, a single
selectable object can have one node and a `kind: "box"` primitive with its own
`id`, the matching `node_id` and an `inspect` payload. Nodes supply geometry for
fit and focus. Primitives supply the drawing. Check both when the canvas is
empty or focus fails. Model loading, no results and source errors separately.

## Layout and routing in Rust

1. **Place groups.** Use consistent cell units and stable iteration order.
   Reserve fixed and manually placed footprints first. For each remaining
   group, pass bounds relative to its anchor to `FloorPlacer::place`. Register
   the resulting *world* footprint before placing the next group. Include
   protruding parts in the footprint. Decide explicitly how to resolve two
   conflicting manual positions.
2. **Route only when needed.** A `FlowArc` can express a relationship without
   a physical path. For conveyors, use `BeltRouter::add_obstacle` for occupied
   areas and `add_belt` for each `BeltSpec`. Terminals face outward. Use
   `shared_group` only for intended shared runs. After `route_all()`, add
   `network.into_primitives()`. Resolve belt IDs with `by_id` before using
   `direct_carry_path` or `carry_path`, since absent IDs can produce a shortcut.
   Retain the splitter index returned by `carry_path`. Recompute routes when
   anchors move.
3. **Finalize bounds.** Call `sync_node_group_bounds(&mut nodes, &primitives)`
   after building structural primitives. This unions each nominal pad with
   its structural parts. Floating labels and cross-node connections need
   separate visual checks. This step cannot correct an earlier placement or
   routing collision.

For a drag, `onSnapNode(id, worldDx, worldDy)` already accounts for zoom.
Use `worldDeltaToIso` or the equivalent Rust transform once. Apply the delta
at the existing elevation and snap to the configured step. The following
helpers use the public Rust API.

```rust
use hazy_iso::{FloorPlacer, IsoBounds, IsoCoord, PlacementBias, RenderScene,
               ScreenPoint, export_render_scene_to_excalidraw};

fn place(placer: &mut FloorPlacer, id: &str, preferred: IsoCoord,
         local: IsoBounds, gap: f64, step: f64) -> IsoCoord {
    let anchor = placer.place(preferred.snap_xy(step), local, gap, step,
                              PlacementBias::EastSouth);
    placer.add_occupied(id, local.at_anchor(anchor));
    anchor
}

fn moved(anchor: IsoCoord, dx: f64, dy: f64, step: f64) -> IsoCoord {
    let delta = IsoCoord::from_screen_delta(dx, dy, 0.0);
    anchor.add(delta.x, delta.y, 0.0).snap_xy(step)
}

fn export(scene: &RenderScene, namespace: &str) -> String {
    export_render_scene_to_excalidraw(scene, ScreenPoint::new(0.0, 0.0), namespace)
        .to_string()
}
```

Export on demand from the selected scene. Reopen the result and check shapes,
labels and unique element IDs, especially with several boxes on one node.
Check the exporter for skipped primitives. For example, the Excalidraw
exporter can omit badges, timer dials, action chips and moving parcels.
Represent essential information with an exported shape or caption.

## When the host uses WASM

Compile the same Rust projection for native tests and the browser. Parse a
recording once, seek on the side that owns the events and return one coherent
bundle per displayed cursor. Batch input during bursts, coalesce expensive
redraws to animation frames and retain every durable event. Reuse scene object
identity while nothing has changed. Measure projection, transfer and drawing
separately before optimizing.

Build with the host's actual feature flags and bundler. Check the built app's
asset base, WASM content type and initial load under its real path. If a
deployment serves stale glue, compare loaded JS and WASM revisions, revalidate
HTML and retain long caching for content-hashed assets. Keep API errors out
of any HTML route fallback.

## Checks

- Project the same data and layout twice and compare IDs, coordinates and
  links. Check finite bounds, unique IDs and dangling references.
- Add a tall or offset part, move a neighbor and verify spacing, hit targets,
  fit and any route detours. A repeated layout pass should settle.
- In the library checkout, use `cargo test --workspace` for Rust and
  `pnpm typecheck` for the packages. In a consumer, also exercise its own
  integration. See [viewport checks](scrolling-live-viewport.md) for UI work.
