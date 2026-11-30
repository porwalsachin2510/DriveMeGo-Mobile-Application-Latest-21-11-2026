export const TIME_WINDOWS = [
  { key: "any", label: "Any time", start: null, end: null },
  { key: "early", label: "6:00 AM – 9:00 AM", start: 6 * 60, end: 9 * 60 },
  { key: "morning", label: "8:00 AM – 11:00 AM", start: 8 * 60, end: 11 * 60 },
  { key: "midday", label: "12:00 PM – 3:00 PM", start: 12 * 60, end: 15 * 60 },
  { key: "evening", label: "5:00 PM – 8:00 PM", start: 17 * 60, end: 20 * 60 },
  { key: "night", label: "8:00 PM – 11:00 PM", start: 20 * 60, end: 23 * 60 },
];

export const findTimeWindow = (key) => TIME_WINDOWS.find((w) => w.key === key) || TIME_WINDOWS[0];

export const toMinutes = (value) => {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/);
  if (!match) return null;
  let hours = Number(match[1]) % 24;
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;
  return hours * 60 + minutes;
};

export const formatTime12 = (value) => {
  const mins = toMinutes(value);
  if (mins === null) return String(value || "");
  const h = Math.floor(mins / 60);
  const m = String(mins % 60).padStart(2, "0");
  return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`;
};

export const routeMatchesTimeWindow = (route, key) => {
  const window = findTimeWindow(key);
  if (window.start === null) return true;
  const times = (route?.tripTimes || [])
    .flatMap((t) => [t.departureTime, t.returnTime])
    .map(toMinutes)
    .filter((m) => m !== null);
  if (!times.length) return true;
  return times.some((m) => m >= window.start && m <= window.end);
};
