"use client";

import { useMemo, useState } from "react";
import {
  Check,
  FolderOpen,
  LayoutTemplate,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { selectEditorGraph, useEditorStore } from "@/store/editor-store";
import {
  useWorkflowLibrary,
  type SavedWorkflow,
} from "@/store/workflow-library";
import { formatDateTime } from "./format";

export type WorkflowLibraryDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after the canvas is replaced by a loaded workflow or the template. */
  onWorkflowReplaced: () => void;
};

export function WorkflowLibraryDialog({
  open,
  onOpenChange,
  onWorkflowReplaced,
}: WorkflowLibraryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <WorkflowLibraryBody
          onOpenChange={onOpenChange}
          onWorkflowReplaced={onWorkflowReplaced}
        />
      ) : null}
    </Dialog>
  );
}

type WorkflowLibraryBodyProps = {
  onOpenChange: (open: boolean) => void;
  onWorkflowReplaced: () => void;
};

// The body mounts only while the dialog is open, so its draft state starts
// fresh on every open without an effect that resets it.
function WorkflowLibraryBody({
  onOpenChange,
  onWorkflowReplaced,
}: WorkflowLibraryBodyProps) {
  const workflows = useWorkflowLibrary((state) => state.workflows);
  const saveWorkflow = useWorkflowLibrary((state) => state.saveWorkflow);
  const removeWorkflow = useWorkflowLibrary((state) => state.removeWorkflow);
  const renameWorkflow = useWorkflowLibrary((state) => state.renameWorkflow);
  const currentId = useEditorStore((state) => state.workflowId);
  const currentName = useEditorStore((state) => state.name);

  const [saveName, setSaveName] = useState(
    () => useEditorStore.getState().name,
  );
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sorted = useMemo(
    () =>
      [...workflows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [workflows],
  );
  const current = currentId
    ? workflows.find((workflow) => workflow.id === currentId)
    : undefined;
  const effectiveName = saveName.trim() || currentName.trim();

  const handleSave = (mode: "update" | "new") => {
    if (!effectiveName) {
      toast.error("Give the workflow a name before saving.");
      return;
    }
    const graph = selectEditorGraph(useEditorStore.getState());
    const isUpdate = mode === "update" && Boolean(current);
    const id = isUpdate ? currentId : undefined;
    const saved = saveWorkflow({ id, name: effectiveName, graph });
    useEditorStore.getState().loadWorkflow(saved.id, saved.name, saved.graph);
    setSaveName(saved.name);
    setLastSaved(saved.name);
    toast.success(
      isUpdate
        ? `Updated "${saved.name}".`
        : `Saved "${saved.name}" to the library.`,
    );
  };

  const handleLoad = (item: SavedWorkflow) => {
    useEditorStore.getState().loadWorkflow(item.id, item.name, item.graph);
    toast.success(`Loaded "${item.name}".`);
    onWorkflowReplaced();
    onOpenChange(false);
  };

  const startRename = (item: SavedWorkflow) => {
    setRenamingId(item.id);
    setRenameDraft(item.name);
    setConfirmDeleteId(null);
  };

  const commitRename = (item: SavedWorkflow) => {
    const next = renameDraft.trim() || item.name;
    renameWorkflow(item.id, next);
    if (useEditorStore.getState().workflowId === item.id) {
      useEditorStore.getState().setName(next);
      setSaveName(next);
    }
    setRenamingId(null);
    toast.success(`Renamed to "${next}".`);
  };

  const handleDelete = (item: SavedWorkflow) => {
    removeWorkflow(item.id);
    if (useEditorStore.getState().workflowId === item.id) {
      // Keep the canvas open, but detach it from the deleted saved copy.
      useEditorStore.setState({ workflowId: undefined });
    }
    setConfirmDeleteId(null);
    setLastSaved(null);
    toast.success(`Deleted "${item.name}" from the library.`);
  };

  const handleTemplate = () => {
    useEditorStore.getState().resetToTemplate();
    toast.success("Loaded the starter template.");
    onWorkflowReplaced();
    onOpenChange(false);
  };

  return (
    <DialogContent
        data-testid="library-dialog"
        className="max-h-[88vh] overflow-y-auto p-5 sm:max-w-2xl"
      >
        <DialogHeader>
          <DialogTitle className="font-display text-[24px] font-normal leading-none tracking-[-0.01em]">
            Workflow library
          </DialogTitle>
          <DialogDescription className="text-[12.5px] leading-relaxed text-muted-foreground">
            Save the current canvas, load a saved workflow, or start from the
            starter template. Saved workflows stay in this browser.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-2.5 rounded-2xl border border-border bg-slate-50/70 p-3.5">
          <p className="eyebrow text-slate-500">
            {current ? "Update this workflow" : "Save current canvas"}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              data-testid="library-save-name"
              aria-label="Workflow name to save"
              value={saveName}
              maxLength={80}
              onChange={(event) => {
                setSaveName(event.target.value);
                setLastSaved(null);
              }}
              placeholder="Workflow name"
              className="h-9 flex-1 bg-white text-[13px]"
            />
            <div className="flex items-center gap-1.5">
              <Button
                data-testid="library-save"
                onClick={() => handleSave("update")}
                disabled={!effectiveName}
                className="h-9 gap-1.5 bg-ink px-3 text-[12.5px] text-white hover:bg-ink/90"
              >
                <Save className="size-3.5" />
                {current ? "Update saved" : "Save workflow"}
              </Button>
              {current ? (
                <Button
                  data-testid="library-save-as"
                  variant="outline"
                  onClick={() => handleSave("new")}
                  disabled={!effectiveName}
                  className="h-9 gap-1.5 bg-white px-3 text-[12.5px]"
                >
                  <Plus className="size-3.5" />
                  Save as new
                </Button>
              ) : null}
            </div>
          </div>
          {lastSaved ? (
            <p
              data-testid="library-saved-note"
              className="text-[11.5px] leading-snug text-yes"
            >
              Saved &quot;{lastSaved}&quot; to your library. Loading another
              workflow or closing this dialog will not lose it.
            </p>
          ) : null}
        </section>

        <section className="space-y-2">
          <p className="eyebrow text-slate-500">
            Saved workflows ({sorted.length})
          </p>
          {sorted.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-white/70 px-4 py-6 text-center">
              <p className="text-[13px] font-medium text-ink">
                Nothing saved yet
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                Give this canvas a name above and save it to keep a copy you
                can reload later.
              </p>
            </div>
          ) : (
            <ul data-testid="library-list" className="space-y-2">
              {sorted.map((item) => {
                const isCurrent = item.id === currentId;
                const isRenaming = renamingId === item.id;
                const isConfirming = confirmDeleteId === item.id;
                return (
                  <li
                    key={item.id}
                    data-testid="library-item"
                    data-workflow-id={item.id}
                    className={cn(
                      "rounded-xl border bg-white p-3",
                      isCurrent
                        ? "border-run/60 ring-1 ring-run/40"
                        : "border-border",
                    )}
                  >
                    {isRenaming ? (
                      <div className="flex items-center gap-1.5">
                        <Input
                          data-testid="library-rename-input"
                          aria-label={`Rename ${item.name}`}
                          value={renameDraft}
                          maxLength={80}
                          autoFocus
                          onChange={(event) =>
                            setRenameDraft(event.target.value)
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              commitRename(item);
                            }
                          }}
                          className="h-8 flex-1 bg-white text-[13px]"
                        />
                        <Button
                          data-testid="library-rename-save"
                          size="sm"
                          onClick={() => commitRename(item)}
                          className="h-8 gap-1 bg-ink px-2.5 text-white hover:bg-ink/90"
                        >
                          <Check className="size-3.5" />
                          Save
                        </Button>
                        <Button
                          data-testid="library-rename-cancel"
                          size="sm"
                          variant="ghost"
                          onClick={() => setRenamingId(null)}
                          className="h-8 px-2 text-slate-600"
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-medium text-ink">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                            {item.graph.nodes.length}{" "}
                            {item.graph.nodes.length === 1 ? "node" : "nodes"} /
                            updated {formatDateTime(item.updatedAt)}
                          </p>
                        </div>
                        {isCurrent ? (
                          <span className="shrink-0 rounded-full bg-run-soft px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-[#6d4700]">
                            Current
                          </span>
                        ) : null}
                      </div>
                    )}

                    {isConfirming ? (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-no/25 bg-no-soft/60 px-2.5 py-2">
                        <p className="text-[11.5px] leading-snug text-[#7a1d10]">
                          Delete this saved copy? The canvas stays open.
                        </p>
                        <div className="flex items-center gap-1.5">
                          <Button
                            data-testid="library-delete-confirm"
                            size="sm"
                            onClick={() => handleDelete(item)}
                            className="h-7 bg-no px-2.5 text-[11.5px] text-white hover:bg-no/90"
                          >
                            Delete
                          </Button>
                          <Button
                            data-testid="library-delete-cancel"
                            size="sm"
                            variant="ghost"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-7 px-2 text-[11.5px] text-slate-600"
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : isRenaming ? null : (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <Button
                          data-testid="library-load"
                          size="sm"
                          onClick={() => handleLoad(item)}
                          className="h-8 gap-1.5 bg-ink px-2.5 text-[12px] text-white hover:bg-ink/90"
                        >
                          <FolderOpen className="size-3.5" />
                          Load
                        </Button>
                        <Button
                          data-testid="library-rename"
                          size="sm"
                          variant="outline"
                          onClick={() => startRename(item)}
                          className="h-8 gap-1.5 bg-white px-2.5 text-[12px]"
                        >
                          <Pencil className="size-3.5" />
                          Rename
                        </Button>
                        <Button
                          data-testid="library-delete"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setConfirmDeleteId(item.id);
                            setRenamingId(null);
                          }}
                          className="h-8 gap-1.5 px-2.5 text-[12px] text-slate-500 hover:bg-no-soft hover:text-no"
                        >
                          <Trash2 className="size-3.5" />
                          Delete
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-slate-50/70 p-3">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-ink">
              Starter template: Support or Sales
            </p>
            <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
              Replace the canvas with 3 decision nodes and 2 branches. Unsaved
              edits are discarded.
            </p>
          </div>
          <Button
            data-testid="library-template"
            variant="outline"
            size="sm"
            onClick={handleTemplate}
            className="h-8 gap-1.5 bg-white text-[12px]"
          >
            <LayoutTemplate className="size-3.5" />
            Use template
          </Button>
        </div>
    </DialogContent>
  );
}
