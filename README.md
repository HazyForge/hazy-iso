# Hazy Iso

Domain-neutral isometric geometry, routing, layout, Canvas2D rendering, and scripted motion library.

## Demo Videos

> Demo and showcase videos coming soon.

## Packages

- `crates/hazy-iso`: Rust core — 2:1 isometric projection, three-face shading palettes, serializable `RenderScene` IR, deterministic A* orthogonal conveyor belt router with 3D bridges, non-overlapping `FloorPlacer`, and Excalidraw v2 export.
- `packages/iso-viewport` (`@hazyforge/iso-viewport`): 60fps HTML5 Canvas2D React viewport (`IsoViewport`, `conveyorRender`, camera fit/pan/zoom/focus, drag-and-snap grid, hover and pinned `InspectInfo` cards).
- `packages/iso-motion` (`@hazyforge/iso-motion`): Framework-agnostic scripted camera, spotlight, flow, callout, chapter card, and timeline director layered over `IsoViewport`.

## Usage

Rust (`Cargo.toml`):

```toml
[dependencies]
hazy-iso = { git = "https://github.com/HazyForge/hazy-iso.git", branch = "master" }
```

## Verification

```bash
cargo test --workspace
pnpm typecheck
```

## License

Apache-2.0 — see [LICENSE](./LICENSE).
