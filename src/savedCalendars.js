// Named calendars kept in the browser so you can switch between them.
// Each entry holds the same settings object CalApp saves for the open
// calendar (marks, notes, months, ...), without display preferences.
// currentId is the entry the open calendar came from, or null when it
// hasn't been saved to the list.
//

export const SAVED_KEY = "cal-app:saved";

const EMPTY_LIST = { calendars: [], currentId: null };

// display preferences belong to the browser, not to a calendar
//
const PREFERENCE_KEYS = ["theme", "showSettings"];

export const withoutPreferences = function (settings = {}) {
  const data = { ...settings };
  PREFERENCE_KEYS.forEach((key) => delete data[key]);
  return data;
};

const isEntry = function (entry) {
  return (
    entry &&
    typeof entry.id === "string" &&
    typeof entry.name === "string" &&
    entry.data &&
    typeof entry.data === "object"
  );
};

export const readSavedList = function () {
  try {
    const stored = JSON.parse(localStorage.getItem(SAVED_KEY));
    const calendars = Array.isArray(stored?.calendars)
      ? stored.calendars.filter(isEntry)
      : [];
    const currentId = calendars.some((entry) => entry.id === stored.currentId)
      ? stored.currentId
      : null;
    return { calendars, currentId };
  } catch {
    return EMPTY_LIST;
  }
};

export const writeSavedList = function (list) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(list));
  } catch {
    // storage full or blocked: the open calendar still works
    //
  }
};

export const findCalendar = function (list, id) {
  return list.calendars.find((entry) => entry.id === id) || null;
};

// Adds a new entry (no id) or updates an existing one, keeping the list
// in the order entries were first saved.
//
export const putCalendar = function (list, { id, name, data, now, makeId }) {
  const savedAt = now.toISOString();
  const trimmed = name.trim();
  if (id && findCalendar(list, id)) {
    const calendars = list.calendars.map((entry) =>
      entry.id === id
        ? { ...entry, name: trimmed || entry.name, data, savedAt }
        : entry,
    );
    return { list: { ...list, calendars }, id };
  }
  const entry = { id: makeId(), name: trimmed || "Untitled", data, savedAt };
  return {
    list: { ...list, calendars: [...list.calendars, entry] },
    id: entry.id,
  };
};

export const removeCalendar = function (list, id) {
  return {
    calendars: list.calendars.filter((entry) => entry.id !== id),
    currentId: list.currentId === id ? null : list.currentId,
  };
};

export const setCurrent = function (list, id) {
  return { ...list, currentId: id };
};
