import { parseISO } from "date-fns";
import { buildIntervalDateKeys } from "./intervals";

const keys = function (from, rangeStart, limit, value, unit) {
  return [
    ...buildIntervalDateKeys(
      parseISO(from),
      parseISO(rangeStart),
      parseISO(limit),
      value,
      unit,
    ),
  ];
};

describe("buildIntervalDateKeys", () => {
  test("starts on the from date when it is in range", () => {
    expect(keys("2026-12-10", "2026-12-01", "2026-12-31", 8, "weeks")).toEqual([
      "2026-12-10",
    ]);
  });

  test("shows up to three repeats before the from date", () => {
    expect(keys("2026-12-10", "2026-11-01", "2026-12-31", 2, "weeks")).toEqual([
      "2026-11-12",
      "2026-11-26",
      "2026-12-10",
      "2026-12-24",
    ]);
  });

  test("walks from a from date long before the range", () => {
    expect(keys("2020-01-01", "2026-12-01", "2026-12-31", 7, "days")).toEqual([
      "2026-12-02",
      "2026-12-09",
      "2026-12-16",
      "2026-12-23",
      "2026-12-30",
    ]);
  });

  test("month repeats from the 31st don't drift", () => {
    expect(keys("2027-01-31", "2027-01-01", "2027-04-30", 1, "months")).toEqual(
      ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"],
    );
  });
});
