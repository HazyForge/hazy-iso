import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import type {
  DraggableNodeInfo,
  FlowArc,
  InspectInfo,
  IsoActionEvent,
  IsoPalette,
  RenderPrimitive,
  RenderScene,
} from "./types";
import {
  drawConveyorParcel,
  drawIsoBeltRun,
  drawPortDock,
  drawSplitterHub,
  evaluateParcelMotion,
  type ConveyorMotionMode,
  type EvaluatedParcel,
  type Pt,
  type ShowcaseConveyorState,
} from "./conveyorRender";

const CELL_X_DX = 10.4;
const CELL_X_DY = 6.0;
const CELL_Y_DX = -10.4;
const CELL_Y_DY = 6.0;
const CELL_Z_DY = -12.0;

export interface PaletteStyle {
  stroke: string;
  top: string;
  left: string;
  right: string;
  text: string;
  glow: string;
}

export const ISO_PALETTES: Record<IsoPalette, PaletteStyle> = {
  grey: {
    stroke: "#475569",
    top: "#f8fafc",
    left: "#cbd5e1",
    right: "#e2e8f0",
    text: "#334155",
    glow: "rgba(71, 85, 105, 0.22)",
  },
  dark: {
    stroke: "#1e293b",
    top: "#475569",
    left: "#1e293b",
    right: "#334155",
    text: "#f8fafc",
    glow: "rgba(30, 41, 59, 0.25)",
  },
  orange: {
    stroke: "#c2410c",
    top: "#fff7ed",
    left: "#fb923c",
    right: "#fed7aa",
    text: "#9a3412",
    glow: "rgba(234, 88, 12, 0.35)",
  },
  blue: {
    stroke: "#1d4ed8",
    top: "#eff6ff",
    left: "#60a5fa",
    right: "#bfdbfe",
    text: "#1e40af",
    glow: "rgba(37, 99, 235, 0.3)",
  },
  purple: {
    stroke: "#7e22ce",
    top: "#faf5ff",
    left: "#c084fc",
    right: "#e9d5ff",
    text: "#6b21a8",
    glow: "rgba(147, 51, 234, 0.28)",
  },
  green: {
    stroke: "#15803d",
    top: "#f0fdf4",
    left: "#4ade80",
    right: "#bbf7d0",
    text: "#166534",
    glow: "rgba(22, 163, 74, 0.3)",
  },
  red: {
    stroke: "#b91c1c",
    top: "#fef2f2",
    left: "#f87171",
    right: "#fecaca",
    text: "#991b1b",
    glow: "rgba(220, 38, 38, 0.35)",
  },
  yellow: {
    stroke: "#b45309",
    top: "#fffbeb",
    left: "#fbbf24",
    right: "#fde68a",
    text: "#92400e",
    glow: "rgba(217, 119, 6, 0.3)",
  },
  cyan: {
    stroke: "#0e7490",
    top: "#ecfeff",
    left: "#22d3ee",
    right: "#a5f3fc",
    text: "#155e75",
    glow: "rgba(8, 145, 178, 0.3)",
  },
  pink: {
    stroke: "#a21caf",
    top: "#fdf4ff",
    left: "#e879f9",
    right: "#f5d0fe",
    text: "#86198f",
    glow: "rgba(192, 38, 211, 0.3)",
  },
};

export function isoToWorld(x: number, y: number, z: number): Pt {
  return {
    x: x * CELL_X_DX + y * CELL_Y_DX,
    y: x * CELL_X_DY + y * CELL_Y_DY + z * CELL_Z_DY,
  };
}

export function worldDeltaToIso(dx: number, dy: number): { x: number; y: number } {
  const diff = dx / CELL_X_DX;
  const sum = dy / CELL_X_DY;
  return {
    x: 0.5 * (sum + diff),
    y: 0.5 * (sum - diff),
  };
}

interface HitRegion {
  id: string;
  nodeId: string;
  polygon: Pt[];
  inspect?: InspectInfo;
  accent: string;
  flowId?: string;
  isoAction?: {
    action: string;
    targetId: string;
    payload?: string;
    disabled?: boolean;
    noDrag?: boolean;
  };
}

interface DragState {
  mode: "pan" | "node";
  startClientX: number;
  startClientY: number;
  startPanX: number;
  startPanY: number;
  nodeId?: string;
  nodeInfo?: DraggableNodeInfo;
  worldDx: number;
  worldDy: number;
  moved: boolean;
}

export interface IsoCamera {
  panX: number;
  panY: number;
  zoom: number;
}

export interface IsoScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface IsoViewportHandle {
  fitView: () => void;
  zoomBy: (factor: number) => void;
  focusNode: (nodeId: string) => void;
  getCamera: () => IsoCamera;
  setCamera: (cam: IsoCamera) => void;
  computeFitCamera: () => IsoCamera | null;
  computeNodeCamera: (nodeId: string, zoom: number, fx?: number, fy?: number) => IsoCamera | null;
  getNodeScreenRect: (nodeId: string) => IsoScreenRect | null;
  getPrimitiveScreenPoint: (primitiveId: string) => Pt | null;
  listNodeIds: () => string[];
  setShowcaseConveyor: (state: ShowcaseConveyorState | null) => void;
}

export interface IsoViewportProps {
  scene: RenderScene | null;
  onSnapNode: (nodeId: string, worldDx: number, worldDy: number) => void;
  selectedFlowId?: string | null;
  previewFlowId?: string | null;
  replayNonce?: number;
  conveyorMotion?: ConveyorMotionMode;
  onSelectFlow?: (flowId: string | null) => void;
  onIsoAction?: (event: IsoActionEvent) => void;
  onClickNode?: (nodeId: string) => boolean | void;
  renderInspectActions?: (info: InspectInfo, primId: string) => React.ReactNode;
}

