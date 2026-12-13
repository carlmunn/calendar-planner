import React from "react";

import {
  format,
  addDays,
  eachDayOfInterval,
  endOfMonth,
  isToday,
} from "date-fns";

import { describeZoneChange } from "./zoneChanges";
import { linkEnds } from "./marks";

const NO_MARKS = {};

const dayStateClassNames = function (cellDate, state) {
  const names = [];
  if (state.isInterval) names.push("day-interval");
  if (state.showToday && isToday(cellDate)) names.push("day-today");
  if (state.inDragRange) names.push("day-in-range");
  if (state.color) names.push("day-colored", `day-color-${state.color}`);
  if (state.color && state.tint) names.push("day-tint");
  if (state.link) names.push("day-link", ...linkToClassNames(state.linkEnds));
  if (state.muted) names.push("day-muted");
  if (state.notes) names.push("day-has-note");
  if (state.zones) names.push("day-zone-change");
  if (state.info) names.push("day-has-info");
  if (state.pinned) names.push("day-pinned");
  return names;
};

// What the hover/pinned popup says about a day: legend meanings for its
// colour and mute, then its notes. Null when there is nothing to say.
//
const dayInfo = function (state) {
  const legend = state.legend || NO_MARKS;
  const meanings = [];
  const colourMeaning = state.color && legend[state.color]?.trim();
  const muteMeaning = state.muted && legend.mute?.trim();
  if (colourMeaning) {
    meanings.push({
      swatch: `mark-swatch-${state.color}`,
      text: colourMeaning,
    });
  }
  if (muteMeaning) {
    meanings.push({ swatch: "legend-swatch-muted", text: muteMeaning });
  }
  const notes = state.notes || [];
  const zones = (state.zones || []).map(describeZoneChange);
  if (!meanings.length && !notes.length && !zones.length) return null;
  return { meanings, notes, zones };
};

const renderTip = function (cellDate, info) {
  return (
    <span className="note-tip" aria-hidden="true">
      <span className="note-tip-date">
        {format(cellDate, "EEE d MMM yyyy")}
      </span>
      {info.meanings.map((meaning) => (
        <span key={meaning.swatch} className="note-tip-meaning">
          <span className={`legend-swatch ${meaning.swatch}`} />
          {meaning.text}
        </span>
      ))}
      {info.zones.map((text, index) => (
        <span key={`z-${index}`} className="note-tip-zone">
          <span className="zone-bar" />
          Time zone: {text}
        </span>
      ))}
      {info.notes.map((text, index) => (
        <span key={index} className="note-tip-line">
          {text}
        </span>
      ))}
    </span>
  );
};

// The CSS colour for one end of a link day. The colours themselves stay
// in styles.css; this only names which token to use.
//
const linkEndColour = function (end) {
  if (!end) return "transparent";
  const colour = `var(--cal-mark-${end.color})`;
  if (!end.tint) return colour;
  return `color-mix(in srgb, ${colour} var(--cal-tint-amount), var(--cal-bg))`;
};

// The day number sits on the right half, so it takes the text colour
// of the colour the link blends into (see td.day-link-to-* in CSS).
//
const linkToClassNames = function (ends) {
  const to = ends?.to;
  if (!to) return [];
  return to.tint ? ["day-link-to-tint"] : [`day-link-to-${to.color}`];
};

const linkStyle = function (ends) {
  return {
    "--link-from": linkEndColour(ends.from),
    "--link-to": linkEndColour(ends.to),
  };
};

const describeEnd = function (end) {
  if (!end) return "nothing";
  return end.tint ? `${end.color} tint` : end.color;
};

const describeDay = function (cellDate, state) {
  const parts = [format(cellDate, "EEEE d MMMM yyyy")];
  if (isToday(cellDate)) parts.push("today");
  if (state.isInterval) parts.push("interval");
  if (state.color) {
    const meaning = state.legend?.[state.color]?.trim();
    const name = state.tint ? `${state.color} tint` : state.color;
    parts.push(meaning ? `${name}: ${meaning}` : name);
  }
  if (state.link) {
    const { from, to } = state.linkEnds;
    parts.push(`link from ${describeEnd(from)} to ${describeEnd(to)}`);
  }
  if (state.muted) {
    const meaning = state.legend?.mute?.trim();
    parts.push(meaning ? `muted: ${meaning}` : "muted");
  }
  if (state.zones) {
    const changes = state.zones.map(describeZoneChange).join("; ");
    parts.push(`time zone change: ${changes}`);
  }
  if (state.notes) parts.push(`notes: ${state.notes.join("; ")}`);
  return parts.join(", ");
};

