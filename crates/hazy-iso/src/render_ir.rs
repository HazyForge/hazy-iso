use serde::{Deserialize, Serialize};

use crate::grid::IsoCoord;
use crate::palette::IsoPalette;

/// Rich hover/click inspector metadata attached to any isometric object.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct InspectInfo {
    pub title: String,
    pub badge: String,
    pub accent: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subtitle: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub fields: Vec<(String, String)>,
}

/// Cardinal isometric travel/facing direction on the `(x, y)` floor plane.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum IsoDir {
    PosX,
    NegX,
    PosY,
    NegY,
}

/// Non-color visual rail pattern distinguishing branch belts even in monochrome.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BeltRailStyle {
    Solid,
    Dotted,
    Dashed,
    Chute,
}

/// Non-color directional chevron motif stamped along a belt surface.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BeltChevronStyle {
    Single,
    Double,
    Bracketed,
}

/// Distinct 3D geometric silhouettes for parcels moving along conveyors.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ParcelShape {
    /// Two-layer stacked prism wrapped with a center band.
    Stack,
    /// Prism with V-flap top embossing and front accent bar.
    Envelope,
    /// Stepped crate with raised top header lip.
    Ticket,
    /// Bevelled block with concentric ring emblem on top face.
    Pill,
    /// Prism with dashed diamond inlay on top face.
    Diamond,
    /// Thin flat wafer with diagonal strike slash.
    Wafer,
    /// Heavy architectural slab.
    Slab,
}

/// Semantic visual tone for a floating [`RenderPrimitive::StatusTag`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum StatusTone {
    Idle,
    Active,
    Ok,
    Warn,
    Error,
}

/// Typed mechanical exit port mounted on a deterministic [`RenderPrimitive::SplitterHub`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SplitterExit {
    pub id: String,
    pub facing: IsoDir,
    pub stencil: String,
    pub route_key: String,
    pub palette: IsoPalette,
    pub offset_x: f64,
    pub offset_y: f64,
}

/// Hint telling the 60fps viewport how to animate newly spawned or active primitives.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AnimHint {
    Static,
    DropIn,
    CutoffSlice,
    BeltFlow,
    PulseActive,
    ArcDrop,
}

