use serde_json::{Value, json};

use crate::grid::{IsoCoord, ScreenPoint};
use crate::palette::IsoPalette;
use crate::render_ir::{RenderPrimitive, RenderScene};

/// Metadata stamped into Excalidraw `customData` to identify procedural grouped stations.
#[derive(Debug, Clone)]
pub struct NodeTag<'a> {
    pub namespace: &'a str,
    pub node_id: &'a str,
    pub zone: &'a str,
    pub anchor: IsoCoord,
    pub world_origin: ScreenPoint,
    pub group_id: String,
}

impl<'a> NodeTag<'a> {
    pub fn new(
        namespace: &'a str,
        node_id: &'a str,
        zone: &'a str,
        anchor: IsoCoord,
        world_origin: ScreenPoint,
    ) -> Self {
        Self {
            namespace,
            node_id,
            zone,
            anchor,
            world_origin,
            group_id: format!("iso_node_{node_id}"),
        }
    }

    pub fn screen_origin(&self) -> ScreenPoint {
        self.anchor.project_from(self.world_origin)
    }

    pub fn custom_data(&self, part_kind: &str) -> Value {
        let so = self.screen_origin();
        json!({
            "hazyIso": true,
            "namespace": self.namespace,
            "procedural": true,
            "nodeId": self.node_id,
            "zone": self.zone,
            "partKind": part_kind,
            "anchorCell": { "x": self.anchor.x, "y": self.anchor.y, "z": self.anchor.z },
            "screenOrigin": { "x": so.x, "y": so.y },
        })
    }
}

/// Procedural geometry builder emitting exact isometric Excalidraw v2 polygons.
pub struct IsoSopBuilder<'a> {
    tag: NodeTag<'a>,
    elements: Vec<Value>,
    seq: usize,
}

impl<'a> IsoSopBuilder<'a> {
    pub fn new(tag: NodeTag<'a>) -> Self {
        Self {
            tag,
            elements: Vec::new(),
            seq: 0,
        }
    }

    pub fn finish(self) -> Vec<Value> {
        self.elements
    }

    fn pt(&self, local_x: f64, local_y: f64, local_z: f64) -> ScreenPoint {
        self.tag
            .anchor
            .add(local_x, local_y, local_z)
            .project_from(self.tag.world_origin)
    }

    fn next_id(&mut self, prefix: &str) -> String {
        self.seq += 1;
        format!("sop_{}_{}_{}", self.tag.node_id, prefix, self.seq)
    }

    /// Procedural isometric prism (`w` along `+x`, `d` along `+y`, `h` along `+z`).
    #[allow(clippy::too_many_arguments)]
    pub fn iso_box(
        &mut self,
        x: f64,
        y: f64,
        z: f64,
        w: f64,
        d: f64,
        h: f64,
        palette: IsoPalette,
        opacity: u8,
        stroke_style: &str,
    ) -> &mut Self {
        let c = palette.colors();
        let p100 = self.pt(x + w, y, z);
        let p110 = self.pt(x + w, y + d, z);
        let p010 = self.pt(x, y + d, z);

        let p001 = self.pt(x, y, z + h);
        let p101 = self.pt(x + w, y, z + h);
        let p111 = self.pt(x + w, y + d, z + h);
        let p011 = self.pt(x, y + d, z + h);

        let id_l = self.next_id("box_l");
        self.elements.push(make_poly(
            &id_l,
            &[p010, p110, p111, p011],
            c.stroke,
            c.left,
            opacity,
            stroke_style,
            &self.tag,
            "iso_box_left",
        ));

        let id_r = self.next_id("box_r");
        self.elements.push(make_poly(
            &id_r,
            &[p100, p110, p111, p101],
            c.stroke,
            c.right,
            opacity,
            stroke_style,
            &self.tag,
            "iso_box_right",
        ));

        let id_t = self.next_id("box_t");
        self.elements.push(make_poly(
            &id_t,
            &[p001, p101, p111, p011],
            c.stroke,
            c.top,
            opacity,
            stroke_style,
            &self.tag,
            "iso_box_top",
        ));
        self
    }

