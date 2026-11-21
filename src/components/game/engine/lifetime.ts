// The world's timers, tied to its lifetime: everything scheduled is cleared when it ends,
// and long sequences (fades, the welcome walk) check `cancelled` between steps.

export type Lifetime = {
  /** setTimeout that's cleared when the world ends. */
  later(fn: () => void, ms: number): void;
  sleep(ms: number): Promise<void>;
  readonly cancelled: boolean;
  end(): void;
};

export function lifetime(): Lifetime {
  let cancelled = false;
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };
  return {
    later,
    sleep: (ms) => new Promise<void>((res) => later(res, ms)),
    get cancelled() {
      return cancelled;
    },
    end() {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    },
  };
}
