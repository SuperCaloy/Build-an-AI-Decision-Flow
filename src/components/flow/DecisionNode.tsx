"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { cn } from "@/lib/utils";
import type { NodeVisualStatus } from "@/lib/runs/logs";
import { useEditorStore, type DecisionFlowNode } from "@/store/editor-store";
import { useRunVisual } from "./run-visual-context";

const STATUS_LABEL: Record<Exclude<NodeVisualStatus, "idle">, string> = {
  running: "Asking AI",
  yes: "YES",
  no: "NO",
  failed: "Failed",
};

const STATUS_PILL: Record<Exclude<NodeVisualStatus, "idle">, string> = {
  running: "border border-run/60 bg-run-soft text-[#7a5200]",
  yes: "bg-yes text-white",
  no: "bg-no text-white",
  failed: "border border-no/30 bg-no-soft text-no",
};

function DecisionNodeComponent({
  id,
  data,
  isConnectable,
}: NodeProps<DecisionFlowNode>) {
  const visual = useRunVisual();
  const status = visual.nodeStatus[id] ?? "idle";
  const isStart = useEditorStore((state) => state.startNodeId === id);
  const isSelected = useEditorStore((state) => state.selectedNodeId === id);

  const prompt = data.prompt.trim();

  return (
    <div
      data-testid={`decision-node-${id}`}
      data-status={status}
      data-start={isStart ? "true" : "false"}
      data-selected={isSelected ? "true" : "false"}
      className={cn(
        "decision-node relative w-[268px] rounded-2xl border bg-white px-4 pb-3.5 pt-3 transition-colors",
        status === "running"
          ? "border-run"
          : status === "failed"
            ? "border-no/60"
            : isSelected
              ? "border-run"
              : "border-[#d3dce6]",
        isSelected && "outline-2 outline-offset-2 outline-run",
      )}
    >
      <Handle
        id="in"
        type="target"
        position={Position.Left}
        isConnectable={isConnectable}
        style={{
          width: 12,
          height: 12,
          background: "#ffffff",
          border: "2px solid #8b9aad",
        }}
      />
      <Handle
        id="yes"
        type="source"
        position={Position.Right}
        isConnectable={isConnectable}
        style={{
          width: 12,
          height: 12,
          top: "32%",
          background: "#15803d",
          border: "2px solid #ffffff",
          boxShadow: "0 0 0 1px rgba(21, 128, 61, 0.45)",
        }}
      />
      <Handle
        id="no"
        type="source"
        position={Position.Right}
        isConnectable={isConnectable}
        style={{
          width: 12,
          height: 12,
          top: "72%",
          background: "#c0301c",
          border: "2px solid #ffffff",
          boxShadow: "0 0 0 1px rgba(192, 48, 28, 0.45)",
        }}
      />

      {/* Branch captions sit in the right gutter so the card stays scannable. */}
      <span className="pointer-events-none absolute right-2.5 top-[32%] -translate-y-1/2 font-mono text-[9px] font-bold tracking-[0.08em] text-yes">
        YES
      </span>
      <span className="pointer-events-none absolute right-2.5 top-[72%] -translate-y-1/2 font-mono text-[9px] font-bold tracking-[0.08em] text-no">
        NO
      </span>

      <div className="flex items-center justify-between gap-2 pr-8">
        {isStart ? (
          <span
            data-testid={`node-start-${id}`}
            className="inline-flex items-center rounded-full bg-run px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-ink"
          >
            Start
          </span>
        ) : (
          <span className="eyebrow text-slate-400">Decision</span>
        )}
        {status !== "idle" ? (
          <span
            data-testid={`node-status-${id}`}
            data-status={status}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-[0.04em]",
              STATUS_PILL[status],
            )}
          >
            {status === "running" ? (
              <span className="size-1.5 animate-pulse rounded-full bg-[#b97a00]" />
            ) : null}
            {STATUS_LABEL[status]}
          </span>
        ) : null}
      </div>

      <p className="mt-2 truncate pr-8 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-ink">
        {data.label.trim() || "Untitled decision"}
      </p>
      <p
        className={cn(
          "mt-1 line-clamp-2 min-h-[2.6em] pr-7 text-[12.5px] leading-[1.3]",
          prompt ? "text-slate-500" : "italic text-slate-400",
        )}
      >
        {prompt || "No decision question yet. Select this node to write one."}
      </p>
    </div>
  );
}

export const DecisionNode = memo(DecisionNodeComponent);
DecisionNode.displayName = "DecisionNode";
