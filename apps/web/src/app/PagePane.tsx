import type { FocusSnapshot, Trace } from '@tabquest/core';
import { useEffect, useRef, useState, type Ref } from 'react';

import { findStartNode, nodeAtStep } from '../maze/layout';

import styles from './PagePane.module.css';

/** The explorer's window width (packages/explorer/src/reset.ts); rects and screenshots share it. */
const RECORDED_WIDTH = 1280;
type Rect = NonNullable<FocusSnapshot['rect']>;
const PROBLEM = { trap: 'Keyboard trap', blocked: 'Goal not reached', 'focus-lost': 'Keyboard lost' } as const;

export interface PagePaneProps {
  trace: Trace | null;
  /** 1-based replay step, as the maze takes it. */
  step: number;
  src: string;
  label: string;
  reducedMotion: boolean;
  /** Where each starting-state control sits in the screenshot, measured when it was captured
   *  (scripts/capture-pages.mjs). Without it the trace's own rects are used. */
  shotRects?: Record<string, Rect>;
  /** Lets the shell start autoplay when this pane, the top of the replay stage, comes on screen. */
  sectionRef?: Ref<HTMLElement>;
}

/**
 * The page itself, beside the maze: a screenshot of the task's page as it loads
 * (scripts/capture-pages.mjs), with a ring on the control focus stands on at the current replay step.
 * A still rather than a live frame, so no library script runs with the app's origin and nothing on
 * show can take the keyboard; "Try it yourself" and Possess are the ways into the live page. The ring
 * is drawn only while the trace is still in the state the page loaded in.
 */
export function PagePane({ trace, step, src, label, reducedMotion, shotRects, sectionRef }: PagePaneProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(640);
  const [missing, setMissing] = useState<string | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setBoxWidth(box.clientWidth));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const startId = trace ? findStartNode(trace) : null;
  const startMacro = trace && startId ? trace.nodes[startId]?.macro : undefined;
  // A starting-state control's box in the screenshot: measured at capture, else the trace's own.
  const boxOf = (id: string): Rect | null => {
    const node = trace?.nodes[id];
    if (!node || node.macro !== startMacro) return null;
    return shotRects ? (shotRects[id] ?? null) : node.focus.rect;
  };
  // Crop the 1280px capture to where the explorer went, plus a margin; small pages are mostly empty.
  const rects = Object.keys(trace?.nodes ?? {}).flatMap((id) => boxOf(id) ?? []);
  const width = Math.min(RECORDED_WIDTH, Math.max(720, ...rects.map((r) => r.x + r.w + 160)));
  const height = Math.max(420, ...rects.map((r) => r.y + r.h + 140));
  const scale = boxWidth / width;
  const currentId = trace ? nodeAtStep(trace, step) : null;
  const rect = currentId ? boxOf(currentId) : null;

  // Each problem the explorer found, boxed where it sits on the page as loaded. The replay route
  // often goes around the problem (it is the route that completes), so the box shows where it is.
  const unboxed: string[] = [];
  const problems = (trace?.findings ?? []).flatMap((finding, index) => {
    if (!(finding.kind in PROBLEM)) return [];
    const kind = PROBLEM[finding.kind as keyof typeof PROBLEM];
    const found = finding.nodes.flatMap((id) => boxOf(id) ?? []);
    if (found.length === 0) {
      unboxed.push(
        kind === 'Keyboard trap'
          ? 'Keyboard trap: not on screen at this step. See Findings below.'
          : `${kind}: see Findings below.`,
      );
      return [];
    }
    const x = Math.min(...found.map((r) => r.x));
    const y = Math.min(...found.map((r) => r.y));
    const right = Math.max(...found.map((r) => r.x + r.w));
    const bottom = Math.max(...found.map((r) => r.y + r.h));
    return [{ key: index, label: kind, x, y, w: right - x, h: bottom - y }];
  });

  const captionAt = (at: number): string => {
    const id = trace ? nodeAtStep(trace, at) : null;
    const node = trace && id ? trace.nodes[id] : undefined;
    if (!node || at <= 0) return 'Before the first key press.';
    const { focus } = node;
    let text = focus.isBody
      ? 'The keyboard is on the page itself, so the next Tab starts from the top.'
      : `The keyboard is on “${focus.name || 'an unnamed control'}”, ${focus.role ?? focus.tag}.`;
    if (node.macro !== startMacro) {
      text += ' The page has changed since it loaded, so this picture is out of date.';
    }
    return text;
  };
  // The longest caption of this replay sits invisibly under the live one, so the pane never changes
  // height mid-replay: a growing caption would push the maze below it and move the document.
  const longest = (trace?.steps ?? []).reduce((best, _, i) => {
    const text = captionAt(i + 1);
    return text.length > best.length ? text : best;
  }, captionAt(0));

  return (
    <section ref={sectionRef} className="page-pane" aria-labelledby="page-heading" data-testid="page-pane">
      <h2 id="page-heading">The page</h2>
      <p className="hint">The yellow ring shows where the keyboard is at this step.</p>
      {/* The box stays mounted (the ResizeObserver watches it); only its content swaps. */}
      <div ref={boxRef} className={styles.box} style={missing === src ? undefined : { height: height * scale }}>
        {missing === src ? (
          <p className="hint" data-testid="page-missing">
            No screenshot of this page yet.
          </p>
        ) : (
          <div className={styles.stage} style={{ width: RECORDED_WIDTH, height, transform: `scale(${scale})` }}>
            <img
              className={styles.shot}
              src={src}
              alt={`${label}, as the page loads`}
              onError={() => setMissing(src)}
            />
            {problems.map((problem) => (
              <span
                key={problem.key}
                className={styles.problem}
                data-testid="page-problem"
                style={{ left: problem.x - 24, top: problem.y - 24, width: problem.w + 48, height: problem.h + 48 }}
              >
                <span className={styles.problemLabel}>{problem.label}</span>
              </span>
            ))}
            {rect ? (
              <span
                className={styles.ring}
                data-testid="page-ring"
                data-reduced-motion={reducedMotion ? 'true' : 'false'}
                style={{ left: rect.x - 8, top: rect.y - 8, width: rect.w + 16, height: rect.h + 16 }}
              />
            ) : null}
          </div>
        )}
      </div>
      <div className={styles.captions}>
        <p className="hint" data-testid="page-caption">
          {captionAt(step)}
        </p>
        <p className="hint" aria-hidden="true">
          {longest}
        </p>
      </div>
      {unboxed.map((text) => (
        <p key={text} className="hint" data-testid="page-unboxed">
          {text}
        </p>
      ))}
    </section>
  );
}
