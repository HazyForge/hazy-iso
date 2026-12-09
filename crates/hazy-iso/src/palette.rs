use serde::{Deserialize, Serialize};

/// Three-face architectural isometric shading palette.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum IsoPalette {
    Grey,
    Dark,
    Orange,
    Blue,
    Purple,
    Green,
    Red,
    Yellow,
    Cyan,
    Pink,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PaletteColors {
    pub stroke: &'static str,
    pub top: &'static str,
    pub left: &'static str,
    pub right: &'static str,
    pub text: &'static str,
}

impl IsoPalette {
    pub const fn colors(self) -> PaletteColors {
        match self {
            Self::Grey => PaletteColors {
                stroke: "#475569",
                top: "#f8fafc",
                left: "#cbd5e1",
                right: "#e2e8f0",
                text: "#334155",
            },
            Self::Dark => PaletteColors {
                stroke: "#1e293b",
                top: "#475569",
                left: "#1e293b",
                right: "#334155",
                text: "#f8fafc",
            },
            Self::Orange => PaletteColors {
                stroke: "#c2410c",
                top: "#fff7ed",
                left: "#fb923c",
                right: "#fed7aa",
                text: "#9a3412",
            },
            Self::Blue => PaletteColors {
                stroke: "#1d4ed8",
                top: "#eff6ff",
                left: "#60a5fa",
                right: "#bfdbfe",
                text: "#1e40af",
            },
            Self::Purple => PaletteColors {
                stroke: "#7e22ce",
                top: "#faf5ff",
                left: "#c084fc",
                right: "#e9d5ff",
                text: "#6b21a8",
            },
            Self::Green => PaletteColors {
                stroke: "#15803d",
                top: "#f0fdf4",
                left: "#4ade80",
                right: "#bbf7d0",
                text: "#166534",
            },
            Self::Red => PaletteColors {
                stroke: "#b91c1c",
                top: "#fef2f2",
                left: "#f87171",
                right: "#fecaca",
                text: "#991b1b",
            },
            Self::Yellow => PaletteColors {
                stroke: "#b45309",
                top: "#fffbeb",
                left: "#fbbf24",
                right: "#fde68a",
                text: "#92400e",
            },
            Self::Cyan => PaletteColors {
                stroke: "#0e7490",
                top: "#ecfeff",
                left: "#22d3ee",
                right: "#a5f3fc",
                text: "#155e75",
            },
            Self::Pink => PaletteColors {
                stroke: "#a21caf",
                top: "#fdf4ff",
                left: "#e879f9",
                right: "#f5d0fe",
                text: "#86198f",
            },
        }
    }
}
