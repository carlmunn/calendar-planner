import {
  addDays,
  differenceInCalendarMonths,
  format,
  isValid,
  parseISO,
  startOfMonth,
} from "date-fns";

import { buildMark, dateKeysBetween, setMarkForDate } from "./marks";

// A shared calendar has one shape, the "share object", whether it comes
// from readable query params or from JSON in #data= (see public/llms.txt):
//
//   {
//     start: "2027-01-01", months: 6,
//     colours: { red: ["2027-01-10..2027-01-20", "2027-02-03"] },
//     mute: ["2027-02-01..2027-02-07"],
//     notes: [{ date: "2027-01-12", text: "Flight" }],
//     legend: { red: "Travel", mute: "Away" },
//     every: "8w", today: true
//   }
//

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// keeps a typo like 2027..2207 from building a 70,000 day range
//
const MAX_RANGE_DAYS = 3 * 366;
const EVERY_PATTERN = /^(\d+)\s*(d|w|m|days?|weeks?|months?)$/i;
const UNIT_NAMES = { d: "days", w: "weeks", m: "months" };
const QUERY_KEYS = ["start", "months", "mute", "note", "every", "today"];
// past this many characters a readable link gets unwieldy, so the
// share link switches to #data= JSON instead
//
const MAX_QUERY_LENGTH = 1800;

const isDateKey = function (value) {
  return (
    typeof value === "string" &&
    DATE_PATTERN.test(value) &&
    isValid(parseISO(value))
  );
};

const toList = function (value) {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") return value.split(",");
  return [];
};

const expandDateItem = function (item, problems) {
  const [from, to = from] = item.trim().split("..");
  if (!isDateKey(from) || !isDateKey(to)) {
    problems.push(`Not a date or range: "${item}"`);
    return [];
  }
  const keys = dateKeysBetween(from, to);
  if (keys.length > MAX_RANGE_DAYS) {
    problems.push(`Range too long (over 3 years): "${item}"`);
    return [];
  }
  return keys;
};

const expandDateList = function (value, problems) {
  return toList(value)
    .filter((item) => item.trim())
    .flatMap((item) => expandDateItem(item, problems));
};

const parseEvery = function (value, problems) {
  const match = EVERY_PATTERN.exec(String(value).trim());
  if (!match || Number(match[1]) < 1) {
    problems.push(`Not an interval: "${value}" (use e.g. 8w, 10d, 3m)`);
    return null;
  }
  const unit = UNIT_NAMES[match[2][0].toLowerCase()];
  return { value: Number(match[1]), unit };
};

const parseNoteParam = function (value, problems) {
  const split = value.indexOf("~");
  const date = value.slice(0, split);
  const text = value.slice(split + 1).trim();
  if (split < 0 || !isDateKey(date) || !text) {
    problems.push(`Not a note: "${value}" (use date~text)`);
    return null;
  }
  return { date, text };
};

const isTrue = function (value) {
  return value === true || ["1", "true", "yes", "on"].includes(String(value));
};

const queryToShareObject = function (params, colourIds, problems) {
  const object = { colours: {}, legend: {}, notes: [] };
  params.forEach((value, key) => {
    // a repeated colour or mute adds to the earlier dates
    //
    if (colourIds.includes(key)) {
      object.colours[key] = [...toList(object.colours[key]), ...toList(value)];
    }
    if (key.startsWith("legend.")) object.legend[key.slice(7)] = value;
    if (key === "note") {
      const note = parseNoteParam(value, problems);
      if (note) object.notes.push(note);
    }
  });
  ["start", "months", "every", "today"].forEach((key) => {
    if (params.has(key)) object[key] = params.get(key);
  });
  if (params.has("mute")) object.mute = params.getAll("mute").flatMap(toList);
  return object;
};

const jsonToShareObject = function (text, problems) {
  try {
    const object = JSON.parse(text);
    if (object && typeof object === "object") return object;
  } catch {
    // reported below
    //
  }
  problems.push("The data= value is not valid JSON");
  return null;
};

const hasShareParams = function (params, colourIds) {
  return [...params.keys()].some(
    (key) =>
      QUERY_KEYS.includes(key) ||
      colourIds.includes(key) ||
      key.startsWith("legend."),
  );
};

// Finds a share object in the page address: #data= or ?data= JSON first,
// then readable query params. Returns null when the address has none.
//
export const readShareObject = function (search, hash, colourIds) {
  const problems = [];
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
  const params = new URLSearchParams(search);
  const json = hashParams.get("data") ?? params.get("data");

  if (json !== null) {
    return { object: jsonToShareObject(json, problems) || {}, problems };
  }
  if (!hasShareParams(params, colourIds)) return null;
  return { object: queryToShareObject(params, colourIds, problems), problems };
};

const buildMarks = function (object, colourIds, problems) {
  let marks = {};
  const colours =
    object.colours && typeof object.colours === "object" ? object.colours : {};

  Object.keys(colours).forEach((colour) => {
    if (!colourIds.includes(colour)) {
      problems.push(`Unknown colour: "${colour}"`);
      return;
    }
    expandDateList(colours[colour], problems).forEach((key) => {
      marks = setMarkForDate(marks, key, buildMark(colour, marks[key]?.muted));
    });
  });

  expandDateList(object.mute, problems).forEach((key) => {
    marks = setMarkForDate(marks, key, buildMark(marks[key]?.color, true));
  });

  return marks;
};

