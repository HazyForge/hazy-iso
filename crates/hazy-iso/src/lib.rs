//! Domain-neutral isometric architecture visualization engine.
//!
//! Provides exact isometric cell projection, 3-face shading palettes, a serializable
//! [`RenderScene`] IR for 60fps Canvas2D viewports, an orthogonal A* conveyor belt router
//! with 3D overpass bridges, a bounds-aware non-overlapping floor placer, and Excalidraw v2
//! scene export.

pub mod belt_router;
pub mod floor_layout;
pub mod grid;
pub mod palette;
pub mod render_ir;
pub mod sop;

pub use belt_router::{
    BELT_SURFACE_Z_OFFSET, BRIDGE_LIFT_Z, BeltNetwork, BeltRouter, BeltSpec, BeltTerminal,
    ObstacleRect, RoutedBelt,
};
pub use floor_layout::{
    FloorPlacer, OccupiedGroup, PlacementBias, structural_primitive_bounds,
    sync_node_group_bounds,
};
pub use grid::{
    CELL_X_DX, CELL_X_DY, CELL_Y_DX, CELL_Y_DY, CELL_Z_DX, CELL_Z_DY, IsoCoord, ScreenPoint,
};
pub use palette::{IsoPalette, PaletteColors};
pub use render_ir::{
    AnimHint, BeltChevronStyle, BeltRailStyle, DraggableNodeInfo, FlowArc, InspectInfo, IsoBounds,
    IsoDir, ParcelShape, RenderPrimitive, RenderScene, SplitterExit, StatusTone,
};
pub use sop::{
    IsoSopBuilder, NodeTag, export_render_scene_to_excalidraw, generate_iso_reference_grid,
    make_world_connector,
};
