/** Wait until `atSecond` past the minute, then the same mark a minute later. */
export function msUntilMinuteMark(now = Date.now(), atSecond = 5): number {
  const sec = Math.floor(now / 1000) % 60;
  const ms = now % 1000;
  let waitSec = atSecond - sec;
  if (waitSec < 0 || (waitSec === 0 && ms > 200)) waitSec += 60;
  const wait = waitSec * 1000 - ms;
  return wait > 0 ? wait : 60_000;
}
