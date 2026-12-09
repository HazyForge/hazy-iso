//! Group Bounding Box Aggregation & Non-Overlapping Floor Placement Engine.

use std::collections::HashMap;

use crate::grid::IsoCoord;
use crate::render_ir::{DraggableNodeInfo, IsoBounds, RenderPrimitive};

/// Compute the 3D bounding box of a single structural primitive, returning `(node_id, bounds)`.
/// Cross-node edges and floating overlays are excluded from station footprint bounds.
pub fn structural_primitive_bounds(prim: &RenderPrimitive) -> Option<(&str, IsoBounds)> {
    match prim {
        RenderPrimitive::Box {
            node_id,
            x,
            y,
            z,
            w,
            d,
            h,
            ..
        } => Some((node_id.as_str(), IsoBounds::from_box(*x, *y, *z, *w, *d, *h))),
        RenderPrimitive::Belt {
            node_id,
            x,
            y,
            z,
            length,
            width,
            ..
        } => Some((
            node_id.as_str(),
            IsoBounds::from_box(*x, *y, *z, *length, *width, 0.72),
        )),
        RenderPrimitive::CutoffPlane {
            node_id,
            x,
            y,
            z,
            w,
            d,
            ..
        } => Some((
            node_id.as_str(),
            IsoBounds::from_box(*x, *y, *z, *w, *d, 2.2),
        )),
        RenderPrimitive::PortDock {
            node_id,
            x,
            y,
            z,
            w,
            d,
            ..
        } => Some((
            node_id.as_str(),
            IsoBounds::from_box(*x, *y, *z, *w, *d, 0.72),
        )),
        RenderPrimitive::SplitterHub {
            node_id,
            x,
            y,
            z,
            w,
            d,
            ..
        } => Some((
            node_id.as_str(),
            IsoBounds::from_box(*x, *y, *z, *w, *d, 1.85),
        )),
        RenderPrimitive::Connector { .. }
        | RenderPrimitive::Polyline { .. }
        | RenderPrimitive::ExternalCable { .. }
        | RenderPrimitive::BeltRun { .. }
        | RenderPrimitive::ConveyorParcel { .. }
        | RenderPrimitive::FloorCaption { .. }
        | RenderPrimitive::StatusTag { .. }
        | RenderPrimitive::TimerDial { .. }
        | RenderPrimitive::ActionChip { .. }
        | RenderPrimitive::Badge { .. }
        | RenderPrimitive::EnergyBeam { .. } => None,
    }
}

/// Recompute every [`DraggableNodeInfo::bounds`] as the exact 3D union of its nominal pad and all
/// structural primitives grouped under its `node_id`.
pub fn sync_node_group_bounds(nodes: &mut [DraggableNodeInfo], primitives: &[RenderPrimitive]) {
    let mut index_by_id: HashMap<String, usize> = HashMap::with_capacity(nodes.len());
    for (idx, node) in nodes.iter_mut().enumerate() {
        node.bounds = IsoBounds::from_box(
            node.anchor.x,
            node.anchor.y,
            node.anchor.z,
            node.width,
            node.depth,
            0.5,
        );
        index_by_id.insert(node.node_id.clone(), idx);
    }

    for prim in primitives {
        if let Some((nid, b)) = structural_primitive_bounds(prim)
            && let Some(&idx) = index_by_id.get(nid)
        {
            nodes[idx].bounds = nodes[idx].bounds.union(b);
        }
    }
}

/// Occupied group entry registered in [`FloorPlacer`].
#[derive(Debug, Clone)]
pub struct OccupiedGroup {
    pub node_id: String,
    pub bounds: IsoBounds,
    pub gap_override: Option<f64>,
}

/// Directional growth preference when resolving a placement collision.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PlacementBias {
    /// Prefer expanding east (`+x`) and south (`+y`).
    EastSouth,
    /// Prefer staying tight around the preferred anchor.
    NearestRadial,
}

