import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  format,
} from "date-fns";

export const normaliseIntervalValue = function (value) {
  return Math.max(1, Math.floor(Number(value)) || 1);
};

// how many repeats to show before the interval's from date
//
export const PAST_INTERVALS = 3;

// The n-th repeat after from (negative n goes back). Each repeat is
// counted from from itself, so month repeats from the 31st don't drift.
//
const nthInterval = function (from, n, step, unit) {
  if (unit === "days") return addDays(from, n * step);
  if (unit === "months") return addMonths(from, n * step);
  return addWeeks(from, n * step);
};

// The first repeat worth walking from: PAST_INTERVALS before from, or
// the last one before rangeStart when from is long before it.
//
const firstIntervalIndex = function (from, rangeStart, step, unit) {
  const gap =
    unit === "months"
      ? differenceInCalendarMonths(rangeStart, from)
      : differenceInCalendarDays(rangeStart, from) / (unit === "days" ? 1 : 7);
  return Math.max(-PAST_INTERVALS, Math.floor(gap / step) - 1);
};

export const buildIntervalDateKeys = function (
  from,
  rangeStart,
  limit,
  value,
  unit,
) {
  const keys = new Set();
  const step = normaliseIntervalValue(value);
  let n = firstIntervalIndex(from, rangeStart, step, unit);
  let cursor = nthInterval(from, n, step, unit);
  // safety cap so a bad value/unit combo can't spin forever
  //
  let guard = 0;

  while (cursor <= limit && guard < 1000) {
    if (cursor >= rangeStart) keys.add(format(cursor, "yyyy-MM-dd"));
    n++;
    cursor = nthInterval(from, n, step, unit);
    guard++;
  }

  return keys;
};
