import { addDays, toDateKey } from '../utils/date.js';

const STORAGE_KEY = 'daymark.progress.v2';
const LEGACY_KEY = 'daymark.progress.v1';

export const PALETTES = [
  { id: 'blush-pink', label: 'Blush Pink', swatch: '#ec4899' },
  { id: 'pastel-lavender', label: 'Pastel Lavender', swatch: '#a78bfa' },
  { id: 'pastel-mint', label: 'Pastel Mint', swatch: '#6ee7b7' },
  { id: 'pastel-peach', label: 'Pastel Peach', swatch: '#fdba74' },
  { id: 'coral-teal', label: 'Coral & Teal', swatch: '#ea580c' },
  { id: 'plum-gold', label: 'Plum & Gold', swatch: '#9333ea' },
  { id: 'cobalt-mint', label: 'Cobalt & Mint', swatch: '#0284c7' },
];

export const MOOD_OPTIONS = [
  { value: 1, label: 'Drained', emoji: '😫' },
  { value: 2, label: 'Low', emoji: '😕' },
  { value: 3, label: 'Steady', emoji: '🙂' },
  { value: 4, label: 'Focused', emoji: '😄' },
  { value: 5, label: 'Unstoppable', emoji: '🔥' },
];

export function createId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createSeedState(todayKey = toDateKey()) {
  const days = {};
  const samplePatterns = [
    { ratio: 1.0, mood: 5, focus: 50, win: 'Shipped milestone ahead of schedule.' },
    { ratio: 0.75, mood: 4, focus: 35, win: 'Stayed consistent even with a busy afternoon.' },
    { ratio: 0.5, mood: 3, focus: 25, win: 'Protected 30 minutes for focused reading.' },
    { ratio: 1.0, mood: 4, focus: 75, win: 'Completed deep work before checking messages.' },
    { ratio: 0.25, mood: 2, focus: 0, win: 'Took time to rest and reset.' },
    { ratio: 0.75, mood: 4, focus: 45, win: 'Cleared inbox and prepped tomorrow plan.' },
    { ratio: 1.0, mood: 5, focus: 60, win: 'Great energy all day—hit every target.' },
  ];

  for (let offset = 21; offset >= 1; offset--) {
    const key = addDays(todayKey, -offset);
    const pattern = samplePatterns[offset % samplePatterns.length];

    const tasks = [
      {
        id: createId('tsk'),
        title: offset % 2 === 0 ? 'Review weekly priorities & calendar' : 'Finish primary focus deliverable',
        priority: 'high',
        done: pattern.ratio >= 0.5,
      },
      {
        id: createId('tsk'),
        title: 'Clear inbox & quick follow-ups',
        priority: 'medium',
        done: pattern.ratio >= 0.75,
      },
      {
        id: createId('tsk'),
        title: 'Evening wrap-up & next-day prep',
        priority: 'low',
        done: pattern.ratio >= 1.0,
      },
    ];

    if (offset === 1) {
      tasks.push({
        id: createId('tsk'),
        title: 'Organize notes & archive completed docs',
        priority: 'low',
        done: false,
      });
    }

    days[key] = {
      tasks,
      mood: pattern.mood,
      win: offset <= 6 ? pattern.win : '',
      notes: offset === 1 ? 'Solid momentum yesterday. Ready to carry over the last cleanup task.' : '',
      tomorrowFocus: offset === 1 ? 'Start with a 25m deep focus sprint.' : '',
      focusMinutes: pattern.focus,
      focusSessions: pattern.focus > 0 ? Math.max(1, Math.round(pattern.focus / 25)) : 0,
    };
  }

  days[todayKey] = {
    tasks: [
      { id: createId('tsk'), title: 'Outline top 3 outcomes for today', priority: 'high', done: true },
      { id: createId('tsk'), title: 'Complete a custom Deep Focus session', priority: 'high', done: false },
      { id: createId('tsk'), title: 'Review progress & log evening reflection', priority: 'medium', done: false },
      { id: createId('tsk'), title: 'Plan tomorrow’s first priority', priority: 'low', done: false },
    ],
    mood: 4,
    win: '',
    notes: '',
    tomorrowFocus: '',
    focusMinutes: 25,
    focusSessions: 1,
  };

  return {
    version: 2,
    theme: 'light',
    palette: 'blush-pink',
    soundEnabled: true,
    timerMinutes: 25,
    isSeededDemo: true,
    days,
  };
}

export function createEmptyState() {
  return {
    version: 2,
    theme: 'light',
    palette: 'blush-pink',
    soundEnabled: true,
    timerMinutes: 25,
    isSeededDemo: false,
    days: {},
  };
}

function normalizeDays(rawDays) {
  if (!rawDays || typeof rawDays !== 'object') return {};
  const cleaned = {};
  for (const [key, day] of Object.entries(rawDays)) {
    if (!day || typeof day !== 'object') continue;
    cleaned[key] = {
      tasks: Array.isArray(day.tasks) ? day.tasks : [],
      mood: day.mood ?? null,
      win: day.win || '',
      notes: day.notes || '',
      tomorrowFocus: day.tomorrowFocus || '',
      focusMinutes: Number(day.focusMinutes) || 0,
      focusSessions: Number(day.focusSessions) || 0,
    };
  }
  return cleaned;
}

export function loadState(todayKey = toDateKey()) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
    if (!raw) {
      const seeded = createSeedState(todayKey);
      saveState(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid stored state');
    }
    const validPalettes = new Set(PALETTES.map((p) => p.id));
    const normalized = {
      version: 2,
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      palette: validPalettes.has(parsed.palette) ? parsed.palette : 'blush-pink',
      soundEnabled: parsed.soundEnabled !== false,
      timerMinutes: Math.min(180, Math.max(1, Number(parsed.timerMinutes) || 25)),
      isSeededDemo: Boolean(parsed.isSeededDemo),
      days: normalizeDays(parsed.days),
    };
    saveState(normalized);
    return normalized;
  } catch {
    const seeded = createSeedState(todayKey);
    saveState(seeded);
    return seeded;
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not persist state to localStorage:', err);
  }
}

export function validateImportedState(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Backup file must be a JSON object.');
  }
  if (typeof payload.days !== 'object' || payload.days === null) {
    throw new Error('Backup file is missing days data.');
  }
  const validPalettes = new Set(PALETTES.map((p) => p.id));
  return {
    version: 2,
    theme: payload.theme === 'dark' ? 'dark' : 'light',
    palette: validPalettes.has(payload.palette) ? payload.palette : 'blush-pink',
    soundEnabled: payload.soundEnabled !== false,
    timerMinutes: Math.min(180, Math.max(1, Number(payload.timerMinutes) || 25)),
    isSeededDemo: false,
    days: normalizeDays(payload.days),
  };
}