    pub fn floor(&mut self, x: f64, y: f64, z: f64, w: f64, d: f64, palette: IsoPalette) -> &mut Self {
        self.iso_box(x, y, z, w, d, 0.6, palette, 96, "solid")
    }

    pub fn belt_x(
        &mut self,
        x: f64,
        y: f64,
        z: f64,
        length: f64,
        width: f64,
        palette: IsoPalette,
    ) -> &mut Self {
        self.iso_box(x, y, z, length, width, 0.65, palette, 98, "solid");
        let a = self.pt(x + 1.0, y + width * 0.5, z + 0.68);
        let b = self.pt(x + length - 1.0, y + width * 0.5, z + 0.68);
        let id = self.next_id("belt_arr");
        let arr_color = if palette == IsoPalette::Dark {
            "#f8f9fa"
        } else {
            palette.colors().stroke
        };
        self.elements.push(make_iso_arrow(
            &id,
            a,
            b,
            arr_color,
            "solid",
            &self.tag,
            "iso_belt_arrow",
        ));
        self
    }

    pub fn cutoff_plane(&mut self, x: f64, y: f64, z: f64, w: f64, d: f64, label: &str) -> &mut Self {
        let p00 = self.pt(x - 0.6, y - 0.6, z);
        let p10 = self.pt(x + w + 0.6, y - 0.6, z);
        let p11 = self.pt(x + w + 0.6, y + d + 0.6, z);
        let p01 = self.pt(x - 0.6, y + d + 0.6, z);
        let id = self.next_id("cutoff_plane");
        self.elements.push(make_poly(
            &id,
            &[p00, p10, p11, p01],
            "#e03131",
            "#ffe3e3",
            68,
            "dashed",
            &self.tag,
            "cutoff_plane",
        ));
        let lbl_pt = self.pt(x + w + 1.0, y + 0.2, z + 0.1);
        self.label_at_screen(lbl_pt.x, lbl_pt.y - 6.0, label, 10.5, "#c92a2a", 100);
        self
    }

    pub fn label(
        &mut self,
        x: f64,
        y: f64,
        z: f64,
        text: &str,
        font_size: f64,
        color: &str,
    ) -> &mut Self {
        let p = self.pt(x, y, z);
        self.label_at_screen(p.x, p.y, text, font_size, color, 100)
    }

    pub fn label_at_screen(
        &mut self,
        x: f64,
        y: f64,
        text: &str,
        font_size: f64,
        color: &str,
        opacity: u8,
    ) -> &mut Self {
        let id = self.next_id("lbl");
        self.elements
            .push(make_node_text(&id, x, y, text, font_size, color, opacity, &self.tag));
        self
    }
}

