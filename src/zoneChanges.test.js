import {
  describeZoneChange,
  formatShift,
  isTimeZone,
  zoneOffsetMinutes,
} from "./zoneChanges";

describe("time zone changes", () => {
  test("offsets follow daylight saving on the date", () => {
    expect(zoneOffsetMinutes("Europe/London", "2026-12-20")).toBe(0);
    expect(zoneOffsetMinutes("Europe/London", "2026-07-01")).toBe(60);
    expect(zoneOffsetMinutes("Pacific/Auckland", "2026-12-21")).toBe(780);
    expect(zoneOffsetMinutes("Asia/Kolkata", "2026-12-21")).toBe(330);
  });

  test("describes the change with the clock shift", () => {
    expect(
      describeZoneChange({
        date: "2026-12-21",
        from: "Asia/Hong_Kong",
        to: "Pacific/Auckland",
      }),
    ).toBe("Hong Kong → Auckland, +5 h");
    expect(
      describeZoneChange({
        date: "2027-01-20",
        from: "Pacific/Auckland",
        to: "America/Los_Angeles",
      }),
    ).toBe("Auckland → Los Angeles, -21 h");
  });

  test("formats shifts with minutes", () => {
    expect(formatShift(330)).toBe("+5 h 30 m");
    expect(formatShift(-60)).toBe("-1 h");
    expect(formatShift(0)).toBe("no change");
  });

  test("rejects unknown zones", () => {
    expect(isTimeZone("Pacific/Auckland")).toBe(true);
    expect(isTimeZone("Mars/Base")).toBe(false);
    expect(isTimeZone("")).toBe(false);
  });
});
