// Time zone changes are stored as { id, date, from, to }, where date is
// the first day in the new zone and from/to are IANA names such as
// "Europe/London". All zone data comes from the browser's Intl API.
//
const FALLBACK_ZONES = ["UTC"];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const allTimeZones = function () {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return FALLBACK_ZONES;
  }
};

// Intl knows more zones than supportedValuesOf lists (aliases such as
// "Asia/Calcutta"), so validity is checked by asking Intl directly.
//
export const isTimeZone = function (zone) {
  if (typeof zone !== "string" || !zone.trim()) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

// "America/Argentina/Buenos_Aires" -> "Buenos Aires"
//
export const zoneLabel = function (zone) {
  return zone.split("/").pop().replace(/_/g, " ");
};

// Minutes ahead of UTC at midday on the given "yyyy-MM-dd", so daylight
// saving on that date is taken into account.
//
export const zoneOffsetMinutes = function (zone, dateKey) {
  const at = new Date(`${dateKey}T12:00:00Z`);
  const name = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    timeZoneName: "longOffset",
  })
    .formatToParts(at)
    .find((part) => part.type === "timeZoneName").value;
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
  if (!match) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === "-" ? -minutes : minutes;
};

// "+13 h", "-5 h 30 m", "no change"
//
export const formatShift = function (minutes) {
  if (minutes === 0) return "no change";
  const sign = minutes > 0 ? "+" : "-";
  const hours = Math.floor(Math.abs(minutes) / 60);
  const rest = Math.abs(minutes) % 60;
  return `${sign}${hours} h${rest ? ` ${rest} m` : ""}`;
};

export const describeZoneChange = function (change) {
  const shift =
    zoneOffsetMinutes(change.to, change.date) -
    zoneOffsetMinutes(change.from, change.date);
  return `${zoneLabel(change.from)} → ${zoneLabel(change.to)}, ${formatShift(shift)}`;
};

export const isZoneChange = function (change) {
  return (
    !!change &&
    typeof change.date === "string" &&
    DATE_PATTERN.test(change.date) &&
    isTimeZone(change.from) &&
    isTimeZone(change.to)
  );
};

export const restoreZoneChanges = function (value, makeId) {
  if (!Array.isArray(value)) return [];
  return value.filter(isZoneChange).map((change) => ({
    id: String(change.id || makeId()),
    date: change.date,
    from: change.from,
    to: change.to,
  }));
};

export const groupZoneChangesByDate = function (changes) {
  return changes.reduce((acc, change) => {
    acc[change.date] = [...(acc[change.date] || []), change];
    return acc;
  }, {});
};
