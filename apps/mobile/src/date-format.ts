const calendarDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseCalendarDate(value: string) {
  const match = calendarDatePattern.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) {
    return null;
  }
  return { year, month, day };
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

export function formatCalendarDate(value: string | null | undefined) {
  const date = typeof value === "string" ? parseCalendarDate(value) : null;
  return date ? `${date.year}年${date.month}月${date.day}日` : "";
}

export function formatDateTime(epochMs: number) {
  if (!Number.isFinite(epochMs)) return "";
  const date = new Date(epochMs);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function todayCalendarDate() {
  const date = new Date();
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isCalendarDate(value: string) {
  return parseCalendarDate(value) !== null;
}
