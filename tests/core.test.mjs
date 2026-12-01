import test from 'node:test';
import assert from 'node:assert/strict';

import {
  addDays,
  buildMonthGrid,
  formatDisplayDate,
  stepMonth,
  toDateKey,
} from '../src/utils/date.js';
import {
  computeStreaks,
  evaluateBadges,
  getDayProgress,
  getMonthSummary,
  getPriorityBreakdown,
} from '../src/utils/stats.js';

test('date helpers format and step across month/year boundaries cleanly', () => {
  assert.equal(toDateKey(new Date(2026, 11, 1, 12)), '2026-12-01');
  assert.equal(addDays('2026-12-01', -1), '2026-11-30');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');

  const decNext = stepMonth(2026, 11, 1);
  assert.deepEqual(decNext, { year: 2027, month: 0 });

  const janPrev = stepMonth(2026, 0, -1);
  assert.deepEqual(janPrev, { year: 2025, month: 11 });

  const display = formatDisplayDate('2026-11-30', '2026-12-01');
  assert.equal(display.relative, 'Yesterday');
});

test('buildMonthGrid produces 42 Monday-first cells for December 2026', () => {
  const grid = buildMonthGrid(2026, 11);
  assert.equal(grid.label, 'December 2026');
  assert.equal(grid.cells.length, 42);
  assert.equal(grid.cells[0].key, '2026-11-30');
  assert.equal(grid.cells[0].inMonth, false);
  assert.equal(grid.cells[1].key, '2026-12-01');
  assert.equal(grid.cells[1].inMonth, true);
});

test('getDayProgress computes task completion percentage and reflection flag', () => {
  const state = {
    days: {
      '2026-12-01': {
        tasks: [
          { id: 't1', title: 'Task A', priority: 'high', done: true },
          { id: 't2', title: 'Task B', priority: 'medium', done: true },
          { id: 't3', title: 'Task C', priority: 'low', done: false },
        ],
        win: 'Shipped core module',
        focusMinutes: 35,
        focusSessions: 1,
      },
    },
  };

  const progress = getDayProgress(state, '2026-12-01');
  assert.equal(progress.tasksTotal, 3);
  assert.equal(progress.tasksCompleted, 2);
  assert.equal(progress.percent, 67);
  assert.equal(progress.focusMinutes, 35);
  assert.equal(progress.hasReflection, true);
});

test('computeStreaks preserves active streak before today finishes and computes best streak', () => {
  const state = {
    days: {
      '2026-11-25': { tasks: [{ id: '1', done: true }] },
      '2026-11-26': { tasks: [{ id: '1', done: true }] },
      '2026-11-27': { tasks: [{ id: '1', done: true }] },
      '2026-11-28': { tasks: [{ id: '1', done: false }] }, // break
      '2026-11-29': { tasks: [{ id: '1', done: true }] },
      '2026-11-30': { tasks: [{ id: '1', done: true }] },
      '2026-12-01': { tasks: [{ id: '1', done: false }] }, // today not done yet
    },
  };

  const streaks = computeStreaks(state, '2026-12-01');
  assert.equal(streaks.current, 2);
  assert.equal(streaks.best, 3);
  assert.equal(streaks.activeToday, false);

  const monthSummary = getMonthSummary(state, 2026, 10, '2026-12-01'); // Nov 2026
  assert.equal(monthSummary.perfectDays, 5);
});

test('getPriorityBreakdown aggregates completion by priority', () => {
  const state = {
    days: {
      '2026-12-01': {
        tasks: [
          { id: '1', priority: 'high', done: true },
          { id: '2', priority: 'high', done: false },
          { id: '3', priority: 'low', done: true },
        ],
      },
    },
  };

  const breakdown = getPriorityBreakdown(state, '2026-12-01', 7);
  const byKey = Object.fromEntries(breakdown.map((b) => [b.key, b]));
  assert.equal(byKey.high.percent, 50);
  assert.equal(byKey.low.percent, 100);
  assert.equal(byKey.medium.total, 0);
});

test('evaluateBadges unlocks expected achievements', () => {
  const state = {
    days: {
      '2026-11-29': { tasks: [{ id: 't1', done: true }], win: 'W1', focusMinutes: 30 },
      '2026-11-30': { tasks: [{ id: 't1', done: true }], win: 'W2', focusMinutes: 30 },
      '2026-12-01': { tasks: [{ id: 't1', done: true }], notes: 'N3' },
    },
  };

  const badges = evaluateBadges(state, '2026-12-01');
  const byId = Object.fromEntries(badges.map((b) => [b.id, b.unlocked]));
  assert.equal(byId['first-step'], true);
  assert.equal(byId['streak-3'], true);
  assert.equal(byId['perfect-day'], true);
  assert.equal(byId['deep-focus'], true);
  assert.equal(byId['reflective'], true);
  assert.equal(byId['streak-7'], false);
});
