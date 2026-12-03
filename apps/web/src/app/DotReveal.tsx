import { useEffect, useRef, useState } from 'react';

/** How long the wordmark takes to light, end to end, before the room fades in. */
const SWEEP_MS = 900;
const HOLD_MS = 520;
const FADE_MS = 450;

interface Dot {
  x: number;
  y: number;
  /** When this dot lights, in ms from the start of the sweep. */
  on: number;
}

/**
 * The project reveal: "TabQuest" lit as a dot matrix of small amber lights, each one a wisp,
 * sweeping left to right the way Tab walks a page; then the desk fades in under it.
 *
 * Mounted once by App above everything else. It is decoration only: aria-hidden, no focus, no
 * pointer events, so a keyboard user can press Tab from the first frame, and any key or click ends
 * it at once. Reduced motion and high contrast never see it, and the page underneath is fully
 * rendered the whole time (tests and assistive technology read the real DOM, not this canvas).
 */
export function DotReveal({ reducedMotion, onDone }: { reducedMotion: boolean; onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'off' | 'run' | 'leave'>(() =>
    reducedMotion || document.documentElement.dataset.theme === 'high-contrast' ? 'off' : 'run',
  );

  // The hand-over: called once, when the word has lit and the room fades in, when a key or click
  // cuts it short, or straight away when there is no reveal to show. App starts its autoplay here.
  const latest = useRef(onDone);
  latest.current = onDone;
  const handed = useRef(false);
  const done = useRef(() => {
    if (handed.current) return;
    handed.current = true;
    latest.current();
  });

  // Reduced motion switched on mid-reveal: drop the overlay now. Leaving 'run' re-runs the effect
  // below, whose cleanup stops the frame loop and whose re-run hands over.
  useEffect(() => {
    if (reducedMotion) setPhase('off');
  }, [reducedMotion]);

  const running = phase === 'run';
  useEffect(() => {
    if (!running) {
      done.current();
      return;
    }
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      setPhase('off');
      done.current();
      return;
    }

    let frame = 0;
    let cancelled = false;
    const end = (event?: Event) => {
      if (cancelled) return;
      cancelled = true;
      cancelAnimationFrame(frame);
      if (event?.type === 'pointerdown' && (event as MouseEvent).button === 0) {
        // The overlay lets the pointer through, so the click that completes this primary press would
        // land on a control the visitor cannot see yet. Swallow that one click (capture phase, before
        // React), however long the press is held; disarm when the gesture ends so no later click is
        // ever eaten. A click is dispatched straight after its pointerup, before the next task.
        // Only this pointer's events count: a keyboard activation meanwhile (detail 0, and pointerId
        // -1 where clicks are PointerEvents) or another finger is a separate gesture and goes through.
        const id = (event as PointerEvent).pointerId;
        const other = (e: Event) => 'pointerId' in e && (e as PointerEvent).pointerId !== id;
        const swallow = (click: Event) => {
          if ((click as MouseEvent).detail === 0 || other(click)) return;
          click.preventDefault();
          click.stopPropagation();
          disarm();
        };
        const release = (e: Event) => {
          if (!other(e)) window.setTimeout(disarm, 0);
        };
        const cancel = (e: Event) => {
          if (!other(e)) disarm();
        };
        const disarm = () => {
          window.removeEventListener('click', swallow, { capture: true });
          window.removeEventListener('pointerup', release, { capture: true });
          window.removeEventListener('pointercancel', cancel, { capture: true });
        };
        window.addEventListener('click', swallow, { capture: true });
        window.addEventListener('pointerup', release, { capture: true });
        window.addEventListener('pointercancel', cancel, { capture: true });
      }
      setPhase('leave');
      done.current();
    };
    // Any key or click means the visitor is already working: get out of the way immediately. A resize
    // would stretch the sampled bitmap, and a 1.5 s decoration is not worth laying out again.
    window.addEventListener('keydown', end, { once: true });
    window.addEventListener('pointerdown', end, { once: true });
    window.addEventListener('resize', end, { once: true });

    const start = async () => {
      // The matrix is sampled from the real display face; a short wait at most, then whatever loaded.
      await Promise.race([
        // A failed font request rejects; fall back to Georgia rather than stranding the overlay.
        document.fonts.load('400 120px "IM Fell DW Pica"').catch(() => []),
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]);
      if (cancelled) return;

      const ratio = window.devicePixelRatio || 1;
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);

      const size = Math.min(width * 0.17, 230);
      const pitch = Math.max(4, Math.round(size / 24));
      const radius = pitch * 0.36;

      // Sample the wordmark on an offscreen canvas and keep one dot per lit grid cell.
      const probe = document.createElement('canvas');
      probe.width = Math.ceil(width);
      probe.height = Math.ceil(size * 1.6);
      const ink = probe.getContext('2d', { willReadFrequently: true });
      if (!ink) return end();
      ink.font = `400 ${size}px "IM Fell DW Pica", Georgia, serif`;
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      ink.fillText('TabQuest', probe.width / 2, probe.height / 2);
      const pixels = ink.getImageData(0, 0, probe.width, probe.height).data;

      const top = height / 2 - probe.height / 2 - size * 0.12;
      const lit: Dot[] = [];
      const unlit: { x: number; y: number }[] = [];
      let minX = Infinity;
      let maxX = -Infinity;
      for (let y = pitch / 2; y < probe.height; y += pitch) {
        for (let x = pitch / 2; x < probe.width; x += pitch) {
          const alpha = pixels[(Math.floor(y) * probe.width + Math.floor(x)) * 4 + 3] ?? 0;
          if (alpha > 110) {
            lit.push({ x, y: y + top, on: 0 });
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
          }
        }
      }
      if (lit.length === 0) return end();
      // The dark board of unlit lamps behind the word: the matrix the word is lit on.
      const left = minX - pitch * 3;
      const right = maxX + pitch * 3;
      for (let y = pitch / 2; y < probe.height; y += pitch) {
        for (let x = pitch / 2; x < probe.width; x += pitch) {
          if (x >= left && x <= right) unlit.push({ x, y: y + top });
        }
      }
      const span = Math.max(1, maxX - minX);
      for (const dot of lit) {
        dot.on = ((dot.x - minX) / span) * SWEEP_MS + ((dot.y - top) / probe.height) * 90 + Math.random() * 70;
      }

      const began = performance.now();
      const draw = (now: number) => {
        if (cancelled) return;
        const t = now - began;
        context.clearRect(0, 0, width, height);
        context.fillStyle = 'rgba(241, 230, 205, 0.07)';
        for (const dot of unlit) {
          context.beginPath();
          context.arc(dot.x, dot.y, radius * 0.8, 0, Math.PI * 2);
          context.fill();
        }
        for (const dot of lit) {
          const age = t - dot.on;
          if (age <= 0) continue;
          // A lamp catching: a hot white core for a moment, then the steady amber of the wisp.
          const heat = Math.max(0, 1 - age / 220);
          context.fillStyle = `rgb(${255}, ${Math.round(184 + 60 * heat)}, ${Math.round(77 + 160 * heat)})`;
          context.shadowColor = 'rgba(255, 184, 77, 0.75)';
          context.shadowBlur = radius * (2.2 + 3 * heat);
          context.beginPath();
          context.arc(dot.x, dot.y, radius * (1 + 0.35 * heat), 0, Math.PI * 2);
          context.fill();
        }
        context.shadowBlur = 0;
        if (t < SWEEP_MS + 160 + HOLD_MS) frame = requestAnimationFrame(draw);
        else end();
      };
      frame = requestAnimationFrame(draw);
    };
    void start().catch(() => end());

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', end);
      window.removeEventListener('pointerdown', end);
      window.removeEventListener('resize', end);
    };
    // Runs while the reveal is live; once it leaves 'run' it never comes back, so it never restarts.
  }, [running]);

  // The fade itself is CSS (opacity on .dot-reveal[data-phase='leave']); unmount once it is done.
  useEffect(() => {
    if (phase !== 'leave') return;
    const timer = window.setTimeout(() => setPhase('off'), FADE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  if (phase === 'off') return null;
  return (
    <div className="dot-reveal" data-phase={phase} aria-hidden="true" data-testid="dot-reveal">
      <canvas ref={canvasRef} />
    </div>
  );
}