/// Export any [`RenderScene`] directly as a standalone Excalidraw v2 JSON document.
pub fn export_render_scene_to_excalidraw(
    scene: &RenderScene,
    world_origin: ScreenPoint,
    namespace: &str,
) -> Value {
    let mut elements = Vec::new();
    if scene.show_grid {
        elements.extend(generate_iso_reference_grid(
            world_origin,
            -20,
            100,
            -24,
            72,
            (scene.snap_step.round() as i32).max(2),
            namespace,
        ));
    }

    for prim in &scene.primitives {
        match prim {
            RenderPrimitive::Box {
                node_id,
                x,
                y,
                z,
                w,
                d,
                h,
                palette,
                opacity,
                dashed,
                face_label,
                ..
            } => {
                let tag = NodeTag::new(namespace, node_id, "box", IsoCoord::default(), world_origin);
                let mut sop = IsoSopBuilder::new(tag);
                sop.iso_box(
                    *x,
                    *y,
                    *z,
                    *w,
                    *d,
                    *h,
                    *palette,
                    ((*opacity).clamp(0.0, 1.0) * 100.0).round() as u8,
                    if *dashed { "dashed" } else { "solid" },
                );
                if let Some(label) = face_label {
                    sop.label(
                        x + w * 0.35,
                        y + d * 0.45,
                        z + h + 0.05,
                        label,
                        10.5,
                        palette.colors().text,
                    );
                }
                elements.extend(sop.finish());
            }
            RenderPrimitive::Belt {
                node_id,
                x,
                y,
                z,
                length,
                width,
                palette,
                ..
            } => {
                let tag = NodeTag::new(namespace, node_id, "belt", IsoCoord::default(), world_origin);
                let mut sop = IsoSopBuilder::new(tag);
                sop.belt_x(*x, *y, *z, *length, *width, *palette);
                elements.extend(sop.finish());
            }
            RenderPrimitive::BeltRun {
                id,
                waypoints,
                palette,
                ..
            } => {
                for (i, pair) in waypoints.windows(2).enumerate() {
                    elements.push(make_world_connector(
                        &format!("{id}_seg_{i}"),
                        pair[0],
                        pair[1],
                        world_origin,
                        palette.colors().stroke,
                        "solid",
                        namespace,
                    ));
                }
            }
            RenderPrimitive::PortDock {
                node_id,
                x,
                y,
                z,
                w,
                d,
                stencil,
                palette,
                ..
            } => {
                let tag = NodeTag::new(namespace, node_id, "dock", IsoCoord::default(), world_origin);
                let mut sop = IsoSopBuilder::new(tag);
                sop.iso_box(*x, *y, *z, *w, *d, 0.52, *palette, 95, "solid");
                sop.label(x + 0.3, y + d * 0.4, z + 0.6, stencil, 9.5, palette.colors().text);
                elements.extend(sop.finish());
            }
            RenderPrimitive::SplitterHub {
                node_id,
                x,
                y,
                z,
                w,
                d,
                ..
            } => {
                let tag =
                    NodeTag::new(namespace, node_id, "splitter", IsoCoord::default(), world_origin);
                let mut sop = IsoSopBuilder::new(tag);
                sop.iso_box(*x, *y, *z, *w, *d, 0.72, IsoPalette::Dark, 96, "solid");
                elements.extend(sop.finish());
            }
            RenderPrimitive::CutoffPlane {
                node_id,
                x,
                y,
                z,
                w,
                d,
                badge,
                ..
            } => {
                let tag =
                    NodeTag::new(namespace, node_id, "cutoff", IsoCoord::default(), world_origin);
                let mut sop = IsoSopBuilder::new(tag);
                sop.cutoff_plane(*x, *y, *z, *w, *d, badge);
                elements.extend(sop.finish());
            }
            RenderPrimitive::Connector {
                id,
                from,
                to,
                color,
                dashed,
                ..
            } => {
                elements.push(make_world_connector(
                    id,
                    *from,
                    *to,
                    world_origin,
                    color,
                    if *dashed { "dashed" } else { "solid" },
                    namespace,
                ));
            }
            RenderPrimitive::Polyline {
                id,
                points,
                color,
                dashed,
                label,
                ..
            } => {
                for (i, pair) in points.windows(2).enumerate() {
                    elements.push(make_world_connector(
                        &format!("{id}_seg_{i}"),
                        pair[0],
                        pair[1],
                        world_origin,
                        color,
                        if *dashed { "dashed" } else { "solid" },
                        namespace,
                    ));
                }
                if let (Some(text), Some(last)) = (label.as_deref(), points.last()) {
                    let tag = NodeTag::new(namespace, id, "polyline", IsoCoord::default(), world_origin);
                    let mut sop = IsoSopBuilder::new(tag);
                    sop.label(last.x + 0.4, last.y, last.z + 0.15, text, 9.5, color);
                    elements.extend(sop.finish());
                }
            }
            RenderPrimitive::ExternalCable {
                id,
                from,
                to,
                color,
                label,
                ..
            } => {
                elements.push(make_world_connector(
                    id,
                    *from,
                    *to,
                    world_origin,
                    color,
                    "solid",
                    namespace,
                ));
                let tag = NodeTag::new(namespace, id, "cable", IsoCoord::default(), world_origin);
                let mut sop = IsoSopBuilder::new(tag);
                sop.label(
                    (from.x + to.x) * 0.5,
                    (from.y + to.y) * 0.5,
                    (from.z + to.z) * 0.5 + 0.3,
                    label,
                    10.0,
                    color,
                );
                elements.extend(sop.finish());
            }
            RenderPrimitive::FloorCaption {
                node_id,
                at,
                title,
                metric,
                color,
                ..
            } => {
                let tag =
                    NodeTag::new(namespace, node_id, "caption", IsoCoord::default(), world_origin);
                let mut sop = IsoSopBuilder::new(tag);
                let text = match metric {
                    Some(m) if !m.is_empty() => format!("{title} · {m}"),
                    _ => title.clone(),
                };
                sop.label(at.x, at.y, at.z, &text, 11.5, color);
                elements.extend(sop.finish());
            }
            RenderPrimitive::StatusTag {
                node_id,
                at,
                label,
                detail,
                ..
            } => {
                let tag = NodeTag::new(namespace, node_id, "tag", IsoCoord::default(), world_origin);
                let mut sop = IsoSopBuilder::new(tag);
                let text = match detail {
                    Some(d) if !d.is_empty() => format!("{label} · {d}"),
                    _ => label.clone(),
                };
                sop.label(at.x, at.y, at.z + 0.6, &text, 10.0, "#0f172a");
                elements.extend(sop.finish());
            }
            RenderPrimitive::EnergyBeam {
                id,
                from,
                to,
                color,
                ..
            } => {
                elements.push(make_world_connector(
                    id,
                    *from,
                    *to,
                    world_origin,
                    color,
                    "dashed",
                    namespace,
                ));
            }
            RenderPrimitive::TimerDial { .. }
            | RenderPrimitive::ActionChip { .. }
            | RenderPrimitive::Badge { .. }
            | RenderPrimitive::ConveyorParcel { .. } => {}
        }
    }

    json!({
        "type": "excalidraw",
        "version": 2,
        "source": format!("hazy-iso/{namespace}"),
        "elements": elements,
        "appState": {
            "gridSize": null,
            "viewBackgroundColor": "#fafaf9"
        },
        "files": {}
    })
}

