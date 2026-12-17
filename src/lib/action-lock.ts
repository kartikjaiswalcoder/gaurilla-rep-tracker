/** Claim synchronously, before React renders a disabled button. */
export function claimAction(lock: { current: boolean }): boolean {
  if (lock.current) return false;
  lock.current = true;
  return true;
}