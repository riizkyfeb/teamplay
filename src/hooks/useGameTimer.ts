import { useCallback, useEffect, useRef, useState } from 'react';
import { sound } from '../utils/sound';

export interface GameTimerControls {
  remainingSeconds: number;
  totalSeconds: number;
  isRunning: boolean;
  isFinished: boolean;
  progress: number; // 0..1 elapsed
  start: (customSeconds?: number) => void;
  pause: () => void;
  resume: () => void;
  reset: (newTotalSeconds?: number) => void;
  adjust: (deltaSeconds: number) => void;
  setDuration: (seconds: number) => void;
}

/**
 * Timestamp-based countdown timer hook (PRD Section 10).
 * Stays accurate even when browser tab rendering slows down.
 */
export function useGameTimer(
  initialSeconds: number,
  options?: { onComplete?: () => void; soundWarning?: boolean }
): GameTimerControls {
  const [totalSeconds, setTotalSeconds] = useState(initialSeconds);
  const [remainingMs, setRemainingMs] = useState(initialSeconds * 1000);
  const [isRunning, setIsRunning] = useState(false);
  const [isFinished, setIsFinished] = useState(false);

  const endTimeRef = useRef<number | null>(null);
  const lastWarnSecRef = useRef<number | null>(null);
  const onCompleteRef = useRef(options?.onComplete);
  const soundWarning = options?.soundWarning ?? true;

  useEffect(() => {
    onCompleteRef.current = options?.onComplete;
  }, [options?.onComplete]);

  useEffect(() => {
    if (!isRunning) return;
    const tick = () => {
      if (endTimeRef.current === null) return;
      const ms = Math.max(0, endTimeRef.current - Date.now());
      setRemainingMs(ms);
      const sec = Math.ceil(ms / 1000);

      if (soundWarning && sec > 0 && sec <= 5 && lastWarnSecRef.current !== sec) {
        lastWarnSecRef.current = sec;
        sound.timerTick();
      }

      if (ms <= 0) {
        endTimeRef.current = null;
        setIsRunning(false);
        setIsFinished(true);
        if (soundWarning) sound.timerEnd();
        onCompleteRef.current?.();
      }
    };

    const interval = window.setInterval(tick, 120);
    tick();
    return () => window.clearInterval(interval);
  }, [isRunning, soundWarning]);

  const start = useCallback(
    (customSeconds?: number) => {
      const target = customSeconds !== undefined ? Math.max(1, customSeconds) : Math.max(1, Math.ceil(remainingMs / 1000) || totalSeconds);
      if (customSeconds !== undefined) {
        setTotalSeconds(target);
      }
      lastWarnSecRef.current = null;
      setIsFinished(false);
      setRemainingMs(target * 1000);
      endTimeRef.current = Date.now() + target * 1000;
      setIsRunning(true);
    },
    [remainingMs, totalSeconds]
  );

  const pause = useCallback(() => {
    if (endTimeRef.current !== null) {
      setRemainingMs(Math.max(0, endTimeRef.current - Date.now()));
      endTimeRef.current = null;
    }
    setIsRunning(false);
  }, []);

  const resume = useCallback(() => {
    if (remainingMs <= 0) return;
    endTimeRef.current = Date.now() + remainingMs;
    setIsFinished(false);
    setIsRunning(true);
  }, [remainingMs]);

  const reset = useCallback(
    (newTotalSeconds?: number) => {
      const next = Math.max(1, newTotalSeconds ?? totalSeconds);
      endTimeRef.current = null;
      lastWarnSecRef.current = null;
      setTotalSeconds(next);
      setRemainingMs(next * 1000);
      setIsRunning(false);
      setIsFinished(false);
    },
    [totalSeconds]
  );

  const adjust = useCallback(
    (deltaSeconds: number) => {
      const deltaMs = deltaSeconds * 1000;
      if (isRunning && endTimeRef.current !== null) {
        const nextEnd = Math.max(Date.now() + 1000, endTimeRef.current + deltaMs);
        endTimeRef.current = nextEnd;
        const nextRem = nextEnd - Date.now();
        setRemainingMs(nextRem);
        setTotalSeconds((t) => Math.max(t, Math.ceil(nextRem / 1000)));
      } else {
        setRemainingMs((prev) => {
          const next = Math.max(5000, prev + deltaMs);
          setTotalSeconds((t) => Math.max(t, Math.ceil(next / 1000)));
          return next;
        });
      }
      setIsFinished(false);
    },
    [isRunning]
  );

  const setDuration = useCallback((seconds: number) => {
    const clean = Math.max(5, Math.min(1800, Math.round(seconds)));
    endTimeRef.current = null;
    lastWarnSecRef.current = null;
    setTotalSeconds(clean);
    setRemainingMs(clean * 1000);
    setIsRunning(false);
    setIsFinished(false);
  }, []);

  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const progress = totalSeconds > 0 ? Math.min(1, Math.max(0, 1 - remainingMs / (totalSeconds * 1000))) : 0;

  return {
    remainingSeconds,
    totalSeconds,
    isRunning,
    isFinished,
    progress,
    start,
    pause,
    resume,
    reset,
    adjust,
    setDuration,
  };
}
