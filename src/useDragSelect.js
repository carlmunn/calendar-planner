import { useState, useRef, useEffect } from "react";

const dateKeyFromElement = function (element) {
  const button = element?.closest?.("[data-date]");
  return button ? button.dataset.date : null;
};

// Tracks a press-and-drag across day buttons (anything with data-date).
// Uses elementFromPoint on pointermove rather than pointerenter so it also
// works for touch, where the pressed element captures the pointer.
//
export default function useDragSelect(enabled, onSelect) {
  const [drag, setDrag] = useState(null);
  const dragRef = useRef(null);
  const onSelectRef = useRef(onSelect);
  const dragging = drag !== null;

  useEffect(
    function () {
      onSelectRef.current = onSelect;
    },
    [onSelect],
  );

  const handlePointerDown = function (evt) {
    if (!enabled || evt.button !== 0) return;
    const key = dateKeyFromElement(evt.target);
    if (!key) return;

    // stops text selection while dragging; the click event still fires
    //
    evt.preventDefault();
    dragRef.current = { anchor: key, current: key };
    setDrag(dragRef.current);
  };

  useEffect(
    function () {
      if (!dragging) return;

      const handleMove = function (evt) {
        const drag = dragRef.current;
        const key = dateKeyFromElement(
          document.elementFromPoint(evt.clientX, evt.clientY),
        );
        if (!drag || !key || key === drag.current) return;
        dragRef.current = { ...drag, current: key };
        setDrag(dragRef.current);
      };

      const finish = function (apply) {
        const drag = dragRef.current;
        dragRef.current = null;
        setDrag(null);
        if (apply && drag) onSelectRef.current(drag.anchor, drag.current);
      };

      const handleUp = () => finish(true);
      const handleCancel = () => finish(false);

      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", handleUp);
      window.addEventListener("pointercancel", handleCancel);
      return function () {
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", handleUp);
        window.removeEventListener("pointercancel", handleCancel);
      };
    },
    [dragging],
  );

  const sorted = drag ? [drag.anchor, drag.current].sort() : null;

  return {
    dragFrom: sorted ? sorted[0] : null,
    dragTo: sorted ? sorted[1] : null,
    handlePointerDown,
  };
}
