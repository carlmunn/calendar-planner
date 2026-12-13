import {
  addDays,
  addMonths,
  addYears,
  differenceInCalendarMonths,
  format,
  isValid,
  parseISO,
  startOfMonth,
} from "date-fns";

import {
  buildMark,
  colourTool,
  dateKeysBetween,
  setMarkForDate,
} from "./marks";
import { isZoneChange } from "./zoneChanges";
import { canCompress, compressText } from "./linkCompression";

// A shared calendar has one shape, the "share object", whether it comes
// from readable query params, JSON in #data=, or compressed JSON in #z=
// (see public/llms.txt):
//
//   {
//     start: "2027-01-01", months: 6,
//     colours: { red: ["2027-01-10..2027-01-20"], "red-tint": ["2027-02-03"] },
//     mute: ["2027-02-01..2027-02-07"], link: ["2027-01-21"],
//     notes: [{ date: "2027-01-12", text: "Flight" }],
//     legend: { red: "Travel", mute: "Away" },
//     zones: [{ date: "2027-01-12", from: "Europe/London", to: "Asia/Tokyo" }],
//     every: "8w", from: "2027-01-05", today: true
//   }
//

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// keeps a typo like 2027..2207 from building a 70,000 day range
//
const MAX_RANGE_DAYS = 3 * 366;
const EVERY_PATTERN = /^(\d+)\s*(d|w|m|days?|weeks?|months?)$/i;
const UNIT_NAMES = { d: "days", w: "weeks", m: "months" };
const QUERY_KEYS = [
  "start",
  "months",
  "mute",
  "note",
  "tz",
  "every",
  "from",
  "today",
  "link",
];
// past this many characters a readable link gets unwieldy, so the
// share link switches to a compressed (or JSON) form instead
//
const MAX_QUERY_LENGTH = 1800;
// a compressed link is only used when it saves at least this much,
// because the readable form can be checked and edited by eye
//
const MIN_COMPRESSION_SAVING = 0.2;
// keeps each note to a line or two, and links short
//
export const NOTE_MAX_LENGTH = 200;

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

// After the first full date in a list, a date can leave out what it
// shares with the one before: "2026-12-03..04,08,01-02" is 3 to 4 Dec,
// 8 Dec and 2 Jan of the same year. The end of a range is read against
// its start.
//
const resolveDate = function (token, context) {
  const text = token.trim();
  if (DATE_PATTERN.test(text)) return text;
  if (!context) return null;
  if (/^\d{2}-\d{2}$/.test(text)) return `${context.slice(0, 4)}-${text}`;
  if (/^\d{1,2}$/.test(text)) {
    return `${context.slice(0, 7)}-${text.padStart(2, "0")}`;
  }
  return null;
};

const shortenDate = function (key, context) {
  if (!context || key.slice(0, 4) !== context.slice(0, 4)) return key;
  if (key.slice(0, 7) !== context.slice(0, 7)) return key.slice(5);
  return key.slice(8);
};

// A shortened range end is never meant to come before its start, so
// "2026-12-30..01-02" runs into the next year and "2026-01-31..02" into
// the next month, rather than becoming a long backwards range.
//
const resolveRangeEnd = function (token, from) {
  const to = resolveDate(token, from);
  if (!to || to >= from || DATE_PATTERN.test(token.trim())) return to;
  const rolled = token.trim().includes("-")
    ? addYears(parseISO(to), 1)
    : addMonths(parseISO(to), 1);
  return format(rolled, "yyyy-MM-dd");
};

const expandDateItem = function (item, context, problems) {
  const [fromToken, toToken = fromToken] = item.trim().split("..");
  const from = resolveDate(fromToken, context);
  const to = from && resolveRangeEnd(toToken, from);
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
  let context = null;
  return toList(value)
    .filter((item) => item.trim())
    .flatMap((item) => {
      const keys = expandDateItem(item, context, problems);
      if (keys.length) context = keys[keys.length - 1];
      return keys;
    });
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
  // note text may itself contain "~", so only the first one splits
  //
  const split = value.indexOf("~");
  const date = value.slice(0, split);
  const text = value.slice(split + 1).trim();
  if (split < 0 || !isDateKey(date) || !text) {
    problems.push(`Not a note: "${value}" (use date~text)`);
    return null;
  }
  return { date, text };
};

