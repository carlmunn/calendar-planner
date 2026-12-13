//import RowItem from "./RowItem";
import Month from "./Month";
import Legend from "./Legend";
import Notes from "./Notes";
import TimeZones from "./TimeZones";
import ResetMenu from "./ResetMenu";
import SavedMenu from "./SavedMenu";
import {
  findCalendar,
  putCalendar,
  readSavedList,
  removeCalendar,
  setCurrent,
  withoutPreferences,
  writeSavedList,
} from "./savedCalendars";
import About from "./About";
import SharedBanner from "./SharedBanner";
import useDragSelect from "./useDragSelect";
import {
  PAST_INTERVALS,
  buildIntervalDateKeys,
  normaliseIntervalValue,
} from "./intervals";
import {
  buildMark,
  setMarkForDate,
  applyToolToRange,
  mutePastDates,
  clearMarkField,
  colourTool,
} from "./marks";
import {
  readShareObject,
  shareObjectToState,
  stateToShareObject,
  buildShareUrl,
} from "./shareLink";
import { restoreZoneChanges, groupZoneChangesByDate } from "./zoneChanges";
import {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useLayoutEffect,
} from "react";

import {
  startOfMonth,
  endOfMonth,
  eachMonthOfInterval,
  addMonths,
  format,
  parseISO,
  isValid,
} from "date-fns";

const STORAGE_KEY = "cal-app:v1";
const NO_DATES = new Set();

const MARK_COLOURS = [
  { id: "red", label: "Red" },
  { id: "orange", label: "Orange" },
  { id: "yellow", label: "Yellow" },
  { id: "green", label: "Green" },
  { id: "blue", label: "Sky blue" },
  { id: "pink", label: "Pink" },
  { id: "brown", label: "Brown" },
];

// Colours dropped from the palette because they were too close to
// others; saved marks using them move to the nearest remaining colour
//
const RETIRED_COLOURS = {
  teal: "green",
  midnight: "blue",
  purple: "pink",
};

const parseDateInput = function (value) {
  const date = value ? parseISO(value) : null;
  return date && isValid(date) ? date : null;
};

const loadSaved = function () {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
};

const saveSettings = function (settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // storage full or blocked (private mode): nothing useful to do
    //
  }
};

const MAX_MONTHS = 24;
const COLOUR_IDS = MARK_COLOURS.map((c) => c.id);

const restoreCount = function (value, fallback) {
  const count = Math.floor(Number(value));
  if (!count) return fallback;
  return Math.min(MAX_MONTHS, Math.max(1, count));
};

// "system" until the theme button is first clicked
//
const THEMES = ["system", "light", "dark"];

const restoreTheme = function (value) {
  return THEMES.includes(value) ? value : "system";
};

// "system" removes the attribute so the CSS follows the OS setting
//
const applyTheme = function (theme) {
  const root = document.documentElement;
  if (theme === "system") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = theme;
  }
};

const DARK_QUERY = "(prefers-color-scheme: dark)";

// tracks the OS setting so the toggle knows what "system" looks like now
//
const useSystemDark = function () {
  const [dark, setDark] = useState(() => matchMedia(DARK_QUERY).matches);

  useEffect(function () {
    const query = matchMedia(DARK_QUERY);
    const handleChange = (evt) => setDark(evt.matches);
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, []);

  return dark;
};

const LEGEND_IDS = [...COLOUR_IDS, "mute"];

const toolName = function (tool) {
  const colour = MARK_COLOURS.find((c) => c.id === tool);
  if (colour) return colour.label;
  return { mute: "Mute", link: "Link", erase: "Erase" }[tool];
};

const restoreLegend = function (value) {
  if (!value || typeof value !== "object") return {};
  return LEGEND_IDS.reduce((acc, id) => {
    const text = typeof value[id] === "string" ? value[id].trim() : "";
    return text ? { ...acc, [id]: text } : acc;
  }, {});
};

const describeInterval = function (step, unit) {
  if (step === 1) return `Every ${unit.replace(/s$/, "")}`;
  return `Every ${step} ${unit}`;
};

const restoreColour = function (color) {
  const current = RETIRED_COLOURS[color] || color;
  return COLOUR_IDS.includes(current) ? current : null;
};

const restoreMarks = function (value) {
  if (!value || typeof value !== "object") return {};
  return Object.keys(value).reduce((acc, key) => {
    const mark = value[key] || {};
    return setMarkForDate(
      acc,
      key,
      buildMark(restoreColour(mark.color), mark.muted, {
        tint: mark.tint,
        link: mark.link,
      }),
    );
  }, {});
};

const makeNoteId = function () {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
};

const restoreNotes = function (value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (note) =>
        note && typeof note.text === "string" && parseDateInput(note.date),
    )
    .map((note) => ({
      id: String(note.id || makeNoteId()),
      date: note.date,
      text: note.text,
    }));
};