/// Top-level domain-neutral isometric primitive emitted in world iso cell coordinates.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum RenderPrimitive {
    /// Solid 3-face shaded isometric prism (`x, y, z, w, d, h` in exact iso cells).
    Box {
        id: String,
        node_id: String,
        x: f64,
        y: f64,
        z: f64,
        w: f64,
        d: f64,
        h: f64,
        palette: IsoPalette,
        opacity: f64,
        dashed: bool,
        struck: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        face_label: Option<String>,
        anim: AnimHint,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// Straight conveyor belt along `+x` with animated directional chevrons.
    Belt {
        id: String,
        node_id: String,
        x: f64,
        y: f64,
        z: f64,
        length: f64,
        width: f64,
        palette: IsoPalette,
        active_flow: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// Translucent isometric slicing/boundary plane.
    CutoffPlane {
        id: String,
        node_id: String,
        x: f64,
        y: f64,
        z: f64,
        w: f64,
        d: f64,
        badge: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        color: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// World-space isometric connector arrow linking two coordinates.
    Connector {
        id: String,
        from: IsoCoord,
        to: IsoCoord,
        color: String,
        dashed: bool,
        animated: bool,
    },
    /// 3D world-space polyline / curve attached to a station (curves, overlays, gridlines).
    Polyline {
        id: String,
        node_id: String,
        points: Vec<IsoCoord>,
        color: String,
        width: f64,
        dashed: bool,
        opacity: f64,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        label: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// Off-grid external conduit emerging from beyond the floor horizon into a station port.
    ExternalCable {
        id: String,
        node_id: String,
        from: IsoCoord,
        elbow_outer: IsoCoord,
        elbow_inner: IsoCoord,
        to: IsoCoord,
        label: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        detail: Option<String>,
        color: String,
        /// Animated flow direction: `"inbound"`, `"outbound"`, or `"idle"`.
        flow: String,
        active: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// Minimalist floor title stamped along a station's front edge.
    FloorCaption {
        id: String,
        node_id: String,
        at: IsoCoord,
        title: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        metric: Option<String>,
        color: String,
    },
    /// Floating status pill anchored by a vertical stem above a station or module.
    StatusTag {
        id: String,
        node_id: String,
        at: IsoCoord,
        label: String,
        tone: StatusTone,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        detail: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// Radial dual-arc progress/countdown dial mounted on a station.
    TimerDial {
        id: String,
        node_id: String,
        at: IsoCoord,
        active: bool,
        /// Primary inner ring progress (`0.0..=1.0`).
        primary_ratio: f64,
        /// Secondary outer ring progress (`0.0..=1.0`).
        secondary_ratio: f64,
        /// Short centered text when active (e.g. `"120x"`, `"4.2s"`, `"3/5"`).
        center_label: String,
        /// Short centered text when inactive (e.g. `"IDLE"`, `"HOLD"`, `"DONE"`).
        idle_label: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        accent: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// Clickable pill chip mounted directly on an isometric station.
    ActionChip {
        id: String,
        node_id: String,
        at: IsoCoord,
        label: String,
        action: String,
        target_id: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        payload: Option<String>,
        accent: String,
        #[serde(default)]
        disabled: bool,
    },
    /// Floating notification or delta badge anchored to an isometric prism.
    Badge {
        id: String,
        node_id: String,
        at: IsoCoord,
        text: String,
        bg: String,
        fg: String,
        #[serde(default)]
        pulse: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// Animated 3D curved energy beam + traveling sparks linking two stations.
    EnergyBeam {
        id: String,
        from_node_id: String,
        to_node_id: String,
        from: IsoCoord,
        to: IsoCoord,
        color: String,
        label: String,
        event_seq: u64,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// Orthogonal multi-segment filleted conveyor belt with non-color rail & chevron cues.
    BeltRun {
        id: String,
        node_id: String,
        route_key: String,
        waypoints: Vec<IsoCoord>,
        width: f64,
        palette: IsoPalette,
        rail_style: BeltRailStyle,
        chevron_style: BeltChevronStyle,
        active_flow: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        label: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// Reusable architectural output or input dock bay mounted onto a station.
    PortDock {
        id: String,
        node_id: String,
        /// `"output"` or `"input"`.
        role: String,
        x: f64,
        y: f64,
        z: f64,
        w: f64,
        d: f64,
        facing: IsoDir,
        stencil: String,
        palette: IsoPalette,
        active: bool,
        queued_count: usize,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// Deterministic mechanical diverter/splitter hub with turntable and swinging vane.
    SplitterHub {
        id: String,
        node_id: String,
        x: f64,
        y: f64,
        z: f64,
        w: f64,
        d: f64,
        in_facing: IsoDir,
        exits: Vec<SplitterExit>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        active_exit_id: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        emblem: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
    /// Moving 3D parcel riding along a routed belt path into a destination station.
    ConveyorParcel {
        id: String,
        flow_id: String,
        batch_id: String,
        item_index: usize,
        seq: u64,
        batch_slot: usize,
        batch_size: usize,
        /// Route/belt key lit up while this parcel travels.
        stream_key: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        source_dock_id: Option<String>,
        target_node_id: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        exit_id: Option<String>,
        /// When true, parcel parks visibly at the destination dock until `consumed` flips true.
        #[serde(default)]
        hold_at_dock: bool,
        /// True once the destination station has claimed/consumed this parcel.
        #[serde(default)]
        consumed: bool,
        /// Optional gentle vertical arc lift during final entry drop.
        #[serde(default)]
        arc_entry: bool,
        /// Optional belt half-width used to match corner fillet radius cleanly.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        belt_half_width: Option<f64>,
        shape: ParcelShape,
        glyph: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        sub_glyph: Option<String>,
        palette: IsoPalette,
        path: Vec<IsoCoord>,
        /// Optional waypoint index matching a `SplitterHub` center (drives diverter vane swing).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        splitter_waypoint_index: Option<usize>,
        entry_target: IsoCoord,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        inspect: Option<InspectInfo>,
    },
}

/// Axis-aligned 3D bounding box in isometric grid cells (`x`, `y`, `z`).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct IsoBounds {
    pub min_x: f64,
    pub min_y: f64,
    pub min_z: f64,
    pub max_x: f64,
    pub max_y: f64,
    pub max_z: f64,
}

impl IsoBounds {
    pub const fn new(
        min_x: f64,
        min_y: f64,
        min_z: f64,
        max_x: f64,
        max_y: f64,
        max_z: f64,
    ) -> Self {
        Self {
            min_x,
            min_y,
            min_z,
            max_x,
            max_y,
            max_z,
        }
    }

    pub fn from_box(x: f64, y: f64, z: f64, w: f64, d: f64, h: f64) -> Self {
        Self {
            min_x: x,
            min_y: y,
            min_z: z,
            max_x: x + w.max(0.0),
            max_y: y + d.max(0.0),
            max_z: z + h.max(0.0),
        }
    }

    pub fn width(&self) -> f64 {
        (self.max_x - self.min_x).max(0.0)
    }

    pub fn depth(&self) -> f64 {
        (self.max_y - self.min_y).max(0.0)
    }

    pub fn height(&self) -> f64 {
        (self.max_z - self.min_z).max(0.0)
    }

    pub fn union(&self, other: Self) -> Self {
        Self {
            min_x: self.min_x.min(other.min_x),
            min_y: self.min_y.min(other.min_y),
            min_z: self.min_z.min(other.min_z),
            max_x: self.max_x.max(other.max_x),
            max_y: self.max_y.max(other.max_y),
            max_z: self.max_z.max(other.max_z),
        }
    }

    pub fn translated(&self, dx: f64, dy: f64, dz: f64) -> Self {
        Self {
            min_x: self.min_x + dx,
            min_y: self.min_y + dy,
            min_z: self.min_z + dz,
            max_x: self.max_x + dx,
            max_y: self.max_y + dy,
            max_z: self.max_z + dz,
        }
    }

    pub fn at_anchor(&self, anchor: IsoCoord) -> Self {
        self.translated(anchor.x, anchor.y, anchor.z)
    }

    /// True if two bounds overlap in the XY floor plane (including required clearance `gap`).
    pub fn intersects_xy(&self, other: &Self, gap: f64) -> bool {
        let eps = 1e-4;
        self.min_x < other.max_x + gap - eps
            && self.max_x + gap - eps > other.min_x
            && self.min_y < other.max_y + gap - eps
            && self.max_y + gap - eps > other.min_y
    }
}

/// Draggable station footprint metadata for hit-testing, snap previews, obstacle avoidance,
/// and camera framing.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DraggableNodeInfo {
    pub node_id: String,
    pub label: String,
    pub anchor: IsoCoord,
    pub width: f64,
    pub depth: f64,
    pub bounds: IsoBounds,
    pub accent: String,
}

/// Interactive highlighted flow arc connecting two stations in isometric space.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FlowArc {
    pub id: String,
    pub flow_kind: String,
    pub from_node_id: String,
    pub to_node_id: String,
    pub title: String,
    pub badge: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subtitle: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    pub target_label: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub linked_prim_ids: Vec<String>,
    pub from: IsoCoord,
    pub to: IsoCoord,
    pub palette: IsoPalette,
    pub color: String,
    pub short_badge: String,
    /// When true, physical conveyor belts carry the default visual; arc appears on hover/selection.
    #[serde(default)]
    pub belt_backed: bool,
}

/// Complete domain-neutral scene frame rendered by `@hazyforge/iso-viewport`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RenderScene {
    pub show_grid: bool,
    pub snap_step: f64,
    pub nodes: Vec<DraggableNodeInfo>,
    pub primitives: Vec<RenderPrimitive>,
    #[serde(default)]
    pub flows: Vec<FlowArc>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_flow_id: Option<String>,
}