// "2027-01-12~Europe/London~Asia/Tokyo"; the older "date~From>To" form
// is still read, though ">" has to be escaped as %3E in a URL
//
const parseZoneParam = function (value, problems) {
  const [date, first = "", second] = value.split("~");
  const [from, to] = second === undefined ? first.split(">") : [first, second];
  const change = { date, from: from?.trim(), to: to?.trim() };
  if (!isZoneChange(change)) {
    problems.push(`Not a time zone change: "${value}" (use date~From~To)`);
    return null;
  }
  return change;
};

// each colour and its lighter tint ("red", "red-tint") are separate
// lists in a link
//
const withTints = function (colourIds) {
  return colourIds.flatMap((id) => [id, colourTool(id, true)]);
};

const isTrue = function (value) {
  return value === true || ["1", "true", "yes", "on"].includes(String(value));
};

const queryToShareObject = function (params, colourIds, problems) {
  const object = { colours: {}, legend: {}, notes: [], zones: [] };
  const colourKeys = withTints(colourIds);
  params.forEach((value, key) => {
    // a repeated colour or mute adds to the earlier dates
    //
    if (colourKeys.includes(key)) {
      object.colours[key] = [...toList(object.colours[key]), ...toList(value)];
    }
    if (key.startsWith("legend.")) object.legend[key.slice(7)] = value;
    if (key === "tz") {
      const change = parseZoneParam(value, problems);
      if (change) object.zones.push(change);
    }
    if (key === "note") {
      const note = parseNoteParam(value, problems);
      if (note) object.notes.push(note);
    }
  });
  ["start", "months", "every", "from", "today"].forEach((key) => {
    if (params.has(key)) object[key] = params.get(key);
  });
  if (params.has("mute")) object.mute = params.getAll("mute").flatMap(toList);
  if (params.has("link")) object.link = params.getAll("link").flatMap(toList);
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
      withTints(colourIds).includes(key) ||
      key.startsWith("legend."),
  );
};

