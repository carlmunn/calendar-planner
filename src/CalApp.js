//import RowItem from "./RowItem";
import Month from "./Month";
import Legend from "./Legend";
import Notes from "./Notes";
import ResetMenu from "./ResetMenu";
import About from "./About";
import SharedBanner from "./SharedBanner";
import Version from "./Version";
import useDragSelect from "./useDragSelect";
import {
  buildMark,
  setMarkForDate,
  applyToolToRange,
  mutePastDates,
  clearMarkField,
} from "./marks";
import {
  readShareObject,
  shareObjectToState,
  stateToShareObject,
  buildShareUrl,
} from "./shareLink";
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
  addWeeks,
  addDays,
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

const normaliseIntervalValue = function (value) {
  return Math.max(1, Math.floor(Number(value)) || 1);
};

const addInterval = function (date, value, unit) {
  const v = normaliseIntervalValue(value);
  switch (unit) {
    case "days":
      return addDays(date, v);
    case "weeks":
      return addWeeks(date, v);
    case "months":
      return addMonths(date, v);
    default:
      return addWeeks(date, v);
  }
};

const buildIntervalDateKeys = function (start, limit, value, unit) {
  const keys = new Set();
  let cursor = start;
  // safety cap so a bad value/unit combo can't spin forever
  let guard = 0;

  while (cursor <= limit && guard < 1000) {
    keys.add(format(cursor, "yyyy-MM-dd"));
    cursor = addInterval(cursor, value, unit);
    guard++;
  }

  return keys;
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
// above this many months the notes list is too far below the calendars
// to be useful on hover, so notes show as a popup on the cell instead
//
const NOTE_POPUP_AFTER_MONTHS = 3;
const COLOUR_IDS = MARK_COLOURS.map((c) => c.id);
const KNOWN_TOOLS = ["none", "mute", "erase", ...COLOUR_IDS];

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

const restoreTool = function (value) {
  return KNOWN_TOOLS.includes(value) ? value : "none";
};

const LEGEND_IDS = [...COLOUR_IDS, "mute"];

const toolName = function (tool) {
  const colour = MARK_COLOURS.find((c) => c.id === tool);
  if (colour) return colour.label;
  return tool === "mute" ? "Mute" : "Erase";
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
      buildMark(restoreColour(mark.color), mark.muted),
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
    intervalsEnabled: saved.intervalsEnabled ?? false,
    intervalValue: saved.intervalValue ?? defaults.intervalValue,
    intervalUnit: saved.intervalUnit || defaults.intervalUnit,
    showToday: saved.showToday ?? false,
    marks: restoreMarks(saved.marks),
    notes: restoreNotes(saved.notes),
    showNotes: saved.showNotes ?? false,
    legend: restoreLegend(saved.legend),
    showLegend: saved.showLegend ?? false,
    activeTool: restoreTool(saved.activeTool),
  };
};

// Reads a calendar passed in the address (see shareLink.js). Returns null
// when there is none, so the saved calendar loads as usual.
//
const loadShared = function () {
  const found = readShareObject(
    window.location.search,
    window.location.hash,
    COLOUR_IDS,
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
    activeTool: "none",
  };
};

const clearShareFromAddress = function () {
  window.history.replaceState(null, "", window.location.pathname);
};

const COPY_STATUS_MS = 2500;

