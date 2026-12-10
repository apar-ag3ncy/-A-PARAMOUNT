"use client";

import { useId, useRef } from "react";
import { getLenis } from "@/lib/lenis";
import { useIsomorphicLayoutEffect } from "@/hooks/useIsomorphicLayoutEffect";
import { createFrameSequence } from "@/lib/frameSequence";

const LAST_FRAME = 95;

export default function KalashOrbit() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<HTMLSpanElement>(null);
  const instructions = useId();

  useIsomorphicLayoutEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const painter = canvas?.getContext("2d", { alpha: false });
    if (!wrap || !canvas || !painter) return;

    const tier = wrap.clientWidth * Math.min(devicePixelRatio, 2) > 700 ? 960 : 640;
    let requested = 0;
    let drawn = -1;
    let pointer: number | null = null;
    let lastY = 0;
    let raf = 0;
    let inView = false;

    const sequence = createFrameSequence({
      count: LAST_FRAME + 1,
      src: (i) => `/kalash/inspection/${tier}/f-${String(i).padStart(3, "0")}.webp`,
      strides: [8, 4, 2, 1],
      concurrency: 2,
      decodeWidth: Math.min(tier, 720),
      onFrame: schedulePaint,
    });

    const paint = () => {
      const index = Math.round(requested);
      // While dragging, show the closest decoded frame. At rest, keep the
      // displayed view steady as the remaining frames arrive.
      const frame = pointer === null ? index : sequence.nearest(index);
      if (frame < 0 || frame === drawn) return;
      const bitmap = sequence.get(frame);
      if (!bitmap) return;
      painter.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      canvas.style.opacity = "1";
      drawn = frame;
      wrap.setAttribute("aria-valuenow", String(Math.round(frame * 100 / LAST_FRAME)));
      wrap.setAttribute("aria-valuetext", frame === 0 ? "Front view" : frame === LAST_FRAME ? "Top view" : `${Math.round(frame * 100 / LAST_FRAME)}% toward the top view`);
    };

    function schedulePaint() {
      if (!inView || raf || document.hidden) return;
      raf = requestAnimationFrame(() => { raf = 0; paint(); });
    }
    const setFrame = (value: number) => {
      requested = Math.max(0, Math.min(LAST_FRAME, value));
      schedulePaint();
    };
    const fit = () => {
      const size = Math.min(tier, Math.round(wrap.clientWidth * Math.min(devicePixelRatio, 2)));
      if (!size || canvas.width === size) return;
      canvas.width = canvas.height = size;
      drawn = -1;
      schedulePaint();
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) { sequence.start(); schedulePaint(); }
    }, { rootMargin: "240px" });
    const resize = new ResizeObserver(fit);
    observer.observe(wrap);
    resize.observe(wrap);
    fit();

    const endDrag = () => {
      if (pointer === null) return;
      paint();
      const id = pointer;
      pointer = null;
      requested = Math.max(0, drawn);
      if (wrap.hasPointerCapture(id)) wrap.releasePointerCapture(id);
      delete wrap.dataset.dragging;
    };
    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary) { endDrag(); return; }
      if (e.button !== 0 || pointer !== null) return;
      // A finger swipe on the photo scrolls the page. The small arrow handle
      // reserves a deliberate touch drag without trapping page navigation.
      if (e.pointerType === "touch" && !handleRef.current?.contains(e.target as Node)) return;
      const lenis = getLenis();
      if (lenis?.isScrolling) lenis.scrollTo(lenis.actualScroll, { immediate: true });
      pointer = e.pointerId;
      lastY = e.clientY;
      wrap.setPointerCapture(pointer);
      wrap.dataset.dragging = "true";
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      if (!(e.buttons & 1)) { endDrag(); return; }
      setFrame(requested + (e.clientY - lastY) * LAST_FRAME / Math.max(1, wrap.clientHeight));
      lastY = e.clientY;
    };
    const onEnd = (e: PointerEvent) => {
      if (e.pointerId === pointer) endDrag();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") setFrame(requested + 5);
      else if (e.key === "ArrowUp") setFrame(requested - 5);
      else if (e.key === "Home") setFrame(0);
      else if (e.key === "End") setFrame(LAST_FRAME);
      else return;
      e.preventDefault();
    };
    const onVisibility = () => {
      if (document.hidden) endDrag();
      else schedulePaint();
    };

    wrap.addEventListener("pointerdown", onDown);
    wrap.addEventListener("pointermove", onMove);
    wrap.addEventListener("pointerup", onEnd);
    wrap.addEventListener("pointercancel", onEnd);
    wrap.addEventListener("lostpointercapture", onEnd);
    wrap.addEventListener("keydown", onKey);
    window.addEventListener("blur", endDrag);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      endDrag();
      cancelAnimationFrame(raf);
      observer.disconnect();
      resize.disconnect();
      sequence.dispose();
      wrap.removeEventListener("pointerdown", onDown);
      wrap.removeEventListener("pointermove", onMove);
      wrap.removeEventListener("pointerup", onEnd);
      wrap.removeEventListener("pointercancel", onEnd);
      wrap.removeEventListener("lostpointercapture", onEnd);
      wrap.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", endDrag);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className="relative mx-auto w-full max-w-lg">
      <div
        ref={wrapRef}
        role="slider"
        aria-label="Kalash view"
        aria-describedby={instructions}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-valuetext="Front view"
        tabIndex={0}
        className="group relative aspect-square w-full cursor-grab overflow-hidden rounded-card border border-olive/25 bg-cream-deep bg-contain bg-center bg-no-repeat outline-none select-none focus-visible:ring-2 focus-visible:ring-olive focus-visible:ring-offset-2 focus-visible:ring-offset-cream data-[dragging]:cursor-grabbing"
        style={{ backgroundImage: "url(/kalash/inspection/640/f-000.webp)", touchAction: "pan-y pinch-zoom" }}
      >
        <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-0" />
        <span
          ref={handleRef}
          aria-hidden
          data-lenis-prevent-touch
          title="Drag down for the top view or up for the front"
          className="absolute right-2 bottom-2 grid size-12 touch-pinch-zoom place-items-center"
        >
          <span className="pointer-events-none grid size-8 place-items-center rounded-full border border-olive/30 bg-cream/95 text-olive shadow-sm group-data-[dragging]:bg-olive group-data-[dragging]:text-cream">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-4">
              <path d="M12 3v18m-4-14 4-4 4 4M8 17l4 4 4-4" />
            </svg>
          </span>
        </span>
      </div>
      <p id={instructions} className="sr-only">
        Drag down for the top view or up for the front. On touchscreens, drag the arrow handle.
        You can also use the up and down arrow keys, Home, or End.
      </p>
    </div>
  );
}
