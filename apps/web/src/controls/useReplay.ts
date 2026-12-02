import { useCallback, useEffect, useState } from 'react';
import type { Trace } from '@tabquest/core';

export type Speed = 0.5 | 1 | 2;

export interface Replay {
  /** 1-based index into `trace.steps` of the step currently shown. */
  cursor: number;
  playing: boolean;
  speed: Speed;
  toggle: () => void;
  /** Start playing without toggling, so an autoplay cannot pause a running replay by accident. */
  play: () => void;
  next: () => void;
  prev: () => void;
  goToStep: (step: number) => void;
  setSpeed: (speed: Speed) => void;
}

/** Readable at 1x; the speed select divides it. */
const BASE_MS = 900;

export function toSpeed(value: string): Speed {
  if (value === '0.5') return 0.5;
  if (value === '2') return 2;
  return 1;
}

/**
 * Replay clock shared by the controls, the trace list, the maze slot and the live region.
 * `cursor` is a 1-based position in `trace.steps` (the recorder writes them dense and ordered,
 * and each step's own `i` is what the UI displays). Steps advance on one timer per step — never
 * an interval — and every way of cueing a step (arrows, Step forward/back, a finding's jump link)
 * pauses playback, so a judge stepping by hand is never overtaken by the clock.
 */
export function useReplay(trace: Trace | null): Replay {
  const count = trace?.steps.length ?? 0;
  const [cursor, setCursor] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeedState] = useState<Speed>(1);

  // A different trace is a different story: start at step 1, paused.
  useEffect(() => {
    setCursor(1);
    setPlaying(false);
  }, [trace]);

  const goToStep = useCallback(
    (step: number) => {
      const wanted = Number.isFinite(step) ? Math.trunc(step) : 1;
      setCursor(Math.min(Math.max(wanted, 1), Math.max(count, 1)));
      setPlaying(false);
    },
    [count],
  );

  const next = useCallback(() => {
    setPlaying(false);
    setCursor((current) => (count > 0 ? Math.min(current + 1, count) : 1));
  }, [count]);

  const prev = useCallback(() => {
    setPlaying(false);
    setCursor((current) => Math.max(current - 1, 1));
  }, []);

  const play = useCallback(() => {
    if (count === 0) return;
    // Summon at the end replays from the top instead of doing nothing.
    setCursor((current) => (current >= count ? 1 : current));
    setPlaying(true);
  }, [count]);

  const toggle = useCallback(() => {
    if (count === 0) return;
    if (playing) {
      setPlaying(false);
      return;
    }
    play();
  }, [count, playing, play]);

  const setSpeed = useCallback((value: Speed) => setSpeedState(value), []);

  useEffect(() => {
    if (!playing) return;
    if (count === 0 || cursor >= count) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(
      () => {
        setCursor((current) => Math.min(current + 1, count));
      },
      Math.round(BASE_MS / speed),
    );
    return () => window.clearTimeout(id);
  }, [playing, cursor, speed, count]);

  return { cursor, playing, speed, toggle, play, next, prev, goToStep, setSpeed };
}
