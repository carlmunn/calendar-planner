import { format } from "date-fns";

import { readCompressedHash } from "./linkCompression";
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
    expect(state.showNotes).toBe(false);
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

  test("reads time zone changes", () => {
    const { state, problems } = parse(
      "?tz=2026-12-21~Asia/Hong_Kong~Pacific/Auckland" +
        "&tz=2026-12-20~Europe/London~Asia/Hong_Kong&tz=2026-12-22~Mars/Base~UTC",
    );
    expect(problems).toHaveLength(1);
    expect(state.zones.map(({ date, from, to }) => [date, from, to])).toEqual([
      ["2026-12-21", "Asia/Hong_Kong", "Pacific/Auckland"],
      ["2026-12-20", "Europe/London", "Asia/Hong_Kong"],
    ]);
    expect(state.showZones).toBe(false);
    expect(format(state.start, "yyyy-MM-dd")).toBe("2026-12-01");
  });

  test("reads short dates against the date before", () => {
    const { state, problems } = parse(
      "?yellow=2026-12-03..04,08,24..25,30,2027-01-02..03",
    );
    expect(problems).toEqual([]);
    expect(Object.keys(state.marks).sort()).toEqual([
      "2026-12-03",
      "2026-12-04",
      "2026-12-08",
      "2026-12-24",
      "2026-12-25",
      "2026-12-30",
      "2027-01-02",
      "2027-01-03",
    ]);
  });

  test("a short range end before its start rolls forward", () => {
    const { state } = parse("?red=2026-12-30..01-02&blue=2026-01-31..02");
    const keys = Object.keys(state.marks).sort();
    expect(keys).toEqual([
      "2026-01-31",
      "2026-02-01",
      "2026-02-02",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  test("a short date needs a full date before it", () => {
    const { problems } = parse("?red=04,2026-12-05");
    expect(problems).toEqual(['Not a date or range: "04"']);
  });

  test("still reads the older date~From>To time zone form", () => {
    const { state } = parse("?tz=2026-12-21~Asia/Hong_Kong%3EPacific/Auckland");
    expect(state.zones[0]).toMatchObject({ from: "Asia/Hong_Kong" });
  });

  test("cuts notes over the length limit", () => {
    const long = "x".repeat(250);
    const { state, problems } = parse(`?note=2027-01-01~${long}`);
    expect(state.notes[0].text).toHaveLength(200);
    expect(problems).toEqual(["Note on 2027-01-01 cut to 200 characters"]);
  });

  test("reports a damaged #z= link", async () => {
    const inflated = await readCompressedHash("#z=not-really-deflate");
    expect(readShareObject("", "#z=x", COLOUR_IDS, inflated).problems).toEqual([
      "The z= value is damaged or incomplete",
    ]);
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
    intervalFromKey: "2027-01-05",
    showToday: false,
  };

  test("time zone changes survive a round trip", () => {
    const zones = [
      {
        id: "z",
        date: "2026-12-21",
        from: "Asia/Hong_Kong",
        to: "Pacific/Auckland",
      },
    ];
    const query = shareObjectToQuery(
      stateToShareObject({ ...state, zones }, COLOUR_IDS),
    );
    expect(query).toContain("tz=2026-12-21~Asia/Hong_Kong~Pacific/Auckland");
    const back = parse(`?${query}`).state.zones;
    expect(back[0]).toMatchObject({
      date: "2026-12-21",
      to: "Pacific/Auckland",
    });
  });

  test("joins consecutive days into ranges", () => {
    const object = stateToShareObject(state, COLOUR_IDS);
    expect(object.colours).toEqual({ red: ["2027-01-10..12"] });
    expect(object.mute).toEqual(["2027-01-11", "20"]);
    expect(object.every).toBe("2w");
    expect(object.from).toBe("2027-01-05");
  });

  test("reads the interval's own start date", () => {
    const { state: back } = parse("?start=2027-01-01&every=2w&from=2027-01-05");
    expect(format(back.intervalFrom, "yyyy-MM-dd")).toBe("2027-01-05");
  });

  test("builds a readable query", () => {
    const query = shareObjectToQuery(stateToShareObject(state, COLOUR_IDS));
    expect(query).toBe(
      "start=2027-01-01&months=2&red=2027-01-10..12" +
        "&mute=2027-01-11,20&every=2w&from=2027-01-05&legend.red=Trip" +
        "&note=2027-01-12~Flight,+8am",
    );
  });

  test("a copied link reads back to the same calendar", async () => {
    const url = new URL(
      await buildShareUrl(
        "https://x.test/",
        stateToShareObject(state, COLOUR_IDS),
      ),
    );
    const inflated = await readCompressedHash(url.hash);
    const found = readShareObject(url.search, url.hash, COLOUR_IDS, inflated);
    const { state: back, problems } = shareObjectToState(found.object, OPTIONS);
    expect(problems).toEqual([]);
    expect(back.marks).toEqual(state.marks);
    expect(back.notes[0].text).toBe("Flight, 8am");
    expect(back.count).toBe(2);
  });

  test("uses a compressed #z= link for long calendars", async () => {
    const notes = Array.from({ length: 80 }, (_, i) => ({
      id: String(i),
      date: "2027-01-01",
      text: `A fairly long note number ${i}`,
    }));
    const url = await buildShareUrl(
      "https://x.test/",
      stateToShareObject({ ...state, notes }, COLOUR_IDS),
    );
    expect(url).toMatch(/^https:\/\/x\.test\/#z=[\w-]+$/);
    const parsed = new URL(url);
    const inflated = await readCompressedHash(parsed.hash);
    const found = readShareObject(
      parsed.search,
      parsed.hash,
      COLOUR_IDS,
      inflated,
    );
    const back = shareObjectToState(found.object, OPTIONS).state;
    expect(back.notes).toHaveLength(80);
    expect(url.length).toBeLessThan(
      JSON.stringify(stateToShareObject({ ...state, notes }, COLOUR_IDS))
        .length,
    );
  });
});

describe("tints and links in links", () => {
  test("round trip through a readable query", () => {
    const marks = {
      "2027-01-10": { color: "red" },
      "2027-01-11": { link: true },
      "2027-01-12": { color: "blue", tint: true, muted: true },
    };
    const query = shareObjectToQuery(
      stateToShareObject(
        { startKey: "2027-01-01", count: 1, marks, notes: [], legend: {} },
        COLOUR_IDS,
      ),
    );
    expect(query).toContain("blue-tint=2027-01-12");
    expect(query).toContain("link=2027-01-11");
    expect(parse(`?${query}`).state.marks).toEqual(marks);
  });
});
