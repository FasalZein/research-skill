// The one calendar check the providers' date filters and the checker's dates (rule i) share. Pure.

/** True when y-m-d is a real day of the proleptic Gregorian calendar (no rollover: 2026-02-30 is not one). */
export function isCalendarDay(y: number, m: number, d: number): boolean {
  if (![y, m, d].every(Number.isInteger) || y < 1 || y > 9999 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(2000, m, 0)).getUTCDate() - (m === 2 && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 1 : 0);
}
