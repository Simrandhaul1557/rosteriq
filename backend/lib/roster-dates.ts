import { WEEKDAYS, type Weekday } from "@backend/lib/roster-types";

export function isValidMonth(month: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return false;
  }

  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber, 0));
  return date.getUTCFullYear() === year && date.getUTCMonth() === monthNumber - 1;
}

export function getMonthDays(month: string): string[] {
  if (!isValidMonth(month)) {
    return [];
  }

  const [year, monthNumber] = month.split("-").map(Number);
  const totalDays = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return Array.from({ length: totalDays }, (_, index) => {
    const day = String(index + 1).padStart(2, "0");
    return `${month}-${day}`;
  });
}

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const month = date.slice(0, 7);
  return isValidMonth(month) && getMonthDays(month).includes(date);
}

export function getWeekday(date: string): Weekday {
  const parsed = new Date(`${date}T12:00:00Z`);
  return WEEKDAYS[parsed.getUTCDay()];
}

export function formatMonth(month: string): string {
  if (!isValidMonth(month)) {
    return month;
  }

  const [year, monthNumber] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthNumber - 1, 1)));
}

export function formatDate(date: string): string {
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

export function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

export function datesBetween(startDate: string, endDate: string): string[] {
  if (startDate > endDate) {
    return [];
  }

  const dates: string[] = [];
  const cursor = new Date(`${startDate}T12:00:00Z`);
  const end = new Date(`${endDate}T12:00:00Z`);

  while (cursor <= end) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
}
