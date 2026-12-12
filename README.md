# Hazy Iso

Domain-neutral isometric geometry, routing, layout, Canvas2D rendering, and scripted motion library.

## Demo Videos

> Demo and showcase videos coming soon.

## Packages

- `crates/hazy-iso`: Rust core — 2:1 isometric projection, three-face shading palettes, serializable `RenderScene` IR, deterministic A* orthogonal conveyor belt router with 3D bridges, non-overlapping `FloorPlacer`, and Excalidraw v2 export.
- `packages/iso-viewport` (`@hazyforge/iso-viewport`): 60fps HTML5 Canvas2D React viewport (`IsoViewport`, `conveyorRender`, camera fit/pan/zoom/focus, drag-and-snap grid, hover and pinned `InspectInfo` cards).
- `packages/iso-motion` (`@hazyforge/iso-motion`): Framework-agnostic scripted camera, spotlight, flow, callout, chapter card, and timeline director layered over `IsoViewport`.

## Agent Skills

Choose the skill that fits the task. Either works independently with the host project's existing data and tooling.

- [hazy-iso](skills/hazy-iso/SKILL.md) covers scene layout, routing, inspection, viewport interaction and safe replay of live data.
- [hazy-iso-motion](skills/hazy-iso-motion/SKILL.md) covers scripted tours of a static scene or a recording, with a [typed storyboard](skills/hazy-iso-motion/templates/storyboard.ts) and frame capture checks.

Install either skill in the project that will use it.

```bash
npx skills add HazyForge/hazy-iso --skill hazy-iso
npx skills add HazyForge/hazy-iso --skill hazy-iso-motion
```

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
