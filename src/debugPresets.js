import { addMonths, format, setDate, startOfMonth } from "date-fns";

import { SAVED_KEY } from "./savedCalendars";

// Dev-only saved calendars for checking the UI without filling it in by
// hand. Open the dev server with ?preset=<name> (e.g. ?preset=full): the
// preset replaces the saved calendar, then the parameter is removed so a
// reload keeps whatever you change. A preset also replaces the Saved
// list (empty unless the preset has one). The calendar and list it
// replaced are kept under BACKUP_KEY; ?preset=restore puts them back.
// Dates are relative to the current month so presets never go stale.
//

const STORAGE_KEY = "cal-app:v1";
const BACKUP_KEY = "cal-app:v1:before-preset";

// "yyyy-MM-dd" for a day in the month offset months from this one
//
const dayIn = function (offset, day) {
  const month = addMonths(startOfMonth(new Date()), offset);
  return format(setDate(month, day), "yyyy-MM-dd");
};

const runOf = function (offset, from, to, mark) {
  const marks = {};
  for (let day = from; day <= to; day++) marks[dayIn(offset, day)] = mark;
  return marks;
};

const legendMarks = function () {
  return {
    [dayIn(0, 3)]: { color: "orange" },
    [dayIn(0, 5)]: { color: "yellow" },
    ...runOf(0, 8, 11, { color: "green" }),
    [dayIn(0, 7)]: { color: "blue" },
    [dayIn(0, 12)]: { color: "blue" },
    [dayIn(0, 20)]: { color: "pink" },
    ...runOf(-1, 1, 6, { muted: true }),
  };
};

const LEGEND_TEXT = {
  orange: "Declaration and check-in reminder",
  yellow: "Car hire",
  green: "In New Zealand: Auckland first, then Tauranga",
  blue: "Flights and travel",
  pink: "Wedding",
  mute: "Away",
};

const base = function () {
  return {
    start: dayIn(-1, 1),
    count: 1,
    showSettings: true,
    activeTool: "none",
  };
};

const PRESETS = {
  // what a first visit looks like
  //
  empty: () => ({}),

  // colours, muted days and meanings, legend open
  //
  legend: () => ({
    ...base(),
    showToday: true,
    marks: legendMarks(),
    legend: LEGEND_TEXT,
    showLegend: true,
  }),

  // the interval's from date mid-range, with repeats either side
  //
  intervals: () => ({
    ...base(),
    count: 5,
    intervalsEnabled: true,
    intervalValue: 4,
    intervalUnit: "weeks",
    intervalFrom: dayIn(1, 10),
    showToday: true,
  }),

  // every panel and feature in use at once
  //
  full: () => ({
    ...base(),
    count: 3,
    showToday: true,
    intervalsEnabled: true,
    intervalValue: 8,
    intervalUnit: "weeks",
    intervalFrom: dayIn(0, 10),
    marks: legendMarks(),
    legend: LEGEND_TEXT,
    showLegend: true,
    notes: [
      { id: "p1", date: dayIn(0, 7), text: "Flight NZ1 08:40" },
      { id: "p2", date: dayIn(0, 20), text: "Wedding, Tauranga, 2pm" },
      { id: "p3", date: dayIn(1, 2), text: "Return car" },
    ],
    showNotes: true,
    zones: [
      {
        id: "z1",
        date: dayIn(0, 8),
        from: "Europe/London",
        to: "Pacific/Auckland",
      },
    ],
    showZones: true,
  }),

  // tints next to their colours, and travel-day links between colours,
  // into nothing, and from nothing
  //
  marks: () => ({
    ...base(),
    showToday: true,
    marks: {
      ...runOf(0, 1, 3, { color: "green" }),
      ...runOf(0, 4, 5, { color: "green", tint: true }),
      [dayIn(0, 6)]: { link: true },
      ...runOf(0, 7, 9, { color: "blue" }),
      [dayIn(0, 10)]: { color: "blue", tint: true },
      [dayIn(0, 11)]: { link: true },
      [dayIn(0, 15)]: { link: true },
      ...runOf(0, 16, 17, { color: "orange" }),
      [dayIn(0, 18)]: { link: true, muted: true },
      [dayIn(0, 24)]: { color: "red" },
      [dayIn(0, 25)]: { color: "red", tint: true },
    },
    legend: { green: "New Zealand", blue: "Hong Kong", orange: "London" },
    showLegend: true,
  }),
};

// Saved lists for presets that need one; every other preset gets an
// empty list.
//
const SAVED_LISTS = {
  saved: () => ({
    currentId: "s1",
    calendars: [
      { id: "s1", name: "NZ trip", data: PRESETS.full(), savedAt: now() },
      { id: "s2", name: "Travel days", data: PRESETS.marks(), savedAt: now() },
      { id: "s3", name: "Roster", data: PRESETS.intervals(), savedAt: now() },
    ],
  }),
};

function now() {
  return new Date().toISOString();
}

PRESETS.saved = PRESETS.full;

const removePresetParam = function (params) {
  params.delete("preset");
  const query = params.toString();
  const url = window.location.pathname + (query ? `?${query}` : "");
  window.history.replaceState(null, "", url + window.location.hash);
};

const putOrRemove = function (key, value) {
  if (value === null || value === undefined) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
};

const restoreBackup = function () {
  const backup = localStorage.getItem(BACKUP_KEY);
  if (backup === null) return;
  const { calendar, saved } = JSON.parse(backup);
  putOrRemove(STORAGE_KEY, calendar);
  putOrRemove(SAVED_KEY, saved);
  localStorage.removeItem(BACKUP_KEY);
};

// Keeps the first backup only, so loading presets one after another
// doesn't overwrite the real calendar's copy with a preset.
//
const savePreset = function (state, list) {
  if (localStorage.getItem(BACKUP_KEY) === null) {
    const backup = {
      calendar: localStorage.getItem(STORAGE_KEY),
      saved: localStorage.getItem(SAVED_KEY),
    };
    localStorage.setItem(BACKUP_KEY, JSON.stringify(backup));
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  localStorage.setItem(SAVED_KEY, JSON.stringify(list));
};

export const applyDebugPreset = function () {
  const params = new URLSearchParams(window.location.search);
  const name = params.get("preset");
  if (!name) return;
  removePresetParam(params);

  try {
    if (name === "restore") return restoreBackup();
    const preset = PRESETS[name];
    if (!preset) {
      console.warn(
        `Unknown preset "${name}". Try: ${Object.keys(PRESETS).join(", ")}, restore`,
      );
      return;
    }
    const list = SAVED_LISTS[name]?.() ?? { calendars: [], currentId: null };
    savePreset(preset(), list);
  } catch (error) {
    console.warn("Couldn't load the preset", error);
  }
};