/// Deterministic bounds-aware floor placer that finds the closest snapped, non-overlapping anchor
/// for any newly spawned grouped object.
#[derive(Debug, Default)]
pub struct FloorPlacer {
    occupied: Vec<OccupiedGroup>,
}

impl FloorPlacer {
    pub fn new() -> Self {
        Self {
            occupied: Vec::new(),
        }
    }

    pub fn add_occupied(&mut self, node_id: impl Into<String>, bounds: IsoBounds) {
        self.occupied.push(OccupiedGroup {
            node_id: node_id.into(),
            bounds,
            gap_override: None,
        });
    }

    pub fn add_occupied_with_gap(
        &mut self,
        node_id: impl Into<String>,
        bounds: IsoBounds,
        gap_override: f64,
    ) {
        self.occupied.push(OccupiedGroup {
            node_id: node_id.into(),
            bounds,
            gap_override: Some(gap_override),
        });
    }

    /// Returns `true` if placing `local_bounds` at `candidate` clears every occupied group by at
    /// least `default_gap` (or that group's `gap_override`).
    pub fn is_free(
        &self,
        candidate: IsoCoord,
        local_bounds: IsoBounds,
        default_gap: f64,
    ) -> bool {
        let world = local_bounds.at_anchor(candidate);
        for occ in &self.occupied {
            let gap = occ.gap_override.unwrap_or(default_gap);
            if world.intersects_xy(&occ.bounds, gap) {
                return false;
            }
        }
        true
    }

