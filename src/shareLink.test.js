import { format } from "date-fns";

import {
  readShareObject,
  shareObjectToState,
  stateToShareObject,
  shareObjectToQuery,
  buildShareUrl,
} from "./shareLink";

const COLOUR_IDS = [
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "pink",
  "brown",
];
let nextId = 0;
const OPTIONS = {
  colourIds: COLOUR_IDS,
  legendIds: [...COLOUR_IDS, "mute"],
  maxMonths: 24,
  makeId: () => `id-${nextId++}`,
};

const parse = function (search, hash = "") {
  const found = readShareObject(search, hash, COLOUR_IDS);
  if (!found) return null;
  const { state, problems } = shareObjectToState(found.object, OPTIONS);
  return { state, problems: [...found.problems, ...problems] };
};

describe("reading a link", () => {
  test("returns null when the address has no calendar", () => {
    expect(parse("")).toBeNull();
    expect(parse("?utm_source=x")).toBeNull();
  });

  test("reads readable query params", () => {
    const { state, problems } = parse(
      "?start=2027-01-01&months=3&red=2027-01-10..2027-01-12,2027-02-03" +
        "&mute=2027-01-11&legend.red=Trip&note=2027-01-12~Flight+to+Sydney" +
        "&every=8w&today=1",
    );

    expect(problems).toEqual([]);
    expect(format(state.start, "yyyy-MM-dd")).toBe("2027-01-01");
    expect(state.count).toBe(3);
    expect(state.marks).toEqual({
      "2027-01-10": { color: "red" },
      "2027-01-11": { color: "red", muted: true },
      "2027-01-12": { color: "red" },
      "2027-02-03": { color: "red" },
    });
    expect(state.legend).toEqual({ red: "Trip" });
    expect(state.notes).toEqual([
      { id: expect.any(String), date: "2027-01-12", text: "Flight to Sydney" },
    ]);
    expect(state.intervalsEnabled).toBe(true);
    expect(state.intervalValue).toBe(8);
    expect(state.intervalUnit).toBe("weeks");
    expect(state.showToday).toBe(true);
    expect(state.showNotes).toBe(true);
    expect(state.showLegend).toBe(true);
  });

  test("reads #data= JSON", () => {
    const json = JSON.stringify({
      colours: { blue: ["2027-03-01..2027-03-02"] },
      notes: [{ date: "2027-05-20", text: "Return" }],
    });
    const { state, problems } = parse("", `#data=${encodeURIComponent(json)}`);

    expect(problems).toEqual([]);
    expect(Object.keys(state.marks)).toEqual(["2027-03-01", "2027-03-02"]);
    expect(state.notes[0].text).toBe("Return");
  });

  test("without start or months, covers the dates given", () => {
    const { state } = parse("?green=2027-03-15&note=2027-06-02~Done");
    expect(format(state.start, "yyyy-MM-dd")).toBe("2027-03-01");
    expect(state.count).toBe(3);
  });

  test("reports bad parts and keeps the good ones", () => {
    const { state, problems } = parse(
      "?red=2027-13-01,2027-01-05&note=no-tilde&every=often&months=99",
    );
    expect(Object.keys(state.marks)).toEqual(["2027-01-05"]);
    expect(state.count).toBe(24);
    expect(problems).toHaveLength(3);
  });

  test("repeated colour and mute params add up", () => {
    const { state } = parse(
      "?red=2027-01-01&red=2027-01-03&mute=2027-01-05&mute=2027-01-06",
    );
    expect(Object.keys(state.marks).sort()).toEqual([
      "2027-01-01",
      "2027-01-03",
      "2027-01-05",
      "2027-01-06",
    ]);
  });

  test("reports invalid JSON", () => {
    const { problems } = parse("", "#data=%7Bnope");
    expect(problems).toEqual(["The data= value is not valid JSON"]);
  });
});

describe("making a link", () => {
  const state = {
    startKey: "2027-01-01",
    count: 2,
    marks: {
      "2027-01-10": { color: "red" },
      "2027-01-11": { color: "red", muted: true },
      "2027-01-12": { color: "red" },
      "2027-01-20": { muted: true },
    },
    notes: [{ id: "a", date: "2027-01-12", text: "Flight, 8am" }],
    legend: { red: "Trip" },
    intervalsEnabled: true,
    intervalStep: 2,
    intervalUnit: "weeks",
    showToday: false,
  };

  test("joins consecutive days into ranges", () => {
    const object = stateToShareObject(state, COLOUR_IDS);
    expect(object.colours).toEqual({ red: ["2027-01-10..2027-01-12"] });
    expect(object.mute).toEqual(["2027-01-11", "2027-01-20"]);
    expect(object.every).toBe("2w");
  });

  test("builds a readable query", () => {
    const query = shareObjectToQuery(stateToShareObject(state, COLOUR_IDS));
    expect(query).toBe(
      "start=2027-01-01&months=2&red=2027-01-10..2027-01-12" +
        "&mute=2027-01-11,2027-01-20&every=2w&legend.red=Trip" +
        "&note=2027-01-12~Flight,+8am",
    );
  });

  test("a copied link reads back to the same calendar", () => {
    const url = new URL(
      buildShareUrl("https://x.test/", stateToShareObject(state, COLOUR_IDS)),
    );
    const { state: back, problems } = parse(url.search, url.hash);
    expect(problems).toEqual([]);
    expect(back.marks).toEqual(state.marks);
    expect(back.notes[0].text).toBe("Flight, 8am");
    expect(back.count).toBe(2);
  });

  test("falls back to #data= JSON for long calendars", () => {
    const notes = Array.from({ length: 80 }, (_, i) => ({
      id: String(i),
      date: "2027-01-01",
      text: `A fairly long note number ${i}`,
    }));
    const url = buildShareUrl(
      "https://x.test/",
      stateToShareObject({ ...state, notes }, COLOUR_IDS),
    );
    expect(url).toMatch(/^https:\/\/x\.test\/#data=/);
    const parsed = new URL(url);
    expect(parse(parsed.search, parsed.hash).state.notes).toHaveLength(80);
  });
});
