"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

type ClockState = {
  clockSeconds: number;
  runningSince: string | null;
  serverNow: string;
};

function format(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes.toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function useElapsedSeconds({ clockSeconds, runningSince, serverNow }: ClockState, limitSeconds: number): number {
  const [offset] = useState(() => Date.now() - new Date(serverNow).getTime());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!runningSince) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [runningSince]);

  const running = runningSince ? Math.max(0, Math.floor((now - offset - new Date(runningSince).getTime()) / 1000)) : 0;
  return Math.min(limitSeconds, clockSeconds + running);
}

type MatchClockProps = ClockState & {
  half: number;
  halfMinutes: number;
  className?: string;
  onLimit?: () => Promise<void>;
};

export function MatchClock({ half, halfMinutes, className, onLimit, ...clock }: MatchClockProps) {
  const limit = half * halfMinutes * 60;
  const elapsed = useElapsedSeconds(clock, limit);
  const reached = clock.runningSince !== null && elapsed >= limit;
  const reported = useRef<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (!reached || !onLimit || reported.current === clock.runningSince) return;
    reported.current = clock.runningSince;
    startTransition(() => onLimit());
  }, [reached, onLimit, clock.runningSince]);

  return (
    <span
      className={className}
      data-laeuft={clock.runningSince !== null && !reached}
      data-abgelaufen={elapsed >= limit}
      role="timer"
      aria-live="off"
    >
      {format(elapsed)}
    </span>
  );
}

type FinishGateProps = ClockState & {
  limitSeconds: number;
  lastHalf: boolean;
  ready: ReactNode;
  early: ReactNode;
};

export function FinishGate({ limitSeconds, lastHalf, ready, early, ...clock }: FinishGateProps) {
  const elapsed = useElapsedSeconds(clock, limitSeconds);
  return lastHalf && elapsed >= limitSeconds ? ready : early;
}
