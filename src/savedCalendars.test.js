import {
  SAVED_KEY,
  putCalendar,
  readSavedList,
  removeCalendar,
  setCurrent,
  withoutPreferences,
} from "./savedCalendars";

const now = new Date("2026-12-13T10:00:00Z");
let nextId = 0;
const makeId = () => `id${++nextId}`;
const empty = { calendars: [], currentId: null };

describe("saved calendars", () => {
  beforeEach(() => localStorage.clear());

  test("adds a calendar, then updates it in place", () => {
    const first = putCalendar(empty, {
      name: " Trip ",
      data: { count: 2 },
      now,
      makeId,
    });
    expect(first.list.calendars).toEqual([
      {
        id: first.id,
        name: "Trip",
        data: { count: 2 },
        savedAt: now.toISOString(),
      },
    ]);
    const second = putCalendar(first.list, {
      id: first.id,
      name: "",
      data: { count: 3 },
      now,
      makeId,
    });
    expect(second.list.calendars).toHaveLength(1);
    expect(second.list.calendars[0]).toMatchObject({
      name: "Trip",
      data: { count: 3 },
    });
  });

  test("an empty name becomes Untitled", () => {
    const { list } = putCalendar(empty, { name: "  ", data: {}, now, makeId });
    expect(list.calendars[0].name).toBe("Untitled");
  });

  test("removing the current calendar clears currentId", () => {
    const { list, id } = putCalendar(empty, {
      name: "A",
      data: {},
      now,
      makeId,
    });
    expect(removeCalendar(setCurrent(list, id), id)).toEqual(empty);
  });

  test("drops display preferences from saved data", () => {
    expect(
      withoutPreferences({ count: 1, theme: "dark", showSettings: false }),
    ).toEqual({ count: 1 });
  });

  test("reads back what was stored, ignoring broken entries", () => {
    localStorage.setItem(
      SAVED_KEY,
      JSON.stringify({
        calendars: [{ id: "a", name: "A", data: {} }, { id: 3 }],
        currentId: "missing",
      }),
    );
    expect(readSavedList()).toEqual({
      calendars: [{ id: "a", name: "A", data: {} }],
      currentId: null,
    });
  });

  test("bad JSON reads as an empty list", () => {
    localStorage.setItem(SAVED_KEY, "{");
    expect(readSavedList()).toEqual(empty);
  });
});
