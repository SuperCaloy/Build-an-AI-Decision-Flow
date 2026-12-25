"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { Download, GitFork, Library, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "@/store/editor-store";

export type WorkflowHeaderProps = {
  onOpenLibrary: () => void;
  onExport: () => void;
  onImportText: (text: string, fileName: string) => void;
};

export function WorkflowHeader({
  onOpenLibrary,
  onExport,
  onImportText,
}: WorkflowHeaderProps) {
  const name = useEditorStore((state) => state.name);
  const setName = useEditorStore((state) => state.setName);
  // The draft is tied to the store value it was typed against. If the name
  // changes elsewhere (library load, template reset, import), the base no
  // longer matches and the input falls back to the store value.
  const [draft, setDraft] = useState<{ base: string; value: string } | null>(
    null,
  );
  const value = draft !== null && draft.base === name ? draft.value : name;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const commit = () => {
    const next = value.trim();
    setDraft(null);
    if (!next) {
      setName("Untitled workflow");
      return;
    }
    if (next !== name) setName(next);
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      onImportText(text, file.name);
    } catch {
      toast.error(`Could not read ${file.name}.`);
    }
  };

  return (
    <header className="flex h-14 shrink-0 items-center gap-2.5 bg-ink px-3 text-white sm:gap-3 sm:px-4">
      <div className="flex shrink-0 items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-run text-ink">
          <GitFork className="size-[18px]" />
        </span>
        <div className="hidden leading-none sm:block">
          <p className="font-display text-[21px] leading-none tracking-[-0.01em]">
            Decision Flow
          </p>
          <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.18em] text-white/45">
            AI decision canvas
          </p>
        </div>
      </div>

      <span className="hidden h-6 w-px bg-white/10 sm:block" />

      <input
        data-testid="workflow-name"
        aria-label="Workflow name"
        value={value}
        maxLength={80}
        spellCheck={false}
        placeholder="Workflow name"
        onChange={(event) =>
          setDraft({ base: name, value: event.target.value })
        }
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            setDraft(null);
          }
        }}
        className="h-8 min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-[13px] font-medium text-white outline-none transition-colors placeholder:text-white/35 hover:bg-white/10 focus:border-run/70 focus:bg-white/10 sm:max-w-[260px] sm:flex-none"
      />

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        <Button
          data-testid="open-library"
          variant="ghost"
          size="sm"
          onClick={onOpenLibrary}
          className="h-8 gap-1.5 px-2 text-[12.5px] text-white/80 hover:bg-white/10 hover:text-white"
        >
          <Library className="size-3.5" />
          <span className="hidden sm:inline">Library</span>
        </Button>
        <Button
          data-testid="export-workflow"
          variant="ghost"
          size="sm"
          onClick={onExport}
          className="h-8 gap-1.5 px-2 text-[12.5px] text-white/80 hover:bg-white/10 hover:text-white"
        >
          <Download className="size-3.5" />
          <span className="hidden sm:inline">Export</span>
        </Button>
        <Button
          data-testid="import-workflow"
          variant="ghost"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          className="h-8 gap-1.5 px-2 text-[12.5px] text-white/80 hover:bg-white/10 hover:text-white"
        >
          <Upload className="size-3.5" />
          <span className="hidden sm:inline">Import</span>
        </Button>
        <input
          ref={fileInputRef}
          data-testid="import-input"
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>
    </header>
  );
}
