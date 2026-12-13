import { eachDayOfInterval, format, parseISO, subDays } from "date-fns";

const NO_DATES = new Set();

// A mark's fill is a colour (optionally its lighter tint) or a link,
// which blends the day before into the day after. Muted is separate, so
// muting a date keeps its fill underneath.
//
export const buildMark = function (color, muted, extras = {}) {
  const mark = {};
  if (color) mark.color = color;
  if (color && extras.tint) mark.tint = true;
  if (!color && extras.link) mark.link = true;
  if (muted) mark.muted = true;
  return mark;
};

const TINT_SUFFIX = "-tint";

// A colour tool is a colour id, or "<id>-tint" for its lighter shade.
// The other tools are "mute", "erase" and "link".
//
export const colourTool = function (color, tint) {
  return tint ? `${color}${TINT_SUFFIX}` : color;
};

const parseColourTool = function (tool) {
  const tint = tool.endsWith(TINT_SUFFIX);
  return { color: tint ? tool.slice(0, -TINT_SUFFIX.length) : tool, tint };
};

const fillOf = function (mark) {
  return { tint: mark.tint, link: mark.link };
};

export const markHasTool = function (mark, tool) {
  if (!mark) return false;
  if (tool === "mute") return !!mark.muted;
  if (tool === "link") return !!mark.link;
  const { color, tint } = parseColourTool(tool);
  return mark.color === color && !!mark.tint === tint;
};

export const applyToolToMark = function (mark = {}, tool, on) {
  if (tool === "erase") return buildMark(null, mark.muted);
  if (tool === "mute") return buildMark(mark.color, on, fillOf(mark));
  if (tool === "link") {
    if (on) return buildMark(null, mark.muted, { link: true });
    return buildMark(mark.color, mark.muted, { tint: mark.tint });
  }
  const { color, tint } = parseColourTool(tool);
  if (on) return buildMark(color, mark.muted, { tint });
  if (!markHasTool(mark, tool)) return mark;
  return buildMark(null, mark.muted);
};

export const setMarkForDate = function (marks, dateKey, mark) {
  const rest = { ...marks };
  delete rest[dateKey];
  if (Object.keys(mark).length === 0) return rest;
  return { ...rest, [dateKey]: mark };
};

export const dateKeysBetween = function (fromKey, toKey) {
  const [first, last] = [fromKey, toKey].sort();
  return eachDayOfInterval({
    start: parseISO(first),
    end: parseISO(last),
  }).map((date) => format(date, "yyyy-MM-dd"));
};

// Muting a range only greys out plain dates: coloured and interval dates
// keep showing. A single click still mutes whatever is clicked.
//
const isPlainDate = function (marks, intervalDateKeys, key) {
  const mark = marks[key];
  return !mark?.color && !mark?.link && !intervalDateKeys.has(key);
};

const applyToolToKeys = function (marks, keys, tool, on) {
  return keys.reduce(
    (acc, key) => setMarkForDate(acc, key, applyToolToMark(acc[key], tool, on)),
    marks,
  );
};

// The anchor (where the drag started) decides the direction: if it already
// has the tool, the whole range is cleared, otherwise the whole range is set.
// A plain click is a one-day range, so it toggles.
//
export const applyToolToRange = function (
  marks,
  anchorKey,
  endKey,
  tool,
  intervalDateKeys = NO_DATES,
) {
  const on = !markHasTool(marks[anchorKey], tool);
  const keys = dateKeysBetween(anchorKey, endKey);
  const isRangeMute = tool === "mute" && on && keys.length > 1;
  const targetKeys = isRangeMute
    ? keys.filter((key) => isPlainDate(marks, intervalDateKeys, key))
    : keys;
  return applyToolToKeys(marks, targetKeys, tool, on);
};

// Adds a normal mute mark to every plain visible date before today, so
// "Clear muted" undoes it like any other mute.
//
export const mutePastDates = function (
  marks,
  firstVisibleKey,
  lastVisibleKey,
  intervalDateKeys = NO_DATES,
  today = new Date(),
) {
  const yesterdayKey = format(subDays(today, 1), "yyyy-MM-dd");
  const lastKey = [lastVisibleKey, yesterdayKey].sort()[0];
  if (firstVisibleKey > lastKey) return marks;

  const keys = dateKeysBetween(firstVisibleKey, lastKey).filter((key) =>
    isPlainDate(marks, intervalDateKeys, key),
  );
  return applyToolToKeys(marks, keys, "mute", true);
};

// fields is one field name or a list, e.g. ["color", "tint", "link"]
//
export const clearMarkField = function (marks, fields) {
  const names = [].concat(fields);
  return Object.keys(marks).reduce((acc, key) => {
    const rest = { ...marks[key] };
    names.forEach((name) => delete rest[name]);
    return setMarkForDate(acc, key, rest);
  }, marks);
};

// The fill a link day blends between: the colours of the days either
// side, or null where there is none (drawn as transparent).
//
export const linkEnds = function (marks, previousKey, nextKey) {
  const end = function (mark) {
    if (!mark?.color) return null;
    return { color: mark.color, tint: !!mark.tint };
  };
  return { from: end(marks[previousKey]), to: end(marks[nextKey]) };
};
