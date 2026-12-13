import { useState, useMemo, useEffect } from "react";
import { format, parseISO } from "date-fns";

import { NOTE_MAX_LENGTH } from "./shareLink";

const formatNoteDate = function (dateKey) {
  return format(parseISO(dateKey), "EEE d MMM yyyy");
};

const byDate = function (a, b) {
  return a.date.localeCompare(b.date);
};

function NoteItem(props) {
  const { note, highlighted, onUpdate, onDelete } = props;
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(note.date);
  const [text, setText] = useState(note.text);

  const startEditing = function () {
    setDate(note.date);
    setText(note.text);
    setEditing(true);
  };

  const handleSave = function (evt) {
    evt.preventDefault();
    const trimmed = text.trim();
    if (!date || !trimmed) return;
    onUpdate(note.id, { date, text: trimmed });
    setEditing(false);
  };

  const handleKeyDown = function (evt) {
    if (evt.key === "Escape") setEditing(false);
  };

  if (editing) {
    return (
      <li className="note note-editing">
        <form
          className="note-form"
          onSubmit={handleSave}
          onKeyDown={handleKeyDown}
        >
          <input
            type="date"
            aria-label="Note date"
            value={date}
            required
            onChange={(evt) => setDate(evt.target.value)}
          />
          <input
            type="text"
            aria-label="Note text"
            maxLength={NOTE_MAX_LENGTH}
            value={text}
            required
            autoFocus
            onChange={(evt) => setText(evt.target.value)}
          />
          <button type="submit" className="note-button">
            Save
          </button>
          <button
            type="button"
            className="note-button"
            onClick={() => setEditing(false)}
          >
            Cancel
          </button>
        </form>
      </li>
    );
  }

  return (
    <li className={highlighted ? "note note-highlight" : "note"}>
      <time className="note-date" dateTime={note.date}>
        {formatNoteDate(note.date)}
      </time>
      <span className="note-text">{note.text}</span>
      <span className="note-actions">
        <button
          type="button"
          className="note-button"
          aria-label={`Edit note: ${note.text}`}
          onClick={startEditing}
        >
          Edit
        </button>
        <button
          type="button"
          className="note-button"
          aria-label={`Delete note: ${note.text}`}
          onClick={() => onDelete(note.id)}
        >
          Delete
        </button>
      </span>
    </li>
  );
}

export default function Notes(props) {
  const {
    notes,
    defaultDate,
    highlightDate,
    onAdd,
    onUpdate,
    onDelete,
    onHide,
  } = props;
  const [date, setDate] = useState(defaultDate);

  // follow the first visible month when the range moves, so the date
  // picker opens on a month that is on screen
  //
  useEffect(() => setDate(defaultDate), [defaultDate]);
  const [text, setText] = useState("");

  const sortedNotes = useMemo(() => [...notes].sort(byDate), [notes]);

  const handleAdd = function (evt) {
    evt.preventDefault();
    const trimmed = text.trim();
    if (!date || !trimmed) return;
    onAdd(date, trimmed);
    setText("");
  };

  return (
    <section className="notes" aria-labelledby="cal-notes-heading">
      <div className="panel-header">
        <h3 id="cal-notes-heading">Notes</h3>
        <button type="button" className="link-button" onClick={onHide}>
          Hide
        </button>
      </div>
      <form className="note-form" onSubmit={handleAdd}>
        <input
          type="date"
          aria-label="New note date"
          value={date}
          required
          onChange={(evt) => setDate(evt.target.value)}
        />
        <input
          type="text"
          aria-label="New note text"
          maxLength={NOTE_MAX_LENGTH}
          placeholder="e.g. Flight out of New Zealand"
          value={text}
          onChange={(evt) => setText(evt.target.value)}
        />
        <button
          type="submit"
          className="note-button note-add"
          disabled={!text.trim()}
        >
          Add
        </button>
      </form>
      {sortedNotes.length === 0 ? (
        <p className="notes-empty">No notes yet.</p>
      ) : (
        <ul className="note-list">
          {sortedNotes.map((note) => (
            <NoteItem
              key={note.id}
              note={note}
              highlighted={note.date === highlightDate}
              onUpdate={onUpdate}
              onDelete={onDelete}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
