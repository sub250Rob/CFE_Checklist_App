/** A clock that moves only when told to. */
export function fakeClock(start: number) {
  let time = start;
  let timers: { due: number; run: () => void }[] = [];
  // Lets everything already under way finish.
  const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

  return {
    now: () => time,
    setTimer(run: () => void, ms: number) {
      const timer = { due: time + ms, run };
      timers.push(timer);
      return () => void (timers = timers.filter((t) => t !== timer));
    },
    /** Time passes during something else, without running timers. */
    pass: (ms: number) => void (time += ms),
    async advance(ms: number) {
      const end = time + ms;
      for (;;) {
        await settle();
        const [next] = timers.filter((t) => t.due <= end).sort((a, b) => a.due - b.due);
        if (!next) break;
        timers = timers.filter((t) => t !== next);
        time = Math.max(time, next.due);
        next.run();
      }
      time = end;
    },
    pending: () => timers.length,
    /** As when the app is closed. */
    dropTimers: () => void (timers = []),
  };
}
