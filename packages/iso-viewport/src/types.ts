export type IsoPalette =
  | "grey"
  | "dark"
  | "orange"
  | "blue"
  | "purple"
  | "green"
  | "red"
  | "yellow"
  | "cyan"
  | "pink";

export interface IsoCoord {
  x: number;
  y: number;
  z: number;
}

export interface InspectInfo {
  title: string;
  badge: string;
  accent: string;
  subtitle?: string;
  body?: string;
  fields?: [string, string][];
}

export type IsoDir = "pos_x" | "neg_x" | "pos_y" | "neg_y";
export type BeltRailStyle = "solid" | "dotted" | "dashed" | "chute";
export type BeltChevronStyle = "single" | "double" | "bracketed";
export type ParcelShape =
  | "stack"
  | "envelope"
  | "ticket"
  | "pill"
  | "diamond"
  | "wafer"
  | "slab";
export type StatusTone = "idle" | "active" | "ok" | "warn" | "error";

export interface SplitterExit {
  id: string;
  facing: IsoDir;
  stencil: string;
  route_key: string;
  palette: IsoPalette;
  offset_x: number;
  offset_y: number;
}

export type AnimHint =
  | "static"
  | "drop_in"
  | "cutoff_slice"
  | "belt_flow"
  | "pulse_active"
  | "arc_drop";

export type RenderPrimitive =
  | {
      kind: "box";
      id: string;
      node_id: string;
      x: number;
      y: number;
      z: number;
      w: number;
      d: number;
      h: number;
      palette: IsoPalette;
      opacity: number;
      dashed: boolean;
      struck: boolean;
      face_label?: string;
      anim: AnimHint;
      inspect?: InspectInfo;
    }
  | {
      kind: "belt";
      id: string;
      node_id: string;
      x: number;
      y: number;
      z: number;
      length: number;
      width: number;
      palette: IsoPalette;
      active_flow: boolean;
      inspect?: InspectInfo;
    }
  | {
      kind: "cutoff_plane";
      id: string;
      node_id: string;
      x: number;
      y: number;
      z: number;
      w: number;
      d: number;
      badge: string;
      color?: string;
      inspect?: InspectInfo;
    }
  | {
      kind: "connector";
      id: string;
      from: IsoCoord;
      to: IsoCoord;
      color: string;
      dashed: boolean;
      animated: boolean;
    }
  | {
      kind: "polyline";
      id: string;
      node_id: string;
      points: IsoCoord[];
      color: string;
      width: number;
      dashed: boolean;
      opacity: number;
      label?: string;
      inspect?: InspectInfo;
    }
  | {
      kind: "external_cable";
      id: string;
      node_id: string;
      from: IsoCoord;
      elbow_outer: IsoCoord;
      elbow_inner: IsoCoord;
      to: IsoCoord;
      label: string;
      detail?: string;
      color: string;
      flow: "inbound" | "outbound" | "idle" | string;
      active: boolean;
      inspect?: InspectInfo;
    }
  | {
      kind: "floor_caption";
      id: string;
      node_id: string;
      at: IsoCoord;
      title: string;
      metric?: string;
      color: string;
    }
  | {
      kind: "status_tag";
      id: string;
      node_id: string;
      at: IsoCoord;
      label: string;
      tone: StatusTone;
      detail?: string;
      inspect?: InspectInfo;
    }
  | {
      kind: "timer_dial";
      id: string;
      node_id: string;
      at: IsoCoord;
      active: boolean;
      primary_ratio: number;
      secondary_ratio: number;
      center_label: string;
      idle_label: string;
      accent?: string;
      inspect?: InspectInfo;
    }
  | {
      kind: "action_chip";
      id: string;
      node_id: string;
      at: IsoCoord;
      label: string;
      action: string;
      target_id: string;
      payload?: string;
      accent: string;
      disabled?: boolean;
    }
  | {
      kind: "badge";
      id: string;
      node_id: string;
      at: IsoCoord;
      text: string;
      bg: string;
      fg: string;
      pulse?: boolean;
      inspect?: InspectInfo;
    }
  | {
      kind: "energy_beam";
      id: string;
      from_node_id: string;
      to_node_id: string;
      from: IsoCoord;
      to: IsoCoord;
      color: string;
      label: string;
      event_seq: number;
      inspect?: InspectInfo;
    }
  | {
      kind: "belt_run";
      id: string;
      node_id: string;
      route_key: string;
      waypoints: IsoCoord[];
      width: number;
      palette: IsoPalette;
      rail_style: BeltRailStyle;
      chevron_style: BeltChevronStyle;
      active_flow: boolean;
      label?: string;
      inspect?: InspectInfo;
    }
  | {
      kind: "port_dock";
      id: string;
      node_id: string;
      role: "output" | "input" | string;
      x: number;
      y: number;
      z: number;
      w: number;
      d: number;
      facing: IsoDir;
      stencil: string;
      palette: IsoPalette;
      active: boolean;
      queued_count: number;
      inspect?: InspectInfo;
    }
  | {
      kind: "splitter_hub";
      id: string;
      node_id: string;
      x: number;
      y: number;
      z: number;
      w: number;
      d: number;
      in_facing: IsoDir;
      exits: SplitterExit[];
      active_exit_id?: string;
      emblem?: string;
      inspect?: InspectInfo;
    }
  | {
      kind: "conveyor_parcel";
      id: string;
      flow_id: string;
      batch_id: string;
      item_index: number;
      seq: number;
      batch_slot: number;
      batch_size: number;
      stream_key: string;
      source_dock_id?: string;
      target_node_id: string;
      exit_id?: string;
      hold_at_dock?: boolean;
      consumed?: boolean;
      arc_entry?: boolean;
      belt_half_width?: number;
      shape: ParcelShape;
      glyph: string;
      sub_glyph?: string;
      palette: IsoPalette;
      path: IsoCoord[];
      splitter_waypoint_index?: number;
      entry_target: IsoCoord;
      inspect?: InspectInfo;
    };

export interface IsoBounds {
  min_x: number;
  min_y: number;
  min_z: number;
  max_x: number;
  max_y: number;
  max_z: number;
}

export interface DraggableNodeInfo {
  node_id: string;
  label: string;
  anchor: IsoCoord;
  width: number;
  depth: number;
  bounds: IsoBounds;
  accent: string;
}

export interface FlowArc {
  id: string;
  flow_kind: string;
  from_node_id: string;
  to_node_id: string;
  title: string;
  badge: string;
  subtitle?: string;
  detail?: string;
  target_label: string;
  linked_prim_ids?: string[];
  from: IsoCoord;
  to: IsoCoord;
  palette: IsoPalette;
  color: string;
  short_badge: string;
  belt_backed?: boolean;
}

export interface RenderScene {
  show_grid: boolean;
  snap_step: number;
  nodes: DraggableNodeInfo[];
  primitives: RenderPrimitive[];
  flows?: FlowArc[];
  active_flow_id?: string | null;
}

export interface IsoActionEvent {
  action: string;
  targetId: string;
  payload?: string;
  nodeId: string;
}
