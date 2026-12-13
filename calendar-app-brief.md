# Calendar app: next features

## Context

Small React calendar app, exported from CodeSandbox as a zip. It renders a configurable number of months starting from a chosen date, and highlights repeating interval dates (e.g. every 8 weeks) plus today.

- Stack: React, `date-fns`, plain CSS (nested CSS, so it relies on native nesting or a build step that supports it).
- Intended home: `~/Documents/projects/lang/js/react/calendar-app`
- After the project is in place, add an entry to `~/Documents/projects/INDEX.md` and update its `Generated:` timestamp.
- Read the existing code before changing anything. Keep changes small and in the existing style (function components, hooks, `function` expressions for handlers).

## Files

- `CalApp.js`: state and settings UI (month count slider, start date, interval value + unit). Builds the interval date set and renders a `Month` per month.
- `Month.js`: renders one month as a table (Mon to Sun, 6 week rows). Adds CSS classes per cell.
- `styles.css`: design tokens in `:root`, settings panel, month cards, cell states.

## Current behaviour

- `count` (1 to 24 months), `start` (date), `intervalValue` (default 8), `intervalUnit` (`days` | `weeks` | `months`, default `weeks`).
- `buildIntervalDateKeys(start, limit, value, unit)` walks from `start` to the end of the visible range, adding each occurrence as a `"yyyy-MM-dd"` string to a `Set`. A 1000-iteration guard prevents runaway loops. `value` is clamped to at least 1.
- `Month` receives `intervalDateKeys` and checks each cell with `intervalDateKeys.has(format(cellDate, "yyyy-MM-dd"))`.
- Cell classes: `day-mon`..`day-sun`, `day-ignored` (padding cells outside the month), `day-interval`, `day-today`.
- Styling rules that matter:
  - Table uses `border-collapse: separate; border-spacing: 0`. Do not go back to `collapse`: differing border colours on adjacent cells caused visible gaps.
  - Every `td` has the same border treatment. Cell state is shown by background and text colour only.
  - Today = orange ring + soft tint. Interval = solid indigo fill. Today + interval = indigo fill with the orange ring.

## Known issues to fix first

1. **`useMemo` is not actually caching.** `startMonth`, `endMonth` and `rangeEnd` are new `Date` objects on every render, so the memo dependencies always change. Memoize on primitives instead (e.g. `start.getTime()`, `count`, `intervalValue`, `intervalUnit`) or compute the dates inside the memo.
2. **Date parsing.** `new Date("yyyy-MM-dd")` parses as UTC and can land on the previous day in some timezones. Use `parseISO` from `date-fns` in `handleStartChange`.
3. **`handleIntervalValueChange`** stores the raw string. Normalise to a number (or keep the string for the input and clamp when computing).

## New features

### 1. Intervals as an optional feature (on/off)

- Add an "Intervals" toggle (checkbox or switch) in the settings panel.
- When off: no interval dates are computed or highlighted, and the value/unit inputs are disabled (or hidden).
- When on: current behaviour.
- Default: on.

### 2. Select dates and give them specific colours

- Let the user click a day cell to mark it with a colour from a small palette (suggest 6 to 8 colours plus "clear").
- Store marks as a map keyed by `"yyyy-MM-dd"`, e.g. `{ "2026-08-27": { color: "teal" } }`.
- Colours should be CSS variables or modifier classes (e.g. `day-color-teal`), not inline styles, so the theme stays in `styles.css`.
- Clicking opens a small popover or inline palette on the cell. Clicking the same colour again, or choosing "clear", removes the mark.
- Marks must work independently of the interval toggle.
- Keep the palette accessible: text colour must stay readable on every fill, and each swatch needs an accessible name.

### 3. Mark dates as muted

- A date can be marked "muted" (e.g. a day that is not relevant or not available). Muted cells render greyed out: lighter text, subtle strike or hatch pattern, no accent fill.
- Muted is a separate flag from colour: `{ muted: true }`. Decide the precedence below.
- Muted should be available from the same click menu as the colours.

### Precedence

Highest to lowest for the cell background:

1. Muted (greys the cell out and suppresses interval and colour fills)
2. User-chosen colour
3. Interval highlight
4. Weekend tint
5. Default

Today's orange ring always shows, regardless of the above.

Update (Dec 2026): a single click with Mute mutes any date. Range mutes (drag, "Mute past dates") skip dates that have a colour or fall on an interval.

## Suggested implementation

- Lift state into `CalApp`: `intervalsEnabled`, `marks` (object keyed by date string).
- Pass `intervalDateKeys` (empty `Set` when disabled), `marks`, and an `onDayClick(dateKey)` / `onMarkChange(dateKey, mark)` handler down to `Month`.
- In `Month`, derive classes per cell from `marks[key]` and add the matching modifier classes.
- Keep a single `format(cellDate, "yyyy-MM-dd")` per cell instead of formatting several times.
- Optional: persist `marks`, `intervalsEnabled`, interval value/unit and start date to `localStorage` (wrap reads/writes in try/catch). Ask first if unsure.
- Cells are currently `<td>` with a `<div className="day">`. For click and keyboard access, use a real `<button>` inside the cell rather than putting a handler on the `td`.

## Acceptance checks

- Toggling intervals off removes all interval highlights and the UI stays responsive at 24 months.
- Marking a date with a colour shows that colour, with the correct text contrast, and it survives changing the month count or start date.
- Muted dates are visibly muted and override interval and colour fills.
- Today is always still distinguishable.
- No visible gaps or seams in the grid, including around the leading and trailing empty cells.
- Works at narrow widths (cards wrap, popover stays on screen).

## Not in scope (unless asked)

- Backend or accounts.
- Event titles or notes on dates.
- Changing the week start (stays Monday).
