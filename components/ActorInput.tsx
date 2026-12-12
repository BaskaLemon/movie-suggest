"use client";

import { UserRound, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { tmdbImage } from "@/lib/format";
import type { Person } from "@/lib/types";

const MAX_ACTORS = 3;

// Type a name, pick from the suggestions; picked actors show as chips inside the field.
export function ActorInput({ value, onChange }: { value: Person[]; onChange: (people: Person[]) => void }) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const full = value.length >= MAX_ACTORS;

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/people?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const data: { people: Person[] } = await res.json();
        setResults(data.people.filter((p) => !value.some((v) => v.id === p.id)));
        setActive(0);
        setOpen(true);
      } catch {
        // Aborted by the next keystroke, or offline: keep the previous suggestions.
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, value]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  const showList = open && query.trim().length >= 2;

  function choose(p: Person) {
    onChange([...value, p]);
    setQuery("");
    setResults([]);
    setOpen(false);
    input.current?.focus();
  }

  return (
    <div ref={root} className="relative min-w-0">
      <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.2em] text-muted">
        Actors {value.length > 1 && <span className="normal-case tracking-normal">· all together</span>}
      </span>
      <div
        onClick={() => input.current?.focus()}
        className="flex min-h-9 w-full cursor-text flex-wrap items-center gap-1 rounded-xl border border-line bg-white/5 px-1.5 py-1 transition focus-within:border-accent/60"
      >
        {value.map((p) => (
          <span key={p.id} className="inline-flex h-6 max-w-[9rem] items-center gap-1 rounded-full bg-accent/20 pl-2 pr-1 text-xs text-accent">
            <span className="truncate">{p.name}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(value.filter((v) => v.id !== p.id));
              }}
              aria-label={`Remove ${p.name}`}
              className="grid size-4 shrink-0 place-items-center rounded-full hover:bg-accent/30"
            >
              <X size={11} />
            </button>
          </span>
        ))}
        {!full && (
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !query && value.length) onChange(value.slice(0, -1));
              if (!showList || !results.length) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => (i + 1) % results.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => (i - 1 + results.length) % results.length);
              } else if (e.key === "Enter") {
                e.preventDefault();
                choose(results[active]);
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            placeholder={value.length ? "Add another" : "Any actor"}
            aria-label="Filter by actor"
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
            className="h-6 min-w-[5rem] flex-1 bg-transparent px-1 text-sm text-ink placeholder:text-ink/70 focus:outline-none"
          />
        )}
      </div>

      {/* Solid, not glass: a blurred backdrop doesn't work inside the already-blurred panel. */}
      {showList && (
        <div id={listId} role="listbox" aria-label="Actor suggestions" className="absolute inset-x-0 top-full z-50 mt-1.5 min-w-64 rounded-2xl border border-line bg-surface-solid p-1.5 shadow-2xl">
          {results.length === 0 ? (
            <p className="px-3 py-2.5 text-sm text-muted">{loading ? "Searching…" : `No actors match “${query.trim()}”.`}</p>
          ) : (
            results.map((p, i) => {
              const photo = tmdbImage(p.photo, "w92");
              return (
                <button
                  key={p.id}
                  id={`${listId}-${i}`}
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(p)}
                  className={`flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition ${i === active ? "bg-white/10" : ""}`}
                >
                  <span className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10 text-ink/50">
                    {photo ? <Image src={photo} alt="" fill sizes="32px" className="object-cover" /> : <UserRound size={16} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    {p.knownFor.length > 0 && <span className="block truncate text-xs text-muted">{p.knownFor.join(", ")}</span>}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