export default function Month(props) {
  const month = props.month; // Date is start of the month
  const offset = (month.getDay() + 6) % 7;
  const intervalDateKeys = props.intervalDateKeys;
  const marks = props.marks || NO_MARKS;
  const notesByDate = props.notesByDate || NO_MARKS;
  const zonesByDate = props.zonesByDate || NO_MARKS;
  const { dragFrom, dragTo, onDayKeyActivate, onNoteHover, onDayPin } = props;

  // "yyyy-MM-dd" strings sort the same as the dates they represent
  //
  const isInDragRange = function (dateKey) {
    return !!dragFrom && dateKey >= dragFrom && dateKey <= dragTo;
  };
  // With no marking tool, a click pins the day's popup (touch has no
  // hover). With a tool, detail is 0 for keyboard-triggered clicks;
  // pointer clicks are already handled by the drag select, so applying
  // them here would double-toggle.
  //
  const handleDayClick = function (evt, dateKey) {
    if (!props.toolActive) {
      onDayPin(dateKey);
      return;
    }
    if (evt.detail !== 0) return;
    onDayKeyActivate(dateKey);
  };

  // mouse only: touch has no hover, and a tap would leave it stuck on
  //
  const handleNoteHover = function (evt, dateKey) {
    if (evt.pointerType !== "mouse" || !onNoteHover) return;
    onNoteHover(dateKey);
  };

  const dayPos = {
    0: "Mon",
    1: "Tue",
    2: "Wed",
    3: "Thu",
    4: "Fri",
    5: "Sat",
    6: "Sun",
  };

  const days = eachDayOfInterval({
    start: props.month,
    end: endOfMonth(props.month),
  });

  const lookupDay = function (dayIdx) {
    const num = dayIdx - offset + 1;

    if (num > days.length) {
      return null;
    } else if (dayIdx < offset) {
      return null;
    } else if (dayIdx <= 6) {
      return num;
    } else {
      return num;
    }
  };

  // Padding cells belong to the month before or after; their date only
  // appears on hover so the grid stays clean but they can be identified.
  //
  const renderEmptyCell = function (dayNum, weekdayClass, dayIdx) {
    const cellDate = addDays(month, dayIdx - offset);
    return (
      <td
        key={`d-${dayNum}`}
        className={`${weekdayClass} day-ignored`}
        title={format(cellDate, "EEEE d MMMM yyyy")}
      >
        <div className="day day-outside" aria-hidden="true">
          {format(cellDate, "d MMM")}
        </div>
      </td>
    );
  };

  const renderDayCell = function (dayNum, weekdayClass, dayStr) {
    const cellDate = days[dayStr - 1];
    const dateKey = format(cellDate, "yyyy-MM-dd");
    const mark = marks[dateKey];
    const state = {
      isInterval: !!intervalDateKeys && intervalDateKeys.has(dateKey),
      showToday: props.showToday,
      inDragRange: isInDragRange(dateKey),
      color: mark?.color,
      tint: !!mark?.tint,
      link: !!mark?.link,
      linkEnds:
        mark?.link &&
        linkEnds(
          marks,
          format(addDays(cellDate, -1), "yyyy-MM-dd"),
          format(addDays(cellDate, 1), "yyyy-MM-dd"),
        ),
      muted: !!mark?.muted,
      notes: notesByDate[dateKey],
      zones: zonesByDate[dateKey],
      legend: props.legend,
      pinned: props.pinnedDate === dateKey,
    };
    const info = dayInfo(state);
    state.info = !!info;
    const cNames = [weekdayClass, ...dayStateClassNames(cellDate, state)];

    return (
      <td
        key={`d-${dayNum}`}
        className={cNames.join(" ")}
        style={state.link ? linkStyle(state.linkEnds) : undefined}
        onPointerEnter={info && ((evt) => handleNoteHover(evt, dateKey))}
        onPointerLeave={info && ((evt) => handleNoteHover(evt, null))}
      >
        <button
          type="button"
          className="day-button"
          data-date={dateKey}
          disabled={!props.toolActive && !info}
          aria-expanded={props.toolActive || !info ? undefined : state.pinned}
          aria-label={describeDay(cellDate, state)}
          onClick={(evt) => handleDayClick(evt, dateKey)}
        >
          <span className="day">{dayStr}</span>
          {state.notes && <span className="note-dot" aria-hidden="true" />}
        </button>
        {info && renderTip(cellDate, info)}
      </td>
    );
  };

  return (
    <section className={props.newYear ? "month month-new-year" : "month"}>
      {props.newYear && (
        <div className="new-year-badge">New year {format(month, "yyyy")}</div>
      )}
      <h4>{format(month, "LLLL, yyyy")}</h4>
      <table>
        <thead>
          <tr>
            {Object.values(dayPos).map((dayStr) => {
              return <th key={dayStr}>{dayStr}</th>;
            })}
          </tr>
        </thead>

        <tbody>
          {[...new Array(6)].map(function (_, weekNum) {
            return (
              <tr key={`m-${weekNum}`}>
                {[...new Array(7)].map((_, dayNum) => {
                  const weekdayClass = `day-${dayPos[dayNum]}`.toLowerCase();
                  const dayIdx = weekNum * 7 + dayNum;
                  const dayStr = lookupDay(dayIdx);
                  if (!dayStr)
                    return renderEmptyCell(dayNum, weekdayClass, dayIdx);
                  return renderDayCell(dayNum, weekdayClass, dayStr);
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
