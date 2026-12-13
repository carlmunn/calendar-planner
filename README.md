# Calendar planner

A small React app for planning across several months at once. Colour-code dates, grey out days that don't matter, highlight repeating intervals, and keep short notes against specific dates.

## Why

Most calendar apps show one month at a time and hide everything inside events. This one lays out several months side by side so you can see the shape of a period at a glance: a trip, a roster, school terms, days away, or something that repeats every 8 weeks. A whole calendar also fits in a link, so an AI agent can turn a plain description into a calendar a person can read (see [Links and AI agents](#links-and-ai-agents)).

![Calendar planner in dark mode: the settings panel with an 8-week interval, then November to February with coloured dates, muted days, today ringed and a time zone change](docs/screenshot.png)

## Features

- **Multi-month view.** Show 1 to 24 months from any start month. Weeks start on Monday.
- **Colour marking.** Pick a colour and click a date, or drag across a range. Seven colours, chosen to be easy to tell apart, with readable text on every fill.
- **Tints.** Turn on **Tint** to paint a softer shade of any colour: same group and legend entry, but easy to tell apart (e.g. Christmas Day inside a trip).
- **Link (travel days).** A linked date blends the colour of the day before into the day after, with a sharp change just past the middle, so a travel day reads as moving from one place to the next.
- **Mute.** Grey out dates that aren't relevant or available. A single click mutes any date. Dragging across a range, and "Mute past dates", only mute dates with no colour or interval, so marked days stay visible.
- **Erase.** Remove colours from dates by clicking or dragging. Muted dates stay muted.
- **Intervals.** Highlight a repeating date, e.g. every 8 weeks from a date you choose, plus the 3 repeats before it. Off by default.
- **Highlight today.** An orange ring on today's date. Off by default.
- **Legend.** Hidden until you click "Add legend". A compact list of the colours you have used, each with what it means (e.g. red = travel), small enough to fit in a screenshot of the calendar.
- **Notes.** Hidden until you click "Add notes". Add, edit and delete notes on specific dates. Dates with a note show a dot. Hovering a date, or clicking it when no marking tool is selected, shows its notes, colour meaning and any time zone change in a popup.
- **Time zones.** Hidden until you click "Add time zones". Record the day you arrive in a new time zone (e.g. Hong Kong → Auckland). A small bar marks the change between that day and the one before, and hovering the day shows the zones and the clock shift (+5 h), allowing for daylight saving.
- **Reset.** Clear colours, muted dates, notes, legend labels or settings, in any combination.
- **Hide settings.** Collapse the settings panel to a single bar when you just want to look at the calendar.
- **Share by link.** "Copy link" puts the whole calendar in a URL. It opens as just the calendar and legend (notes stay behind "Show notes" and in the date popups), and doesn't touch the viewer's own calendar unless they choose "Keep this".
- **Saved calendars.** The **Saved** menu keeps named calendars in the browser. Switching saves the open one first, like tabs; an unsaved calendar asks for a name before you leave it.
- **Version.** The About panel shows the git commit the page was built from, its date and how long ago that was, so you can tell whether the deployed site is current.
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
| `pnpm test`  | Unit tests (marks, intervals, links) |

In development, add `?preset=<name>` to the address to load a test calendar: `empty`, `legend`, `intervals`, `full`, `marks` or `saved`. `?preset=restore` puts back the calendar you had before. See `src/debugPresets.js`.

The project also runs on CodeSandbox, imported from this repository.

## How to use it

1. Set the number of months and the starting month. Tick **Repeat every** to highlight an interval from a date.
2. Under **Mark dates**, pick a colour, **Mute** or **Erase**, then click or drag across dates. Pick **Off** when you're done.
3. Open **Add legend** to name your colours, and **Add notes** to write notes against dates.

Keyboard users can tab to a date while a tool is selected and press Enter or Space to mark it.

## Links and AI agents

A calendar can be passed in the URL as readable query parameters, as JSON in `#data=`, or compressed in `#z=`. "Copy link" keeps links short: dates after the first in a list only repeat what changed (`2026-12-03..04,08`), and it switches to the compressed form when that is at least 20% shorter. Notes are limited to 200 characters.

```
/calendar-planner/?start=2027-01-01&months=2&red=2027-01-10..2027-01-20&mute=2027-01-01..2027-01-05&legend.red=Trip&note=2027-01-12~Flight+to+Sydney
```

The full format, written for AI agents, is in [`public/llms.txt`](public/llms.txt) and served at `/calendar-planner/llms.txt`. Point an agent at the site and ask it to build a link from a description. If part of a link can't be read, the banner lists what was skipped and the rest still loads.

## Browser support

Uses modern CSS: native nesting, `light-dark()`, `color-mix()`, `:has()` and anchor positioning. Current Chrome, Edge, Safari and Firefox are fine. Where anchor positioning isn't supported, the note popups are skipped. The notes list and screen reader labels still work.

## Project structure

```
scripts/
  with-version.js   runs start/build with git version info (About panel, CSS cache-busting)
public/
  index.html
  llms.txt          link format guide for AI agents
  styles.css        theme tokens and all styling
src/
  index.js          entry point
  CalApp.js         state, settings panel, saving to localStorage
  About.js          "Why this exists" panel
  SharedBanner.js   banner shown when a calendar is opened from a link
  marks.js          colour/mute logic for clicks, ranges and "Mute past dates"
  intervals.js      repeating interval dates
  debugPresets.js   dev-only ?preset= test calendars
  shareLink.js      reading and writing calendar links
  linkCompression.js  compressed #z= links (browser CompressionStream)
  TimeZones.js      time zone changes panel
  zoneChanges.js    time zone offsets and labels (browser Intl API)
  Version.js        version line in About (reads the generated src/version.json)
  Month.js          one month as a table of day buttons
  Legend.js         colour legend
  Notes.js          notes list and form
  ResetMenu.js      reset options
  SavedMenu.js      Saved menu: save, switch and delete calendars
  savedCalendars.js the saved calendars list in localStorage
  useDragSelect.js  click-and-drag date selection
```

## Built with

- [React](https://react.dev) 19 (Create React App)
- [date-fns](https://date-fns.org) for date maths
- Plain CSS, no UI framework