// Finds a share object in the page address: compressed #z= (already
// inflated by readCompressedHash and passed in), then #data= or ?data=
// JSON, then readable query params. Returns null when there is none.
//
export const readShareObject = function (search, hash, colourIds, inflated) {
  const problems = [];
  if (inflated?.error) return { object: {}, problems: [inflated.error] };
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
  if (hashParams.has("z") && !inflated) {
    return { object: {}, problems: ["The compressed link wasn't decoded"] };
  }
  const params = new URLSearchParams(search);
  const json = inflated?.json ?? hashParams.get("data") ?? params.get("data");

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
    if (!withTints(colourIds).includes(colour)) {
      problems.push(`Unknown colour: "${colour}"`);
      return;
    }
    const tint = !colourIds.includes(colour);
    const base = tint ? colour.replace(/-tint$/, "") : colour;
    expandDateList(colours[colour], problems).forEach((key) => {
      const mark = buildMark(base, marks[key]?.muted, { tint });
      marks = setMarkForDate(marks, key, mark);
    });
  });

  // a link day has no colour of its own, so a colour given for the
  // same date wins
  //
  expandDateList(object.link, problems).forEach((key) => {
    if (marks[key]?.color) return;
    const mark = buildMark(null, marks[key]?.muted, { link: true });
    marks = setMarkForDate(marks, key, mark);
  });

  expandDateList(object.mute, problems).forEach((key) => {
    const { color, tint, link } = marks[key] || {};
    marks = setMarkForDate(marks, key, buildMark(color, true, { tint, link }));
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
    .map((note) => {
      const text = String(note.text).trim();
      if (text.length > NOTE_MAX_LENGTH) {
        problems.push(
          `Note on ${note.date} cut to ${NOTE_MAX_LENGTH} characters`,
        );
      }
      return {
        id: makeId(),
        date: note.date,
        text: text.slice(0, NOTE_MAX_LENGTH),
      };
    });
};

const buildZones = function (object, problems, makeId) {
  if (!Array.isArray(object.zones)) return [];
  return object.zones
    .filter((change) => {
      const ok = isZoneChange(change);
      if (!ok)
        problems.push(`Not a time zone change: ${JSON.stringify(change)}`);
      return ok;
    })
    .map((change) => ({
      id: makeId(),
      date: change.date,
      from: change.from,
      to: change.to,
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
  const zones = buildZones(object, problems, makeId);
  const legend = buildLegend(object, legendIds);
  const dateKeys = [
    ...Object.keys(marks),
    ...notes.map((note) => note.date),
    ...zones.map((change) => change.date),
  ];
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
    // a shared calendar opens as just the calendar and its legend; notes
    // still show in the day popups and behind "Show notes"
    //
    showNotes: false,
    zones,
    // the bars on the calendar already show the changes, so the panel
    // stays behind its "Show time zones" button
    //
    showZones: false,
    showLegend: Object.keys(legend).length > 0,
  };
  if (start) state.start = start;
  if (interval) {
    state.intervalValue = interval.value;
    state.intervalUnit = interval.unit;
  }
  // without from, the interval repeats from the start date, as links
  // made before it existed did
  //
  if (object.from !== undefined) {
    if (isDateKey(object.from)) state.intervalFrom = parseISO(object.from);
    else problems.push(`Not an interval date: "${object.from}"`);
  }
  return { state, problems };
};

// Joins sorted date keys into "a..b" runs of consecutive days, each
// written as short as resolveDate can read back.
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
  let context = null;
  return runs.map((run) => {
    const from = shortenDate(run.from, context);
    const to = shortenDate(run.to, run.from);
    context = run.to;
    return run.from === run.to ? from : `${from}..${to}`;
  });
};

const keysWhere = function (marks, test) {
  return Object.keys(marks).filter((key) => test(marks[key]));
};

const UNIT_LETTERS = { days: "d", weeks: "w", months: "m" };

export const stateToShareObject = function (state, colourIds) {
  const { marks, notes, legend, zones = [] } = state;
  const object = { start: state.startKey, months: state.count };

  const colours = colourIds.reduce((acc, colour) => {
    [false, true].forEach((tint) => {
      const keys = keysWhere(
        marks,
        (mark) => mark.color === colour && !!mark.tint === tint,
      );
      if (keys.length) acc[colourTool(colour, tint)] = compressDateKeys(keys);
    });
    return acc;
  }, {});
  if (Object.keys(colours).length) object.colours = colours;

  const muted = keysWhere(marks, (mark) => mark.muted);
  if (muted.length) object.mute = compressDateKeys(muted);
  const linked = keysWhere(marks, (mark) => mark.link);
  if (linked.length) object.link = compressDateKeys(linked);
  if (notes.length) {
    object.notes = notes.map((note) => ({ date: note.date, text: note.text }));
  }
  if (zones.length) {
    object.zones = zones.map(({ date, from, to }) => ({ date, from, to }));
  }
  if (Object.keys(legend).length) object.legend = legend;
  if (state.intervalsEnabled) {
    object.every = `${state.intervalStep}${UNIT_LETTERS[state.intervalUnit]}`;
    object.from = state.intervalFromKey;
  }
  if (state.showToday) object.today = true;
  return object;
};

// encodeURIComponent, but leaves "," "/" "." "~" readable and uses "+" for
// spaces, which URLSearchParams reads back the same way
//
const encodeValue = function (value) {
  return encodeURIComponent(value)
    .replace(/%2C/g, ",")
    .replace(/%2F/g, "/")
    .replace(/%20/g, "+");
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
    ["link", object.link && object.link.join(",")],
    ["every", object.every],
    ["from", object.from],
    ["today", object.today && "1"],
    ...Object.entries(object.legend || {}).map(([id, text]) => [
      `legend.${id}`,
      text,
    ]),
    ...(object.zones || []).map((change) => [
      "tz",
      `${change.date}~${change.from}~${change.to}`,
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

// The readable link unless a compressed one is clearly shorter, or the
// readable one is too long; #data= JSON when compression isn't available.
//
export const buildShareUrl = async function (baseUrl, object) {
  const readable = `${baseUrl}?${shareObjectToQuery(object)}`;
  const tooLong = readable.length - baseUrl.length > MAX_QUERY_LENGTH;

  if (canCompress()) {
    const compressed = `${baseUrl}#z=${await compressText(JSON.stringify(object))}`;
    const saving = 1 - compressed.length / readable.length;
    if (tooLong || saving >= MIN_COMPRESSION_SAVING) return compressed;
    return readable;
  }
  if (!tooLong) return readable;
  return `${baseUrl}#data=${encodeURIComponent(JSON.stringify(object))}`;
};