function pointInPoly(px: number, py: number, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const textWidthCache = new Map<string, number>();

function measureTextCached(ctx: CanvasRenderingContext2D, font: string, text: string): number {
  const key = `${font}\0${text}`;
  const hit = textWidthCache.get(key);
  if (hit !== undefined) return hit;
  ctx.font = font;
  const width = ctx.measureText(text).width;
  if (textWidthCache.size > 1500) textWidthCache.clear();
  textWidthCache.set(key, width);
  return width;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export const IsoViewport = React.forwardRef<IsoViewportHandle, IsoViewportProps>(
  function IsoViewport(
    {
      scene,
      onSnapNode,
      selectedFlowId = null,
      previewFlowId = null,
      replayNonce = 0,
      conveyorMotion = "on",
      onSelectFlow,
      onIsoAction,
      onClickNode,
      renderInspectActions,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const viewportSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
    const requestRenderRef = useRef<() => void>(() => {});

    type SceneRenderCache = {
      scene: RenderScene;
      connectors: Extract<RenderPrimitive, { kind: "connector" }>[];
      externalCables: Extract<RenderPrimitive, { kind: "external_cable" }>[];
      beltRuns: Extract<RenderPrimitive, { kind: "belt_run" }>[];
      conveyorParcels: Extract<RenderPrimitive, { kind: "conveyor_parcel" }>[];
      captions: Extract<RenderPrimitive, { kind: "floor_caption" }>[];
      statusTags: Extract<RenderPrimitive, { kind: "status_tag" }>[];
      actionChips: Extract<RenderPrimitive, { kind: "action_chip" }>[];
      badges: Extract<RenderPrimitive, { kind: "badge" }>[];
      energyBeams: Extract<RenderPrimitive, { kind: "energy_beam" }>[];
      byNode: Map<string, RenderPrimitive[]>;
      nodeMap: Map<string, DraggableNodeInfo>;
      sortedNodes: DraggableNodeInfo[];
      hasAnimatedPrimitives: boolean;
    };

    const sceneCacheRef = useRef<SceneRenderCache | null>(null);
    type StaticLayerCache = {
      canvas: HTMLCanvasElement;
      scene: RenderScene;
      targetW: number;
      targetH: number;
      dpr: number;
      panX: number;
      panY: number;
      zoom: number;
      hoveredId: string | null;
      activeFlowId: string | null;
      hitRegions: HitRegion[];
    };

    const staticLayerRef = useRef<StaticLayerCache | null>(null);
    const beamLaunchAtRef = useRef<Map<string, number>>(new Map());
    const conveyorMotionRef = useRef<ConveyorMotionMode>(conveyorMotion);
    conveyorMotionRef.current = conveyorMotion;
    const showcaseConveyorRef = useRef<ShowcaseConveyorState | null>(null);
    const parcelLaunchAtRef = useRef<Map<string, number>>(new Map());
    const parcelConsumedAtRef = useRef<Map<string, number>>(new Map());
    const initialParcelHydratedRef = useRef(false);

    const sceneRef = useRef<RenderScene | null>(scene);
    sceneRef.current = scene;

    const selectedFlowIdRef = useRef<string | null>(selectedFlowId);
    selectedFlowIdRef.current = selectedFlowId;

    const previewFlowIdRef = useRef<string | null>(previewFlowId);
    previewFlowIdRef.current = previewFlowId;

    const hoveredFlowIdRef = useRef<string | null>(null);
    const flowLaunchAtRef = useRef<Map<string, number>>(new Map());
    const lastReplayRef = useRef<number>(replayNonce);

    useEffect(() => {
      if (replayNonce !== lastReplayRef.current) {
        lastReplayRef.current = replayNonce;
        if (selectedFlowId) {
          const nowTs = performance.now();
          flowLaunchAtRef.current.set(selectedFlowId, nowTs);
          const scNow = sceneRef.current;
          if (scNow) {
            for (const prim of scNow.primitives) {
              if (prim.kind === "conveyor_parcel" && prim.flow_id === selectedFlowId) {
                parcelLaunchAtRef.current.set(prim.id, nowTs);
              }
            }
          }
        }
      }
      requestRenderRef.current();
    }, [replayNonce, selectedFlowId, previewFlowId, scene, conveyorMotion]);

    useEffect(() => {
      if (selectedFlowId) setPinned(null);
    }, [selectedFlowId]);

    const cameraRef = useRef<IsoCamera>({ panX: 0, panY: 0, zoom: 1.05 });
    const [zoomPct, setZoomPct] = useState(105);

    const hitRegionsRef = useRef<HitRegion[]>([]);
    const firstSeenRef = useRef<Map<string, number>>(new Map());
    const dragRef = useRef<DragState | null>(null);
    const spaceHeldRef = useRef(false);
    const initialFittedRef = useRef(false);

    const hoveredIdRef = useRef<string | null>(null);
    const [hovered, setHovered] = useState<{
      id: string;
      info: InspectInfo;
      clientX: number;
      clientY: number;
    } | null>(null);
    const [pinned, setPinned] = useState<{ id: string; info: InspectInfo } | null>(null);
    const [cursorStyle, setCursorStyle] = useState<string>("grab");

    const computeFitCamera = useCallback((): IsoCamera | null => {
      const el = containerRef.current;
      const sc = sceneRef.current;
      if (!el || !sc || sc.nodes.length === 0) return null;

      const rect = el.getBoundingClientRect();
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      for (const n of sc.nodes) {
        const b = n.bounds ?? {
          min_x: n.anchor.x,
          min_y: n.anchor.y,
          min_z: 0,
          max_x: n.anchor.x + n.width,
          max_y: n.anchor.y + n.depth,
          max_z: 8,
        };
        const corners = [
          isoToWorld(b.min_x, b.min_y, 0),
          isoToWorld(b.max_x, b.min_y, 0),
          isoToWorld(b.max_x, b.max_y, 0),
          isoToWorld(b.min_x, b.max_y, 0),
          isoToWorld(b.min_x, b.min_y, Math.max(8, b.max_z)),
        ];
        for (const c of corners) {
          minX = Math.min(minX, c.x);
          maxX = Math.max(maxX, c.x);
          minY = Math.min(minY, c.y);
          maxY = Math.max(maxY, c.y);
        }
      }

      const pad = 64;
      const worldW = Math.max(200, maxX - minX);
      const worldH = Math.max(200, maxY - minY);
      const scaleX = (rect.width - pad * 2) / worldW;
      const scaleY = (rect.height - pad * 2 - 48) / worldH;
      const zoom = Math.max(0.38, Math.min(1.65, Math.min(scaleX, scaleY)));
      const cx = (minX + maxX) * 0.5;
      const cy = (minY + maxY) * 0.5;

      return {
        zoom,
        panX: rect.width * 0.5 - cx * zoom,
        panY: rect.height * 0.48 - cy * zoom,
      };
    }, []);

    const setCamera = useCallback((cam: IsoCamera) => {
      cameraRef.current = { panX: cam.panX, panY: cam.panY, zoom: cam.zoom };
      const pct = Math.round(cam.zoom * 100);
      setZoomPct((prev) => (prev === pct ? prev : pct));
      requestRenderRef.current();
    }, []);

    const fitView = useCallback(() => {
      const cam = computeFitCamera();
      if (cam) setCamera(cam);
    }, [computeFitCamera, setCamera]);

    const computeNodeCamera = useCallback(
      (nodeId: string, zoom: number, fx = 0.5, fy = 0.46): IsoCamera | null => {
        const el = containerRef.current;
        const sc = sceneRef.current;
        if (!el || !sc) return null;
        const target = sc.nodes.find((n) => n.node_id === nodeId);
        if (!target) return null;
        const rect = el.getBoundingClientRect();
        const center = isoToWorld(
          target.anchor.x + target.width * 0.5,
          target.anchor.y + target.depth * 0.5,
          1.5
        );
        return {
          zoom,
          panX: rect.width * fx - center.x * zoom,
          panY: rect.height * fy - center.y * zoom,
        };
      },
      []
    );

    const getNodeScreenRect = useCallback((nodeId: string): IsoScreenRect | null => {
      const sc = sceneRef.current;
      if (!sc) return null;
      const n = sc.nodes.find((node) => node.node_id === nodeId);
      if (!n) return null;
      const cam = cameraRef.current;
      const corners = [
        isoToWorld(n.anchor.x, n.anchor.y, 0),
        isoToWorld(n.anchor.x + n.width, n.anchor.y, 0),
        isoToWorld(n.anchor.x + n.width, n.anchor.y + n.depth, 0),
        isoToWorld(n.anchor.x, n.anchor.y + n.depth, 0),
        isoToWorld(n.anchor.x + n.width * 0.5, n.anchor.y + n.depth * 0.5, 4),
      ];
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const c of corners) {
        const sx = c.x * cam.zoom + cam.panX;
        const sy = c.y * cam.zoom + cam.panY;
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      }
      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    }, []);

    const getPrimitiveScreenPoint = useCallback((primitiveId: string): Pt | null => {
      const sc = sceneRef.current;
      if (!sc) return null;
      const prim = sc.primitives.find((p) => p.id === primitiveId);
      if (!prim) return null;
      const cam = cameraRef.current;
      let world: Pt;
      if (prim.kind === "box") {
        world = isoToWorld(prim.x + prim.w * 0.5, prim.y + prim.d * 0.5, prim.z + prim.h);
      } else if (prim.kind === "port_dock" || prim.kind === "splitter_hub") {
        world = isoToWorld(prim.x + prim.w * 0.5, prim.y + prim.d * 0.5, prim.z + 0.6);
      } else if (
        prim.kind === "floor_caption" ||
        prim.kind === "status_tag" ||
        prim.kind === "timer_dial" ||
        prim.kind === "action_chip" ||
        prim.kind === "badge"
      ) {
        world = isoToWorld(prim.at.x, prim.at.y, prim.at.z);
      } else if (prim.kind === "polyline" && prim.points.length > 0) {
        const last = prim.points[prim.points.length - 1];
        world = isoToWorld(last.x, last.y, last.z);
      } else {
        return null;
      }
      return { x: world.x * cam.zoom + cam.panX, y: world.y * cam.zoom + cam.panY };
    }, []);

    const zoomBy = useCallback((factor: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.width * 0.5;
      const cy = rect.height * 0.5;
      const cam = cameraRef.current;
      const nextZoom = Math.max(0.32, Math.min(2.4, cam.zoom * factor));
      const worldX = (cx - cam.panX) / cam.zoom;
      const worldY = (cy - cam.panY) / cam.zoom;
      cameraRef.current = {
        zoom: nextZoom,
        panX: cx - worldX * nextZoom,
        panY: cy - worldY * nextZoom,
      };
      setZoomPct(Math.round(nextZoom * 100));
      requestRenderRef.current();
    }, []);

    const focusNode = useCallback((nodeId: string) => {
      const cam = computeNodeCamera(nodeId, Math.max(cameraRef.current.zoom, 0.92));
      if (cam) setCamera(cam);
    }, [computeNodeCamera, setCamera]);

    useImperativeHandle(
      ref,
      () => ({
        fitView,
        zoomBy,
        focusNode,
        getCamera: () => ({ ...cameraRef.current }),
        setCamera,
        computeFitCamera,
        computeNodeCamera,
        getNodeScreenRect,
        getPrimitiveScreenPoint,
        listNodeIds: () => sceneRef.current?.nodes.map((n) => n.node_id) ?? [],
        setShowcaseConveyor: (state: ShowcaseConveyorState | null) => {
          showcaseConveyorRef.current = state;
          requestRenderRef.current();
        },
      }),
      [
        fitView,
        zoomBy,
        focusNode,
        setCamera,
        computeFitCamera,
        computeNodeCamera,
        getNodeScreenRect,
        getPrimitiveScreenPoint,
      ]
    );

    useEffect(() => {
      if (scene && scene.nodes.length > 0 && !initialFittedRef.current) {
        initialFittedRef.current = true;
        window.requestAnimationFrame(() => fitView());
      }
    }, [scene, fitView]);

    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.code === "Space" && document.activeElement?.tagName !== "INPUT") {
          spaceHeldRef.current = true;
        }
        if (e.code === "Escape") setPinned(null);
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === "Space") spaceHeldRef.current = false;
      };
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      return () => {
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
      };
    }, []);

    useEffect(() => {
      let rafId = 0;
      let running = false;

      const scheduleRender = () => {
        if (running) return;
        running = true;
        rafId = window.requestAnimationFrame(render);
      };
      requestRenderRef.current = scheduleRender;

      const el = containerRef.current;
      let resizeObserver: ResizeObserver | null = null;
      if (el) {
        const rect = el.getBoundingClientRect();
        viewportSizeRef.current = { width: rect.width, height: rect.height };
        resizeObserver = new ResizeObserver((entries) => {
          for (const entry of entries) {
            viewportSizeRef.current = {
              width: entry.contentRect.width,
              height: entry.contentRect.height,
            };
          }
          scheduleRender();
        });
        resizeObserver.observe(el);
      }

      const render = (now: number) => {
        running = false;
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;

        let W = viewportSizeRef.current.width;
        let H = viewportSizeRef.current.height;
        if (W <= 0 || H <= 0) {
          const rect = container.getBoundingClientRect();
          W = rect.width;
          H = rect.height;
          viewportSizeRef.current = { width: W, height: H };
        }
        if (W <= 0 || H <= 0) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.round(W * dpr);
        const targetH = Math.round(H * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = "#fafaf9";
        ctx.fillRect(0, 0, W, H);

        const sc = sceneRef.current;
        if (!sc) return;

        const cam = cameraRef.current;
        const toScreen = (ix: number, iy: number, iz: number): Pt => {
          const w = isoToWorld(ix, iy, iz);
          return { x: w.x * cam.zoom + cam.panX, y: w.y * cam.zoom + cam.panY };
        };

        let cache = sceneCacheRef.current;
        if (!cache || cache.scene !== sc) {
          const connectors: Extract<RenderPrimitive, { kind: "connector" }>[] = [];
          const externalCables: Extract<RenderPrimitive, { kind: "external_cable" }>[] = [];
          const beltRuns: Extract<RenderPrimitive, { kind: "belt_run" }>[] = [];
          const conveyorParcels: Extract<RenderPrimitive, { kind: "conveyor_parcel" }>[] = [];
          const captions: Extract<RenderPrimitive, { kind: "floor_caption" }>[] = [];
          const statusTags: Extract<RenderPrimitive, { kind: "status_tag" }>[] = [];
          const actionChips: Extract<RenderPrimitive, { kind: "action_chip" }>[] = [];
          const badges: Extract<RenderPrimitive, { kind: "badge" }>[] = [];
          const energyBeams: Extract<RenderPrimitive, { kind: "energy_beam" }>[] = [];
          const byNode = new Map<string, RenderPrimitive[]>();
          let hasAnimatedPrimitives = false;

          for (const prim of sc.primitives) {
            if (prim.kind === "connector") {
              if (prim.animated) hasAnimatedPrimitives = true;
              connectors.push(prim);
            } else if (prim.kind === "external_cable") {
              if (prim.flow !== "idle") hasAnimatedPrimitives = true;
              externalCables.push(prim);
            } else if (prim.kind === "belt_run") {
              if (prim.active_flow) hasAnimatedPrimitives = true;
              beltRuns.push(prim);
            } else if (prim.kind === "conveyor_parcel") {
              conveyorParcels.push(prim);
            } else if (prim.kind === "floor_caption") {
              captions.push(prim);
            } else if (prim.kind === "status_tag") {
              if (prim.tone === "active") hasAnimatedPrimitives = true;
              statusTags.push(prim);
            } else if (prim.kind === "action_chip") {
              actionChips.push(prim);
            } else if (prim.kind === "badge") {
              if (prim.pulse) hasAnimatedPrimitives = true;
              badges.push(prim);
            } else if (prim.kind === "energy_beam") {
              energyBeams.push(prim);
            } else {
              if (
                (prim.kind === "box" && prim.anim === "pulse_active") ||
                (prim.kind === "belt" && prim.active_flow) ||
                (prim.kind === "timer_dial" && prim.active)
              ) {
                hasAnimatedPrimitives = true;
              }
              const list = byNode.get(prim.node_id) ?? [];
              list.push(prim);
              byNode.set(prim.node_id, list);
            }
          }
          const nodeMap = new Map<string, DraggableNodeInfo>();
          for (const n of sc.nodes) nodeMap.set(n.node_id, n);
          const sortedNodes = [...sc.nodes].sort(
            (a, b) => a.anchor.x + a.anchor.y - (b.anchor.x + b.anchor.y)
          );
          cache = {
            scene: sc,
            connectors,
            externalCables,
            beltRuns,
            conveyorParcels,
            captions,
            statusTags,
            actionChips,
            badges,
            energyBeams,
            byNode,
            nodeMap,
            sortedNodes,
            hasAnimatedPrimitives,
          };
          sceneCacheRef.current = cache;
        }

        const flows: FlowArc[] = sc.flows ?? [];
        const visibleFlows = flows.slice(-14);
        const primToFlow = new Map<string, string>();
        let anyFlowTraveling = false;
        for (const f of visibleFlows) {
          if (!flowLaunchAtRef.current.has(f.id)) flowLaunchAtRef.current.set(f.id, now);
          if (now - (flowLaunchAtRef.current.get(f.id) ?? now) < 1500) anyFlowTraveling = true;
          for (const pid of f.linked_prim_ids ?? []) primToFlow.set(pid, f.id);
        }
        const activeFlowId =
          previewFlowIdRef.current ??
          hoveredFlowIdRef.current ??
          selectedFlowIdRef.current ??
          sc.active_flow_id ??
          null;
        const activeFlow = activeFlowId
          ? visibleFlows.find((f) => f.id === activeFlowId) ?? null
          : null;

        const {
          connectors,
          externalCables,
          beltRuns,
          conveyorParcels,
          captions,
          statusTags,
          actionChips,
          badges,
          energyBeams,
          byNode,
          nodeMap,
        } = cache;

        const showcaseState = showcaseConveyorRef.current;
        const motionMode = conveyorMotionRef.current;
        const phaseClockMs = showcaseState ? showcaseState.t * 1000 : now;

        const currentParcelIds = new Set<string>();
        for (const p of conveyorParcels) currentParcelIds.add(p.id);
        if (conveyorParcels.length === 0) {
          parcelLaunchAtRef.current.clear();
          parcelConsumedAtRef.current.clear();
          initialParcelHydratedRef.current = false;
        } else {
          for (const id of Array.from(parcelLaunchAtRef.current.keys())) {
            if (!currentParcelIds.has(id)) parcelLaunchAtRef.current.delete(id);
          }
          for (const id of Array.from(parcelConsumedAtRef.current.keys())) {
            if (!currentParcelIds.has(id)) parcelConsumedAtRef.current.delete(id);
          }
        }

        const isBulkHistoricalSnapshot =
          !showcaseState &&
          !initialParcelHydratedRef.current &&
          conveyorParcels.length > 6 &&
          conveyorParcels.every((p) => Boolean(p.consumed));
        if (conveyorParcels.length > 0) initialParcelHydratedRef.current = true;

        const evaluatedParcels: EvaluatedParcel[] = [];
        const activeStreamKeys = new Set<string>();
        const activeSourceDocks = new Set<string>();
        const arrivingDockNodes = new Set<string>();
        let anyParcelMoving = false;
        let activeSplitterExitId: string | null = null;
        let bestSplitterDist = Infinity;

        for (const parcel of conveyorParcels) {
          const hadLaunch = parcelLaunchAtRef.current.has(parcel.id);
          let launchMs = parcelLaunchAtRef.current.get(parcel.id);
          if (launchMs === undefined) {
            if (isBulkHistoricalSnapshot || motionMode === "off" || (parcel.hold_at_dock && parcel.consumed)) {
              launchMs = -1e9;
            } else {
              const staggerMs = parcel.hold_at_dock
                ? 0
                : parcel.batch_slot * (motionMode === "fast" ? 55 : 210);
              launchMs = now + staggerMs;
            }
            parcelLaunchAtRef.current.set(parcel.id, launchMs);
          }

          let liveConsumedMs: number | undefined;
          if (parcel.hold_at_dock) {
            if (!parcel.consumed) {
              parcelConsumedAtRef.current.delete(parcel.id);
            } else {
              liveConsumedMs = parcelConsumedAtRef.current.get(parcel.id);
              if (liveConsumedMs === undefined) {
                liveConsumedMs = hadLaunch && motionMode !== "off" ? now : -1e9;
                parcelConsumedAtRef.current.set(parcel.id, liveConsumedMs);
              }
            }
          }

          const ev = evaluateParcelMotion(parcel, {
            mode: motionMode,
            nowMs: now,
            liveLaunchMs: launchMs,
            liveConsumedMs,
            showcase: showcaseState,
          });
          evaluatedParcels.push(ev);

          if (ev.phase !== "entered") {
            anyParcelMoving = true;
            activeStreamKeys.add(parcel.stream_key);
            if (parcel.source_dock_id) activeSourceDocks.add(parcel.source_dock_id);
          }
          if (ev.atSplitter && parcel.exit_id && ev.splitterDist < bestSplitterDist) {
            bestSplitterDist = ev.splitterDist;
            activeSplitterExitId = parcel.exit_id;
          }
          if (ev.atDock) arrivingDockNodes.add(parcel.target_node_id);
        }

        const visibleParcels = evaluatedParcels
          .filter((ev) => ev.phase !== "entered" && ev.opacity > 0.02)
          .sort((a, b) => a.pos.x + a.pos.y - (b.pos.x + b.pos.y));

        const activeDrag = dragRef.current?.mode === "node" ? dragRef.current : null;
        const dragIsoDelta = activeDrag
          ? worldDeltaToIso(activeDrag.worldDx, activeDrag.worldDy)
          : { x: 0, y: 0 };

        const seenMap = firstSeenRef.current;
        const currentIds = new Set<string>();
        let anySpringActive = false;
        for (const node of cache.sortedNodes) {
          const prims = byNode.get(node.node_id);
          if (!prims) continue;
          for (const prim of prims) {
            currentIds.add(prim.id);
            let firstSeen = seenMap.get(prim.id);
            if (firstSeen === undefined) {
              firstSeen = now;
              seenMap.set(prim.id, now);
            }
            const age = now - firstSeen;
            if (
              (prim.kind === "box" &&
                (prim.anim === "drop_in" || prim.anim === "arc_drop") &&
                age < 550) ||
              (prim.kind === "cutoff_plane" && age < 620)
            ) {
              anySpringActive = true;
            }
          }
        }
        for (const id of seenMap.keys()) {
          if (!currentIds.has(id)) seenMap.delete(id);
        }

        const isDynamicNodePrim = (prim: RenderPrimitive): boolean =>
          (prim.kind === "box" && prim.anim === "pulse_active") ||
          (prim.kind === "belt" && prim.active_flow) ||
          (prim.kind === "timer_dial" && prim.active);

        const paintBatchedGrid = (gctx: CanvasRenderingContext2D) => {
          if (!sc.show_grid) return;
          const minX = -24;
          const maxX = 112;
          const minY = -28;
          const maxY = 76;
          const step = Math.max(1, Math.round(sc.snap_step * 2));

          gctx.save();
          gctx.beginPath();
          for (let gx = minX; gx <= maxX; gx += step) {
            if (gx % (step * 4) === 0) continue;
            const a = toScreen(gx, minY, 0);
            const b = toScreen(gx, maxY, 0);
            gctx.moveTo(a.x, a.y);
            gctx.lineTo(b.x, b.y);
          }
          for (let gy = minY; gy <= maxY; gy += step) {
            if (gy % (step * 4) === 0) continue;
            const a = toScreen(minX, gy, 0);
            const b = toScreen(maxX, gy, 0);
            gctx.moveTo(a.x, a.y);
            gctx.lineTo(b.x, b.y);
          }
          gctx.strokeStyle = "#eef1f5";
          gctx.lineWidth = 0.75;
          gctx.stroke();

          gctx.beginPath();
          for (let gx = minX; gx <= maxX; gx += step) {
            if (gx % (step * 4) !== 0) continue;
            const a = toScreen(gx, minY, 0);
            const b = toScreen(gx, maxY, 0);
            gctx.moveTo(a.x, a.y);
            gctx.lineTo(b.x, b.y);
          }
          for (let gy = minY; gy <= maxY; gy += step) {
            if (gy % (step * 4) !== 0) continue;
            const a = toScreen(minX, gy, 0);
            const b = toScreen(maxX, gy, 0);
            gctx.moveTo(a.x, a.y);
            gctx.lineTo(b.x, b.y);
          }
          gctx.strokeStyle = "#dde3ea";
          gctx.lineWidth = 1.1;
          gctx.stroke();
          gctx.restore();
        };

        const renderNodePrimitive = (
          pctx: CanvasRenderingContext2D,
          prim: RenderPrimitive,
          ox: number,
          oy: number,
          isDragged: boolean,
          outHits: HitRegion[]
        ) => {
          const age = now - (seenMap.get(prim.id) ?? now);
          const isHovered = hoveredIdRef.current === prim.id;

          if (prim.kind === "box") {
            let animZ = 0;
            if (prim.anim === "drop_in" || prim.anim === "arc_drop") {
              const t = Math.min(1, age / 340);
              animZ = (1 - easeOutBack(t)) * (prim.anim === "arc_drop" ? 3.2 : 2.2);
            } else if (prim.anim === "pulse_active") {
              animZ = Math.sin(now * 0.004) * 0.16;
            }
            const bx = prim.x + ox;
            const by = prim.y + oy;
            const bz = prim.z + animZ + (isDragged ? 0.5 : 0);

            const linkedFlow = primToFlow.get(prim.id);
            const isLinkedSelected = linkedFlow !== undefined && linkedFlow === activeFlowId;
            const poly = drawIsoBox(
              pctx,
              toScreen,
              bx,
              by,
              bz,
              prim.w,
              prim.d,
              prim.h,
              ISO_PALETTES[prim.palette],
              prim.opacity,
              prim.dashed,
              prim.struck,
              prim.face_label,
              isHovered || isLinkedSelected,
              cam.zoom
            );
            if (prim.anim === "pulse_active") {
              const topCenter = toScreen(bx + prim.w * 0.5, by + prim.d * 0.5, bz + prim.h);
              const ringP = (now * 0.0014) % 1;
              pctx.save();
              pctx.beginPath();
              pctx.ellipse(
                topCenter.x,
                topCenter.y,
                (12 + ringP * 20) * cam.zoom,
                (7 + ringP * 12) * cam.zoom,
                0,
                0,
                Math.PI * 2
              );
              pctx.strokeStyle = ISO_PALETTES[prim.palette].stroke;
              pctx.globalAlpha = (1 - ringP) * 0.72;
              pctx.lineWidth = 2.2;
              pctx.stroke();
              pctx.restore();
            }
            outHits.push({
              id: prim.id,
              nodeId: prim.node_id,
              polygon: poly,
              inspect: prim.inspect,
              accent: ISO_PALETTES[prim.palette].stroke,
              flowId: linkedFlow,
            });
          } else if (prim.kind === "belt") {
            const bx = prim.x + ox;
            const by = prim.y + oy;
            const bz = prim.z + (isDragged ? 0.5 : 0);
            const poly = drawIsoBelt(
              pctx,
              toScreen,
              bx,
              by,
              bz,
              prim.length,
              prim.width,
              ISO_PALETTES[prim.palette],
              prim.active_flow,
              now,
              isHovered
            );
            outHits.push({
              id: prim.id,
              nodeId: prim.node_id,
              polygon: poly,
              inspect: prim.inspect,
              accent: ISO_PALETTES[prim.palette].stroke,
            });
          } else if (prim.kind === "port_dock") {
            const arriving =
              (prim.role === "input" && arrivingDockNodes.has(prim.node_id)) ||
              activeSourceDocks.has(prim.id);
            const poly = drawPortDock(
              pctx,
              toScreen,
              prim,
              ISO_PALETTES[prim.palette],
              ox,
              oy,
              isDragged ? 0.5 : 0,
              phaseClockMs,
              cam.zoom,
              isHovered,
              arriving
            );
            outHits.push({
              id: prim.id,
              nodeId: prim.node_id,
              polygon: poly,
              inspect: prim.inspect,
              accent: ISO_PALETTES[prim.palette].stroke,
            });
          } else if (prim.kind === "splitter_hub") {
            const resolvedExit = activeSplitterExitId ?? prim.active_exit_id ?? null;
            const poly = drawSplitterHub(
              pctx,
              toScreen,
              prim,
              ISO_PALETTES,
              resolvedExit,
              ox,
              oy,
              isDragged ? 0.5 : 0,
              cam.zoom,
              isHovered
            );
            outHits.push({
              id: prim.id,
              nodeId: prim.node_id,
              polygon: poly,
              inspect: prim.inspect,
              accent: "#334155",
            });
          } else if (prim.kind === "cutoff_plane") {
            const t = Math.min(1, age / 380);
            const scale = 0.72 + 0.28 * easeOutBack(t);
            const cx = prim.x + ox + prim.w * 0.5;
            const cy = prim.y + oy + prim.d * 0.5;
            const hw = prim.w * 0.5 * scale;
            const hd = prim.d * 0.5 * scale;
            const pz = prim.z + (isDragged ? 0.5 : 0);
            const accent = prim.color ?? "#dc2626";

            const p0 = toScreen(cx - hw, cy - hd, pz);
            const p1 = toScreen(cx + hw, cy - hd, pz);
            const p2 = toScreen(cx + hw, cy + hd, pz);
            const p3 = toScreen(cx - hw, cy + hd, pz);

            pctx.save();
            pctx.beginPath();
            pctx.moveTo(p0.x, p0.y);
            pctx.lineTo(p1.x, p1.y);
            pctx.lineTo(p2.x, p2.y);
            pctx.lineTo(p3.x, p3.y);
            pctx.closePath();
            const pulse = age < 600 ? 0.22 * (1 - age / 600) : 0;
            pctx.fillStyle = hexToRgba(accent, 0.18 + pulse + (isHovered ? 0.14 : 0));
            pctx.fill();
            pctx.setLineDash([5, 3]);
            pctx.strokeStyle = accent;
            pctx.lineWidth = isHovered ? 2.4 : 1.7;
            pctx.stroke();

            pctx.setLineDash([]);
            const badgeFont = Math.max(9, Math.min(12, 10 * cam.zoom));
            const fontStr = `700 ${badgeFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
            const bw = measureTextCached(pctx, fontStr, prim.badge) + 10;
            const bh = badgeFont + 7;
            pctx.fillStyle = accent;
            roundRect(pctx, p1.x + 4, p1.y - bh * 0.5, bw, bh, 5);
            pctx.fill();
            pctx.font = fontStr;
            pctx.fillStyle = "#ffffff";
            pctx.fillText(prim.badge, p1.x + 9, p1.y + badgeFont * 0.34);
            pctx.restore();

            outHits.push({
              id: prim.id,
              nodeId: prim.node_id,
              polygon: [p0, p1, p2, p3],
              inspect: prim.inspect,
              accent,
            });
          } else if (prim.kind === "timer_dial") {
            const c = toScreen(prim.at.x + ox, prim.at.y + oy, prim.at.z + (isDragged ? 0.5 : 0));
            const r = Math.max(18, Math.min(30, 22 * cam.zoom));
            drawTimerDial(pctx, c, r, prim, isHovered);

            const poly: Pt[] = [];
            for (let k = 0; k < 8; k++) {
              const ang = (k / 8) * Math.PI * 2;
              poly.push({ x: c.x + Math.cos(ang) * (r + 4), y: c.y + Math.sin(ang) * (r + 4) });
            }
            outHits.push({
              id: prim.id,
              nodeId: prim.node_id,
              polygon: poly,
              inspect: prim.inspect,
              accent: prim.accent ?? (prim.active ? "#ea580c" : "#15803d"),
            });
          } else if (prim.kind === "polyline" && prim.points.length >= 2) {
            const dz = isDragged ? 0.5 : 0;
            const screenPts = prim.points.map((pt) => toScreen(pt.x + ox, pt.y + oy, pt.z + dz));
            const zoomScale = Math.max(0.75, Math.min(1.45, cam.zoom));
            const strokeW = Math.max(1.0, prim.width * zoomScale) * (isHovered ? 1.3 : 1.0);

            pctx.save();
            pctx.lineJoin = "round";
            pctx.lineCap = "round";

            // Subtle dark contrast underlay for non-dashed polylines so they read crisply over dense geometry
            if (!prim.dashed && prim.width >= 1.5) {
              pctx.beginPath();
              pctx.moveTo(screenPts[0].x, screenPts[0].y);
              for (let i = 1; i < screenPts.length; i++) {
                pctx.lineTo(screenPts[i].x, screenPts[i].y);
              }
              pctx.strokeStyle = "rgba(15, 23, 42, 0.52)";
              pctx.lineWidth = strokeW + 2.6;
              pctx.globalAlpha = Math.min(1, prim.opacity);
              pctx.stroke();
            }

            pctx.beginPath();
            pctx.moveTo(screenPts[0].x, screenPts[0].y);
            for (let i = 1; i < screenPts.length; i++) {
              pctx.lineTo(screenPts[i].x, screenPts[i].y);
            }
            if (prim.dashed) pctx.setLineDash([5, 4]);
            pctx.strokeStyle = prim.color;
            pctx.lineWidth = strokeW;
            pctx.globalAlpha = Math.min(1, prim.opacity);
            pctx.stroke();
            pctx.setLineDash([]);

            const lastPt = screenPts[screenPts.length - 1];
            if (!prim.dashed && prim.width >= 1.5) {
              pctx.beginPath();
              pctx.arc(lastPt.x, lastPt.y, Math.max(3, 3.8 * zoomScale), 0, Math.PI * 2);
              pctx.fillStyle = prim.color;
              pctx.fill();
              pctx.lineWidth = 1.4;
              pctx.strokeStyle = "#0f172a";
              pctx.stroke();
            }

            if (prim.label) {
              const fs = Math.max(9, Math.min(11.5, 10 * cam.zoom));
              const fontStr = `700 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
              const bw = measureTextCached(pctx, fontStr, prim.label) + 12;
              const bh = fs + 7;
              const px = lastPt.x + 7;
              const py = lastPt.y - bh * 0.5;
              pctx.globalAlpha = 0.96;
              pctx.fillStyle = "#0f172a";
              roundRect(pctx, px, py, bw, bh, 5);
              pctx.fill();
              pctx.strokeStyle = prim.color;
              pctx.lineWidth = isHovered ? 2.0 : 1.3;
              roundRect(pctx, px, py, bw, bh, 5);
              pctx.stroke();
              pctx.font = fontStr;
              pctx.fillStyle = prim.color;
              pctx.fillText(prim.label, px + 6, py + fs * 0.95);

              if (prim.inspect) {
                outHits.push({
                  id: prim.id,
                  nodeId: prim.node_id,
                  polygon: [
                    { x: px, y: py },
                    { x: px + bw, y: py },
                    { x: px + bw, y: py + bh },
                    { x: px, y: py + bh },
                  ],
                  inspect: prim.inspect,
                  accent: prim.color,
                });
              }
            }
            pctx.restore();
          }
        };

        const renderFloorCaptions = (cctx: CanvasRenderingContext2D) => {
          for (const cap of captions) {
            const owner = nodeMap.get(cap.node_id);
            const isDragged = activeDrag?.nodeId === cap.node_id;
            const ox = isDragged ? dragIsoDelta.x : 0;
            const oy = isDragged ? dragIsoDelta.y : 0;
            const pt = owner
              ? toScreen(
                  owner.anchor.x + owner.width * 0.5 + ox,
                  owner.anchor.y + owner.depth + 0.9 + oy,
                  isDragged ? 0.5 : 0
                )
              : toScreen(cap.at.x + ox, cap.at.y + oy, cap.at.z);
            const fs = Math.max(9.5, Math.min(12, 10.5 * cam.zoom));
            const titleFont = `800 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
            const metricFont = `600 ${fs * 0.92}px ui-monospace, SFMono-Regular, Menlo, monospace`;
            const titleW = measureTextCached(cctx, titleFont, cap.title);
            const metricStr = cap.metric ? ` · ${cap.metric}` : "";
            const metricW = metricStr ? measureTextCached(cctx, metricFont, metricStr) : 0;
            const padX = 8;
            const pillW = titleW + metricW + padX * 2;
            const pillH = fs + 8;
            const left = pt.x - pillW * 0.5;
            const top = pt.y - pillH * 0.5;

            cctx.save();
            cctx.fillStyle = "rgba(255, 255, 255, 0.92)";
            cctx.strokeStyle = "#cbd5e1";
            cctx.lineWidth = 1;
            roundRect(cctx, left, top, pillW, pillH, 99);
            cctx.fill();
            cctx.stroke();

            cctx.textBaseline = "middle";
            cctx.font = titleFont;
            cctx.fillStyle = cap.color;
            cctx.fillText(cap.title, left + padX, pt.y + 0.5);
            if (metricStr) {
              cctx.font = metricFont;
              cctx.fillStyle = "#475569";
              cctx.fillText(metricStr, left + padX + titleW, pt.y + 0.5);
            }
            cctx.restore();
          }
        };

        const renderOneFlow = (
          rctx: CanvasRenderingContext2D,
          flow: FlowArc,
          isActive: boolean,
          outHits: HitRegion[]
        ) => {
          const fromDx = activeDrag?.nodeId === flow.from_node_id ? dragIsoDelta.x : 0;
          const fromDy = activeDrag?.nodeId === flow.from_node_id ? dragIsoDelta.y : 0;
          const toDx = activeDrag?.nodeId === flow.to_node_id ? dragIsoDelta.x : 0;
          const toDy = activeDrag?.nodeId === flow.to_node_id ? dragIsoDelta.y : 0;

          const p0 = toScreen(flow.from.x + fromDx, flow.from.y + fromDy, flow.from.z);
          const p2 = toScreen(flow.to.x + toDx, flow.to.y + toDy, flow.to.z);
          const archHeight = isActive ? 7.8 : 5.6;
          const midX = (flow.from.x + fromDx + flow.to.x + toDx) * 0.5;
          const midY = (flow.from.y + fromDy + flow.to.y + toDy) * 0.5;
          const midZ = Math.max(flow.from.z, flow.to.z) + archHeight;
          const p1 = toScreen(midX, midY, midZ);

          const launchAt = flowLaunchAtRef.current.get(flow.id) ?? now;
          const pillPoly = drawFlowArc(
            rctx,
            p0,
            p1,
            p2,
            flow,
            isActive,
            activeFlowId !== null,
            now,
            now - launchAt,
            cam.zoom
          );

          if (pillPoly) {
            outHits.push({
              id: flow.id,
              nodeId: "",
              polygon: pillPoly,
              accent: flow.color,
              flowId: flow.id,
              inspect: {
                title: flow.title,
                badge: flow.badge,
                accent: flow.color,
                subtitle: flow.subtitle,
                body: flow.detail,
                fields: [["Target", flow.target_label]],
              },
            });
          }
        };

        const renderOneExternalCable = (
          ectx: CanvasRenderingContext2D,
          cable: Extract<RenderPrimitive, { kind: "external_cable" }>,
          outHits: HitRegion[]
        ) => {
          const isDragged = activeDrag?.nodeId === cable.node_id;
          const ox = isDragged ? dragIsoDelta.x : 0;
          const oy = isDragged ? dragIsoDelta.y : 0;
          const zLift = isDragged ? 0.5 : 0;
          const p0 = toScreen(cable.from.x + ox, cable.from.y + oy, cable.from.z + zLift);
          const p1 = toScreen(cable.elbow_outer.x + ox, cable.elbow_outer.y + oy, cable.elbow_outer.z + zLift);
          const p2 = toScreen(cable.elbow_inner.x + ox, cable.elbow_inner.y + oy, cable.elbow_inner.z + zLift);
          const p3 = toScreen(cable.to.x + ox, cable.to.y + oy, cable.to.z + zLift);
          const isHovered = hoveredIdRef.current === cable.id;
          const pillPoly = drawExternalCable(ectx, [p0, p1, p2, p3], cable, now, cam.zoom, isHovered);
          outHits.push({
            id: cable.id,
            nodeId: cable.node_id,
            polygon: pillPoly,
            inspect: cable.inspect,
            accent: cable.color,
          });
        };

        const renderOneStatusTag = (
          mctx: CanvasRenderingContext2D,
          tag: Extract<RenderPrimitive, { kind: "status_tag" }>,
          outHits: HitRegion[]
        ) => {
          const isDragged = activeDrag?.nodeId === tag.node_id;
          const ox = isDragged ? dragIsoDelta.x : 0;
          const oy = isDragged ? dragIsoDelta.y : 0;
          const anchorPt = toScreen(tag.at.x + ox, tag.at.y + oy, tag.at.z + (isDragged ? 0.5 : 0));
          const isHovered = hoveredIdRef.current === tag.id;
          const pillPoly = drawStatusTag(mctx, anchorPt, tag, now, cam.zoom, isHovered);
          outHits.push({
            id: tag.id,
            nodeId: tag.node_id,
            polygon: pillPoly,
            inspect: tag.inspect,
            accent:
              tag.tone === "error"
                ? "#dc2626"
                : tag.tone === "warn"
                  ? "#d97706"
                  : tag.tone === "active" || tag.tone === "ok"
                    ? "#15803d"
                    : "#64748b",
          });
        };

        const renderActionChips = (actx: CanvasRenderingContext2D, outHits: HitRegion[]) => {
          for (const chip of actionChips) {
            const isDragged = activeDrag?.nodeId === chip.node_id;
            const ox = isDragged ? dragIsoDelta.x : 0;
            const oy = isDragged ? dragIsoDelta.y : 0;
            const pt = toScreen(chip.at.x + ox, chip.at.y + oy, chip.at.z + (isDragged ? 0.5 : 0));
            const isHovered = hoveredIdRef.current === chip.id;
            const poly = drawActionChip(actx, pt, chip, isHovered, cam.zoom);
            outHits.push({
              id: chip.id,
              nodeId: chip.node_id,
              polygon: poly,
              accent: chip.accent,
              isoAction: {
                action: chip.action,
                targetId: chip.target_id,
                payload: chip.payload,
                disabled: chip.disabled,
                noDrag: true,
              },
            });
          }
        };

        const renderBeltRuns = (bctx: CanvasRenderingContext2D, outHits: HitRegion[]) => {
          for (const belt of beltRuns) {
            const isHovered = hoveredIdRef.current === belt.id;
            const activeFlowBelt =
              motionMode !== "off" && (belt.active_flow || activeStreamKeys.has(belt.route_key));
            const poly = drawIsoBeltRun(
              bctx,
              toScreen,
              belt,
              ISO_PALETTES[belt.palette],
              activeFlowBelt,
              phaseClockMs,
              cam.zoom,
              isHovered
            );
            if (poly.length > 0) {
              outHits.push({
                id: belt.id,
                nodeId: belt.node_id,
                polygon: poly,
                inspect: belt.inspect,
                accent: ISO_PALETTES[belt.palette].stroke,
              });
            }
          }
        };

        const renderConveyorParcels = (pctx: CanvasRenderingContext2D, outHits: HitRegion[]) => {
          for (const ev of visibleParcels) {
            const p = ev.parcel;
            const isHovered = hoveredIdRef.current === p.id;
            const isSelected = p.flow_id === activeFlowId;
            const poly = drawConveyorParcel(
              pctx,
              toScreen,
              p,
              ISO_PALETTES[p.palette],
              ev.pos,
              ev.scale,
              ev.opacity,
              cam.zoom,
              isHovered,
              isSelected
            );
            if (poly.length > 0) {
              outHits.push({
                id: p.id,
                nodeId: "",
                polygon: poly,
                inspect: p.inspect,
                accent: ISO_PALETTES[p.palette].stroke,
                flowId: p.flow_id || undefined,
              });
            }
          }
        };

        const renderBeams = (bctx: CanvasRenderingContext2D, outHits: HitRegion[]): boolean => {
          let anyFreshBeam = false;
          for (const beam of energyBeams) {
            let launch = beamLaunchAtRef.current.get(beam.id);
            if (launch === undefined) {
              launch = now;
              beamLaunchAtRef.current.set(beam.id, launch);
            }
            const age = now - launch;
            if (age < 2400) anyFreshBeam = true;
            const fromDx = activeDrag?.nodeId === beam.from_node_id ? dragIsoDelta.x : 0;
            const fromDy = activeDrag?.nodeId === beam.from_node_id ? dragIsoDelta.y : 0;
            const toDx = activeDrag?.nodeId === beam.to_node_id ? dragIsoDelta.x : 0;
            const toDy = activeDrag?.nodeId === beam.to_node_id ? dragIsoDelta.y : 0;
            const p0 = toScreen(beam.from.x + fromDx, beam.from.y + fromDy, beam.from.z);
            const p2 = toScreen(beam.to.x + toDx, beam.to.y + toDy, beam.to.z);
            const p1 = toScreen(
              (beam.from.x + fromDx + beam.to.x + toDx) * 0.5,
              (beam.from.y + fromDy + beam.to.y + toDy) * 0.5,
              Math.max(beam.from.z, beam.to.z) + 5.2
            );
            drawEnergyBeam(bctx, p0, p1, p2, beam, now, age, cam.zoom);
            if (beam.inspect) {
              const mid = evalQuadBezier(p0, p1, p2, 0.54);
              outHits.push({
                id: beam.id,
                nodeId: beam.from_node_id,
                polygon: [
                  { x: mid.x - 28, y: mid.y - 22 },
                  { x: mid.x + 28, y: mid.y - 22 },
                  { x: mid.x + 28, y: mid.y + 8 },
                  { x: mid.x - 28, y: mid.y + 8 },
                ],
                inspect: beam.inspect,
                accent: beam.color,
              });
            }
          }
          return anyFreshBeam;
        };

        const canUseStaticLayer = !activeDrag && !anySpringActive && !anyParcelMoving;
        const hitRegions: HitRegion[] = [];
        const showActiveFlowArc =
          activeFlow !== null &&
          (!activeFlow.belt_backed ||
            hoveredFlowIdRef.current === activeFlow.id ||
            previewFlowIdRef.current === activeFlow.id ||
            selectedFlowIdRef.current === activeFlow.id);

        if (canUseStaticLayer) {
          let sl = staticLayerRef.current;
          const needsRebuild =
            !sl ||
            sl.scene !== sc ||
            sl.targetW !== targetW ||
            sl.targetH !== targetH ||
            sl.dpr !== dpr ||
            sl.panX !== cam.panX ||
            sl.panY !== cam.panY ||
            sl.zoom !== cam.zoom ||
            sl.hoveredId !== hoveredIdRef.current ||
            sl.activeFlowId !== activeFlowId;

          if (!sl || needsRebuild) {
            const off = sl?.canvas ?? document.createElement("canvas");
            if (off.width !== targetW || off.height !== targetH) {
              off.width = targetW;
              off.height = targetH;
            }
            const sctx = off.getContext("2d");
            const staticHits: HitRegion[] = [];
            if (sctx) {
              sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              sctx.fillStyle = "#fafaf9";
              sctx.fillRect(0, 0, W, H);
              paintBatchedGrid(sctx);

              for (const conn of connectors) {
                if (conn.animated) continue;
                const a = toScreen(conn.from.x, conn.from.y, conn.from.z);
                const b = toScreen(conn.to.x, conn.to.y, conn.to.z);
                drawConnectorArrow(sctx, a, b, conn.color, conn.dashed, false, now);
              }

              renderBeltRuns(sctx, staticHits);

              for (const node of cache.sortedNodes) {
                const prims = byNode.get(node.node_id);
                if (!prims) continue;
                const s0 = toScreen(node.anchor.x + 0.3, node.anchor.y + 0.3, -0.35);
                const s1 = toScreen(node.anchor.x + node.width + 0.3, node.anchor.y + 0.3, -0.35);
                const s2 = toScreen(
                  node.anchor.x + node.width + 0.3,
                  node.anchor.y + node.depth + 0.3,
                  -0.35
                );
                const s3 = toScreen(node.anchor.x + 0.3, node.anchor.y + node.depth + 0.3, -0.35);
                sctx.beginPath();
                sctx.moveTo(s0.x, s0.y);
                sctx.lineTo(s1.x, s1.y);
                sctx.lineTo(s2.x, s2.y);
                sctx.lineTo(s3.x, s3.y);
                sctx.closePath();
                sctx.fillStyle = "rgba(15, 23, 42, 0.07)";
                sctx.fill();

                for (const prim of prims) {
                  if (isDynamicNodePrim(prim)) continue;
                  renderNodePrimitive(sctx, prim, 0, 0, false, staticHits);
                }
              }

              renderFloorCaptions(sctx);

              for (const cable of externalCables) {
                if (cable.flow !== "idle") continue;
                renderOneExternalCable(sctx, cable, staticHits);
              }

              for (const flow of visibleFlows) {
                if (flow.id === activeFlowId || flow.belt_backed) continue;
                renderOneFlow(sctx, flow, false, staticHits);
              }

              for (const tag of statusTags) {
                if (tag.tone === "active") continue;
                renderOneStatusTag(sctx, tag, staticHits);
              }

              for (const badge of badges) {
                if (badge.pulse) continue;
                const pt = toScreen(badge.at.x, badge.at.y, badge.at.z);
                drawIsoBadge(sctx, pt, badge, now, cam.zoom);
              }

              renderActionChips(sctx, staticHits);
            }
            sl = {
              canvas: off,
              scene: sc,
              targetW,
              targetH,
              dpr,
              panX: cam.panX,
              panY: cam.panY,
              zoom: cam.zoom,
              hoveredId: hoveredIdRef.current,
              activeFlowId,
              hitRegions: staticHits,
            };
            staticLayerRef.current = sl;
          }

          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(sl.canvas, 0, 0);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          for (const h of sl.hitRegions) hitRegions.push(h);

          for (const cable of externalCables) {
            if (cable.flow === "idle") continue;
            renderOneExternalCable(ctx, cable, hitRegions);
          }

          for (const conn of connectors) {
            if (!conn.animated) continue;
            const a = toScreen(conn.from.x, conn.from.y, conn.from.z);
            const b = toScreen(conn.to.x, conn.to.y, conn.to.z);
            drawConnectorArrow(ctx, a, b, conn.color, conn.dashed, true, now);
          }

          for (const node of cache.sortedNodes) {
            const prims = byNode.get(node.node_id);
            if (!prims) continue;
            for (const prim of prims) {
              if (!isDynamicNodePrim(prim)) continue;
              renderNodePrimitive(ctx, prim, 0, 0, false, hitRegions);
            }
          }

          for (const tag of statusTags) {
            if (tag.tone !== "active") continue;
            renderOneStatusTag(ctx, tag, hitRegions);
          }

          for (const badge of badges) {
            if (!badge.pulse) continue;
            const pt = toScreen(badge.at.x, badge.at.y, badge.at.z);
            drawIsoBadge(ctx, pt, badge, now, cam.zoom);
          }

          if (showActiveFlowArc && activeFlow) {
            renderOneFlow(ctx, activeFlow, true, hitRegions);
          }
          const anyFreshBeam = renderBeams(ctx, hitRegions);

          hitRegionsRef.current = hitRegions;
          if (
            cache.hasAnimatedPrimitives ||
            anyFlowTraveling ||
            anyFreshBeam ||
            showActiveFlowArc
          ) {
            scheduleRender();
          }
          return;
        }

        // Dynamic full-frame pass (active node drag, spring drop-in, or live conveyor parcels)
        paintBatchedGrid(ctx);

        // Snap ghost preview while dragging a station
        if (activeDrag?.nodeInfo) {
          const n = activeDrag.nodeInfo;
          const step = Math.max(1, sc.snap_step);
          const snapX = Math.round((n.anchor.x + dragIsoDelta.x) / step) * step;
          const snapY = Math.round((n.anchor.y + dragIsoDelta.y) / step) * step;
          const g0 = toScreen(snapX, snapY, 0.04);
          const g1 = toScreen(snapX + n.width, snapY, 0.04);
          const g2 = toScreen(snapX + n.width, snapY + n.depth, 0.04);
          const g3 = toScreen(snapX, snapY + n.depth, 0.04);
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(g0.x, g0.y);
          ctx.lineTo(g1.x, g1.y);
          ctx.lineTo(g2.x, g2.y);
          ctx.lineTo(g3.x, g3.y);
          ctx.closePath();
          ctx.fillStyle = "rgba(37, 99, 235, 0.12)";
          ctx.fill();
          ctx.setLineDash([6, 4]);
          ctx.strokeStyle = "#2563eb";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }

        for (const conn of connectors) {
          const a = toScreen(conn.from.x, conn.from.y, conn.from.z);
          const b = toScreen(conn.to.x, conn.to.y, conn.to.z);
          drawConnectorArrow(ctx, a, b, conn.color, conn.dashed, conn.animated, now);
        }

        renderBeltRuns(ctx, hitRegions);

        for (const node of cache.sortedNodes) {
          const prims = byNode.get(node.node_id);
          if (!prims) continue;
          const isDragged = activeDrag?.nodeId === node.node_id;
          const ox = isDragged ? dragIsoDelta.x : 0;
          const oy = isDragged ? dragIsoDelta.y : 0;

          const s0 = toScreen(node.anchor.x + ox + 0.3, node.anchor.y + oy + 0.3, -0.35);
          const s1 = toScreen(node.anchor.x + ox + node.width + 0.3, node.anchor.y + oy + 0.3, -0.35);
          const s2 = toScreen(
            node.anchor.x + ox + node.width + 0.3,
            node.anchor.y + oy + node.depth + 0.3,
            -0.35
          );
          const s3 = toScreen(node.anchor.x + ox + 0.3, node.anchor.y + oy + node.depth + 0.3, -0.35);
          ctx.beginPath();
          ctx.moveTo(s0.x, s0.y);
          ctx.lineTo(s1.x, s1.y);
          ctx.lineTo(s2.x, s2.y);
          ctx.lineTo(s3.x, s3.y);
          ctx.closePath();
          ctx.fillStyle = isDragged ? "rgba(37, 99, 235, 0.16)" : "rgba(15, 23, 42, 0.07)";
          ctx.fill();

          for (const prim of prims) {
            renderNodePrimitive(ctx, prim, ox, oy, isDragged, hitRegions);
          }
        }

        renderConveyorParcels(ctx, hitRegions);
        renderFloorCaptions(ctx);
        for (const cable of externalCables) renderOneExternalCable(ctx, cable, hitRegions);
        for (const flow of visibleFlows) {
          if (flow.id === activeFlowId || flow.belt_backed) continue;
          renderOneFlow(ctx, flow, false, hitRegions);
        }
        if (showActiveFlowArc && activeFlow) renderOneFlow(ctx, activeFlow, true, hitRegions);
        for (const tag of statusTags) renderOneStatusTag(ctx, tag, hitRegions);
        for (const badge of badges) {
          const isDragged = activeDrag?.nodeId === badge.node_id;
          const pt = toScreen(
            badge.at.x + (isDragged ? dragIsoDelta.x : 0),
            badge.at.y + (isDragged ? dragIsoDelta.y : 0),
            badge.at.z + (isDragged ? 0.5 : 0)
          );
          drawIsoBadge(ctx, pt, badge, now, cam.zoom);
        }
        renderActionChips(ctx, hitRegions);
        const anyFreshBeam = renderBeams(ctx, hitRegions);

        hitRegionsRef.current = hitRegions;
        if (
          activeDrag ||
          anySpringActive ||
          anyParcelMoving ||
          cache.hasAnimatedPrimitives ||
          anyFlowTraveling ||
          anyFreshBeam ||
          showActiveFlowArc
        ) {
          scheduleRender();
        }
      };

      scheduleRender();
      return () => {
        window.cancelAnimationFrame(rafId);
        resizeObserver?.disconnect();
      };
    }, []);

    const hitTest = useCallback((clientX: number, clientY: number): HitRegion | null => {
      const el = containerRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const regions = hitRegionsRef.current;
      for (let i = regions.length - 1; i >= 0; i--) {
        if (pointInPoly(px, py, regions[i].polygon)) {
          return regions[i];
        }
      }
      return null;
    }, []);

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.button !== 1) return;
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      const cam = cameraRef.current;
      const hit = hitTest(e.clientX, e.clientY);

      if (e.button === 1 || spaceHeldRef.current || !hit || !hit.nodeId || hit.isoAction?.noDrag) {
        dragRef.current = {
          mode: "pan",
          startClientX: e.clientX,
          startClientY: e.clientY,
          startPanX: cam.panX,
          startPanY: cam.panY,
          worldDx: 0,
          worldDy: 0,
          moved: false,
        };
        setCursorStyle("grabbing");
        return;
      }

      const nodeInfo = sceneRef.current?.nodes.find((n) => n.node_id === hit.nodeId);
      dragRef.current = {
        mode: "node",
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: cam.panX,
        startPanY: cam.panY,
        nodeId: hit.nodeId,
        nodeInfo,
        worldDx: 0,
        worldDy: 0,
        moved: false,
      };
      setCursorStyle("grabbing");
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (drag) {
        const dx = e.clientX - drag.startClientX;
        const dy = e.clientY - drag.startClientY;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        if (drag.mode === "pan") {
          cameraRef.current = {
            ...cameraRef.current,
            panX: drag.startPanX + dx,
            panY: drag.startPanY + dy,
          };
          requestRenderRef.current();
        } else {
          drag.worldDx = dx / cameraRef.current.zoom;
          drag.worldDy = dy / cameraRef.current.zoom;
          setHovered(null);
          requestRenderRef.current();
        }
        return;
      }

      const hit = hitTest(e.clientX, e.clientY);
      const nextId = hit?.id ?? null;
      const nextFlowId = hit?.flowId ?? null;
      if (hoveredIdRef.current !== nextId || hoveredFlowIdRef.current !== nextFlowId) {
        hoveredIdRef.current = nextId;
        hoveredFlowIdRef.current = nextFlowId;
        requestRenderRef.current();
      }
      if (hit?.isoAction && !hit.isoAction.disabled) {
        setCursorStyle("pointer");
      } else if (hit?.nodeId) {
        setCursorStyle("grab");
      } else {
        setCursorStyle("default");
      }

      if (hit?.inspect) {
        setHovered({ id: hit.id, info: hit.inspect, clientX: e.clientX, clientY: e.clientY });
      } else {
        setHovered(null);
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      dragRef.current = null;
      setCursorStyle("default");
      requestRenderRef.current();
      if (!drag) return;

      if (drag.mode === "node" && drag.nodeId) {
        if (drag.moved && (Math.abs(drag.worldDx) > 2 || Math.abs(drag.worldDy) > 2)) {
          onSnapNode(drag.nodeId, drag.worldDx, drag.worldDy);
        } else {
          const hit = hitTest(e.clientX, e.clientY);
          if (hit?.isoAction && !hit.isoAction.disabled && onIsoAction) {
            onIsoAction({
              action: hit.isoAction.action,
              targetId: hit.isoAction.targetId,
              payload: hit.isoAction.payload,
              nodeId: hit.nodeId,
            });
            setPinned(null);
          } else if (onClickNode && onClickNode(drag.nodeId) === true) {
            setPinned(null);
          } else if (hit?.flowId && onSelectFlow) {
            onSelectFlow(hit.flowId);
            setPinned(null);
          } else if (hit?.inspect) {
            setPinned({ id: hit.id, info: hit.inspect });
          }
        }
      } else if (!drag.moved) {
        const hit = hitTest(e.clientX, e.clientY);
        if (hit?.isoAction && !hit.isoAction.disabled && onIsoAction) {
          onIsoAction({
            action: hit.isoAction.action,
            targetId: hit.isoAction.targetId,
            payload: hit.isoAction.payload,
            nodeId: hit.nodeId,
          });
        } else if (hit?.flowId && onSelectFlow) {
          onSelectFlow(hit.flowId);
          setPinned(null);
        } else if (hit?.inspect) {
          setPinned({ id: hit.id, info: hit.inspect });
        } else {
          setPinned(null);
          onSelectFlow?.(null);
        }
      }
    };

    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const cam = cameraRef.current;
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      const nextZoom = Math.max(0.32, Math.min(2.4, cam.zoom * factor));
      const wx = (mx - cam.panX) / cam.zoom;
      const wy = (my - cam.panY) / cam.zoom;
      cameraRef.current = {
        zoom: nextZoom,
        panX: mx - wx * nextZoom,
        panY: my - wy * nextZoom,
      };
      setZoomPct(Math.round(nextZoom * 100));
      requestRenderRef.current();
    };

    const tooltipPos = (() => {
      if (!hovered || !containerRef.current) return null;
      const rect = containerRef.current.getBoundingClientRect();
      const rx = hovered.clientX - rect.left + 16;
      const ry = hovered.clientY - rect.top - 12;
      const left = Math.min(Math.max(12, rx), Math.max(12, rect.width - 316));
      const top = Math.min(Math.max(12, ry), Math.max(12, rect.height - 210));
      return { left, top };
    })();

    return (
      <div
        ref={containerRef}
        className="iso-viewport"
        style={{ cursor: cursorStyle }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          hoveredIdRef.current = null;
          hoveredFlowIdRef.current = null;
          setHovered(null);
          requestRenderRef.current();
        }}
        onWheel={handleWheel}
      >
        <canvas ref={canvasRef} className="iso-canvas" />

        <div className="viewport-footer-controls">
          <div className="zoom-pill">
            <button onClick={() => zoomBy(0.85)} title="Zoom out">
              −
            </button>
            <span>{zoomPct}%</span>
            <button onClick={() => zoomBy(1.18)} title="Zoom in">
              +
            </button>
            <button onClick={fitView} title="Fit scene">
              Fit
            </button>
          </div>
        </div>

        {hovered && tooltipPos && (
          <div
            className="iso-tooltip"
            style={{
              left: tooltipPos.left,
              top: tooltipPos.top,
              borderTopColor: hovered.info.accent,
            }}
          >
            <div className="iso-tooltip-head">
              <strong>{hovered.info.title}</strong>
              <span className="iso-tooltip-badge" style={{ background: hovered.info.accent }}>
                {hovered.info.badge}
              </span>
            </div>
            {hovered.info.subtitle && <div className="iso-tooltip-sub">{hovered.info.subtitle}</div>}
            {hovered.info.body && <div className="iso-tooltip-body">{hovered.info.body}</div>}
            {hovered.info.fields && hovered.info.fields.length > 0 && (
              <div className="iso-tooltip-fields">
                {hovered.info.fields.map(([k, v]) => (
                  <div className="iso-tooltip-field" key={k}>
                    <span>{k}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {pinned && (
          <div className="pinned-inspector" style={{ borderLeftColor: pinned.info.accent }}>
            <div className="iso-tooltip-head">
              <strong>{pinned.info.title}</strong>
              <div className="row">
                <span className="iso-tooltip-badge" style={{ background: pinned.info.accent }}>
                  {pinned.info.badge}
                </span>
                <button className="pin-close" onClick={() => setPinned(null)} title="Close (Esc)">
                  ×
                </button>
              </div>
            </div>
            {pinned.info.subtitle && <div className="iso-tooltip-sub">{pinned.info.subtitle}</div>}
            {pinned.info.body && <div className="iso-tooltip-body">{pinned.info.body}</div>}
            {pinned.info.fields && pinned.info.fields.length > 0 && (
              <div className="iso-tooltip-fields">
                {pinned.info.fields.map(([k, v]) => (
                  <div className="iso-tooltip-field" key={k}>
                    <span>{k}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
            )}
            {renderInspectActions && renderInspectActions(pinned.info, pinned.id)}
          </div>
        )}
      </div>
    );
  }
);

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawFace(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  fill: string,
  stroke: string,
  lineWidth: number,
  dashed: boolean
) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = "round";
  ctx.stroke();
  if (dashed) ctx.setLineDash([]);
}

function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  toScreen: (x: number, y: number, z: number) => Pt,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  pal: PaletteStyle,
  opacity: number,
  dashed: boolean,
  struck: boolean,
  faceLabel: string | undefined,
  isHovered: boolean,
  zoom: number
): Pt[] {
  const p100 = toScreen(x + w, y, z);
  const p110 = toScreen(x + w, y + d, z);
  const p010 = toScreen(x, y + d, z);

  const p001 = toScreen(x, y, z + h);
  const p101 = toScreen(x + w, y, z + h);
  const p111 = toScreen(x + w, y + d, z + h);
  const p011 = toScreen(x, y + d, z + h);

  ctx.save();
  ctx.globalAlpha = opacity;
  const lw = isHovered ? 2.1 : 1.25;
  const stroke = isHovered ? "#0f172a" : pal.stroke;

  drawFace(ctx, [p010, p110, p111, p011], pal.left, stroke, lw, dashed);
  drawFace(ctx, [p100, p110, p111, p101], pal.right, stroke, lw, dashed);
  drawFace(ctx, [p001, p101, p111, p011], pal.top, stroke, lw, dashed);

  if (isHovered) {
    ctx.beginPath();
    ctx.moveTo(p001.x, p001.y);
    ctx.lineTo(p101.x, p101.y);
    ctx.lineTo(p100.x, p100.y);
    ctx.lineTo(p110.x, p110.y);
    ctx.lineTo(p010.x, p010.y);
    ctx.lineTo(p011.x, p011.y);
    ctx.closePath();
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  if (struck) {
    const a1 = toScreen(x + w * 0.16, y + d * 0.16, z + h + 0.02);
    const b1 = toScreen(x + w * 0.84, y + d * 0.84, z + h + 0.02);
    const a2 = toScreen(x + w * 0.84, y + d * 0.16, z + h + 0.02);
    const b2 = toScreen(x + w * 0.16, y + d * 0.84, z + h + 0.02);
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(a1.x, a1.y);
    ctx.lineTo(b1.x, b1.y);
    ctx.moveTo(a2.x, a2.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.stroke();
  }

  if (faceLabel) {
    const center = toScreen(x + w * 0.5, y + d * 0.5, z + h + 0.04);
    const fs = Math.max(8.5, Math.min(13, 10.5 * zoom));
    ctx.font = `700 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = pal.text;
    ctx.fillText(faceLabel, center.x, center.y);
  }

  ctx.restore();
  return [p001, p101, p100, p110, p010, p011];
}

function drawIsoBelt(
  ctx: CanvasRenderingContext2D,
  toScreen: (x: number, y: number, z: number) => Pt,
  x: number,
  y: number,
  z: number,
  length: number,
  width: number,
  pal: PaletteStyle,
  activeFlow: boolean,
  now: number,
  isHovered: boolean
): Pt[] {
  const poly = drawIsoBox(ctx, toScreen, x, y, z, length, width, 0.65, pal, 0.98, false, false, undefined, isHovered, 1);
  ctx.save();
  const phase = activeFlow ? (now * 0.0022) % 1.8 : 0;
  ctx.strokeStyle = "rgba(248, 250, 252, 0.45)";
  ctx.lineWidth = 1.6;
  for (let cx = phase + 0.7; cx < length - 0.8; cx += 1.8) {
    const a = toScreen(x + cx - 0.35, y + 0.55, z + 0.67);
    const mid = toScreen(x + cx + 0.35, y + width * 0.5, z + 0.67);
    const b = toScreen(x + cx - 0.35, y + width - 0.55, z + 0.67);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(mid.x, mid.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
  return poly;
}

function drawConnectorArrow(
  ctx: CanvasRenderingContext2D,
  a: Pt,
  b: Pt,
  color: string,
  dashed: boolean,
  animated: boolean,
  now: number
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = 0.74;
  if (dashed) {
    ctx.setLineDash([6, 4]);
    if (animated) ctx.lineDashOffset = -(now * 0.025);
  }
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);

  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const head = 7;
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - head * Math.cos(ang - 0.45), b.y - head * Math.sin(ang - 0.45));
  ctx.lineTo(b.x - head * Math.cos(ang + 0.45), b.y - head * Math.sin(ang + 0.45));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTimerDial(
  ctx: CanvasRenderingContext2D,
  center: Pt,
  r: number,
  prim: Extract<RenderPrimitive, { kind: "timer_dial" }>,
  isHovered: boolean
) {
  const accent = prim.accent ?? "#ea580c";
  ctx.save();
  ctx.beginPath();
  ctx.arc(center.x, center.y + 3, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(15, 23, 42, 0.12)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = isHovered ? "#2563eb" : prim.active ? accent : "#cbd5e1";
  ctx.lineWidth = isHovered ? 2.4 : 1.5;
  ctx.stroke();

  const start = -Math.PI * 0.5;
  if (prim.active) {
    ctx.beginPath();
    ctx.arc(
      center.x,
      center.y,
      r - 3.5,
      start,
      start + Math.PI * 2 * Math.max(0.03, Math.min(1, prim.secondary_ratio))
    );
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(
      center.x,
      center.y,
      r - 7,
      start,
      start + Math.PI * 2 * Math.max(0.03, Math.min(1, prim.primary_ratio))
    );
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = `800 ${Math.max(8.5, r * 0.4)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(prim.center_label, center.x, center.y);
  } else {
    ctx.fillStyle = "#64748b";
    ctx.font = `700 ${Math.max(8, r * 0.36)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(prim.idle_label, center.x, center.y);
  }
  ctx.restore();
}

function evalQuadBezier(p0: Pt, p1: Pt, p2: Pt, t: number): Pt {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

function drawFlowArc(
  ctx: CanvasRenderingContext2D,
  p0: Pt,
  p1: Pt,
  p2: Pt,
  flow: FlowArc,
  isActive: boolean,
  hasAnySelection: boolean,
  now: number,
  ageMs: number,
  zoom: number
): Pt[] | null {
  ctx.save();
  if (isActive) {
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.strokeStyle = flow.color;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 8.5;
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.globalAlpha = 0.96;
    ctx.strokeStyle = flow.color;
    ctx.lineWidth = 2.7;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -(now * 0.048);
    ctx.stroke();
    ctx.setLineDash([]);

    const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const head = 9;
    ctx.fillStyle = flow.color;
    ctx.beginPath();
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(p2.x - head * Math.cos(ang - 0.45), p2.y - head * Math.sin(ang - 0.45));
    ctx.lineTo(p2.x - head * Math.cos(ang + 0.45), p2.y - head * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fill();

    const launchDur = 920;
    const t = ageMs < launchDur ? 1 - Math.pow(1 - ageMs / launchDur, 3) : (now * 0.00045) % 1;
    const orb = evalQuadBezier(p0, p1, p2, t);
    const orbR = ageMs < launchDur ? 6.0 : 4.5;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orbR, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 1;
    ctx.fill();
    ctx.strokeStyle = flow.color;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const apex = evalQuadBezier(p0, p1, p2, 0.5);
    const fs = Math.max(9.5, Math.min(12, 10.5 * zoom));
    const badgeFont = `700 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const tw = measureTextCached(ctx, badgeFont, flow.short_badge);
    ctx.font = badgeFont;
    const pw = tw + 18;
    const ph = fs + 9;
    const left = apex.x - pw * 0.5;
    const top = apex.y - ph * 0.5 - 10;
    ctx.shadowColor = "rgba(15, 23, 42, 0.18)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = flow.color;
    roundRect(ctx, left, top, pw, ph, 99);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(flow.short_badge, apex.x, top + ph * 0.5 + 0.5);

    ctx.restore();
    return [
      { x: left, y: top },
      { x: left + pw, y: top },
      { x: left + pw, y: top + ph },
      { x: left, y: top + ph },
    ];
  } else {
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.strokeStyle = "#94a3b8";
    ctx.globalAlpha = hasAnySelection ? 0.16 : 0.28;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    const apex = evalQuadBezier(p0, p1, p2, 0.5);
    ctx.beginPath();
    ctx.arc(apex.x, apex.y, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = "#f8fafc";
    ctx.globalAlpha = hasAnySelection ? 0.45 : 0.72;
    ctx.fill();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    return [
      { x: apex.x - 8, y: apex.y - 8 },
      { x: apex.x + 8, y: apex.y - 8 },
      { x: apex.x + 8, y: apex.y + 8 },
      { x: apex.x - 8, y: apex.y + 8 },
    ];
  }
}

function drawStatusTag(
  ctx: CanvasRenderingContext2D,
  anchor: Pt,
  tag: Extract<RenderPrimitive, { kind: "status_tag" }>,
  now: number,
  zoom: number,
  isHovered: boolean
): Pt[] {
  const isActive = tag.tone === "active";
  const isOk = tag.tone === "ok";
  const isWarn = tag.tone === "warn";
  const isError = tag.tone === "error";

  const fs = Math.max(9.5, Math.min(12, 10.5 * zoom));
  const detailText = tag.detail ? ` · ${tag.detail}` : "";

  ctx.save();
  const labelFont = `700 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const detailFont = `600 ${fs * 0.92}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const labelW = measureTextCached(ctx, labelFont, tag.label);
  const detailW = detailText ? measureTextCached(ctx, detailFont, detailText) : 0;

  const dotSpace = 13;
  const padX = 8;
  const pw = dotSpace + labelW + detailW + padX * 2;
  const ph = fs + 9;
  const stemH = Math.max(10, 13 * zoom);
  const left = anchor.x - pw * 0.5;
  const top = anchor.y - stemH - ph;

  ctx.beginPath();
  ctx.moveTo(anchor.x, anchor.y);
  ctx.lineTo(anchor.x, top + ph);
  ctx.strokeStyle = isActive
    ? "#15803d"
    : isError
      ? "#dc2626"
      : isWarn
        ? "#d97706"
        : isOk
          ? "#16a34a"
          : "#94a3b8";
  ctx.lineWidth = isActive ? 2 : 1.3;
  ctx.stroke();

  if (isActive) {
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
    ctx.shadowColor = `rgba(21, 128, 61, ${0.28 + pulse * 0.25})`;
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#15803d";
    ctx.strokeStyle = "#86efac";
    ctx.lineWidth = 1.8;
  } else if (isError) {
    ctx.fillStyle = "#fef2f2";
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 1.6;
  } else if (isWarn) {
    ctx.fillStyle = "#fffbeb";
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 1.6;
  } else if (isOk) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.strokeStyle = isHovered ? "#0f172a" : "#15803d";
    ctx.lineWidth = isHovered ? 2 : 1.6;
  } else {
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.strokeStyle = isHovered ? "#2563eb" : "#cbd5e1";
    ctx.lineWidth = 1.2;
  }

  roundRect(ctx, left, top, pw, ph, 99);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();

  const dotX = left + padX + 4;
  const dotY = top + ph * 0.5;
  ctx.beginPath();
  ctx.arc(dotX, dotY, isActive ? 3.5 : 3.0, 0, Math.PI * 2);
  ctx.fillStyle = isActive
    ? "#bbf7d0"
    : isError
      ? "#dc2626"
      : isWarn
        ? "#d97706"
        : isOk
          ? "#16a34a"
          : "#94a3b8";
  ctx.fill();

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = labelFont;
  ctx.fillStyle = isActive ? "#ffffff" : isError ? "#991b1b" : isWarn ? "#92400e" : "#0f172a";
  ctx.fillText(tag.label, left + padX + dotSpace, dotY + 0.5);

  if (detailText) {
    ctx.font = detailFont;
    ctx.fillStyle = isActive
      ? "#dcfce7"
      : isError
        ? "#b91c1c"
        : isWarn
          ? "#b45309"
          : isOk
            ? "#15803d"
            : "#64748b";
    ctx.fillText(detailText, left + padX + dotSpace + labelW, dotY + 0.5);
  }

  ctx.restore();
  return [
    { x: left, y: top },
    { x: left + pw, y: top },
    { x: left + pw, y: top + ph },
    { x: left, y: top + ph },
  ];
}

function drawActionChip(
  ctx: CanvasRenderingContext2D,
  anchor: Pt,
  chip: Extract<RenderPrimitive, { kind: "action_chip" }>,
  isHovered: boolean,
  zoom: number
): Pt[] {
  const fs = Math.max(8.5, Math.min(11, 9.4 * zoom));
  ctx.save();
  const chipFont = `700 ${fs}px ui-sans-serif, system-ui, sans-serif`;
  const tw = measureTextCached(ctx, chipFont, chip.label);
  ctx.font = chipFont;
  const padX = 7;
  const pw = tw + padX * 2;
  const ph = fs + 8;
  const left = anchor.x - pw * 0.5;
  const top = anchor.y - ph * 0.5;

  ctx.globalAlpha = chip.disabled ? 0.38 : 1;
  ctx.fillStyle = isHovered && !chip.disabled ? chip.accent : "rgba(255, 255, 255, 0.96)";
  ctx.strokeStyle = chip.disabled ? "#cbd5e1" : chip.accent;
  ctx.lineWidth = isHovered && !chip.disabled ? 1.9 : 1.3;
  roundRect(ctx, left, top, pw, ph, 99);
  ctx.fill();
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = isHovered && !chip.disabled ? "#ffffff" : "#0f172a";
  ctx.fillText(chip.label, left + pw * 0.5, top + ph * 0.5 + 0.5);
  ctx.restore();

  return [
    { x: left, y: top },
    { x: left + pw, y: top },
    { x: left + pw, y: top + ph },
    { x: left, y: top + ph },
  ];
}

function drawIsoBadge(
  ctx: CanvasRenderingContext2D,
  anchor: Pt,
  badge: Extract<RenderPrimitive, { kind: "badge" }>,
  now: number,
  zoom: number
) {
  const fs = Math.max(8, Math.min(10.5, 8.8 * zoom));
  ctx.save();
  const badgeFont = `800 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const tw = measureTextCached(ctx, badgeFont, badge.text);
  ctx.font = badgeFont;
  const padX = 5.5;
  const pw = tw + padX * 2;
  const ph = fs + 6;
  const left = anchor.x - pw * 0.5;
  const top = anchor.y - ph * 0.5;

  if (badge.pulse) {
    const p = (now % 1300) / 1300;
    const expand = p * 8;
    ctx.beginPath();
    roundRect(ctx, left - expand, top - expand * 0.65, pw + expand * 2, ph + expand * 1.3, 99);
    ctx.strokeStyle = badge.bg;
    ctx.globalAlpha = Math.max(0, 1 - p) * 0.72;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = badge.bg;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
  ctx.lineWidth = 1.4;
  roundRect(ctx, left, top, pw, ph, 99);
  ctx.fill();
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = badge.fg;
  ctx.fillText(badge.text, left + padX, top + ph * 0.5 + 0.5);
  ctx.restore();
}

function drawEnergyBeam(
  ctx: CanvasRenderingContext2D,
  p0: Pt,
  p1: Pt,
  p2: Pt,
  beam: Extract<RenderPrimitive, { kind: "energy_beam" }>,
  now: number,
  ageMs: number,
  zoom: number
) {
  const isFresh = ageMs < 2400;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
  ctx.strokeStyle = beam.color;
  ctx.globalAlpha = isFresh ? 0.88 : 0.28;
  ctx.lineWidth = isFresh ? 2.6 : 1.3;
  ctx.setLineDash(isFresh ? [8, 5] : [4, 5]);
  ctx.lineDashOffset = isFresh ? -(now * 0.06) : 0;
  ctx.stroke();
  ctx.setLineDash([]);

  if (isFresh) {
    const t = Math.min(1, ageMs / 950);
    for (const [offset, rad, a] of [
      [0, 5.2, 1.0],
      [-0.07, 3.4, 0.65],
      [-0.14, 2.2, 0.35],
    ] as const) {
      const u = t + offset;
      if (u < 0 || u > 1) continue;
      const pt = evalQuadBezier(p0, p1, p2, u);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rad * Math.max(0.75, Math.min(1.2, zoom)), 0, Math.PI * 2);
      ctx.fillStyle = offset === 0 ? "#ffffff" : beam.color;
      ctx.globalAlpha = a * (ageMs > 1800 ? Math.max(0, 1 - (ageMs - 1800) / 600) : 1);
      ctx.fill();
    }
    const mid = evalQuadBezier(p0, p1, p2, 0.54);
    const pillFade = ageMs > 1800 ? Math.max(0, 1 - (ageMs - 1800) / 600) : 1;
    const fs = Math.max(8.5, Math.min(10.5, 9.2 * zoom));
    ctx.globalAlpha = pillFade;
    ctx.font = `700 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const tw = ctx.measureText(beam.label).width;
    const pw = tw + 12;
    const ph = fs + 7;
    const left = mid.x - pw * 0.5;
    const top = mid.y - ph - 6;
    ctx.fillStyle = beam.color;
    roundRect(ctx, left, top, pw, ph, 99);
    ctx.fill();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(beam.label, left + 6, top + ph * 0.5 + 0.5);
  }
  ctx.restore();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return hex;
}

function evalPolylineAt(pts: Pt[], u: number): Pt {
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    segLens.push(d);
    total += d;
  }
  if (total <= 0.001) return pts[0];
  let dist = Math.max(0, Math.min(1, u)) * total;
  for (let i = 0; i < segLens.length; i++) {
    const l = segLens[i];
    if (dist <= l || i === segLens.length - 1) {
      const f = l > 0.001 ? dist / l : 0;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * f,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * f,
      };
    }
    dist -= l;
  }
  return pts[pts.length - 1];
}

function traceRoundedPolyline(ctx: CanvasRenderingContext2D, pts: Pt[], radius: number) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const d1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const d2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(radius, d1 * 0.4, d2 * 0.4);
    if (r > 0.5) {
      const a = {
        x: curr.x - ((curr.x - prev.x) / d1) * r,
        y: curr.y - ((curr.y - prev.y) / d1) * r,
      };
      const b = {
        x: curr.x + ((next.x - curr.x) / d2) * r,
        y: curr.y + ((next.y - curr.y) / d2) * r,
      };
      ctx.lineTo(a.x, a.y);
      ctx.quadraticCurveTo(curr.x, curr.y, b.x, b.y);
    } else {
      ctx.lineTo(curr.x, curr.y);
    }
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

function drawExternalCable(
  ctx: CanvasRenderingContext2D,
  pts: [Pt, Pt, Pt, Pt],
  cable: Extract<RenderPrimitive, { kind: "external_cable" }>,
  now: number,
  zoom: number,
  isHovered: boolean
): Pt[] {
  const [p0, p1, , p3] = pts;
  const isInbound = cable.flow === "inbound";
  const isOutbound = cable.flow === "outbound";
  const isFlowing = isInbound || isOutbound;
  const highlight = cable.active || isHovered || isFlowing;
  const cornerR = Math.max(4, 7 * zoom);

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const grad = ctx.createLinearGradient(p0.x, p0.y, p3.x, p3.y);
  const baseAlpha = highlight ? 0.92 : 0.44;
  grad.addColorStop(0.0, hexToRgba(cable.color, 0.0));
  grad.addColorStop(0.32, hexToRgba(cable.color, baseAlpha * 0.72));
  grad.addColorStop(0.55, hexToRgba(cable.color, baseAlpha));
  grad.addColorStop(1.0, hexToRgba(cable.color, baseAlpha));

  if (highlight) {
    traceRoundedPolyline(ctx, pts, cornerR);
    const haloGrad = ctx.createLinearGradient(p0.x, p0.y, p3.x, p3.y);
    haloGrad.addColorStop(0.0, hexToRgba(cable.color, 0.0));
    haloGrad.addColorStop(0.45, hexToRgba(cable.color, 0.16));
    haloGrad.addColorStop(1.0, hexToRgba(cable.color, 0.22));
    ctx.strokeStyle = haloGrad;
    ctx.lineWidth = Math.max(4.5, 6.2 * zoom);
    ctx.stroke();
  }

  traceRoundedPolyline(ctx, pts, cornerR);
  ctx.strokeStyle = grad;
  ctx.lineWidth = Math.max(1.3, (highlight ? 2.35 : 1.55) * zoom);
  if (!highlight) ctx.setLineDash([6 * zoom, 4 * zoom]);
  ctx.stroke();
  ctx.setLineDash([]);

  if (isFlowing) {
    const beadCount = 2;
    const speed = isInbound ? 0.00052 : 0.00046;
    const beadColor = isOutbound ? "#15803d" : cable.color;
    for (let b = 0; b < beadCount; b++) {
      const phase = (now * speed + b / beadCount) % 1;
      const uHead = isInbound ? phase : 1 - phase;
      const edgeFade = Math.min(1, uHead * 4.5, (1 - uHead) * 6.0);
      if (edgeFade <= 0.02) continue;

      for (let k = 3; k >= 1; k--) {
        const uTrail = isInbound ? uHead - k * 0.028 : uHead + k * 0.028;
        if (uTrail <= 0 || uTrail >= 1) continue;
        const tp = evalPolylineAt(pts, uTrail);
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, Math.max(1.8, (4.2 - k * 0.85) * zoom), 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(beadColor, (0.48 - k * 0.11) * edgeFade);
        ctx.fill();
      }

      const hp = evalPolylineAt(pts, uHead);
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, Math.max(2.8, 4.1 * zoom), 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = edgeFade;
      ctx.fill();
      ctx.strokeStyle = beadColor;
      ctx.lineWidth = Math.max(1.5, 2.0 * zoom);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  const sockR = Math.max(3.2, 4.4 * zoom);
  ctx.beginPath();
  ctx.arc(p3.x, p3.y, sockR, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = highlight ? cable.color : "#64748b";
  ctx.lineWidth = Math.max(1.4, 1.9 * zoom);
  ctx.stroke();

  const ledPulse = isFlowing ? 0.65 + 0.35 * Math.sin(now * 0.01) : 1;
  ctx.beginPath();
  ctx.arc(p3.x, p3.y, sockR * 0.48, 0, Math.PI * 2);
  ctx.fillStyle = isOutbound
    ? hexToRgba("#15803d", ledPulse)
    : hexToRgba(cable.color, highlight ? ledPulse : 0.6);
  ctx.fill();

  const anchor = { x: p0.x + (p1.x - p0.x) * 0.56, y: p0.y + (p1.y - p0.y) * 0.56 };
  const fs = Math.max(9.0, Math.min(11.5, 10.0 * zoom));
  const dirGlyph = isInbound ? " ↙" : isOutbound ? " ↗" : "";
  const detailText = cable.detail ? ` · ${cable.detail}` : "";
  const labelFont = `700 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const detailFont = `600 ${fs * 0.9}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const labelW = measureTextCached(ctx, labelFont, cable.label);
  const detailW = detailText ? measureTextCached(ctx, detailFont, detailText) : 0;
  const dirW = dirGlyph ? measureTextCached(ctx, labelFont, dirGlyph) : 0;

  const dotSpace = 12;
  const padX = 8;
  const pw = dotSpace + labelW + detailW + dirW + padX * 2;
  const ph = fs + 8;
  const left = anchor.x - pw * 0.5;
  const top = anchor.y - ph * 0.5;

  ctx.fillStyle = highlight ? "rgba(255, 255, 255, 0.98)" : "rgba(255, 255, 255, 0.91)";
  roundRect(ctx, left, top, pw, ph, ph * 0.5);
  ctx.fill();
  ctx.strokeStyle = isHovered ? "#0f172a" : highlight ? cable.color : hexToRgba(cable.color, 0.45);
  ctx.lineWidth = isHovered ? 2.0 : highlight ? 1.65 : 1.15;
  ctx.stroke();

  const dotX = left + padX + 3.5;
  const dotY = top + ph * 0.5;
  ctx.beginPath();
  ctx.arc(dotX, dotY, 3.1, 0, Math.PI * 2);
  ctx.fillStyle = isOutbound ? "#15803d" : cable.color;
  ctx.fill();

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  let curX = left + padX + dotSpace;
  ctx.font = labelFont;
  ctx.fillStyle = "#0f172a";
  ctx.fillText(cable.label, curX, dotY + 0.5);
  curX += labelW;

  if (detailText) {
    ctx.font = detailFont;
    ctx.fillStyle = "#64748b";
    ctx.fillText(detailText, curX, dotY + 0.5);
    curX += detailW;
  }

  if (dirGlyph) {
    ctx.font = labelFont;
    ctx.fillStyle = isOutbound ? "#15803d" : cable.color;
    ctx.fillText(dirGlyph, curX, dotY + 0.5);
  }

  ctx.restore();
  return [
    { x: left, y: top },
    { x: left + pw, y: top },
    { x: left + pw, y: top + ph },
    { x: left, y: top + ph },
  ];
}
