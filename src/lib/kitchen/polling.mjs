// How often each kitchen screen asks the server for news, in one place (plain ESM, so the screens and the tests share it).
// Why: every poll is one serverless request. A screen that polls at full speed all day, including slow hours and nights,
// is what uses up a hosting plan. So: fast while there is something to watch, slower when the board is empty, and a long
// idle screen stops by itself until somebody taps it.
//
//   busyMs        pace while at least one order is open (the kitchen is working)
//   idleMs        pace while nothing is open (the next order is noticed within this long)
//   pauseAfterMs  stop polling after this long with nothing open AND nobody touching the screen. 0 = never stop.
export const POLL = Object.freeze({
  cook: Object.freeze({ busyMs: 4000, idleMs: 8000, pauseAfterMs: 3 * 3600e3 }),      // kitchen staff screen: new orders must ring quickly
  viewer: Object.freeze({ busyMs: 6000, idleMs: 20000, pauseAfterMs: 30 * 60e3 }),   // owner / manager watching the kitchen page
  counter: Object.freeze({ busyMs: 6000, idleMs: 60000, pauseAfterMs: 0 }),          // status strip on Take Orders (refreshes at once when an order is placed)
});

/** After a failed request the screen retries at the fast pace, so a dropped connection is noticed and healed quickly. */
export const nextDelay = (poll, { hasOpen, failing = false }) => (hasOpen || failing ? poll.busyMs : poll.idleMs);

/** True when the screen should stop polling: nothing open, and nobody has touched it for pauseAfterMs. */
export const shouldPause = (poll, { hasOpen, idleForMs }) => poll.pauseAfterMs > 0 && !hasOpen && idleForMs >= poll.pauseAfterMs;

export const STALE_MS = 15000;

/** How old the last good answer may be before the red "Not connected" bar shows: tight while orders are open, relaxed when the board is quiet. */
export const staleAfterMs = (poll, { hasOpen }) => (hasOpen ? STALE_MS : Math.max(STALE_MS, poll.idleMs * 2 + 5000));
