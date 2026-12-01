import { addDays, toDateKey } from './date.js';

/**
 * Calculate completion stats for a single date based on Daily Tasks, Focus, and Reflection.
 * @param {object} state
 * @param {string} dateKey
 */
export function getDayProgress(state, dateKey) {
  const dayLog = state.days?.[dateKey] || {};
  const tasks = dayLog.tasks || [];
  const focusMinutes = dayLog.focusMinutes || 0;
  const focusSessions = dayLog.focusSessions || 0;

  const completedTasks = tasks.filter((t) => t.done).length;
  const totalItems = tasks.length;
  const percent = totalItems > 0 ? Math.round((completedTasks / totalItems) * 100) : 0;

  const hasReflection = Boolean(
    dayLog.mood ||
    dayLog.win?.trim() ||
    dayLog.notes?.trim() ||
    dayLog.tomorrowFocus?.trim()
  );

  return {
    dateKey,
    tasksTotal: tasks.length,
    tasksCompleted: completedTasks,
    totalItems,
    percent,
    focusMinutes,
    focusSessions,
    hasReflection,
    mood: dayLog.mood || null,
  };
}

/**
 * Compute current streak and best streak across all recorded days.
 * A day counts toward a streak if percent >= threshold (default 50%) and totalItems > 0.
 * If today has not yet reached the threshold, current streak preserves yesterday's active run.
 */
export function computeStreaks(state, todayKey = toDateKey(), threshold = 50) {
  const allDates = new Set(Object.keys(state.days || {}));
  allDates.add(todayKey);

  const sorted = Array.from(allDates).sort();
  if (sorted.length === 0) {
    return { current: 0, best: 0, activeToday: false };
  }

  const firstKey = sorted[0];
  const lastKey = todayKey > sorted[sorted.length - 1] ? todayKey : sorted[sorted.length - 1];

  let best = 0;
  let running = 0;
  let cursor = firstKey;
  let guard = 0;

  while (cursor <= lastKey && guard < 2000) {
    const stats = getDayProgress(state, cursor);
    const qualified = stats.totalItems > 0 && stats.percent >= threshold;
    if (qualified) {
      running += 1;
      if (running > best) best = running;
    } else if (cursor !== todayKey) {
      running = 0;
    }
    cursor = addDays(cursor, 1);
    guard += 1;
  }

  const todayStats = getDayProgress(state, todayKey);
  const activeToday = todayStats.totalItems > 0 && todayStats.percent >= threshold;

  let current = 0;
  let backCursor = activeToday ? todayKey : addDays(todayKey, -1);
  guard = 0;

  while (guard < 2000) {
    const stats = getDayProgress(state, backCursor);
    if (stats.totalItems > 0 && stats.percent >= threshold) {
      current += 1;
      backCursor = addDays(backCursor, -1);
      guard += 1;
    } else {
      break;
    }
  }

  return {
    current,
    best: Math.max(best, current),
    activeToday,
  };
}

/**
 * Monthly summary metrics for the calendar sidebar.
 */
export function getMonthSummary(state, year, month, todayKey = toDateKey()) {
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let sumPercent = 0;
  let countedDays = 0;
  let perfectDays = 0;
  let totalFocusMinutes = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${prefix}${String(d).padStart(2, '0')}`;
    const stats = getDayProgress(state, key);
    totalFocusMinutes += stats.focusMinutes;
    if (key <= todayKey && stats.totalItems > 0) {
      sumPercent += stats.percent;
      countedDays += 1;
      if (stats.percent === 100) perfectDays += 1;
    }
  }

  return {
    avgPercent: countedDays > 0 ? Math.round(sumPercent / countedDays) : 0,
    perfectDays,
    totalFocusMinutes,
    countedDays,
  };
}

/**
 * Build the last N days trend for sparkline / bar charts.
 */
export function getRecentTrend(state, endKey = toDateKey(), count = 14) {
  const result = [];
  for (let i = count - 1; i >= 0; i--) {
    const key = addDays(endKey, -i);
    result.push(getDayProgress(state, key));
  }
  return result;
}

/**
 * Build an N-week activity heatmap ending on endKey.
 */
export function getHeatmapDays(state, endKey = toDateKey(), weeks = 20) {
  const totalDays = weeks * 7;
  const days = [];
  for (let i = totalDays - 1; i >= 0; i--) {
    const key = addDays(endKey, -i);
    days.push(getDayProgress(state, key));
  }
  return days;
}

/**
 * Task completion breakdown by priority over the past `lookbackDays`.
 */
export function getPriorityBreakdown(state, endKey = toDateKey(), lookbackDays = 30) {
  const priorities = [
    { key: 'high', label: 'High Priority', completed: 0, total: 0 },
    { key: 'medium', label: 'Medium Priority', completed: 0, total: 0 },
    { key: 'low', label: 'Low Priority', completed: 0, total: 0 },
  ];
  const byKey = Object.fromEntries(priorities.map((p) => [p.key, p]));

  for (let i = 0; i < lookbackDays; i++) {
    const key = addDays(endKey, -i);
    const tasks = state.days?.[key]?.tasks || [];
    for (const task of tasks) {
      const pKey = byKey[task.priority] ? task.priority : 'medium';
      byKey[pKey].total += 1;
      if (task.done) byKey[pKey].completed += 1;
    }
  }

  return priorities.map((item) => ({
    ...item,
    percent: item.total > 0 ? Math.round((item.completed / item.total) * 100) : 0,
  }));
}

/**
 * Evaluate achievement milestones unlocked by the user's progress history.
 */
export function evaluateBadges(state, todayKey = toDateKey()) {
  const streaks = computeStreaks(state, todayKey);
  const dayKeys = Object.keys(state.days || {});

  let totalTasksDone = 0;
  let totalFocusMinutes = 0;
  let reflectionCount = 0;
  let perfectDays = 0;

  for (const key of dayKeys) {
    const day = state.days[key];
    totalTasksDone += (day.tasks || []).filter((t) => t.done).length;
    totalFocusMinutes += day.focusMinutes || 0;
    if (day.win?.trim() || day.notes?.trim()) reflectionCount += 1;
    const progress = getDayProgress(state, key);
    if (progress.totalItems > 0 && progress.percent === 100) perfectDays += 1;
  }

  return [
    {
      id: 'first-step',
      title: 'First Step',
      desc: 'Complete at least 1 daily task',
      unlocked: totalTasksDone > 0,
      icon: 'spark',
    },
    {
      id: 'streak-3',
      title: '3-Day Spark',
      desc: 'Hit 50%+ progress for 3 days straight',
      unlocked: streaks.best >= 3,
      icon: 'flame',
    },
    {
      id: 'streak-7',
      title: '7-Day Momentum',
      desc: 'Maintain a 7-day consistency streak',
      unlocked: streaks.best >= 7,
      icon: 'trophy',
    },
    {
      id: 'perfect-day',
      title: 'Perfect 100%',
      desc: 'Finish every task on a single day',
      unlocked: perfectDays >= 1,
      icon: 'star',
    },
    {
      id: 'deep-focus',
      title: 'Deep Focus',
      desc: 'Log 60+ minutes in the Focus Timer',
      unlocked: totalFocusMinutes >= 60,
      icon: 'clock',
    },
    {
      id: 'reflective',
      title: 'Reflective Mind',
      desc: 'Write daily reflections on 3 separate days',
      unlocked: reflectionCount >= 3,
      icon: 'book',
    },
  ];
}
