import { eachDayOfInterval, format, parseISO, subDays } from "date-fns";

const NO_DATES = new Set();

export const buildMark = function (color, muted) {
  const mark = {};
  if (color) mark.color = color;
  if (muted) mark.muted = true;
  return mark;
};

// A tool is "mute" or a colour id. Colour and muted are kept independently,
// so muting a coloured date keeps its colour underneath.
//
export const markHasTool = function (mark, tool) {
  if (!mark) return false;
  return tool === "mute" ? !!mark.muted : mark.color === tool;
};

export const applyToolToMark = function (mark = {}, tool, on) {
  if (tool === "erase") return buildMark(null, mark.muted);
  if (tool === "mute") return buildMark(mark.color, on);
  if (on) return buildMark(tool, mark.muted);
  return buildMark(mark.color === tool ? null : mark.color, mark.muted);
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
  return !marks[key]?.color && !intervalDateKeys.has(key);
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

export const clearMarkField = function (marks, field) {
  return Object.keys(marks).reduce((acc, key) => {
    const { [field]: _removed, ...rest } = marks[key];
    return setMarkForDate(acc, key, rest);
  }, marks);
};