/// Generate a subtle locked background isometric diamond lattice grid.
pub fn generate_iso_reference_grid(
    world_origin: ScreenPoint,
    min_x: i32,
    max_x: i32,
    min_y: i32,
    max_y: i32,
    step: i32,
    namespace: &str,
) -> Vec<Value> {
    let step = step.max(1);
    let mut out = Vec::new();

    let mut x = min_x;
    while x <= max_x {
        let a = IsoCoord::new(x as f64, min_y as f64, 0.0).project_from(world_origin);
        let b = IsoCoord::new(x as f64, max_y as f64, 0.0).project_from(world_origin);
        let major = x % (step * 4) == 0;
        out.push(make_grid_line(
            &format!("iso_grid_x_{x}"),
            a,
            b,
            if major { "#ced4da" } else { "#e9ecef" },
            if major { 55 } else { 38 },
            namespace,
        ));
        x += step;
    }

    let mut y = min_y;
    while y <= max_y {
        let a = IsoCoord::new(min_x as f64, y as f64, 0.0).project_from(world_origin);
        let b = IsoCoord::new(max_x as f64, y as f64, 0.0).project_from(world_origin);
        let major = y % (step * 4) == 0;
        out.push(make_grid_line(
            &format!("iso_grid_y_{y}"),
            a,
            b,
            if major { "#ced4da" } else { "#e9ecef" },
            if major { 55 } else { 38 },
            namespace,
        ));
        y += step;
    }

    out
}

/// Generate a connector arrow linking two world-space iso coordinates.
pub fn make_world_connector(
    id: &str,
    from: IsoCoord,
    to: IsoCoord,
    world_origin: ScreenPoint,
    color: &str,
    stroke_style: &str,
    namespace: &str,
) -> Value {
    let a = from.project_from(world_origin);
    let b = to.project_from(world_origin);
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let seed = stable_hash(id) as u32;
    json!({
        "id": id,
        "type": "arrow",
        "x": a.x,
        "y": a.y,
        "width": dx.abs(),
        "height": dy.abs(),
        "angle": 0,
        "strokeColor": color,
        "backgroundColor": "transparent",
        "fillStyle": "solid",
        "strokeWidth": 2,
        "strokeStyle": stroke_style,
        "roughness": 1,
        "opacity": 85,
        "groupIds": [],
        "frameId": null,
        "roundness": { "type": 2 },
        "seed": seed.max(1),
        "version": 2,
        "versionNonce": seed.wrapping_mul(29).max(1),
        "isDeleted": false,
        "boundElements": [],
        "updated": 1700000000000_i64,
        "link": null,
        "locked": true,
        "points": [[0.0, 0.0], [dx, dy]],
        "lastCommittedPoint": null,
        "startBinding": null,
        "endBinding": null,
        "startArrowhead": null,
        "endArrowhead": "arrow",
        "elbowed": false,
        "customData": { "hazyIso": true, "namespace": namespace, "procedural": true, "zone": "connector" }
    })
}

