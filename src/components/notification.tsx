import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { toast as sonnerToast } from "sonner";

type Drag = { pointer: number; x: number; y: number; lastX: number; lastY: number; time: number; vx: number; vy: number; axis: "x" | "y" | null };

const PULL_RESISTANCE = 0.23;
const MAX_PULL = 64;

export function Notification({ id, title, description, duration = 4000 }: { id: string | number; title: ReactNode; description?: ReactNode; duration?: number }) {
  const element = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const animation = useRef<Animation | null>(null);
  const offset = useRef({ x: 0, y: 0 });
  const leaving = useRef(false);

  // Own timer: when time runs out, leave upward from wherever the banner is, even mid-drag.
  useEffect(() => {
    if (!Number.isFinite(duration)) return;
    const t = setTimeout(() => {
      if (leaving.current) return;
      drag.current = null;
      const top = element.current?.getBoundingClientRect().top ?? 32;
      settle(offset.current.x, offset.current.y - top - (element.current?.offsetHeight ?? 100) - 24, true);
    }, duration);
    return () => clearTimeout(t);
  }, [duration]);

  function move(x: number, y: number) {
    offset.current = { x, y };
    if (element.current) element.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  function settle(x: number, y: number, dismiss: boolean) {
    const node = element.current;
    if (!node) return;
    animation.current?.cancel();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = offset.current;
    const frames = dismiss
      ? [{ transform: `translate3d(${from.x}px, ${from.y}px, 0)` }, { transform: `translate3d(${x}px, ${y}px, 0)` }]
      : [{ transform: `translate3d(${from.x}px, ${from.y}px, 0)` }, { transform: `translate3d(${-from.x * 0.07}px, ${-from.y * 0.07}px, 0)`, offset: 0.72 }, { transform: "translate3d(0, 0, 0)" }];
    leaving.current = dismiss;
    move(x, y);
    const effect = node.animate(frames, { duration: reduced ? 0 : dismiss ? 220 : 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    animation.current = effect;
    effect.onfinish = () => {
      if (dismiss) sonnerToast.dismiss(id);
      effect.cancel();
      animation.current = null;
    };
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (leaving.current || (event.pointerType === "mouse" && event.button !== 0) || drag.current) return;
    event.stopPropagation();
    const node = element.current;
    if (node) {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(node).transform);
      animation.current?.cancel();
      move(matrix.m41, matrix.m42);
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, x: event.clientX - offset.current.x, y: event.clientY - offset.current.y / (offset.current.y > 0 ? PULL_RESISTANCE : 1), lastX: event.clientX, lastY: event.clientY, time: event.timeStamp, vx: 0, vy: 0, axis: offset.current.x !== 0 ? "x" : offset.current.y !== 0 ? "y" : null };
  }

  function track(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const elapsed = Math.max(1, event.timeStamp - current.time);
    current.vx = (event.clientX - current.lastX) / elapsed;
    current.vy = (event.clientY - current.lastY) / elapsed;
    current.lastX = event.clientX;
    current.lastY = event.clientY;
    current.time = event.timeStamp;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (!current.axis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      current.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (current.axis === "x") move(dx, 0);
    else move(0, dy > 0 ? Math.min(MAX_PULL, dy * PULL_RESISTANCE) : dy);
  }

  function finish(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    event.stopPropagation();
    drag.current = null;
    if (leaving.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const { x, y } = offset.current;
    const fresh = event.timeStamp - current.time < 100;
    const horizontal = Math.abs(x) >= 80 || (fresh && Math.abs(current.vx) >= 0.55 && Math.abs(x) >= 12);
    const upward = y <= -40 || (fresh && current.vy <= -0.5 && y <= -8);
    if (!cancelled && horizontal && current.axis === "x") {
      const direction = x < 0 ? -1 : 1;
      settle(direction * (window.innerWidth + (element.current?.offsetWidth ?? 352)), y, true);
    } else if (!cancelled && upward && current.axis === "y") {
      const top = element.current?.getBoundingClientRect().top ?? 32;
      settle(x, y - top - (element.current?.offsetHeight ?? 100) - 24, true);
    } else {
      settle(0, 0, false);
    }
  }

  return (
    <div ref={element} className="gaurilla-notification w-[min(22rem,calc(100vw-2rem))] select-none touch-none cursor-grab rounded-lg border border-foreground/20 bg-card px-4 py-3.5 shadow-lg active:cursor-grabbing"
      onPointerDown={start} onPointerMove={track} onPointerUp={finish}
      onClick={(event) => event.stopPropagation()}
      onPointerCancel={(event) => finish(event, true)} onLostPointerCapture={(event) => finish(event, true)}>
      <p className="break-words font-display text-sm uppercase tracking-[0.18em] text-foreground">{title}</p>
      {description && <p className="mt-1 break-words text-xs text-muted-foreground">{description}</p>}
    </div>
  );
}