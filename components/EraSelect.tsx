"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ERAS } from "@/lib/genres";

const CHOICES = ERAS.filter((e) => e.id !== "any");

// A dropdown of checkboxes: same footprint as a select, but several eras can be ticked.
export function EraSelect({ value, onChange }: { value: string[]; onChange: (eras: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const picked = CHOICES.filter((e) => value.includes(e.id));
  const summary = picked.length === 0 ? "Any era" : picked.length === 1 ? picked[0].label : `${picked.length} eras`;
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <div ref={root} className="relative min-w-0">
      <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.2em] text-muted">Era</span>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={picked.map((e) => e.label).join(", ") || undefined}
        className={`flex h-9 w-full items-center justify-between gap-1 rounded-xl border bg-white/5 px-2.5 text-left text-sm transition focus:outline-none ${
          open ? "border-accent/60" : "border-line"
        } ${picked.length ? "text-accent" : "text-ink"}`}
      >
        <span className="truncate">{summary}</span>
        <ChevronDown size={15} className={`shrink-0 text-ink/60 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="listbox" aria-multiselectable aria-label="Eras" className="absolute left-0 top-full z-50 mt-1.5 w-48 rounded-2xl border border-line bg-surface-solid p-1.5 shadow-2xl">
          {CHOICES.map((e) => {
            const on = value.includes(e.id);
            return (
              <button
                key={e.id}
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => toggle(e.id)}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition hover:bg-white/10"
              >
                <span className={`grid size-4 shrink-0 place-items-center rounded border ${on ? "border-accent bg-accent text-accent-ink" : "border-white/30"}`}>
                  {on && <Check size={12} strokeWidth={3} />}
                </span>
                {e.label}
              </button>
            );
          })}
          {value.length > 0 && (
            <button type="button" onClick={() => onChange([])} className="mt-1 w-full rounded-xl px-2.5 py-1.5 text-left text-xs text-muted hover:bg-white/10 hover:text-ink">
              Clear (any era)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
