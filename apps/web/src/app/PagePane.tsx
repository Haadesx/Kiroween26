import type { Trace } from '@tabquest/core';
import { useEffect, useRef, useState, type Ref } from 'react';

import { findStartNode, nodeAtStep } from '../maze/layout';

import styles from './PagePane.module.css';

/** The explorer records every page at this width (packages/explorer/src/reset.ts), and node rects
 *  are in that page's document coordinates, so the frame is drawn at this width and scaled down. */
const RECORDED_WIDTH = 1280;
const PROBLEM = { trap: 'Keyboard trap', blocked: 'Blocked', 'focus-lost': 'Focus lost' } as const;

export interface PagePaneProps {
  trace: Trace | null;
  /** 1-based replay step, as the maze takes it. */
  step: number;
  src: string;
  label: string;
  reducedMotion: boolean;
  /** Lets the shell start autoplay when this pane, the top of the replay stage, comes on screen. */
  sectionRef?: Ref<HTMLElement>;
}

/**
 * The page itself, beside the maze: the real fixture or library page in a frame, with a ring on the
 * control focus stands on at the current replay step. It is look-only (`inert`), so the visitor's
 * keyboard can never be trapped by the page on show; "Try it yourself" and Possess are the ways in.
 * The ring is drawn only while the page is still in the state it loaded in: once a dialog opens,
 * the frame no longer shows what the explorer saw, and the caption says so instead.
 */
export function PagePane({ trace, step, src, label, reducedMotion, sectionRef }: PagePaneProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(640);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setBoxWidth(box.clientWidth));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const nodes = trace ? Object.values(trace.nodes) : [];
  // Crop to the part of the page the explorer reached, plus a margin: these pages are laid out for a
  // 1280px window, and most of that width is empty on small pages. The frame itself stays 1280px
  // wide so the page lays out exactly as it did when recorded.
  const rects = nodes.flatMap(({ focus }) => (focus.rect ? [focus.rect] : []));
  const width = Math.min(RECORDED_WIDTH, Math.max(720, ...rects.map((r) => r.x + r.w + 160)));
  const height = Math.max(420, ...rects.map((r) => r.y + r.h + 140));
  const scale = boxWidth / width;
  const startId = trace ? findStartNode(trace) : null;
  const startMacro = trace && startId ? trace.nodes[startId]?.macro : undefined;
  const currentId = trace ? nodeAtStep(trace, step) : null;
  const current = trace && currentId ? trace.nodes[currentId] : undefined;
  const rect = current !== undefined && current.macro === startMacro ? current.focus.rect : null;

  // Each problem the explorer found, boxed where it sits on the page as loaded. The replay route
  // often goes around the problem (it is the route that completes), so the box shows where it is.
  const problems = (trace?.findings ?? []).flatMap((finding, index) => {
    if (!(finding.kind in PROBLEM)) return [];
    const found = finding.nodes.flatMap((id) => {
      const node = trace?.nodes[id];
      return node && node.macro === startMacro && node.focus.rect ? [node.focus.rect] : [];
    });
    if (found.length === 0) return [];
    const x = Math.min(...found.map((r) => r.x));
    const y = Math.min(...found.map((r) => r.y));
    const right = Math.max(...found.map((r) => r.x + r.w));
    const bottom = Math.max(...found.map((r) => r.y + r.h));
    return [{ key: index, label: PROBLEM[finding.kind as keyof typeof PROBLEM], x, y, w: right - x, h: bottom - y }];
  });

  const captionAt = (at: number): string => {
    const id = trace ? nodeAtStep(trace, at) : null;
    const node = trace && id ? trace.nodes[id] : undefined;
    if (!node || at <= 0) return 'Before the first key press.';
    const { focus } = node;
    let text = focus.isBody
      ? 'Focus: the page itself. Nothing is focused, so the next Tab starts over.'
      : `Focus: “${focus.name || 'unnamed'}” ${focus.role ?? focus.tag}.`;
    if (node.macro !== startMacro) {
      text += ' The page has changed since it loaded (a dialog opened), so the frame shows its first state.';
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
    <section
      ref={sectionRef}
      className={`page-pane ${styles.pane}`}
      aria-labelledby="page-heading"
      data-testid="page-pane"
    >
      <h2 id="page-heading">The page</h2>
      <div ref={boxRef} className={styles.box} style={{ height: height * scale }}>
        <div
          className={styles.stage}
          style={{ width: RECORDED_WIDTH, height, transform: `scale(${scale})` }}
          inert
          aria-hidden="true"
        >
          <iframe className={styles.frame} src={src} title={`${label}, look only`} tabIndex={-1} loading="lazy" />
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
      </div>
      <div className={styles.captions}>
        <p className="hint" data-testid="page-caption">
          {captionAt(step)}
        </p>
        <p className="hint" aria-hidden="true">
          {longest}
        </p>
      </div>
    </section>
  );
}
