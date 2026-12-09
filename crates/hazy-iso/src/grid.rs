use serde::{Deserialize, Serialize};

/// Canonical 2:1-style isometric basis vectors (1 cell = 10):
/// - `+x` moves `( +10.4, +6.0 )` (down-right along primary axis)
/// - `+y` moves `( -10.4, +6.0 )` (down-left across parallel lanes)
/// - `+z` moves `(   0.0, -12.0 )` (straight up when stacking blocks)
pub const CELL_X_DX: f64 = 10.4;
pub const CELL_X_DY: f64 = 6.0;
pub const CELL_Y_DX: f64 = -10.4;
pub const CELL_Y_DY: f64 = 6.0;
pub const CELL_Z_DX: f64 = 0.0;
pub const CELL_Z_DY: f64 = -12.0;

/// 2D world canvas coordinate (pixels at zoom 1.0).
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct ScreenPoint {
    pub x: f64,
    pub y: f64,
}

impl ScreenPoint {
    pub const fn new(x: f64, y: f64) -> Self {
        Self { x, y }
    }

    pub fn offset(self, dx: f64, dy: f64) -> Self {
        Self {
            x: self.x + dx,
            y: self.y + dy,
        }
    }

    pub fn shift_iso(self, coord: IsoCoord) -> Self {
        let delta = coord.to_screen_delta();
        self.offset(delta.x, delta.y)
    }
}

/// 3D isometric grid coordinate in cells.
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct IsoCoord {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}

impl IsoCoord {
    pub const fn new(x: f64, y: f64, z: f64) -> Self {
        Self { x, y, z }
    }

    /// Project cell offsets `(x, y, z)` into pixel deltas `(dx, dy)` on the canvas.
    pub fn to_screen_delta(self) -> ScreenPoint {
        ScreenPoint {
            x: self.x * CELL_X_DX + self.y * CELL_Y_DX + self.z * CELL_Z_DX,
            y: self.x * CELL_X_DY + self.y * CELL_Y_DY + self.z * CELL_Z_DY,
        }
    }

    /// Exact inverse isometric projection from a 2D canvas delta `(dx, dy)` back into
    /// `(x, y)` cell coordinates on the horizontal plane `z`.
    ///
    /// Solves:
    /// `dx = 10.4 * (x - y)`
    /// `dy =  6.0 * (x + y) - 12.0 * z`
    pub fn from_screen_delta(dx: f64, dy: f64, z: f64) -> Self {
        let diff = dx / CELL_X_DX;
        let sum = (dy - z * CELL_Z_DY) / CELL_X_DY;
        Self {
            x: 0.5 * (sum + diff),
            y: 0.5 * (sum - diff),
            z,
        }
    }

    /// Project from a world anchor origin onto the 2D canvas.
    pub fn project_from(self, origin: ScreenPoint) -> ScreenPoint {
        origin.shift_iso(self)
    }

    /// Inverse-project a world canvas point back into `(x, y, z)` relative to `origin`.
    pub fn unproject_from(point: ScreenPoint, origin: ScreenPoint, z: f64) -> Self {
        Self::from_screen_delta(point.x - origin.x, point.y - origin.y, z)
    }

    /// Snap `(x, y)` to the nearest isometric grid increment (`step = 1.0` for 1-cell grid).
    pub fn snap_xy(self, step: f64) -> Self {
        let s = if step > 0.0 { step } else { 1.0 };
        Self {
            x: (self.x / s).round() * s,
            y: (self.y / s).round() * s,
            z: self.z,
        }
    }

    pub fn add(self, dx: f64, dy: f64, dz: f64) -> Self {
        Self {
            x: self.x + dx,
            y: self.y + dy,
            z: self.z + dz,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn screen_projection_round_trips_exactly() {
        let origin = ScreenPoint::new(320.0, 180.0);
        let coord = IsoCoord::new(14.5, -6.25, 3.0);
        let projected = coord.project_from(origin);
        let recovered = IsoCoord::unproject_from(projected, origin, 3.0);
        assert!((recovered.x - coord.x).abs() < 1e-9);
        assert!((recovered.y - coord.y).abs() < 1e-9);
        assert!((recovered.z - coord.z).abs() < 1e-9);
    }

    #[test]
    fn snap_xy_aligns_to_requested_step() {
        let snapped = IsoCoord::new(11.3, -4.8, 2.0).snap_xy(2.0);
        assert_eq!(snapped, IsoCoord::new(12.0, -4.0, 2.0));
    }
}
