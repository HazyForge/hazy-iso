// Copy into the host. Supply a node from the projected scene and a caption
// supported by what is visible. Omit recording for a static tour.
import {
  composeBeats,
  sequence,
  spotNode,
  type MotionSpec,
} from "@hazyforge/iso-motion";

export interface StoryboardInput {
  id: string;
  title: string;
  nodeId: string;
  caption: string;
  recording?: {
    // Use the exact array the host seeks over, after any filtering.
    events: readonly unknown[];
    eventIndex: number;
    // Omit to hold a single milestone, or advance from an earlier event.
    fromIndex?: number;
  };
}

export function makeStoryboard({
  id, title, nodeId, caption, recording,
}: StoryboardInput): MotionSpec {
  if (![id, title, nodeId, caption].every(value => value.trim())) {
    throw new Error("Supply a cut ID, title, visible node ID and caption");
  }

  const { beats: { overview, detail }, end } = sequence([
    ["overview", 3],
    ["detail", 5],
  ]);

  // Finish the transition before the camera starts targeting the node.
  // Build fresh keys from the recording without embedding its payload.
  let events: [number, number][] | undefined;
  if (recording) {
    const { events: source, eventIndex, fromIndex = eventIndex } = recording;
    if (!Number.isSafeInteger(fromIndex) || !Number.isSafeInteger(eventIndex) ||
        fromIndex < 0 || fromIndex > eventIndex || eventIndex >= source.length) {
      throw new RangeError("Expected an ordered pair of indices inside the recording");
    }
    events = [
      [0, fromIndex + 1],
      [overview.duration * 0.3, fromIndex + 1],
      [overview.duration * 0.9, eventIndex + 1],
    ];
  }

  const { tracks, spotlightKeys } = composeBeats([
    {
      beat: overview,
      ...(events && { events }),
      camera: { at: 0, move: 0, target: { kind: "fit", zoomMul: 0.96 }, drift: 0 },
    },
    {
      beat: detail,
      camera: {
        at: 1.2, move: 1, drift: 0,
        target: { kind: "node", node: nodeId, zoom: 1.15, fx: 0.5, fy: 0.42 },
      },
      spotlight: [{ at: 0, focus: [spotNode(nodeId, 16)] }],
      captions: [{ at: 1.2, text: caption }],
    },
  ]);

  return {
    id, title, duration: end, captionStyle: "subtitle",
    ...tracks,
    camera: tracks.camera ?? [],
    spotlight: { start: detail.start, end: detail.end, keys: spotlightKeys },
  };
}
