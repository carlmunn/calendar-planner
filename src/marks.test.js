import { applyToolToRange, linkEnds, mutePastDates } from "./marks";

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

describe("tints and links", () => {
  test("a tint tool paints the colour's lighter shade", () => {
    const result = applyToolToRange({}, "2027-01-02", "2027-01-02", "red-tint");
    expect(result["2027-01-02"]).toEqual({ color: "red", tint: true });
  });

  test("the plain colour replaces its tint instead of clearing it", () => {
    const marks = { "2027-01-02": { color: "red", tint: true } };
    const result = applyToolToRange(marks, "2027-01-02", "2027-01-02", "red");
    expect(result["2027-01-02"]).toEqual({ color: "red" });
  });

  test("clicking the same tint again clears it", () => {
    const marks = { "2027-01-02": { color: "red", tint: true } };
    const result = applyToolToRange(
      marks,
      "2027-01-02",
      "2027-01-02",
      "red-tint",
    );
    expect(result["2027-01-02"]).toBeUndefined();
  });

  test("a link replaces a colour and keeps muted", () => {
    const marks = { "2027-01-02": { color: "red", muted: true } };
    const result = applyToolToRange(marks, "2027-01-02", "2027-01-02", "link");
    expect(result["2027-01-02"]).toEqual({ link: true, muted: true });
  });

  test("a colour replaces a link", () => {
    const marks = { "2027-01-02": { link: true } };
    const result = applyToolToRange(marks, "2027-01-02", "2027-01-02", "blue");
    expect(result["2027-01-02"]).toEqual({ color: "blue" });
  });

  test("range mutes skip link days", () => {
    const marks = { "2027-01-02": { link: true } };
    const result = applyToolToRange(marks, "2027-01-01", "2027-01-03", "mute");
    expect(result["2027-01-02"]).toEqual({ link: true });
    expect(result["2027-01-01"]).toEqual({ muted: true });
  });

  test("a link blends between the days either side", () => {
    const marks = {
      "2027-01-01": { color: "red" },
      "2027-01-03": { color: "blue", tint: true },
    };
    expect(linkEnds(marks, "2027-01-01", "2027-01-03")).toEqual({
      from: { color: "red", tint: false },
      to: { color: "blue", tint: true },
    });
    expect(linkEnds({}, "2027-01-01", "2027-01-03")).toEqual({
      from: null,
      to: null,
    });
  });
});
