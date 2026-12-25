"use client";

import { Flag, MousePointer2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/store/editor-store";

function BranchRow({
  branch,
  targetLabel,
  testId,
}: {
  branch: "yes" | "no";
  targetLabel: string | null;
  testId: string;
}) {
  return (
    <div data-testid={testId} className="flex items-center gap-2 text-[12.5px]">
      <span
        className={cn(
          "inline-flex w-10 justify-center rounded-full px-2 py-0.5 font-mono text-[10px] font-bold",
          branch === "yes" ? "bg-yes text-white" : "bg-no text-white",
        )}
      >
        {branch.toUpperCase()}
      </span>
      <span className="text-slate-400">to</span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate",
          targetLabel ? "font-medium text-ink" : "italic text-slate-400",
        )}
      >
        {targetLabel ?? "Ends the run"}
      </span>
    </div>
  );
}

function HowItWorks() {
  const steps = [
    {
      n: "01",
      title: "Draw the branches",
      body: "Drag from a card's YES or NO handle to the next decision. One edge per branch.",
    },
    {
      n: "02",
      title: "Ask a yes or no question",
      body: "Each node sends its question and the run input to the model, which must reply YES or NO.",
    },
    {
      n: "03",
      title: "Run and watch",
      body: "Every visited node is one Inngest step. The canvas, logs, and history follow the run.",
    },
  ];

  return (
    <div className="rounded-2xl border border-border/80 bg-white/60 p-4">
      <p className="eyebrow text-slate-500">How it works</p>
      <ol className="mt-3 space-y-3">
        {steps.map((step) => (
          <li key={step.n} className="flex gap-3">
            <span className="pt-0.5 font-mono text-[10px] font-semibold text-slate-400">
              {step.n}
            </span>
            <div>
              <p className="text-[12.5px] font-medium text-ink">{step.title}</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
                {step.body}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function NodeInspector() {
  const selectedNode = useEditorStore((state) =>
    state.selectedNodeId
      ? (state.nodes.find((node) => node.id === state.selectedNodeId) ?? null)
      : null,
  );
  const nodes = useEditorStore((state) => state.nodes);
  const edges = useEditorStore((state) => state.edges);
  const startNodeId = useEditorStore((state) => state.startNodeId);
  const updateNode = useEditorStore((state) => state.updateNode);
  const removeNode = useEditorStore((state) => state.removeNode);
  const setStartNode = useEditorStore((state) => state.setStartNode);
  const addNode = useEditorStore((state) => state.addNode);

  if (!selectedNode) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-dashed border-border bg-white/70 p-5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500">
              <MousePointer2 className="size-4" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-ink">
                Select a node to edit it
              </p>
              <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
                Click any card on the canvas, or add a new decision.
              </p>
            </div>
          </div>
          <Button
            data-testid="inspector-add-node"
            onClick={() => addNode()}
            className="mt-4 h-9 w-full gap-1.5 bg-ink text-white hover:bg-ink/90"
          >
            <Plus className="size-3.5" />
            Add decision node
          </Button>
        </div>
        <HowItWorks />
      </div>
    );
  }

  const node = selectedNode;
  const isStart = startNodeId === node.id;
  const labelOf = (id: string) =>
    nodes.find((candidate) => candidate.id === id)?.data.label.trim() ||
    "Untitled decision";
  const incoming = edges.filter((edge) => edge.target === node.id);
  const yesEdge = edges.find(
    (edge) => edge.source === node.id && edge.sourceHandle === "yes",
  );
  const noEdge = edges.find(
    (edge) => edge.source === node.id && edge.sourceHandle === "no",
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow text-slate-500">Decision node</p>
        <span className="font-mono text-[10px] text-muted-foreground">
          {node.id}
        </span>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="node-label" className="text-[12px] text-slate-600">
          Label
        </Label>
        <Input
          id="node-label"
          data-testid="node-label-input"
          value={node.data.label}
          maxLength={60}
          onChange={(event) =>
            updateNode(node.id, { label: event.target.value })
          }
          placeholder="For example: Triage"
          className="h-9 bg-white text-[13px]"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="node-prompt" className="text-[12px] text-slate-600">
          Decision question
        </Label>
        <Textarea
          id="node-prompt"
          data-testid="node-prompt-input"
          value={node.data.prompt}
          rows={4}
          maxLength={500}
          onChange={(event) =>
            updateNode(node.id, { prompt: event.target.value })
          }
          placeholder="Ask a yes or no question about the run input, for example: Is this a support request?"
          className="min-h-[104px] resize-y bg-white text-[13px] leading-relaxed"
        />
        <p className="text-[11.5px] leading-snug text-muted-foreground">
          The model is instructed to reply with exactly YES or NO, nothing else.
          Earlier decisions are passed along as context.
        </p>
      </div>

      <div className="space-y-2 rounded-2xl border border-border bg-white p-3.5">
        <p className="eyebrow text-slate-500">Branches</p>
        <BranchRow
          branch="yes"
          targetLabel={yesEdge ? labelOf(yesEdge.target) : null}
          testId="branch-yes"
        />
        <BranchRow
          branch="no"
          targetLabel={noEdge ? labelOf(noEdge.target) : null}
          testId="branch-no"
        />
        {incoming.length > 0 ? (
          <div className="border-t border-border/70 pt-2">
            <p className="eyebrow text-slate-500">Incoming</p>
            <ul className="mt-1.5 space-y-1">
              {incoming.map((edge) => (
                <li
                  key={edge.id}
                  className="flex items-center gap-1.5 text-[12px] text-slate-600"
                >
                  <span className="truncate">{labelOf(edge.source)}</span>
                  <span className="shrink-0 text-slate-400">via</span>
                  <span
                    className={cn(
                      "shrink-0 font-mono text-[10px] font-bold",
                      edge.sourceHandle === "yes" ? "text-yes" : "text-no",
                    )}
                  >
                    {(edge.sourceHandle ?? "yes").toUpperCase()}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="border-t border-border/70 pt-2 text-[11px] leading-snug text-muted-foreground">
          Drag from the green YES or red NO handle on the card to connect a
          branch. A branch with no edge ends the run.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Button
          data-testid="set-start-node"
          variant="outline"
          onClick={() => setStartNode(node.id)}
          disabled={isStart}
          className={cn(
            "h-9 flex-1 gap-1.5 text-[12.5px]",
            isStart
              ? "border-run/60 bg-run-soft text-[#6d4700] disabled:opacity-100"
              : "bg-white",
          )}
        >
          <Flag className="size-3.5" />
          {isStart ? "Start node" : "Set as start node"}
        </Button>
        <Button
          data-testid="delete-node"
          variant="outline"
          onClick={() => removeNode(node.id)}
          className="h-9 gap-1.5 border-no/30 bg-white text-[12.5px] text-no hover:bg-no-soft hover:text-no"
        >
          <Trash2 className="size-3.5" />
          Delete
        </Button>
      </div>

      <HowItWorks />
    </div>
  );
}