fn make_grid_line(
    id: &str,
    a: ScreenPoint,
    b: ScreenPoint,
    color: &str,
    opacity: u8,
    namespace: &str,
) -> Value {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let seed = stable_hash(id) as u32;
    json!({
        "id": id,
        "type": "line",
        "x": a.x,
        "y": a.y,
        "width": dx.abs(),
        "height": dy.abs(),
        "angle": 0,
        "strokeColor": color,
        "backgroundColor": "transparent",
        "fillStyle": "solid",
        "strokeWidth": 1,
        "strokeStyle": "solid",
        "roughness": 0,
        "opacity": opacity,
        "groupIds": [],
        "frameId": null,
        "roundness": null,
        "seed": seed.max(1),
        "version": 1,
        "versionNonce": seed.wrapping_mul(11).max(1),
        "isDeleted": false,
        "boundElements": [],
        "updated": 1700000000000_i64,
        "link": null,
        "locked": true,
        "points": [[0.0, 0.0], [dx, dy]],
        "lastCommittedPoint": null,
        "startBinding": null,
        "endBinding": null,
        "startArrowhead": null,
        "endArrowhead": null,
        "customData": { "hazyIso": true, "namespace": namespace, "procedural": true, "zone": "iso_grid" }
    })
}

#[allow(clippy::too_many_arguments)]
fn make_poly(
    id: &str,
    corners: &[ScreenPoint],
    stroke: &str,
    fill: &str,
    opacity: u8,
    stroke_style: &str,
    tag: &NodeTag<'_>,
    part_kind: &str,
) -> Value {
    let p0 = corners[0];
    let mut min_dx = 0.0_f64;
    let mut max_dx = 0.0_f64;
    let mut min_dy = 0.0_f64;
    let mut max_dy = 0.0_f64;

    let mut pts: Vec<Value> = Vec::with_capacity(corners.len() + 1);
    for c in corners {
        let dx = c.x - p0.x;
        let dy = c.y - p0.y;
        min_dx = min_dx.min(dx);
        max_dx = max_dx.max(dx);
        min_dy = min_dy.min(dy);
        max_dy = max_dy.max(dy);
        pts.push(json!([dx, dy]));
    }
    pts.push(json!([0.0, 0.0]));

    let seed = stable_hash(id) as u32;
    json!({
        "id": id,
        "type": "line",
        "x": p0.x,
        "y": p0.y,
        "width": (max_dx - min_dx).abs(),
        "height": (max_dy - min_dy).abs(),
        "angle": 0,
        "strokeColor": stroke,
        "backgroundColor": fill,
        "fillStyle": "solid",
        "strokeWidth": 1.5,
        "strokeStyle": stroke_style,
        "roughness": 1,
        "opacity": opacity.min(100),
        "groupIds": [&tag.group_id],
        "frameId": null,
        "roundness": null,
        "seed": seed.max(1),
        "version": 2,
        "versionNonce": seed.wrapping_mul(31).max(1),
        "isDeleted": false,
        "boundElements": [],
        "updated": 1700000000000_i64,
        "link": null,
        "locked": false,
        "polygon": true,
        "points": pts,
        "lastCommittedPoint": null,
        "startBinding": null,
        "endBinding": null,
        "startArrowhead": null,
        "endArrowhead": null,
        "customData": tag.custom_data(part_kind),
    })
}

