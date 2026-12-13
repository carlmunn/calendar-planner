# Calendar app 

See @calendar-app-brief.md

## Checking the UI

Don't fill in the calendar by hand. On the dev server (`BROWSER=none PORT=3123 npm start`), open `http://localhost:3123/calendar-planner?preset=<name>`: `empty`, `legend`, `intervals` or `full` (see `src/debugPresets.js`; add a preset there when a new feature needs one). `?preset=restore` puts back the calendar the first preset replaced. Development only.