const buildNotes = function (object, problems, makeId) {
  if (!Array.isArray(object.notes)) return [];
  return object.notes
    .filter((note) => {
      const ok = note && isDateKey(note.date) && String(note.text || "").trim();
      if (!ok) problems.push(`Not a note: ${JSON.stringify(note)}`);
      return ok;
    })
    .map((note) => ({
      id: makeId(),
      date: note.date,
      text: String(note.text).trim(),
    }));
};

const buildLegend = function (object, legendIds) {
  const legend =
    object.legend && typeof object.legend === "object" ? object.legend : {};
  return legendIds.reduce((acc, id) => {
    const text = typeof legend[id] === "string" ? legend[id].trim() : "";
    return text ? { ...acc, [id]: text } : acc;
  }, {});
};

// With no start, the calendar opens on the month of the earliest date
// given; with no months, it runs to the month of the latest one.
//
const buildRange = function (object, dateKeys, maxMonths, problems) {
  const sorted = [...dateKeys].sort();
  let start = null;

  if (object.start !== undefined) {
    if (isDateKey(object.start)) start = parseISO(object.start);
    else problems.push(`Not a start date: "${object.start}"`);
  }
  if (!start && sorted.length) start = startOfMonth(parseISO(sorted[0]));

  const requested = Math.floor(Number(object.months));
  const latest = sorted.length ? parseISO(sorted[sorted.length - 1]) : null;
  const span = start && latest ? differenceInCalendarMonths(latest, start) : 0;
  const count = requested > 0 ? requested : Math.max(1, span);

  return { start, count: Math.min(maxMonths, count) };
};

// Turns a share object into CalApp state. Fields the object leaves out
// are left out here too, so CalApp keeps its defaults for them.
//
export const shareObjectToState = function (object, options) {
  const { colourIds, legendIds, maxMonths, makeId } = options;
  const problems = [];
  const marks = buildMarks(object, colourIds, problems);
  const notes = buildNotes(object, problems, makeId);
  const legend = buildLegend(object, legendIds);
  const dateKeys = [...Object.keys(marks), ...notes.map((note) => note.date)];
  const { start, count } = buildRange(object, dateKeys, maxMonths, problems);
  const interval =
    object.every !== undefined ? parseEvery(object.every, problems) : null;

  const state = {
    count,
    marks,
    notes,
    legend,
    showToday: isTrue(object.today),
    intervalsEnabled: !!interval,
    showNotes: notes.length > 0,
    showLegend: Object.keys(legend).length > 0,
  };
  if (start) state.start = start;
  if (interval) {
    state.intervalValue = interval.value;
    state.intervalUnit = interval.unit;
  }
  return { state, problems };
};

// Joins sorted date keys into "a..b" runs of consecutive days.
//
const compressDateKeys = function (keys) {
  const sorted = [...keys].sort();
  const runs = [];
  sorted.forEach((key) => {
    const run = runs[runs.length - 1];
    const next = run && format(addDays(parseISO(run.to), 1), "yyyy-MM-dd");
    if (run && next === key) run.to = key;
    else runs.push({ from: key, to: key });
  });
  return runs.map((run) =>
    run.from === run.to ? run.from : `${run.from}..${run.to}`,
  );
};

const keysWhere = function (marks, test) {
  return Object.keys(marks).filter((key) => test(marks[key]));
};

const UNIT_LETTERS = { days: "d", weeks: "w", months: "m" };

export const stateToShareObject = function (state, colourIds) {
  const { marks, notes, legend } = state;
  const object = { start: state.startKey, months: state.count };

  const colours = colourIds.reduce((acc, colour) => {
    const keys = keysWhere(marks, (mark) => mark.color === colour);
    return keys.length ? { ...acc, [colour]: compressDateKeys(keys) } : acc;
  }, {});
  if (Object.keys(colours).length) object.colours = colours;

  const muted = keysWhere(marks, (mark) => mark.muted);
  if (muted.length) object.mute = compressDateKeys(muted);
  if (notes.length) {
    object.notes = notes.map((note) => ({ date: note.date, text: note.text }));
  }
  if (Object.keys(legend).length) object.legend = legend;
  if (state.intervalsEnabled) {
    object.every = `${state.intervalStep}${UNIT_LETTERS[state.intervalUnit]}`;
  }
  if (state.showToday) object.today = true;
  return object;
};

// encodeURIComponent, but leaves "," "." "~" readable and uses "+" for
// spaces, which URLSearchParams reads back the same way
//
const encodeValue = function (value) {
  return encodeURIComponent(value).replace(/%2C/g, ",").replace(/%20/g, "+");
};

export const shareObjectToQuery = function (object) {
  const pairs = [
    ["start", object.start],
    ["months", object.months],
    ...Object.entries(object.colours || {}).map(([colour, list]) => [
      colour,
      list.join(","),
    ]),
    ["mute", object.mute && object.mute.join(",")],
    ["every", object.every],
    ["today", object.today && "1"],
    ...Object.entries(object.legend || {}).map(([id, text]) => [
      `legend.${id}`,
      text,
    ]),
    ...(object.notes || []).map((note) => [
      "note",
      `${note.date}~${note.text}`,
    ]),
  ];
  return pairs
    .filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    )
    .map(([key, value]) => `${key}=${encodeValue(String(value))}`)
    .join("&");
};

export const buildShareUrl = function (baseUrl, object) {
  const query = shareObjectToQuery(object);
  if (query.length <= MAX_QUERY_LENGTH) return `${baseUrl}?${query}`;
  return `${baseUrl}#data=${encodeURIComponent(JSON.stringify(object))}`;
};