#[allow(clippy::too_many_arguments)]
fn make_iso_arrow(
    id: &str,
    a: ScreenPoint,
    b: ScreenPoint,
    color: &str,
    stroke_style: &str,
    tag: &NodeTag<'_>,
    part_kind: &str,
) -> Value {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let seed = stable_hash(id) as u32;
    json!({
        "id": id,
        "type": "arrow",
        "x": a.x,
        "y": a.y,
        "width": dx.abs(),
        "height": dy.abs(),
        "angle": 0,
        "strokeColor": color,
        "backgroundColor": "transparent",
        "fillStyle": "solid",
        "strokeWidth": 2,
        "strokeStyle": stroke_style,
        "roughness": 0,
        "opacity": 95,
        "groupIds": [&tag.group_id],
        "frameId": null,
        "roundness": null,
        "seed": seed.max(1),
        "version": 2,
        "versionNonce": seed.wrapping_mul(37).max(1),
        "isDeleted": false,
        "boundElements": [],
        "updated": 1700000000000_i64,
        "link": null,
        "locked": false,
        "points": [[0.0, 0.0], [dx, dy]],
        "lastCommittedPoint": null,
        "startBinding": null,
        "endBinding": null,
        "startArrowhead": null,
        "endArrowhead": "arrow",
        "elbowed": false,
        "customData": tag.custom_data(part_kind),
    })
}

#[allow(clippy::too_many_arguments)]
fn make_node_text(
    id: &str,
    x: f64,
    y: f64,
    text: &str,
    font_size: f64,
    color: &str,
    opacity: u8,
    tag: &NodeTag<'_>,
) -> Value {
    let lines: Vec<&str> = text.lines().collect();
    let max_chars = lines
        .iter()
        .map(|l| l.chars().count())
        .max()
        .unwrap_or(1)
        .max(1);
    let line_count = lines.len().max(1);
    let width = (max_chars as f64) * font_size * 0.62 + 8.0;
    let height = (line_count as f64) * font_size * 1.25;
    let seed = stable_hash(id) as u32;

    json!({
        "id": id,
        "type": "text",
        "x": x,
        "y": y,
        "width": width,
        "height": height,
        "angle": 0,
        "strokeColor": color,
        "backgroundColor": "transparent",
        "fillStyle": "solid",
        "strokeWidth": 2,
        "strokeStyle": "solid",
        "roughness": 0,
        "opacity": opacity.min(100),
        "groupIds": [&tag.group_id],
        "frameId": null,
        "roundness": null,
        "seed": seed.max(1),
        "version": 2,
        "versionNonce": seed.wrapping_mul(43).max(1),
        "isDeleted": false,
        "boundElements": [],
        "updated": 1700000000000_i64,
        "link": null,
        "locked": false,
        "text": text,
        "originalText": text,
        "fontSize": font_size,
        "fontFamily": 3,
        "textAlign": "left",
        "verticalAlign": "top",
        "containerId": null,
        "autoResize": true,
        "lineHeight": 1.25,
        "customData": tag.custom_data("label"),
    })
}

fn stable_hash(input: &str) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in input.as_bytes() {
        h ^= u64::from(*b);
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::render_ir::{AnimHint, DraggableNodeInfo, IsoBounds};

    #[test]
    fn exports_valid_excalidraw_v2_document() {
        let scene = RenderScene {
            show_grid: true,
            snap_step: 2.0,
            nodes: vec![DraggableNodeInfo {
                node_id: "s1".into(),
                label: "S1".into(),
                anchor: IsoCoord::new(0.0, 0.0, 0.0),
                width: 8.0,
                depth: 6.0,
                bounds: IsoBounds::from_box(0.0, 0.0, 0.0, 8.0, 6.0, 2.0),
                accent: "#1d4ed8".into(),
            }],
            primitives: vec![RenderPrimitive::Box {
                id: "b1".into(),
                node_id: "s1".into(),
                x: 0.0,
                y: 0.0,
                z: 0.0,
                w: 8.0,
                d: 6.0,
                h: 2.0,
                palette: IsoPalette::Blue,
                opacity: 1.0,
                dashed: false,
                struck: false,
                face_label: Some("NODE".into()),
                anim: AnimHint::Static,
                inspect: None,
            }],
            flows: Vec::new(),
            active_flow_id: None,
        };
        let doc = export_render_scene_to_excalidraw(&scene, ScreenPoint::new(200.0, 200.0), "test");
        assert_eq!(doc["type"], "excalidraw");
        assert_eq!(doc["version"], 2);
        assert!(doc["elements"].as_array().unwrap().len() > 10);
    }
}
