"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

export type MenuOption = { value: string; label: string };

type Props = {
  label: string;
  value: string;
  options: MenuOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
};

const ROW = 40;

// A single-choice dropdown drawn by the site rather than the operating system, so its menu
// matches the Era menu (the native one could open light, with the site's light text on it).
// Keyboard works like a native select: arrows, Home/End, Enter or Space, Escape.
export function SelectMenu({ label, value, options, onChange, disabled = false }: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [upward, setUpward] = useState(false);
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const selected = options[selectedIndex];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function show() {
    if (disabled) return;
    // Open upwards when the list wouldn't fit below (the picker's last rows sit low on phones).
    const box = button.current?.getBoundingClientRect();
    setUpward(Boolean(box && box.bottom + options.length * ROW + 16 > window.innerHeight && box.top > options.length * ROW + 16));
    setActive(selectedIndex);
    setOpen(true);
  }

  function choose(i: number) {
    onChange(options[i].value);
    setOpen(false);
    button.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    const last = options.length - 1;
    const moves: Record<string, () => void> = {
      ArrowDown: () => setActive((i) => Math.min(i + 1, last)),
      ArrowUp: () => setActive((i) => Math.max(i - 1, 0)),
      Home: () => setActive(0),
      End: () => setActive(last),
      Enter: () => choose(active),
      " ": () => choose(active),
      Escape: () => setOpen(false),
    };
    if (e.key === "Tab") setOpen(false);
    else if (moves[e.key]) {
      e.preventDefault();
      moves[e.key]();
    }
  }

  return (
    <div ref={root} className="relative min-w-0">
      <span id={`${id}-label`} className="mb-1.5 block truncate text-[11px] font-medium uppercase tracking-[0.2em] text-muted">
        {label}
      </span>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-labelledby={`${id}-label`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className={`flex h-9 w-full items-center justify-between gap-1 rounded-xl border bg-white/5 px-2.5 text-left text-sm text-ink transition focus:outline-none focus-visible:border-accent/60 disabled:opacity-40 ${
          open ? "border-accent/60" : "border-line"
        }`}
      >
        <span className="truncate">{selected?.label}</span>
        <ChevronDown size={15} className={`shrink-0 text-ink/60 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div
          id={`${id}-list`}
          role="listbox"
          aria-labelledby={`${id}-label`}
          className={`absolute left-0 z-50 w-max min-w-full rounded-2xl border border-line bg-surface-solid p-1.5 shadow-2xl ${
            upward ? "bottom-full mb-1.5" : "top-full mt-1.5"
          }`}
        >
          {options.map((o, i) => {
            const on = o.value === value;
            return (
              <div
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={on}
                onPointerEnter={() => setActive(i)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
                className={`flex h-10 cursor-pointer items-center justify-between gap-4 whitespace-nowrap rounded-xl px-2.5 text-sm transition ${
                  i === active ? "bg-white/10" : ""
                } ${on ? "text-accent" : "text-ink"}`}
              >
                {o.label}
                {on && <Check size={15} strokeWidth={2.5} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
