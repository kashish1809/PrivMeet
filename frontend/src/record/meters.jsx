// The live microphone level meter and the recording waveform, drawn from the mixer's
// AnalyserNode straight to the DOM or a canvas, without a React render per frame.

import { useEffect, useRef } from "react";

import { cx } from "../ui";
import { level } from "./mixer";

/**
 * Run `draw()` about 30 times a second while mounted. The meters write to the DOM or a canvas
 * directly, so the page does not re-render; 30 fps looks the same as 60 for a level meter and
 * halves the work on a low-end machine.
 */
const FRAME_MS = 33;
function useFrames(draw, active = true) {
  const fn = useRef(draw);
  fn.current = draw;
  useEffect(() => {
    if (!active) return undefined;
    let id = 0;
    let last = 0;
    const loop = (now) => {
      if (now - last >= FRAME_MS - 2) {
        last = now;
        fn.current();
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [active]);
}

/**
 * Five-bar mic level, like the "You" tile in the mockup. Also exposes the level to `onLevel`
 * (0..1, ~60 times a second) so the tile can light its ring while someone speaks.
 */
export function LevelMeter({ analyser, muted, className, onLevel }) {
  const bars = useRef([]);
  const buffer = useRef(null);
  const lit = useRef(-1); // bars lit on the last frame: touch the DOM only when it changes
  useFrames(() => {
    if (!analyser) return;
    if (!buffer.current || buffer.current.length !== analyser.fftSize) buffer.current = new Uint8Array(analyser.fftSize);
    const v = muted ? 0 : level(analyser, buffer.current);
    onLevel?.(v);
    const n = bars.current.filter((_, i) => v > (i + 0.5) / 6).length;
    if (n === lit.current) return;
    lit.current = n;
    bars.current.forEach((el, i) => {
      if (!el) return;
      const on = i < n;
      el.style.transform = `scaleY(${on ? 1 : 0.35})`;
      el.style.opacity = on ? "1" : "0.35";
    });
  }, !!analyser);

  return (
    <span className={cx("inline-flex h-4 items-center gap-0.5", className)} aria-hidden="true">
      {[0.45, 0.7, 1, 0.7, 0.45].map((h, i) => (
        <span
          key={i}
          ref={(el) => {
            bars.current[i] = el;
          }}
          className="w-[3px] origin-center rounded-full bg-primary-400 transition-[transform,opacity] duration-75"
          style={{ height: `${h * 100}%`, transform: "scaleY(0.35)", opacity: 0.35 }}
        />
      ))}
    </span>
  );
}

/**
 * Scrolling waveform of everything being recorded (mic + shared audio), in the accent color
 * of the current theme. Draws a bar per frame and scrolls left; frozen while `paused`.
 */
export function Waveform({ analyser, paused, className, label = "Recording waveform" }) {
  const canvas = useRef(null);
  const buffer = useRef(null);
  const history = useRef([]);
  const color = useRef({ value: "", at: 0 });

  useFrames(() => {
    const el = canvas.current;
    if (!el || !analyser) return;
    const dpr = window.devicePixelRatio || 1;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr);
    if (el.height !== Math.round(h * dpr)) el.height = Math.round(h * dpr);
    if (!buffer.current) buffer.current = new Uint8Array(analyser.fftSize);

    const step = 4; // px per bar (3 px bar + 1 px gap)
    const max = Math.ceil(w / step);
    if (!paused) {
      history.current.push(level(analyser, buffer.current));
      if (history.current.length > max) history.current.splice(0, history.current.length - max);
    }

    const g = el.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    // Read the accent from the theme so the presets re-color the canvas too. Once a second,
    // not every frame: getComputedStyle forces a style pass, which stutters a slow machine.
    const now = performance.now();
    if (!color.current.value || now - color.current.at > 1000) {
      color.current = { value: getComputedStyle(el).getPropertyValue("--wave-color").trim() || "#6366f1", at: now };
    }
    g.fillStyle = color.current.value;
    const data = history.current;
    const x0 = w - data.length * step;
    for (let i = 0; i < data.length; i += 1) {
      const bar = Math.max(2, data[i] * (h - 4));
      g.globalAlpha = paused ? 0.35 : 0.45 + 0.55 * (i / data.length);
      g.fillRect(x0 + i * step, (h - bar) / 2, 3, bar);
    }
  }, !!analyser);

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={label}
      className={cx("block h-16 w-full [--wave-color:var(--color-primary-500)]", className)}
    />
  );
}
