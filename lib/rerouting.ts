const MIN_FIXES = 3;
const MIN_CONFIRMATION_MS = 4000;
const MAX_FIX_GAP_MS = 10000;

export function createOffRouteConfirmation() {
  let firstFix: number | null = null;
  let lastFix: number | null = null;
  let fixCount = 0;

  return {
    reset() {
      firstFix = null;
      lastFix = null;
      fixCount = 0;
    },
    observe(timestamp: number) {
      if (!Number.isFinite(timestamp) || (lastFix !== null && timestamp <= lastFix)) return false;

      if (firstFix === null || (lastFix !== null && timestamp - lastFix > MAX_FIX_GAP_MS)) {
        firstFix = timestamp;
        fixCount = 0;
      }
      lastFix = timestamp;
      fixCount += 1;
      return fixCount >= MIN_FIXES && timestamp - firstFix >= MIN_CONFIRMATION_MS;
    },
  };
}
