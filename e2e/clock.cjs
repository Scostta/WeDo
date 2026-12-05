// The e2e clock: every process (the test runner's seed, the Next server and
// the browser pages) sees the same virtual time, «real time + offset», with the
// offset chosen so that the run starts at 12:00 in Madrid today (see
// playwright.config.ts). The seed has tasks today at 18:30 and 21:00: without
// this they'd become overdue in the evening and the tests would depend on the
// time they're run.

/** Replaces the global Date with one that is `offset` ms ahead (or behind). Also runs in the browser. */
function shiftClock(offset) {
  const RealDate = Date;
  function ShiftedDate(...args) {
    const now = RealDate.now() + offset;
    if (!new.target) return new RealDate(now).toString();
    return args.length === 0 ? new RealDate(now) : new RealDate(...args);
  }
  ShiftedDate.prototype = RealDate.prototype;
  ShiftedDate.now = () => RealDate.now() + offset;
  ShiftedDate.parse = RealDate.parse;
  ShiftedDate.UTC = RealDate.UTC;
  globalThis.Date = ShiftedDate;
}

module.exports = { shiftClock };

// Loaded with `node --require` by the e2e web server (E2E_CLOCK_PRELOAD=1).
const offset = Number(process.env.E2E_CLOCK_OFFSET_MS || 0);
if (process.env.E2E_CLOCK_PRELOAD === "1" && offset) shiftClock(offset);
