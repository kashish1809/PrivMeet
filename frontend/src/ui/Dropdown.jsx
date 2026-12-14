// A dropdown drawn in the theme, in place of the browser's own <select> list, which ignores the
// theme and the pixel font (a white or black system list). Used by Select and by the player.

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

import { cx } from "./cx";

/** Options may be plain strings or { value, label }. */
const normalise = (options) =>
  options.map((o) => (typeof o === "string" ? { value: o, label: o } : { value: o.value, label: o.label ?? String(o.value) }));

/** Typing jumps to the next option starting with what was typed, as a native select does. */
const TYPEAHEAD_MS = 600;

/**
 * A select-only combobox (WAI-ARIA APG): a button that shows the choice and opens a listbox.
 * Keys as on a native select: arrows, Home/End, PageUp/PageDown, Enter or Space to open and
 * choose, Escape to close, Tab to choose and move on, letters to jump. `onChange` gets an
 * event-like `{ target: { value } }` with the value as a string, so callers written for a
 * native <select> work unchanged.
 */
export function Dropdown({
  id: idProp,
  value,
  onChange,
  options,
  disabled,
  className,
  buttonClassName,
  listClassName,
  ...props
}) {
  const ownId = useId();
  const id = idProp || ownId;
  const listId = `${id}-list`;
  const items = normalise(options);
  const chosen = Math.max(0, items.findIndex((o) => String(o.value) === String(value)));

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(chosen);
  const [above, setAbove] = useState(false);
  const [right, setRight] = useState(false);
  const button = useRef(null);
  const list = useRef(null);
  const root = useRef(null);
  const typed = useRef({ text: "", at: 0 });

  function choose(index) {
    const item = items[index];
    setOpen(false);
    if (!item || String(item.value) === String(value)) return;
    const target = { value: String(item.value) };
    onChange?.({ target, currentTarget: target });
  }

  function show(index = chosen) {
    if (disabled || !items.length) return;
    setActive(index);
    setOpen(true);
  }

  // Open upwards when there is not room below (a field near the bottom of the window).
  useLayoutEffect(() => {
    if (!open) return;
    const box = button.current.getBoundingClientRect();
    const height = Math.min(list.current?.scrollHeight || 0, 256);
    setAbove(window.innerHeight - box.bottom < height + 8 && box.top > window.innerHeight - box.bottom);
    // A list wider than its button, near the window's right edge, lines up on the right instead.
    setRight(box.left + (list.current?.offsetWidth || 0) > window.innerWidth - 8);
  }, [open]);

  // Keep the active option in view while moving with the keyboard.
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  // A click anywhere else closes the list, as a native select does.
  useEffect(() => {
    if (!open) return;
    const away = (e) => !root.current?.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  /** Letters jump to the next option whose label starts with what was typed. */
  function jump(key) {
    const now = Date.now();
    const text = (now - typed.current.at < TYPEAHEAD_MS ? typed.current.text : "") + key.toLowerCase();
    typed.current = { text, at: now };
    const from = open ? active : chosen;
    const order = [...items.keys()].map((i) => (from + (text.length === 1 ? 1 : 0) + i) % items.length);
    const hit = order.find((i) => items[i].label.toLowerCase().startsWith(text));
    if (hit === undefined) return;
    if (open) setActive(hit);
    else choose(hit);
  }

  function onKeyDown(e) {
    if (disabled) return;
    const last = items.length - 1;
    const move = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        show();
      } else if (e.key === "Home" || e.key === "End") {
        e.preventDefault();
        choose(e.key === "Home" ? 0 : last);
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        jump(e.key);
      }
      return;
    }
    if (move !== undefined) {
      e.preventDefault();
      setActive((i) => Math.min(last, Math.max(0, i + move)));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : last);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation(); // a dropdown inside a dialog closes the list, not the dialog
      setOpen(false);
    } else if (e.key === "Tab") {
      choose(active);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      jump(e.key);
    }
  }

  return (
    <div ref={root} className={cx("relative", className)}>
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${id}-opt-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className={cx("flex w-full items-center gap-2 text-left", buttonClassName)}
        {...props}
      >
        <span className="min-w-0 flex-1 truncate">{items[chosen]?.label ?? ""}</span>
        <ChevronDown
          className={cx("size-4 shrink-0 text-zinc-400 transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>

      <ul
        ref={list}
        id={listId}
        role="listbox"
        aria-labelledby={id}
        tabIndex={-1}
        hidden={!open}
        className={cx(
          "absolute z-40 max-h-64 min-w-full overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1 shadow-lg",
          "dark:border-zinc-700 dark:bg-zinc-900",
          above ? "bottom-full mb-1" : "top-full mt-1",
          right ? "right-0" : "left-0",
          listClassName,
        )}
      >
        {items.map((item, i) => {
          const selected = i === chosen;
          return (
            <li
              key={`${item.value}`}
              id={`${id}-opt-${i}`}
              data-index={i}
              role="option"
              aria-selected={selected}
              // mousedown, not click: the button keeps the focus, as with a native list
              onMouseDown={(e) => {
                e.preventDefault();
                choose(i);
                button.current?.focus();
              }}
              onMouseMove={() => active !== i && setActive(i)}
              className={cx(
                "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm whitespace-nowrap",
                i === active ? "bg-zinc-100 dark:bg-zinc-800" : "",
                selected
                  ? "font-medium text-primary-700 dark:text-primary-300"
                  : "text-zinc-700 dark:text-zinc-200",
              )}
            >
              <Check className={cx("size-4 shrink-0", !selected && "invisible")} aria-hidden="true" />
              {item.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
