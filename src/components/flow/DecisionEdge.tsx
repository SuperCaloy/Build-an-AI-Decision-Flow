"use client";

import { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from "@xyflow/react";
import { cn } from "@/lib/utils";
import type { Branch } from "@/lib/workflow/schema";
import type { DecisionFlowEdge } from "@/store/editor-store";
import { useRunVisual } from "./run-visual-context";

const BRANCH_COLOR: Record<Branch, string> = {
  yes: "#15803d",
  no: "#c0301c",
};

function DecisionEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
  sourceHandleId,
  markerEnd,
  style,
}: EdgeProps<DecisionFlowEdge>) {
  const visual = useRunVisual();
  const branch: Branch =
    data?.branch ?? (sourceHandleId === "no" ? "no" : "yes");
  const color = BRANCH_COLOR[branch];
  const active = visual.activeEdgeId === id;
  const traversed = visual.traversedEdgeIds.includes(id);
  const dimmed = visual.activeEdgeId !== null && !active && !traversed;

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 18,
    offset: 22,
  });

  // An active edge gets its dash pattern from the .decision-edge-active
  // animation, so no inline dash array is set while it is animating.
  const strokeWidth = active ? 3.5 : traversed ? 3 : 2;
  const dashArray = branch === "no" && !active ? "7 6" : undefined;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        data-testid={`edge-${id}`}
        data-branch={branch}
        data-traversed={traversed ? "true" : "false"}
        data-active={active ? "true" : "false"}
        className={cn(
          "decision-edge",
          active && "decision-edge-active",
          selected && "decision-edge-selected",
        )}
        style={{
          ...style,
          stroke: color,
          strokeWidth,
          ...(dashArray ? { strokeDasharray: dashArray } : {}),
          opacity: dimmed ? 0.4 : active || traversed ? 1 : 0.85,
        }}
      />
      <EdgeLabelRenderer>
        <div
          data-testid={`edge-label-${id}`}
          data-branch={branch}
          data-traversed={traversed ? "true" : "false"}
          data-active={active ? "true" : "false"}
          className="nodrag nopan pointer-events-none absolute rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none tracking-[0.08em] shadow-sm transition-colors"
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            ...(active
              ? { background: "#ffb020", borderColor: "#ffb020", color: "#0b1524" }
              : traversed
                ? { background: color, borderColor: color, color: "#ffffff" }
                : { background: "#ffffff", borderColor: color, color }),
          }}
        >
          {branch.toUpperCase()}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

export const DecisionEdge = memo(DecisionEdgeComponent);
DecisionEdge.displayName = "DecisionEdge";
