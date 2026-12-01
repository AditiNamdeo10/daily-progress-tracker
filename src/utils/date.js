/**
 * Pure local-date utilities using YYYY-MM-DD keys to avoid UTC timezone drift.
 */

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const JS_DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Format a Date object into local YYYY-MM-DD.
 * @param {Date} date
 * @returns {string}
 */
export function toDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parse a YYYY-MM-DD key into a local Date at noon (avoids DST boundary issues).
 * @param {string} key
 * @returns {Date}
 */
export function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/**
 * Add (or subtract) days from a YYYY-MM-DD key.
 * @param {string} key
 * @param {number} delta
 * @returns {string}
 */
export function addDays(key, delta) {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + delta);
  return toDateKey(date);
}

/**
 * Format a YYYY-MM-DD key for display.
 * @param {string} key
 * @param {string} [todayKey]
 * @returns {{ weekday: string, fullDate: string, relative: string }}
 */
export function formatDisplayDate(key, todayKey = toDateKey()) {
  const date = parseDateKey(key);
  const weekday = date.toLocaleDateString('en-US', { weekday: 'long' });
  const fullDate = date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  let relative = '';
  if (key === todayKey) {
    relative = 'Today';
  } else if (key === addDays(todayKey, -1)) {
    relative = 'Yesterday';
  } else if (key === addDays(todayKey, 1)) {
    relative = 'Tomorrow';
  }

  return { weekday, fullDate, relative };
}

/**
 * Build a 6-row (42-cell) Monday-first calendar grid for a given year & 0-indexed month.
 * @param {number} year
 * @param {number} month 0-11
 * @returns {{ label: string, year: number, month: number, weekdays: string[], cells: Array<{ key: string, day: number, inMonth: boolean }> }}
 */
export function buildMonthGrid(year, month) {
  const firstOfMonth = new Date(year, month, 1, 12, 0, 0, 0);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - startOffset, 12, 0, 0, 0);

  const cells = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i,
      12, 0, 0, 0
    );
    cells.push({
      key: toDateKey(cellDate),
      day: cellDate.getDate(),
      inMonth: cellDate.getMonth() === month && cellDate.getFullYear() === year,
    });
  }

  return {
    label: `${MONTH_NAMES[month]} ${year}`,
    year,
    month,
    weekdays: SHORT_WEEKDAYS,
    cells,
  };
}

/**
 * Step a (year, month) pair by +1 or -1 month.
 * @param {number} year
 * @param {number} month 0-11
 * @param {number} delta
 * @returns {{ year: number, month: number }}
 */
export function stepMonth(year, month, delta) {
  const d = new Date(year, month + delta, 1, 12, 0, 0, 0);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/**
 * Check if a habit is scheduled on a given YYYY-MM-DD date key.
 * @param {{ schedule?: string, customDays?: number[] }} habit
 * @param {string} dateKey
 * @returns {boolean}
 */
export function isHabitScheduledForDate(habit, dateKey) {
  const dayIndex = parseDateKey(dateKey).getDay(); // 0 = Sun, 6 = Sat
  const schedule = habit.schedule || 'daily';
  if (schedule === 'daily') return true;
  if (schedule === 'weekdays') return dayIndex >= 1 && dayIndex <= 5;
  if (schedule === 'weekends') return dayIndex === 0 || dayIndex === 6;
  if (schedule === 'custom') {
    const days = Array.isArray(habit.customDays) ? habit.customDays : [];
    return days.includes(dayIndex);
  }
  return true;
}

export function getWeekdayShort(dayIndex) {
  return JS_DAY_LABELS[dayIndex] || '';
}
