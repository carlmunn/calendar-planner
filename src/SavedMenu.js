import { useEffect, useRef, useState } from "react";
import { format, parseISO } from "date-fns";

// The "Saved" menu in the top bar: save the open calendar under a name
// and switch between saved ones. Switching saves the open calendar back
// to its entry first (CalApp does that), so it works like tabs. A
// calendar that was never saved asks for a name before it is left.
//
const savedWhen = function (iso) {
  try {
    return format(parseISO(iso), "d MMM, HH:mm");
  } catch {
    return "";
  }
};

export default function SavedMenu(props) {
  const {
    calendars,
    currentId,
    viewingShared,
    onSave,
    onSaveAsNew,
    onOpen,
    onNew,
    onDelete,
  } = props;
  const current = calendars.find((entry) => entry.id === currentId);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  // the switch waiting for the open calendar to be named or discarded:
  // an entry id, or "new" for a blank calendar
  //
  const [pendingSwitch, setPendingSwitch] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [status, setStatus] = useState("");
  const menuRef = useRef(null);
  const nameRef = useRef(null);
  // a shared calendar is saved as a copy; the open entry stays as it was
  //
  const updatesCurrent = !!current && !viewingShared;

  const close = function () {
    setOpen(false);
    setPendingSwitch(null);
    setDeletingId(null);
    setStatus("");
  };

  useEffect(
    function () {
      if (!open) return;
      const handlePointerDown = function (evt) {
        if (!menuRef.current?.contains(evt.target)) close();
      };
      const handleKeyDown = function (evt) {
        if (evt.key === "Escape") close();
      };
      document.addEventListener("pointerdown", handlePointerDown);
      document.addEventListener("keydown", handleKeyDown);
      return function () {
        document.removeEventListener("pointerdown", handlePointerDown);
        document.removeEventListener("keydown", handleKeyDown);
      };
    },
    [open],
  );

  const handleToggleOpen = function () {
    if (open) return close();
    setName(updatesCurrent ? current.name : "");
    setOpen(true);
  };

  const finishPendingSwitch = function () {
    const target = pendingSwitch;
    setPendingSwitch(null);
    if (target === "new") onNew();
    else if (target) onOpen(target);
  };

  const handleSave = function (evt) {
    evt.preventDefault();
    if (!updatesCurrent && !name.trim()) {
      nameRef.current?.focus();
      return;
    }
    if (updatesCurrent) onSave(name);
    else onSaveAsNew(name);
    setStatus(viewingShared ? "Saved a copy" : "Saved");
    if (pendingSwitch) finishPendingSwitch();
  };

  const handleSaveAsNew = function () {
    onSaveAsNew(name);
    setStatus("Saved as new");
  };

  // an unsaved calendar would be lost by switching, so ask first
  //
  const requestSwitch = function (target) {
    setDeletingId(null);
    setStatus("");
    if (updatesCurrent || viewingShared) {
      if (target === "new") onNew();
      else onOpen(target);
      return;
    }
    setPendingSwitch(target);
    nameRef.current?.focus();
  };

  const handleDelete = function (id) {
    if (deletingId !== id) return setDeletingId(id);
    setDeletingId(null);
    onDelete(id);
  };

  return (
    <div className="saved-menu" ref={menuRef}>
      <button
        type="button"
        className="bar-button"
        aria-expanded={open}
        aria-controls="cal-saved-panel"
        onClick={handleToggleOpen}
      >
        {current && !viewingShared ? `Saved: ${current.name}` : "Saved"}
      </button>
      {open && (
        <div id="cal-saved-panel" className="saved-panel">
          <form className="saved-form" onSubmit={handleSave}>
            <label htmlFor="cal-saved-name">
              {updatesCurrent ? "This calendar" : "Save this calendar as"}
            </label>
            <div className="saved-form-row">
              <input
                id="cal-saved-name"
                ref={nameRef}
                type="text"
                maxLength={60}
                placeholder="e.g. NZ trip"
                value={name}
                onChange={(evt) => setName(evt.target.value)}
              />
              <button type="submit" className="mark-clear">
                Save
              </button>
            </div>
            {updatesCurrent && (
              <button
                type="button"
                className="link-button"
                onClick={handleSaveAsNew}
              >
                Save as new
              </button>
            )}
          </form>
          {pendingSwitch && (
            <div className="saved-warning" role="alert">
              <p>This calendar isn't saved. Name it and Save, or:</p>
              <button
                type="button"
                className="mark-clear"
                onClick={finishPendingSwitch}
              >
                Switch without saving
              </button>
            </div>
          )}
          <p className="saved-status" role="status">
            {status}
          </p>
          {calendars.length > 0 && (
            <ul className="saved-list">
              {calendars.map((entry) => (
                <li
                  key={entry.id}
                  className={
                    entry.id === currentId && !viewingShared
                      ? "saved-item saved-item-current"
                      : "saved-item"
                  }
                >
                  <span className="saved-name">{entry.name}</span>
                  <span className="saved-date">{savedWhen(entry.savedAt)}</span>
                  {entry.id === currentId && !viewingShared ? (
                    <span className="saved-open-label">Open</span>
                  ) : (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => requestSwitch(entry.id)}
                    >
                      Open
                    </button>
                  )}
                  <button
                    type="button"
                    className="link-button saved-delete"
                    aria-label={`Delete ${entry.name}`}
                    onClick={() => handleDelete(entry.id)}
                  >
                    {deletingId === entry.id ? "Sure?" : "Delete"}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="mark-clear saved-new"
            onClick={() => requestSwitch("new")}
          >
            New blank calendar
          </button>
        </div>
      )}
    </div>
  );
}