    /// Find the closest grid-snapped anchor to `preferred` where `local_bounds` does not overlap
    /// any registered occupied group (respecting `default_gap` aisle clearance).
    pub fn place(
        &self,
        preferred: IsoCoord,
        local_bounds: IsoBounds,
        default_gap: f64,
        snap_step: f64,
        bias: PlacementBias,
    ) -> IsoCoord {
        if self.is_free(preferred, local_bounds, default_gap) {
            return preferred;
        }

        let step = snap_step.max(1.0);
        let stride = (step * 2.0).max(2.0);
        let base_x = (preferred.x / step).round() * step;
        let base_y = (preferred.y / step).round() * step;

        let mut best: Option<(f64, IsoCoord)> = None;

        let mut boundary_xs: Vec<f64> = vec![base_x];
        let mut boundary_ys: Vec<f64> = vec![base_y];
        for occ in &self.occupied {
            let gap = occ.gap_override.unwrap_or(default_gap);
            let east_x = ((occ.bounds.max_x + gap - local_bounds.min_x) / step).ceil() * step;
            let west_x = ((occ.bounds.min_x - gap - local_bounds.max_x) / step).floor() * step;
            let south_y = ((occ.bounds.max_y + gap - local_bounds.min_y) / step).ceil() * step;
            let north_y = ((occ.bounds.min_y - gap - local_bounds.max_y) / step).floor() * step;
            boundary_xs.push(east_x);
            boundary_xs.push(west_x);
            boundary_ys.push(south_y);
            boundary_ys.push(north_y);
        }

        let score_candidate = |cand: IsoCoord| -> f64 {
            let dx = cand.x - preferred.x;
            let dy = cand.y - preferred.y;
            let dist = dx.hypot(dy);
            match bias {
                PlacementBias::EastSouth => {
                    let west_pen = if dx < -0.5 { (-dx) * 0.65 } else { 0.0 };
                    let north_pen = if dy < -0.5 { (-dy) * 0.35 } else { 0.0 };
                    dist + west_pen + north_pen
                }
                PlacementBias::NearestRadial => {
                    let west_pen = if dx < -0.5 { (-dx) * 0.15 } else { 0.0 };
                    dist + west_pen
                }
            }
        };

        for &cx in &boundary_xs {
            for &cy in &boundary_ys {
                let cand = IsoCoord::new(cx, cy, preferred.z);
                if self.is_free(cand, local_bounds, default_gap) {
                    let s = score_candidate(cand);
                    if best.is_none_or(|(bs, _)| s < bs - 1e-6) {
                        best = Some((s, cand));
                    }
                }
            }
        }

        let max_ring = 28i32;
        for ring in 1..=max_ring {
            let min_ring_dist = ((ring - 1) as f64) * stride;
            if let Some((best_score, _)) = best
                && min_ring_dist > best_score
            {
                break;
            }
            for ix in -ring..=ring {
                for iy in -ring..=ring {
                    if ix.abs() != ring && iy.abs() != ring {
                        continue;
                    }
                    let cand = IsoCoord::new(
                        base_x + (ix as f64) * stride,
                        base_y + (iy as f64) * stride,
                        preferred.z,
                    );
                    if self.is_free(cand, local_bounds, default_gap) {
                        let s = score_candidate(cand);
                        if best.is_none_or(|(bs, _)| s < bs - 1e-6) {
                            best = Some((s, cand));
                        }
                    }
                }
            }
        }

        best.map(|(_, c)| c).unwrap_or_else(|| {
            let far_x = self
                .occupied
                .iter()
                .map(|o| o.bounds.max_x)
                .fold(preferred.x, f64::max);
            let safe_x = ((far_x + default_gap - local_bounds.min_x) / step).ceil() * step;
            IsoCoord::new(safe_x, base_y, preferred.z)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::palette::IsoPalette;
    use crate::render_ir::{AnimHint, IsoDir};

    #[test]
    fn sync_node_group_bounds_unions_protruding_docks_and_tall_boxes() {
        let mut nodes = vec![DraggableNodeInfo {
            node_id: "station:0".into(),
            label: "STATION".into(),
            anchor: IsoCoord::new(40.0, 2.0, 0.0),
            width: 16.0,
            depth: 20.0,
            bounds: IsoBounds::from_box(40.0, 2.0, 0.0, 16.0, 20.0, 0.5),
            accent: "#1d4ed8".into(),
        }];

        let primitives = vec![
            RenderPrimitive::PortDock {
                id: "dock_in".into(),
                node_id: "station:0".into(),
                role: "input".into(),
                x: 37.9,
                y: 6.0,
                z: 0.0,
                w: 2.1,
                d: 2.6,
                facing: IsoDir::NegX,
                stencil: "IN".into(),
                palette: IsoPalette::Blue,
                active: false,
                queued_count: 0,
                inspect: None,
            },
            RenderPrimitive::Box {
                id: "stack_top".into(),
                node_id: "station:0".into(),
                x: 44.0,
                y: 4.0,
                z: 4.0,
                w: 3.0,
                d: 3.0,
                h: 2.5,
                palette: IsoPalette::Green,
                opacity: 1.0,
                dashed: false,
                struck: false,
                face_label: None,
                anim: AnimHint::Static,
                inspect: None,
            },
        ];

        sync_node_group_bounds(&mut nodes, &primitives);
        let b = nodes[0].bounds;
        assert!((b.min_x - 37.9).abs() < 1e-6);
        assert!((b.max_x - 56.0).abs() < 1e-6);
        assert!((b.max_z - 6.5).abs() < 1e-6);
    }

    #[test]
    fn floor_placer_avoids_overlapping_occupied_stations() {
        let mut placer = FloorPlacer::new();
        placer.add_occupied("existing", IsoBounds::new(20.0, 0.0, 0.0, 36.0, 18.0, 3.0));

        let local = IsoBounds::new(0.0, 0.0, 0.0, 14.0, 14.0, 3.0);
        let placed = placer.place(IsoCoord::new(24.0, 2.0, 0.0), local, 4.0, 2.0, PlacementBias::EastSouth);
        let world = local.at_anchor(placed);
        assert!(!world.intersects_xy(&IsoBounds::new(20.0, 0.0, 0.0, 36.0, 18.0, 3.0), 4.0));
    }
}