const groupNotesByDate = function (notes) {
  return notes.reduce((acc, note) => {
    acc[note.date] = [...(acc[note.date] || []), note.text];
    return acc;
  }, {});
};

const restoreSavedState = function (saved, defaults) {
  return {
    count: restoreCount(saved.count, defaults.count),
    start: parseDateInput(saved.start) || defaults.start,
    // calendars saved before the interval had its own date repeated
    // from the start date
    //
    intervalFrom:
      parseDateInput(saved.intervalFrom) ||
      parseDateInput(saved.start) ||
      defaults.start,
    intervalsEnabled: saved.intervalsEnabled ?? false,
    intervalValue: saved.intervalValue ?? defaults.intervalValue,
    intervalUnit: saved.intervalUnit || defaults.intervalUnit,
    showToday: saved.showToday ?? false,
    tint: saved.tint ?? false,
    marks: restoreMarks(saved.marks),
    notes: restoreNotes(saved.notes),
    showNotes: saved.showNotes ?? false,
    zones: restoreZoneChanges(saved.zones, makeNoteId),
    showZones: saved.showZones ?? false,
    legend: restoreLegend(saved.legend),
    showLegend: saved.showLegend ?? false,
    // each visit starts with no marking tool, so a tool left on last
    // time can't change dates by accident
    //
    activeTool: "none",
  };
};

// Reads a calendar passed in the address (see shareLink.js). Returns null
// when there is none, so the saved calendar loads as usual.
//
const loadShared = function (inflated) {
  const found = readShareObject(
    window.location.search,
    window.location.hash,
    COLOUR_IDS,
    inflated,
  );
  if (!found) return null;
  const { state, problems } = shareObjectToState(found.object, {
    colourIds: COLOUR_IDS,
    legendIds: LEGEND_IDS,
    maxMonths: MAX_MONTHS,
    makeId: makeNoteId,
  });
  return { state, problems: [...found.problems, ...problems] };
};

const sharedToInitialState = function (shared, defaults) {
  return {
    intervalValue: defaults.intervalValue,
    intervalUnit: defaults.intervalUnit,
    ...shared,
    start: shared.start || defaults.start,
    intervalFrom: shared.intervalFrom || shared.start || defaults.start,
    activeTool: "none",
  };
};

const clearShareFromAddress = function () {
  window.history.replaceState(null, "", window.location.pathname);
};

const COPY_STATUS_MS = 2500;