export default function CalApp(props) {
  const [saved] = useState(loadSaved);
  const [shared] = useState(loadShared);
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
  let [legend, setLegend] = useState(initial.legend);
  let [showLegend, setShowLegend] = useState(initial.showLegend);
  let [activeTool, setActiveTool] = useState(initial.activeTool);
  let [showSettings, setShowSettings] = useState(saved.showSettings ?? true);
  let [showAbout, setShowAbout] = useState(false);
  let [viewingShared, setViewingShared] = useState(!!shared);
  let [copyStatus, setCopyStatus] = useState("");

  const startTime = start.getTime();
  const startKey = format(start, "yyyy-MM-dd");
  const intervalStep = normaliseIntervalValue(intervalValue);

  // While a shared calendar is open, only display preferences are saved,
  // so the user's own calendar is untouched until they choose "Keep this".
  //
  useEffect(
    function () {
      const preferences = { theme, showSettings };
      if (viewingShared) {
        saveSettings({ ...saved, ...preferences });
        return;
      }
      saveSettings({
        count,
        start: startKey,
        intervalsEnabled,
        intervalValue,
        intervalUnit,
        showToday,
        activeTool,
        marks,
        notes,
        showNotes,
        legend,
        showLegend,
        ...preferences,
      });
    },
    [
      saved,
      viewingShared,
      count,
      activeTool,
      startKey,
      intervalsEnabled,
      intervalValue,
      intervalUnit,
      showToday,
      marks,
      notes,
      showNotes,
      legend,
      showLegend,
      theme,
      showSettings,
    ],
  );

  const handleKeepShared = function () {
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
        count,
        marks,
        notes,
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
      await navigator.clipboard.writeText(buildShareUrl(baseUrl, object));
      setCopyStatus("Link copied");
    } catch {
      setCopyStatus("Couldn't copy the link");
    }
  };

  const handleCountChange = function (evt) {
    setCount(Number(evt.target.value));
  };

  const handleStartChange = function (evt) {
    setStart(parseDateInput(evt.target.value) || new Date());
  };

  const handleStartToday = function () {
    setStart(new Date());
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
    setIntervalsEnabled(false);
    setIntervalValue(defaults.intervalValue);
    setIntervalUnit(defaults.intervalUnit);
    setShowToday(false);
    setActiveTool("none");
  };

  const handleReset = function (parts) {
    if (parts.colours) setMarks((current) => clearMarkField(current, "color"));
    if (parts.muted) setMarks((current) => clearMarkField(current, "muted"));
    if (parts.notes) setNotes([]);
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
    return meaning ? `${colour.label}: ${meaning}` : colour.label;
  };
  const [hoveredNoteDate, setHoveredNoteDate] = useState(null);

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
      const rangeEnd = endOfMonth(addMonths(startOfMonth(startTime), count));
      return buildIntervalDateKeys(
        new Date(startTime),
        rangeEnd,
        intervalStep,
        intervalUnit,
      );
    },
    [intervalsEnabled, startTime, count, intervalStep, intervalUnit],
  );

  const handleRangeSelect = useCallback(
    function (anchorKey, endKey) {
      if (activeTool === "none") return;
      setMarks((current) =>
        applyToolToRange(
          current,
          anchorKey,
          endKey,
          activeTool,
          intervalDateKeys,
        ),
      );
    },
    [activeTool, intervalDateKeys],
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
            legend={legend}
            onNoteHover={setHoveredNoteDate}
            showToday={showToday}
            toolActive={toolActive}
            dragFrom={dragFrom}
            dragTo={dragTo}
            onDayKeyActivate={handleDayKeyActivate}
          />
        );
      }),
    [
      monthList,
      intervalDateKeys,
      marks,
      notesByDate,
      legend,
      showToday,
      toolActive,
      dragFrom,
      dragTo,
      handleDayKeyActivate,
    ],
  );

  const markList = Object.values(marks);
  const hasColours = markList.some((mark) => mark.color);
  const hasMuted = markList.some((mark) => mark.muted);
  // unused colours keep their saved meaning; it shows again once used
  //
  const usedColours = MARK_COLOURS.filter((colour) =>
    markList.some((mark) => mark.color === colour.id),
  );

  return (
    <div className="cal-app">
      <header className="app-bar">
        <h1 className="app-title">Calendar planner</h1>
        <div className="app-actions">
          {!showSettings && toolActive && (
            <span className="app-tool-status">
              Marking: {toolName(activeTool)}{" "}
              <button
                type="button"
                className="link-button"
                onClick={() => setActiveTool("none")}
              >
                Stop
              </button>
            </span>
          )}
          <span className="app-copy-status" role="status">
            {copyStatus}
          </span>
          <button
            type="button"
            className="link-button"
            onClick={handleCopyLink}
          >
            Copy link
          </button>
          <button
            type="button"
            className="link-button"
            aria-expanded={showAbout}
            aria-controls="cal-about"
            onClick={() => setShowAbout((current) => !current)}
          >
            About
          </button>
          <button
            type="button"
            className="link-button"
            aria-expanded={showSettings}
            aria-controls="cal-settings"
            onClick={() => setShowSettings((current) => !current)}
          >
            {showSettings ? "Hide settings" : "Show settings"}
          </button>
        </div>
      </header>

      {showAbout && <About onHide={() => setShowAbout(false)} />}

      {viewingShared && (
        <SharedBanner
          problems={shared.problems}
          onKeep={handleKeepShared}
          onDiscard={handleBackToMine}
        />
      )}

      {showSettings && (
        <section className="settings" id="cal-settings">
          <div className="option">
            <label htmlFor="cal-count">Months: {count}</label>
            <input
              id="cal-count"
              type="range"
              min="1"
              max={MAX_MONTHS}
              step="1"
              value={count}
              onChange={handleCountChange}
            />
          </div>
          <div className="option">
            <div className="option-header">
              <label htmlFor="cal-start-date">Start Date</label>
              <button
                type="button"
                className="link-button"
                aria-label="Set start date to today"
                disabled={startKey === todayKey}
                onClick={handleStartToday}
              >
                Today
              </button>
            </div>
            <input
              id="cal-start-date"
              type="date"
              name="cal-start-date"
              value={startKey}
              onChange={handleStartChange}
            />
          </div>
          <div className="option">
            <label className="toggle">
              <input
                type="checkbox"
                checked={showToday}
                onChange={handleShowTodayToggle}
              />
              Highlight today
            </label>
          </div>
          <div className="option option-theme">
            <span className="option-label">Theme</span>
            <button
              type="button"
              className="theme-toggle"
              aria-label={`Switch to ${nextTheme} theme`}
              title={`Switch to ${nextTheme} theme`}
              onClick={handleThemeToggle}
            >
              {nextTheme === "dark" ? "☾ Dark" : "☀ Light"}
            </button>
          </div>
          <div className="option">
            <label className="toggle">
              <input
                type="checkbox"
                checked={intervalsEnabled}
                onChange={handleIntervalsToggle}
              />
              Intervals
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
                <option value="days">Days</option>
                <option value="weeks">Weeks</option>
                <option value="months">Months</option>
              </select>
            </div>
          </div>
          <div className="option option-wide">
            <span className="option-label" id="cal-mark-label">
              Mark dates
            </span>
            <div className="mark-bar">
              <div
                className="mark-tools"
                role="group"
                aria-labelledby="cal-mark-label"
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
                <ResetMenu
                  hasColours={hasColours}
                  hasMuted={hasMuted}
                  noteCount={notes.length}
                  hasLegend={legendCount > 0}
                  onReset={handleReset}
                />
              </div>
            </div>
            <p className="mark-hint">
              {activeTool === "mute"
                ? "Click a date to mute it. Dragging across dates mutes only the ones with no colour or interval. Pick Off when done."
                : toolActive
                  ? activeTool === "erase"
                    ? "Click or drag across dates to remove their colour. Muted dates stay muted. Pick Off when done."
                    : "Click a date to toggle, or drag across dates to mark a range. Pick Off when done."
                  : "Pick a colour, Mute or Erase, then click or drag across dates."}
            </p>
          </div>
        </section>
      )}

      <section
        className={[
          "months",
          toolActive && "marking",
          (!showNotes || monthList.length > NOTE_POPUP_AFTER_MONTHS) &&
            "note-popups",
        ]
          .filter(Boolean)
          .join(" ")}
        onPointerDown={handlePointerDown}
      >
        {months}
      </section>

      {(!showLegend || !showNotes) && (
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
        </div>
      )}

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
          onHide={() => setShowLegend(false)}
        />
      )}

      {showNotes && (
        <Notes
          notes={notes}
          defaultDate={firstVisibleKey}
          highlightDate={hoveredNoteDate}
          onAdd={handleNoteAdd}
          onUpdate={handleNoteUpdate}
          onDelete={handleNoteDelete}
          onHide={() => setShowNotes(false)}
        />
      )}

      <Version />
    </div>
  );
}
