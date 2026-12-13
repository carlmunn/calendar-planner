import React from "react";

import {
  format,
  addDays,
  eachDayOfInterval,
  endOfMonth,
  isToday,
} from "date-fns";

const NO_MARKS = {};

const dayStateClassNames = function (cellDate, state) {
  const names = [];
  if (state.isInterval) names.push("day-interval");
  if (state.showToday && isToday(cellDate)) names.push("day-today");
  if (state.inDragRange) names.push("day-in-range");
  if (state.color) names.push("day-colored", `day-color-${state.color}`);
  if (state.muted) names.push("day-muted");
  if (state.notes) names.push("day-has-note");
  return names;
};

const describeDay = function (cellDate, state) {
  const parts = [format(cellDate, "EEEE d MMMM yyyy")];
  if (isToday(cellDate)) parts.push("today");
  if (state.isInterval) parts.push("interval");
  if (state.color) {
    const meaning = state.legend?.[state.color]?.trim();
    parts.push(meaning ? `${state.color}: ${meaning}` : state.color);
  }
  if (state.muted) {
    const meaning = state.legend?.mute?.trim();
    parts.push(meaning ? `muted: ${meaning}` : "muted");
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
  const { dragFrom, dragTo, onDayKeyActivate, onNoteHover } = props;

  // "yyyy-MM-dd" strings sort the same as the dates they represent
  //
  const isInDragRange = function (dateKey) {
    return !!dragFrom && dateKey >= dragFrom && dateKey <= dragTo;
  };
  // detail is 0 for keyboard-triggered clicks; pointer clicks are already
  // handled by the drag select, so applying them here would double-toggle
  //
  const handleDayClick = function (evt, dateKey) {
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
      muted: !!mark?.muted,
      notes: notesByDate[dateKey],
      legend: props.legend,
    };
    const cNames = [weekdayClass, ...dayStateClassNames(cellDate, state)];

    return (
      <td
        key={`d-${dayNum}`}
        className={cNames.join(" ")}
        onPointerEnter={state.notes && ((evt) => handleNoteHover(evt, dateKey))}
        onPointerLeave={state.notes && ((evt) => handleNoteHover(evt, null))}
      >
        <button
          type="button"
          className="day-button"
          data-date={dateKey}
          disabled={!props.toolActive}
          aria-label={describeDay(cellDate, state)}
          onClick={(evt) => handleDayClick(evt, dateKey)}
        >
          <span className="day">{dayStr}</span>
          {state.notes && <span className="note-dot" aria-hidden="true" />}
        </button>
        {state.notes && (
          <span className="note-tip" aria-hidden="true">
            {state.notes.map((text, index) => (
              <span key={index} className="note-tip-line">
                {text}
              </span>
            ))}
          </span>
        )}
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