export default function CalApp(props) {
  const [saved] = useState(loadSaved);
  const [shared] = useState(() => loadShared(props.inflatedLink));
  const defaults = {
    count: props.count || 1,
    start: props.start,
    intervalValue: props.intervalValue || 8,
    intervalUnit: props.intervalUnit || "weeks",
  };
  const [initial] = useState(() =>
    shared
      ? sharedToInitialState(shared.state, defaults)
      : restoreSavedState(saved, defaults),
  );

  let [count, setCount] = useState(initial.count);
  let [start, setStart] = useState(initial.start);
  let [intervalFrom, setIntervalFrom] = useState(initial.intervalFrom);
  let [intervalsEnabled, setIntervalsEnabled] = useState(
    initial.intervalsEnabled,
  );
  let [intervalValue, setIntervalValue] = useState(initial.intervalValue);
  let [intervalUnit, setIntervalUnit] = useState(initial.intervalUnit);
  let [showToday, setShowToday] = useState(initial.showToday);
  let [theme, setTheme] = useState(() => restoreTheme(saved.theme));
  let [marks, setMarks] = useState(initial.marks);
  let [notes, setNotes] = useState(initial.notes);
  let [showNotes, setShowNotes] = useState(initial.showNotes);
  let [zones, setZones] = useState(initial.zones || []);
  let [showZones, setShowZones] = useState(initial.showZones ?? false);
  let [legend, setLegend] = useState(initial.legend);
  let [showLegend, setShowLegend] = useState(initial.showLegend);
  let [activeTool, setActiveTool] = useState(initial.activeTool);
  let [tint, setTint] = useState(initial.tint ?? false);
  // someone opening a shared link has come to read the calendar, so the
  // settings start hidden; their own show/hide choice is left as it was
  //
  let [showSettings, setShowSettings] = useState(
    shared ? false : (saved.showSettings ?? true),
  );
  let [showAbout, setShowAbout] = useState(false);
  let [viewingShared, setViewingShared] = useState(!!shared);
  let [copyStatus, setCopyStatus] = useState("");

  const startTime = start.getTime();
  const startKey = format(start, "yyyy-MM-dd");
  const startMonthKey = format(start, "yyyy-MM");
  const intervalFromTime = intervalFrom.getTime();
  const intervalFromKey = format(intervalFrom, "yyyy-MM-dd");
  const intervalStep = normaliseIntervalValue(intervalValue);

  // Everything that belongs to this calendar (not to the browser), as
  // saved in localStorage and in the Saved list.
  //
  const calendarData = useMemo(
    () => ({
      count,
      start: startKey,
      intervalFrom: intervalFromKey,
      intervalsEnabled,
      intervalValue,
      intervalUnit,
      showToday,
      tint,
      marks,
      notes,
      showNotes,
      zones,
      showZones,
      legend,
      showLegend,
    }),
    [
      count,
      startKey,
      intervalFromKey,
      intervalsEnabled,
      intervalValue,
      intervalUnit,
      showToday,
      tint,
      marks,
      notes,
      showNotes,
      zones,
      showZones,
      legend,
      showLegend,
    ],
  );

  // While a shared calendar is open, only display preferences are saved,
  // so the user's own calendar is untouched until they choose "Keep this".
  //
  useEffect(
    function () {
      if (viewingShared) {
        saveSettings({ ...saved, theme });
        return;
      }
      saveSettings({ ...calendarData, theme, showSettings });
    },
    [saved, viewingShared, calendarData, theme, showSettings],
  );

  const [savedList, setSavedList] = useState(readSavedList);

  // The list is read from storage each time, not from state, so a save
  // followed straight away by a switch sees the save.
  //
  const commitSavedList = function (list) {
    writeSavedList(list);
    setSavedList(list);
  };

  const putIntoList = function (list, entry) {
    return putCalendar(list, { ...entry, now: new Date(), makeId: makeNoteId });
  };

  const handleSaveCurrent = function (name) {
    const list = readSavedList();
    const result = putIntoList(list, {
      id: list.currentId,
      name,
      data: calendarData,
    });
    commitSavedList(result.list);
  };

  // A shared calendar is saved as a copy without leaving the user's own
  // calendar's entry; otherwise the new entry becomes the open one.
  //
  const handleSaveAsNew = function (name) {
    const result = putIntoList(readSavedList(), { name, data: calendarData });
    commitSavedList(
      viewingShared ? result.list : setCurrent(result.list, result.id),
    );
  };

  // Saves the open calendar back to its entry, then reopens the app on
  // the other one. While a shared link is open, the user's own calendar
  // is still the one in storage, so that is what gets saved back.
  //
  const switchCalendar = function (data, id) {
    let list = readSavedList();
    if (list.currentId) {
      const own = viewingShared ? withoutPreferences(saved) : calendarData;
      list = putIntoList(list, {
        id: list.currentId,
        name: "",
        data: own,
      }).list;
    }
    writeSavedList(setCurrent(list, id));
    saveSettings({ ...data, theme, showSettings });
    clearShareFromAddress();
    props.onSwitchCalendar();
  };

  const handleOpenSaved = function (id) {
    const entry = findCalendar(readSavedList(), id);
    if (entry) switchCalendar(entry.data, id);
  };

  const handleNewCalendar = function () {
    switchCalendar({}, null);
  };

  const handleDeleteSaved = function (id) {
    commitSavedList(removeCalendar(readSavedList(), id));
  };

  // Keeping a shared calendar replaces the user's own, so the saved
  // entry that was open gets its last changes first and is then left,
  // and the kept calendar starts out unsaved.
  //
  // Hiding the settings also puts the marking tool away: its toolbar is
  // hidden, and while a tool is on, hovering a day shows no popup.
  //
  const handleSettingsToggle = function () {
    if (showSettings) setActiveTool("none");
    setShowSettings(!showSettings);
  };

  const handleKeepShared = function () {
    let list = readSavedList();
    if (list.currentId) {
      const own = withoutPreferences(saved);
      list = putIntoList(list, {
        id: list.currentId,
        name: "",
        data: own,
      }).list;
      commitSavedList(setCurrent(list, null));
    }
    clearShareFromAddress();
    setViewingShared(false);
  };

  const handleBackToMine = function () {
    clearShareFromAddress();
    window.location.reload();
  };

  useEffect(
    function () {
      if (!copyStatus) return;
      const timer = setTimeout(() => setCopyStatus(""), COPY_STATUS_MS);
      return () => clearTimeout(timer);
    },
    [copyStatus],
  );

  const handleCopyLink = async function () {
    const object = stateToShareObject(
      {
        startKey,
        intervalFromKey,
        count,
        marks,
        notes,
        zones,
        legend,
        intervalsEnabled,
        intervalStep,
        intervalUnit,
        showToday,
      },
      COLOUR_IDS,
    );
    const baseUrl = window.location.origin + window.location.pathname;
    try {
      const url = await buildShareUrl(baseUrl, object);
      await navigator.clipboard.writeText(url);
      setCopyStatus("Link copied");
    } catch {
      setCopyStatus("Couldn't copy the link");
    }
  };

  const handleCountChange = function (evt) {
    setCount(Number(evt.target.value));
  };

  // Half-typed or cleared values are ignored rather than replaced, so a
  // browser that shows these inputs as plain text can still be typed in.
  //
  const handleStartChange = function (evt) {
    const month = parseDateInput(`${evt.target.value}-01`);
    if (month) setStart(month);
  };

  const handleStartThisMonth = function () {
    setStart(startOfMonth(new Date()));
  };

  const handleIntervalFromChange = function (evt) {
    const date = parseDateInput(evt.target.value);
    if (date) setIntervalFrom(date);
  };

  const handleIntervalsToggle = function (evt) {
    setIntervalsEnabled(evt.target.checked);
  };

  const handleIntervalValueChange = function (evt) {
    // keep the raw string so the field can be cleared while typing;
    // intervalStep is the clamped number used for calculations
    //
    setIntervalValue(evt.target.value);
  };

  const handleIntervalUnitChange = function (evt) {
    setIntervalUnit(evt.target.value);
  };

  // picking a marking tool closes any pinned popup so it can't cover dates
  //
  useEffect(() => {
    if (activeTool !== "none") setPinnedDate(null);
  }, [activeTool]);

  const handleToolSelect = function (tool) {
    setActiveTool((current) => (current === tool ? "none" : tool));
  };

  // layout effect so the saved theme is applied before the first paint
  //
  useLayoutEffect(() => applyTheme(theme), [theme]);

  const systemDark = useSystemDark();
  const shownTheme =
    theme === "system" ? (systemDark ? "dark" : "light") : theme;
  const nextTheme = shownTheme === "dark" ? "light" : "dark";

  const handleThemeToggle = function () {
    setTheme(nextTheme);
  };

  const handleShowTodayToggle = function (evt) {
    setShowToday(evt.target.checked);
  };

  const resetSettings = function () {
    setCount(defaults.count);
    setStart(defaults.start);
    setIntervalFrom(defaults.start);
    setIntervalsEnabled(false);
    setIntervalValue(defaults.intervalValue);
    setIntervalUnit(defaults.intervalUnit);
    setShowToday(false);
    setActiveTool("none");
    setTint(false);
  };

  const handleReset = function (parts) {
    if (parts.colours) {
      setMarks((current) => clearMarkField(current, ["color", "tint", "link"]));
    }
    if (parts.muted) setMarks((current) => clearMarkField(current, "muted"));
    if (parts.notes) setNotes([]);
    if (parts.zones) setZones([]);
    if (parts.legend) setLegend({});
    if (parts.settings) resetSettings();
  };

  const handleNoteAdd = function (date, text) {
    setNotes((current) => [...current, { id: makeNoteId(), date, text }]);
  };

  const handleNoteUpdate = function (id, changes) {
    setNotes((current) =>
      current.map((note) => (note.id === id ? { ...note, ...changes } : note)),
    );
  };

  const handleNoteDelete = function (id) {
    setNotes((current) => current.filter((note) => note.id !== id));
  };

  const notesByDate = useMemo(() => groupNotesByDate(notes), [notes]);

  const handleZoneAdd = function (change) {
    setZones((current) => [...current, { id: makeNoteId(), ...change }]);
  };

  const handleZoneDelete = function (id) {
    setZones((current) => current.filter((change) => change.id !== id));
  };

  const zonesByDate = useMemo(() => groupZoneChangesByDate(zones), [zones]);

  // empty text removes the entry so "Add legend" shows again when cleared
  //
  const handleLegendChange = function (id, text) {
    setLegend((current) => {
      const { [id]: _removed, ...rest } = current;
      return text ? { ...rest, [id]: text } : rest;
    });
  };

  const legendCount = Object.keys(legend).length;

  const swatchLabel = function (colour) {
    const meaning = legend[colour.id]?.trim();
    const label = tint ? `${colour.label} (tint)` : colour.label;
    return meaning ? `${label}: ${meaning}` : label;
  };
  const [hoveredNoteDate, setHoveredNoteDate] = useState(null);
  const [pinnedDate, setPinnedDate] = useState(null);

  const handleDayPin = useCallback(
    (dateKey) =>
      setPinnedDate((current) => (current === dateKey ? null : dateKey)),
    [],
  );

  // a pinned popup closes on Escape or a press anywhere but a day
  //
  useEffect(
    function () {
      if (!pinnedDate) return;
      const handleKey = (evt) => evt.key === "Escape" && setPinnedDate(null);
      const handlePress = (evt) =>
        !evt.target.closest?.("[data-date]") && setPinnedDate(null);
      document.addEventListener("keydown", handleKey);
      document.addEventListener("pointerdown", handlePress);
      return function () {
        document.removeEventListener("keydown", handleKey);
        document.removeEventListener("pointerdown", handlePress);
      };
    },
    [pinnedDate],
  );

  // Dependencies are primitives (timestamps, numbers, strings) so the
  // memo actually hits; Date objects would be new on every render.
  //
  const monthList = useMemo(
    function () {
      const startMonth = startOfMonth(startTime);
      return eachMonthOfInterval({
        start: startMonth,
        end: addMonths(startMonth, count),
      });
    },
    [startTime, count],
  );

  const intervalDateKeys = useMemo(
    function () {
      if (!intervalsEnabled) return NO_DATES;
      const rangeStart = startOfMonth(startTime);
      const rangeEnd = endOfMonth(addMonths(rangeStart, count));
      return buildIntervalDateKeys(
        new Date(intervalFromTime),
        rangeStart,
        rangeEnd,
        intervalStep,
        intervalUnit,
      );
    },
    [
      intervalsEnabled,
      intervalFromTime,
      startTime,
      count,
      intervalStep,
      intervalUnit,
    ],
  );

  const handleRangeSelect = useCallback(
    function (anchorKey, endKey) {
      if (activeTool === "none") return;
      const tool = COLOUR_IDS.includes(activeTool)
        ? colourTool(activeTool, tint)
        : activeTool;
      setMarks((current) =>
        applyToolToRange(current, anchorKey, endKey, tool, intervalDateKeys),
      );
    },
    [activeTool, tint, intervalDateKeys],
  );

  // keyboard activation (Enter/Space) marks a single day; pointer
  // input goes through the drag handler instead
  //
  const handleDayKeyActivate = useCallback(
    (dateKey) => handleRangeSelect(dateKey, dateKey),
    [handleRangeSelect],
  );

  const toolActive = activeTool !== "none";
  const { dragFrom, dragTo, handlePointerDown } = useDragSelect(
    toolActive,
    handleRangeSelect,
  );

  const todayKey = format(new Date(), "yyyy-MM-dd");
  const firstVisibleKey = format(monthList[0], "yyyy-MM-dd");
  const lastVisibleKey = format(
    endOfMonth(monthList[monthList.length - 1]),
    "yyyy-MM-dd",
  );

  const handleMutePast = function () {
    setMarks((current) =>
      mutePastDates(current, firstVisibleKey, lastVisibleKey, intervalDateKeys),
    );
  };

  // months are consecutive, so a January that isn't the first card
  // always has the December before it on screen
  //
  const months = useMemo(
    () =>
      monthList.map((month, index) => {
        return (
          <Month
            key={month.getTime()}
            month={month}
            newYear={index > 0 && month.getMonth() === 0}
            intervalDateKeys={intervalDateKeys}
            marks={marks}
            notesByDate={notesByDate}
            zonesByDate={zonesByDate}
            legend={legend}
            onNoteHover={setHoveredNoteDate}
            showToday={showToday}
            toolActive={toolActive}
            dragFrom={dragFrom}
            dragTo={dragTo}
            onDayKeyActivate={handleDayKeyActivate}
            pinnedDate={pinnedDate}
            onDayPin={handleDayPin}
          />
        );
      }),
    [
      monthList,
      intervalDateKeys,
      marks,
      notesByDate,
      zonesByDate,
      legend,
      showToday,
      toolActive,
      dragFrom,
      dragTo,
      handleDayKeyActivate,
      pinnedDate,
      handleDayPin,
    ],
  );

  const markList = Object.values(marks);
  const hasColours = markList.some((mark) => mark.color || mark.link);
  const hasMuted = markList.some((mark) => mark.muted);
  // unused colours keep their saved meaning; it shows again once used
  //
  const usedColours = MARK_COLOURS.filter((colour) =>
    markList.some((mark) => mark.color === colour.id),
  );

  return (
    <div className="cal-app">
      <header className="app-bar">
        {viewingShared && (
          <SharedBanner
            problems={shared.problems}
            onKeep={handleKeepShared}
            onDiscard={handleBackToMine}
          />
        )}
        <div className="app-actions">
          {!showSettings && toolActive && (
            <span className="app-tool-status">
              Marking: {toolName(activeTool)}{" "}
              <button
                type="button"
                className="bar-button"
                onClick={() => setActiveTool("none")}
              >
                Stop
              </button>
            </span>
          )}
          <span className="app-copy-status" role="status">
            {copyStatus}
          </span>
          <SavedMenu
            calendars={savedList.calendars}
            currentId={savedList.currentId}
            viewingShared={viewingShared}
            onSave={handleSaveCurrent}
            onSaveAsNew={handleSaveAsNew}
            onOpen={handleOpenSaved}
            onNew={handleNewCalendar}
            onDelete={handleDeleteSaved}
          />
          <button type="button" className="bar-button" onClick={handleCopyLink}>
            Copy link
          </button>
          <button
            type="button"
            className="bar-button"
            aria-label={`Switch to ${nextTheme} theme`}
            title={`Switch to ${nextTheme} theme`}
            onClick={handleThemeToggle}
          >
            {nextTheme === "dark" ? "☾ Dark" : "☀ Light"}
          </button>
          <button
            type="button"
            className="bar-button"
            aria-expanded={showAbout}
            aria-controls="cal-about"
            onClick={() => setShowAbout((current) => !current)}
          >
            About
          </button>
          <button
            type="button"
            className="bar-button"
            aria-expanded={showSettings}
            aria-controls="cal-settings"
            onClick={handleSettingsToggle}
          >
            {showSettings ? "Hide settings" : "Show settings"}
          </button>
        </div>
      </header>

      {showAbout && <About onHide={() => setShowAbout(false)} />}

      {showSettings && (
        <section className="settings" id="cal-settings">
          <div
            className="settings-group"
            role="group"
            aria-labelledby="cal-view-heading"
          >
            <h3 className="settings-heading" id="cal-view-heading">
              Calendar
            </h3>
            <div className="settings-row">
              <div className="field field-months">
                <label htmlFor="cal-count">Months</label>
                <input
                  id="cal-count"
                  type="range"
                  min="1"
                  max={MAX_MONTHS}
                  step="1"
                  value={count}
                  onChange={handleCountChange}
                />
                <output htmlFor="cal-count" className="field-value">
                  {count}
                </output>
              </div>
              <div className="field">
                <label htmlFor="cal-start-date">Starting</label>
                <input
                  id="cal-start-date"
                  type="month"
                  name="cal-start-date"
                  value={startMonthKey}
                  onChange={handleStartChange}
                />
                <button
                  type="button"
                  className="link-button"
                  aria-label="Start at this month"
                  disabled={startMonthKey === todayKey.slice(0, 7)}
                  onClick={handleStartThisMonth}
                >
                  This month
                </button>
              </div>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={showToday}
                  onChange={handleShowTodayToggle}
                />
                Highlight today
              </label>
            </div>
            <div className="settings-row">
              <div className="field">
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={intervalsEnabled}
                    onChange={handleIntervalsToggle}
                  />
                  Repeat every
                </label>
                <div className="interval-inputs">
                  <input
                    id="cal-interval-value"
                    type="number"
                    name="cal-interval-value"
                    aria-label="Interval length"
                    min="1"
                    step="1"
                    value={intervalValue}
                    disabled={!intervalsEnabled}
                    onChange={handleIntervalValueChange}
                  />
                  <select
                    name="cal-interval-unit"
                    aria-label="Interval unit"
                    value={intervalUnit}
                    disabled={!intervalsEnabled}
                    onChange={handleIntervalUnitChange}
                  >
                    <option value="days">days</option>
                    <option value="weeks">weeks</option>
                    <option value="months">months</option>
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor="cal-interval-from">from</label>
                <input
                  id="cal-interval-from"
                  type="date"
                  name="cal-interval-from"
                  value={intervalFromKey}
                  disabled={!intervalsEnabled}
                  onChange={handleIntervalFromChange}
                />
              </div>
              <span className="field-note">
                with {PAST_INTERVALS} before it, highlighted in indigo
              </span>
            </div>
          </div>
          <div
            className="settings-group"
            role="group"
            aria-labelledby="cal-mark-label"
          >
            <h3 className="settings-heading" id="cal-mark-label">
              Mark dates
            </h3>
            <div className="mark-bar">
              <div
                className={tint ? "mark-tools mark-tools-tinted" : "mark-tools"}
              >
                <button
                  type="button"
                  className="mark-tool mark-tool-text"
                  aria-pressed={!toolActive}
                  onClick={() => setActiveTool("none")}
                >
                  Off
                </button>
                {MARK_COLOURS.map((colour) => (
                  <button
                    key={colour.id}
                    type="button"
                    className={`mark-tool mark-swatch mark-swatch-${colour.id}`}
                    aria-label={swatchLabel(colour)}
                    title={swatchLabel(colour)}
                    aria-pressed={activeTool === colour.id}
                    onClick={() => handleToolSelect(colour.id)}
                  />
                ))}
                <button
                  type="button"
                  className="mark-tool mark-tool-text mark-tool-tint"
                  title="Paint a softer shade of each colour"
                  aria-pressed={tint}
                  onClick={() => setTint((current) => !current)}
                >
                  Tint
                </button>
                <button
                  type="button"
                  className="mark-tool mark-tool-text mark-tool-link"
                  title="Blend the day before into the day after, e.g. a travel day"
                  aria-pressed={activeTool === "link"}
                  onClick={() => handleToolSelect("link")}
                >
                  Link
                </button>
                <button
                  type="button"
                  className="mark-tool mark-tool-text mark-tool-mute"
                  aria-pressed={activeTool === "mute"}
                  onClick={() => handleToolSelect("mute")}
                >
                  Mute
                </button>
                <button
                  type="button"
                  className="mark-tool mark-tool-text mark-tool-erase"
                  title="Remove colours from dates"
                  aria-pressed={activeTool === "erase"}
                  onClick={() => handleToolSelect("erase")}
                >
                  Erase
                </button>
              </div>
              <div className="mark-clears">
                <button
                  type="button"
                  className="mark-clear"
                  disabled={firstVisibleKey >= todayKey}
                  onClick={handleMutePast}
                >
                  Mute past dates
                </button>
              </div>
            </div>
            <p className="mark-hint">
              {activeTool === "mute"
                ? "Click a date to mute it. Dragging across dates mutes only the ones with no colour or interval. Pick Off when done."
                : activeTool === "link"
                  ? "Click a date to blend the colour of the day before into the day after. Pick Off when done."
                  : toolActive
                    ? activeTool === "erase"
                      ? "Click or drag across dates to remove their colour or link. Muted dates stay muted. Pick Off when done."
                      : "Click a date to toggle, or drag across dates to mark a range. Pick Off when done."
                    : "Pick a colour, Link, Mute or Erase, then click or drag across dates. Tint paints softer shades."}
            </p>
          </div>
          <div className="settings-footer">
            <ResetMenu
              hasColours={hasColours}
              hasMuted={hasMuted}
              noteCount={notes.length}
              zoneCount={zones.length}
              hasLegend={legendCount > 0}
              onReset={handleReset}
            />
          </div>
        </section>
      )}

      <section
        className={[
          "months",
          toolActive && "marking",
          dragFrom && "dragging",
          pinnedDate && "has-pinned",
        ]
          .filter(Boolean)
          .join(" ")}
        onPointerDown={handlePointerDown}
      >
        {months}
      </section>

      {showLegend && (
        <Legend
          colours={usedColours}
          showMuted={hasMuted}
          labels={legend}
          intervalText={
            intervalsEnabled && describeInterval(intervalStep, intervalUnit)
          }
          showToday={showToday}
          onLabelChange={handleLegendChange}
          activeTool={activeTool}
          onToolSelect={handleToolSelect}
          onHide={() => setShowLegend(false)}
        />
      )}

      {showNotes && (
        <Notes
          notes={notes}
          defaultDate={firstVisibleKey}
          highlightDate={hoveredNoteDate || pinnedDate}
          onAdd={handleNoteAdd}
          onUpdate={handleNoteUpdate}
          onDelete={handleNoteDelete}
          onHide={() => setShowNotes(false)}
        />
      )}

      {showZones && (
        <TimeZones
          changes={zones}
          defaultDate={firstVisibleKey}
          highlightDate={hoveredNoteDate || pinnedDate}
          onAdd={handleZoneAdd}
          onDelete={handleZoneDelete}
          onHide={() => setShowZones(false)}
        />
      )}

      {(!showLegend || !showNotes || !showZones) && (
        <div className="section-toggles">
          {!showLegend && (
            <button
              type="button"
              className="note-button"
              onClick={() => setShowLegend(true)}
            >
              {legendCount ? "Show legend" : "Add legend"}
            </button>
          )}
          {!showNotes && (
            <button
              type="button"
              className="note-button"
              onClick={() => setShowNotes(true)}
            >
              {notes.length ? `Show notes (${notes.length})` : "Add notes"}
            </button>
          )}
          {!showZones && (
            <button
              type="button"
              className="note-button"
              onClick={() => setShowZones(true)}
            >
              {zones.length
                ? `Show time zones (${zones.length})`
                : "Add time zones"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
