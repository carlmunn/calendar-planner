# Calendar planner

A small React app for planning across several months at once. Colour-code dates, grey out days that don't matter, highlight repeating intervals, and keep short notes against specific dates.

![Calendar planner in dark mode, showing two months, the settings panel and the Add legend and Add notes buttons](docs/screenshot.png)

## Features

- **Multi-month view.** Show 1 to 24 months from any start date. Weeks start on Monday.
- **Colour marking.** Pick a colour and click a date, or drag across a range. Seven colours, chosen to be easy to tell apart, with readable text on every fill.
- **Mute.** Grey out dates that aren't relevant or available. "Mute past dates" does every visible day before today in one go.
- **Erase.** Remove colours from dates by clicking or dragging. Muted dates stay muted.
- **Intervals.** Highlight a repeating date, e.g. every 8 weeks, from the start date. Off by default.
- **Highlight today.** An orange ring on today's date. Off by default.
- **Legend.** Hidden until you click "Add legend". Lists the colours you have used so you can note what each one means (e.g. red = travel).
- **Notes.** Hidden until you click "Add notes". Add, edit and delete notes on specific dates. Dates with a note show a dot. On desktop, hovering the date shows the note.
- **Reset.** Clear colours, muted dates, notes, legend labels or settings, in any combination.
- **Light and dark themes.** Follows your system setting until you pick one with the theme button.
- **Saved in the browser.** Everything is kept in `localStorage`. There is no account and no backend.

## Getting started

Needs Node.js and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm start
```

The app runs at http://localhost:3000.

| Command      | What it does                         |
| ------------ | ------------------------------------ |
| `pnpm start` | Development server with live reload  |
| `pnpm build` | Production build in `build/`         |
| `pnpm test`  | Test runner (no tests yet)           |

The project also runs on CodeSandbox, imported from this repository.

## How to use it

1. Set the number of months and the start date.
2. Under **Mark dates**, pick a colour, **Mute** or **Erase**, then click or drag across dates. Pick **Off** when you're done.
3. Open **Add legend** to name your colours, and **Add notes** to write notes against dates.

Keyboard users can tab to a date while a tool is selected and press Enter or Space to mark it.

## Browser support

Uses modern CSS: native nesting, `light-dark()`, `color-mix()`, `:has()` and anchor positioning. Current Chrome, Edge, Safari and Firefox are fine. Where anchor positioning isn't supported, the note popups are skipped. The notes list and screen reader labels still work.

## Project structure

```
public/
  index.html
  styles.css        theme tokens and all styling
src/
  index.js          entry point
  CalApp.js         state, settings panel, saving to localStorage
  Month.js          one month as a table of day buttons
  Legend.js         colour legend
  Notes.js          notes list and form
  ResetMenu.js      reset options
  useDragSelect.js  click-and-drag date selection
```

## Built with

- [React](https://react.dev) 19 (Create React App)
- [date-fns](https://date-fns.org) for date maths
- Plain CSS, no UI framework
