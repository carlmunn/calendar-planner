import { useState, useMemo, useEffect } from "react";
import { format, parseISO } from "date-fns";

import { allTimeZones, isTimeZone, describeZoneChange } from "./zoneChanges";

const LOCAL_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const ZONE_LIST_ID = "cal-zone-list";
// The form's last pair and recently used zones, kept apart from the
// calendar's own saved data so they survive opening a shared link
//
const MEMORY_KEY = "cal-app:zone-form";
const MAX_RECENT = 6;

const loadMemory = function () {
  try {
    const saved = JSON.parse(localStorage.getItem(MEMORY_KEY)) || {};
    const valid = (zone) => (isTimeZone(zone) ? zone : "");
    return {
      from: valid(saved.from),
      to: valid(saved.to),
      recent: Array.isArray(saved.recent)
        ? saved.recent.filter(isTimeZone)
        : [],
    };
  } catch {
    return { from: "", to: "", recent: [] };
  }
};

const saveMemory = function (memory) {
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // storage full or blocked (private mode): the form just won't remember
    //
  }
};

const addRecent = function (recent, zones) {
  const merged = [...zones, ...recent.filter((zone) => !zones.includes(zone))];
  return merged.slice(0, MAX_RECENT);
};

const byDate = function (a, b) {
  return a.date.localeCompare(b.date);
};

// Typing in a datalist input filters ~400 zones, so "auck" finds
// "Pacific/Auckland" without a long select to scroll through.
//
function ZoneInput(props) {
  const { label, value, onChange } = props;
  const invalid = value.trim() !== "" && !isTimeZone(value.trim());

  return (
    <input
      type="text"
      list={ZONE_LIST_ID}
      aria-label={label}
      aria-invalid={invalid}
      placeholder={label}
      value={value}
      autoComplete="off"
      spellCheck={false}
      onChange={(evt) => onChange(evt.target.value)}
    />
  );
}

export default function TimeZones(props) {
  const { changes, defaultDate, highlightDate, onAdd, onDelete, onHide } =
    props;
  const sorted = useMemo(() => [...changes].sort(byDate), [changes]);
  const lastZone = sorted.length ? sorted[sorted.length - 1].to : LOCAL_ZONE;
  const [memory, setMemory] = useState(loadMemory);

  // recent zones first so they are at the top of the dropdown
  //
  const zones = useMemo(
    () => [
      ...memory.recent,
      ...allTimeZones().filter((zone) => !memory.recent.includes(zone)),
    ],
    [memory.recent],
  );

  const [date, setDate] = useState(defaultDate);
  const [from, setFrom] = useState(memory.from || lastZone);
  const [to, setTo] = useState(memory.to);

  // follow the first visible month, as the notes form does
  //
  useEffect(() => setDate(defaultDate), [defaultDate]);

  // fields keep what was typed (spaces help the datalist search);
  // the trimmed value is what gets checked and saved
  //
  const fromZone = from.trim();
  const toZone = to.trim();
  const canAdd =
    date && isTimeZone(fromZone) && isTimeZone(toZone) && fromZone !== toZone;

  const handleAdd = function (evt) {
    evt.preventDefault();
    if (!canAdd) return;
    onAdd({ date, from: fromZone, to: toZone });
    // the pair stays filled in (and is remembered) because the same
    // zones are usually used again; Swap covers the trip back
    //
    const next = {
      from: fromZone,
      to: toZone,
      recent: addRecent(memory.recent, [toZone, fromZone]),
    };
    setMemory(next);
    saveMemory(next);
  };

  const handleSwap = function () {
    setFrom(to);
    setTo(from);
  };

  return (
    <section className="zones" aria-labelledby="cal-zones-heading">
      <div className="panel-header">
        <h3 id="cal-zones-heading">Time zones</h3>
        <button type="button" className="link-button" onClick={onHide}>
          Hide
        </button>
      </div>
      <p className="zones-hint">
        Add the date you arrive in a new time zone. A bar marks the change
        between that day and the one before.
      </p>
      <datalist id={ZONE_LIST_ID}>
        {zones.map((zone) => (
          <option key={zone} value={zone} />
        ))}
      </datalist>
      <form className="note-form zone-form" onSubmit={handleAdd}>
        <input
          type="date"
          aria-label="First day in the new time zone"
          value={date}
          required
          onChange={(evt) => setDate(evt.target.value)}
        />
        <ZoneInput
          label="From, e.g. Europe/London"
          value={from}
          onChange={setFrom}
        />
        <button
          type="button"
          className="note-button zone-swap"
          aria-label="Swap from and to"
          title="Swap from and to"
          onClick={handleSwap}
        >
          ⇄
        </button>
        <ZoneInput
          label="To, e.g. Pacific/Auckland"
          value={to}
          onChange={setTo}
        />
        <button
          type="submit"
          className="note-button note-add"
          disabled={!canAdd}
        >
          Add
        </button>
      </form>
      {sorted.length === 0 ? (
        <p className="notes-empty">No time zone changes yet.</p>
      ) : (
        <ul className="note-list">
          {sorted.map((change) => (
            <li
              key={change.id}
              className={
                change.date === highlightDate ? "note note-highlight" : "note"
              }
            >
              <time className="note-date" dateTime={change.date}>
                {format(parseISO(change.date), "EEE d MMM yyyy")}
              </time>
              <span className="note-text">{describeZoneChange(change)}</span>
              <span className="note-actions">
                <button
                  type="button"
                  className="note-button"
                  aria-label={`Delete time zone change on ${change.date}`}
                  onClick={() => onDelete(change.id)}
                >
                  Delete
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
