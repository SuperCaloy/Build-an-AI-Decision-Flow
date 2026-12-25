"use client";

import { createContext, useContext } from "react";
import { EMPTY_VISUAL_STATE, type RunVisualState } from "@/lib/runs/logs";

/**
 * Shares the derived execution state (node statuses, traversed and active
 * edges) with React Flow nodes and edges without threading props through the
 * canvas. The default is the idle state used by unit renders and previews.
 */
export const RunVisualContext = createContext<RunVisualState>(EMPTY_VISUAL_STATE);

export function useRunVisual(): RunVisualState {
  return useContext(RunVisualContext);
}
