// How many folders the browser uploads at once.
// It adds a lane while the total speed (bytes per second over all lanes) keeps improving,
// takes the lane back when it does not, and steps down at the first failed or refused upload.
// Folders differ in size, so it compares bytes per second, never the time of one folder.
export function createLanes({ min = 2, start = 3, max = 6, window = 4, gain = 1.08, hold = 24 } = {}) {
  let allowed = Math.min(max, Math.max(min, start));
  let before = allowed; // the lane count that the last measured speed belongs to
  let beforeRate = 0;
  let began = 0, bytes = 0, count = 0;
  let ceiling = max, ceilingFor = 0;
  return {
    get allowed() { return allowed; },
    // call once for every finished folder: its size, whether it went through cleanly, and the time now
    finish({ size = 0, ok = true, now = Date.now(), startedAt = now }) {
      if (!ok) {
        // busy or failed: one lane less, and do not climb back for a while
        ceiling = Math.max(min, allowed - 1);
        ceilingFor = hold;
        allowed = ceiling;
        before = allowed; beforeRate = 0; began = 0; bytes = 0; count = 0;
        return allowed;
      }
      if (ceilingFor > 0 && --ceilingFor === 0) ceiling = max;
      if (!began) began = startedAt;
      bytes += size;
      count++;
      if (count < Math.max(window, allowed * 2)) return allowed;
      const rate = bytes / Math.max(1, now - began);
      if (allowed > before && beforeRate && rate < beforeRate * gain) {
        // the extra lane did not make it faster: go back and stay there for a while
        ceiling = before;
        ceilingFor = hold;
        allowed = before;
        beforeRate = rate;
      } else {
        before = allowed;
        beforeRate = rate;
        if (allowed < Math.min(max, ceiling)) allowed++;
      }
      began = now; bytes = 0; count = 0;
      return allowed;
    },
  };
}
