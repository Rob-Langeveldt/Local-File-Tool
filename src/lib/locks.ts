/** Moet gelijk blijven aan public.lock_timeout() in de database. */
export const LOCK_TIMEOUT_MS = 2 * 60 * 1000;

/** Een vergrendeling telt zolang de houder recent een hartslag stuurde. */
export function isLockActive(heartbeatAt: string): boolean {
  return Date.now() - new Date(heartbeatAt).getTime() < LOCK_TIMEOUT_MS;
}
