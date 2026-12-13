import { useState, useRef, useEffect } from "react";

const NOTHING_SELECTED = {
  colours: false,
  muted: false,
  notes: false,
  zones: false,
  legend: false,
  settings: false,
};

const plural = function (count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
};

export default function ResetMenu(props) {
  const { hasColours, hasMuted, noteCount, zoneCount, hasLegend, onReset } =
    props;
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(NOTHING_SELECTED);
  const [confirming, setConfirming] = useState(false);
  const menuRef = useRef(null);

  const options = [
    { id: "colours", label: "Colours", available: hasColours },
    { id: "muted", label: "Muted dates", available: hasMuted },
    {
      id: "notes",
      label: noteCount ? `Notes (${noteCount})` : "Notes",
      available: noteCount > 0,
    },
    {
      id: "zones",
      label: zoneCount ? `Time zones (${zoneCount})` : "Time zones",
      available: zoneCount > 0,
    },
    { id: "legend", label: "Legend labels", available: hasLegend },
    {
      id: "settings",
      label: "Settings (months, start, intervals, today)",
      available: true,
    },
  ];

  const isChosen = (option) => option.available && selected[option.id];
  const anyChosen = options.some(isChosen);
  const available = options.filter((option) => option.available);
  const allChosen = available.length > 0 && available.every(isChosen);
  const allRef = useRef(null);

  // "All" shows a dash when only some options are ticked
  //
  useEffect(
    function () {
      if (allRef.current)
        allRef.current.indeterminate = anyChosen && !allChosen;
    },
    [anyChosen, allChosen, open],
  );
  // notes and time zones can't be rebuilt by clicking dates, so
  // resetting either asks once more
  //
  const lostItems = [
    selected.notes && noteCount > 0 && plural(noteCount, "note", "notes"),
    selected.zones &&
      zoneCount > 0 &&
      plural(zoneCount, "time zone change", "time zone changes"),
  ].filter(Boolean);

  const close = function () {
    setOpen(false);
    setSelected(NOTHING_SELECTED);
    setConfirming(false);
  };

  // closes on Escape or a click outside the menu
  //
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
    setOpen(true);
  };

  const handleOptionChange = function (evt) {
    const { name, checked } = evt.target;
    setSelected((current) => ({ ...current, [name]: checked }));
    setConfirming(false);
  };

  const handleAllChange = function (evt) {
    const { checked } = evt.target;
    setSelected(
      options.reduce(
        (acc, option) => ({ ...acc, [option.id]: checked && option.available }),
        {},
      ),
    );
    setConfirming(false);
  };

  const handleSubmit = function (evt) {
    evt.preventDefault();
    if (!anyChosen) return;
    if (lostItems.length && !confirming) return setConfirming(true);

    const parts = options.reduce(
      (acc, option) => ({ ...acc, [option.id]: isChosen(option) }),
      {},
    );
    onReset(parts);
    close();
  };

  return (
    <div className="reset-menu" ref={menuRef}>
      <button
        type="button"
        className="mark-clear"
        aria-expanded={open}
        aria-controls="cal-reset-panel"
        onClick={handleToggleOpen}
      >
        Reset…
      </button>
      {open && (
        <form
          id="cal-reset-panel"
          className="reset-panel"
          onSubmit={handleSubmit}
        >
          <fieldset>
            <legend>Reset</legend>
            <label className="reset-option reset-option-all">
              <input
                type="checkbox"
                ref={allRef}
                checked={allChosen}
                disabled={available.length === 0}
                onChange={handleAllChange}
              />
              All
            </label>
            {options.map((option) => (
              <label key={option.id} className="reset-option">
                <input
                  type="checkbox"
                  name={option.id}
                  checked={isChosen(option)}
                  disabled={!option.available}
                  onChange={handleOptionChange}
                />
                {option.label}
              </label>
            ))}
          </fieldset>
          {confirming && (
            <p className="reset-warning" role="alert">
              This deletes {lostItems.join(" and ")} for good.
            </p>
          )}
          <div className="reset-actions">
            <button type="button" className="mark-clear" onClick={close}>
              Cancel
            </button>
            <button
              type="submit"
              className="mark-clear reset-confirm"
              disabled={!anyChosen}
            >
              {confirming ? "Yes, reset" : "Reset selected"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
