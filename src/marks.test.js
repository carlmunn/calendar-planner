import { applyToolToRange, mutePastDates } from "./marks";

describe("muting", () => {
  const intervals = new Set(["2027-01-03"]);
  const marks = { "2027-01-02": { color: "red" } };

  test("a single click mutes a coloured date and keeps its colour", () => {
    const result = applyToolToRange(marks, "2027-01-02", "2027-01-02", "mute");
    expect(result["2027-01-02"]).toEqual({ color: "red", muted: true });
  });

  test("a single click mutes an interval date", () => {
    const result = applyToolToRange(
      {},
      "2027-01-03",
      "2027-01-03",
      "mute",
      intervals,
    );
    expect(result["2027-01-03"]).toEqual({ muted: true });
  });

  test("a range skips coloured and interval dates", () => {
    const result = applyToolToRange(
      marks,
      "2027-01-01",
      "2027-01-04",
      "mute",
      intervals,
    );
    expect(result).toEqual({
      "2027-01-01": { muted: true },
      "2027-01-02": { color: "red" },
      "2027-01-04": { muted: true },
    });
  });

  test("unmuting a range clears every date in it", () => {
    const muted = {
      "2027-01-01": { muted: true },
      "2027-01-02": { color: "red", muted: true },
    };
    const result = applyToolToRange(muted, "2027-01-01", "2027-01-02", "mute");
    expect(result).toEqual({ "2027-01-02": { color: "red" } });
  });

  test("mute past dates skips coloured and interval dates", () => {
    const result = mutePastDates(
      marks,
      "2027-01-01",
      "2027-01-31",
      intervals,
      new Date(2027, 0, 5),
    );
    expect(Object.keys(result).sort()).toEqual([
      "2027-01-01",
      "2027-01-02",
      "2027-01-04",
    ]);
    expect(result["2027-01-02"]).toEqual({ color: "red" });
  });
});
