import {
  addDays,
  buildMonthGrid,
  formatDisplayDate,
  parseDateKey,
  stepMonth,
  toDateKey,
} from './utils/date.js';
import {
  computeStreaks,
  evaluateBadges,
  getDayProgress,
  getHeatmapDays,
  getMonthSummary,
  getPriorityBreakdown,
  getRecentTrend,
} from './utils/stats.js';
import {
  createEmptyState,
  createId,
  createSeedState,
  loadState,
  MOOD_OPTIONS,
  PALETTES,
  saveState,
  validateImportedState,
} from './store/storage.js';
import { icon } from './components/icons.js';
import { playCompletionChime } from './components/sound.js';

const TIMER_PRESETS = [
  { id: '15m', label: '15m', minutes: 15, countsAsFocus: true },
  { id: '25m', label: '25m', minutes: 25, countsAsFocus: true },
  { id: '50m', label: '50m', minutes: 50, countsAsFocus: true },
  { id: 'break', label: '5m Break', minutes: 5, countsAsFocus: false },
];

const initialData = loadState();

const appState = {
  data: initialData,
  todayKey: toDateKey(),
  selectedDate: toDateKey(),
  calendarYear: new Date().getFullYear(),
  calendarMonth: new Date().getMonth(),
  activeView: 'daily', // 'daily' | 'insights'
  timer: {
    minutes: initialData.timerMinutes || 25,
    countsAsFocus: true,
    remainingSeconds: (initialData.timerMinutes || 25) * 60,
    running: false,
    intervalId: null,
  },
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getOrCreateDay(dateKey) {
  if (!appState.data.days[dateKey]) {
    appState.data.days[dateKey] = {
      tasks: [],
      mood: null,
      win: '',
      notes: '',
      tomorrowFocus: '',
      focusMinutes: 0,
      focusSessions: 0,
    };
  }
  return appState.data.days[dateKey];
}

function persist() {
  saveState(appState.data);
}

function showToast(message) {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 2600);
}

function applyThemeAndPalette() {
  document.documentElement.setAttribute('data-theme', appState.data.theme);
  document.documentElement.setAttribute('data-palette', appState.data.palette || 'coral-teal');

  const themeBtn = document.getElementById('theme-toggle-btn');
  if (themeBtn) {
    themeBtn.innerHTML = appState.data.theme === 'dark' ? icon('sun') : icon('moon');
    themeBtn.setAttribute(
      'aria-label',
      appState.data.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
    );
  }

  const picker = document.getElementById('palette-picker');
  if (picker) {
    picker.innerHTML = PALETTES.map(
      (p) => `
      <button
        type="button"
        class="palette-dot ${appState.data.palette === p.id ? 'active' : ''}"
        style="background:${p.swatch}"
        data-palette-id="${p.id}"
        title="${escapeHtml(p.label)} palette"
        aria-label="Use ${escapeHtml(p.label)} color theme"
        aria-pressed="${appState.data.palette === p.id}"
      ></button>
    `
    ).join('');
  }
}

function selectDate(dateKey) {
  appState.selectedDate = dateKey;
  const parsed = parseDateKey(dateKey);
  appState.calendarYear = parsed.getFullYear();
  appState.calendarMonth = parsed.getMonth();
  closeMobileSidebar();
  renderAll();
}

function closeMobileSidebar() {
  const shell = document.getElementById('app');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (shell) shell.classList.remove('mobile-sidebar-open');
  if (backdrop) backdrop.hidden = true;
}

function toggleSidebar() {
  const shell = document.getElementById('app');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (!shell) return;
  if (window.innerWidth <= 860) {
    const isOpen = shell.classList.toggle('mobile-sidebar-open');
    if (backdrop) backdrop.hidden = !isOpen;
  } else {
    shell.classList.toggle('sidebar-collapsed');
  }
}

function getProgressLevel(stats) {
  if (stats.totalItems === 0 || stats.percent === 0) return 0;
  if (stats.percent < 50) return 1;
  if (stats.percent < 100) return 2;
  return 3;
}

function renderSidebar() {
  const grid = buildMonthGrid(appState.calendarYear, appState.calendarMonth);
  const monthLabel = document.getElementById('cal-month-label');
  const weekdaysEl = document.getElementById('cal-weekdays');
  const gridEl = document.getElementById('cal-grid');

  if (monthLabel) monthLabel.textContent = grid.label;
  if (weekdaysEl) {
    weekdaysEl.innerHTML = grid.weekdays.map((w) => `<span>${w}</span>`).join('');
  }

  if (gridEl) {
    gridEl.innerHTML = grid.cells
      .map((cell) => {
        const stats = getDayProgress(appState.data, cell.key);
        const level = getProgressLevel(stats);
        const classes = ['cal-cell', `level-${level}`];
        if (!cell.inMonth) classes.push('outside');
        if (cell.key === appState.todayKey) classes.push('is-today');
        if (cell.key === appState.selectedDate) classes.push('is-selected');
        const ariaLabel = `${cell.key}: ${stats.percent}% progress${stats.hasReflection ? ', has reflection note' : ''}`;
        return `
          <button
            type="button"
            class="${classes.join(' ')}"
            data-cal-date="${cell.key}"
            aria-label="${ariaLabel}"
            aria-pressed="${cell.key === appState.selectedDate}"
            title="${stats.percent}% • ${stats.tasksCompleted}/${stats.tasksTotal} tasks • ${stats.focusMinutes}m focus"
          >
            <span>${cell.day}</span>
            ${stats.hasReflection ? '<span class="cal-note-dot" aria-hidden="true"></span>' : ''}
          </button>
        `;
      })
      .join('');
  }

  const streaks = computeStreaks(appState.data, appState.todayKey);
  const monthStats = getMonthSummary(
    appState.data,
    appState.calendarYear,
    appState.calendarMonth,
    appState.todayKey
  );

  const curEl = document.getElementById('sidebar-current-streak');
  const hintEl = document.getElementById('sidebar-streak-hint');
  const bestEl = document.getElementById('sidebar-best-streak');
  const avgEl = document.getElementById('sidebar-month-avg');
  const perfEl = document.getElementById('sidebar-month-perfect');
  const focusEl = document.getElementById('sidebar-month-focus');

  if (curEl) curEl.textContent = `${streaks.current}d`;
  if (hintEl) hintEl.textContent = streaks.activeToday ? 'Today secured!' : 'Hit 50% today';
  if (bestEl) bestEl.textContent = `${streaks.best}d`;
  if (avgEl) avgEl.textContent = `${monthStats.avgPercent}%`;
  if (perfEl) perfEl.textContent = `${monthStats.perfectDays} perfect day${monthStats.perfectDays === 1 ? '' : 's'}`;
  if (focusEl) {
    const mins = monthStats.totalFocusMinutes;
    focusEl.textContent = mins >= 60 ? `${(mins / 60).toFixed(1)}h` : `${mins}m`;
  }
}

function renderTopbarDate() {
  const info = formatDisplayDate(appState.selectedDate, appState.todayKey);
  const badgeEl = document.getElementById('selected-date-badge');
  const textEl = document.getElementById('selected-date-text');

  if (badgeEl) {
    if (info.relative) {
      badgeEl.hidden = false;
      badgeEl.textContent = info.relative;
    } else {
      badgeEl.hidden = true;
    }
  }
  if (textEl) {
    textEl.textContent = `${info.weekday}, ${info.fullDate}`;
  }

  document.querySelectorAll('.view-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === appState.activeView);
  });
}

function formatTimerClock(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getHeroHeadline(percent, isFuture) {
  if (isFuture) return 'Plan ahead & set intentions';
  if (percent === 100) return 'Clean sweep! Every task complete.';
  if (percent >= 75) return 'Strong momentum — nearly there.';
  if (percent >= 50) return 'Past the halfway mark — streak secured.';
  if (percent > 0) return 'Good start. Keep building rhythm.';
  return 'Fresh page. Pick one small win first.';
}

function getCarryOverTasks() {
  if (appState.selectedDate !== appState.todayKey) return [];
  const yesterdayKey = addDays(appState.todayKey, -1);
  const yesterdayTasks = appState.data.days?.[yesterdayKey]?.tasks || [];
  const todayTitles = new Set(
    (appState.data.days?.[appState.todayKey]?.tasks || []).map((t) => t.title.trim().toLowerCase())
  );
  return yesterdayTasks.filter((t) => !t.done && !todayTitles.has(t.title.trim().toLowerCase()));
}

function setTimerDuration(minutes, countsAsFocus = true) {
  const clamped = Math.min(180, Math.max(1, Math.round(Number(minutes) || 25)));
  stopTimer();
  appState.timer.minutes = clamped;
  appState.timer.countsAsFocus = countsAsFocus;
  appState.timer.remainingSeconds = clamped * 60;
  appState.data.timerMinutes = clamped;
  persist();
}

function updateTimerDomOnly() {
  const clockEl = document.getElementById('timer-clock');
  const statusEl = document.getElementById('timer-status-text');
  const minInput = document.getElementById('timer-custom-minutes');
  const slider = document.getElementById('timer-range-slider');

  if (clockEl) clockEl.textContent = formatTimerClock(appState.timer.remainingSeconds);
  if (statusEl) {
    const modeLabel = appState.timer.countsAsFocus ? `${appState.timer.minutes}m Focus` : `${appState.timer.minutes}m Break`;
    const dateLabel = formatDisplayDate(appState.selectedDate, appState.todayKey).relative || appState.selectedDate;
    statusEl.textContent = appState.timer.running
      ? `${modeLabel} in progress...`
      : `Ready • ${appState.timer.countsAsFocus ? `Logs to ${dateLabel}` : 'Rest interval'}`;
  }
  if (minInput && document.activeElement !== minInput) {
    minInput.value = String(appState.timer.minutes);
  }
  if (slider && document.activeElement !== slider) {
    slider.value = String(Math.min(120, appState.timer.minutes));
  }

  document.querySelectorAll('[data-timer-preset]').forEach((btn) => {
    const preset = TIMER_PRESETS.find((p) => p.id === btn.dataset.timerPreset);
    if (!preset) return;
    const isMatch =
      preset.minutes === appState.timer.minutes &&
      preset.countsAsFocus === appState.timer.countsAsFocus;
    btn.classList.toggle('active', isMatch);
  });
}

function renderDailyView(workspace) {
  const dateKey = appState.selectedDate;
  const day = getOrCreateDay(dateKey);
  const stats = getDayProgress(appState.data, dateKey);
  const isFuture = dateKey > appState.todayKey;

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (stats.percent / 100) * circumference;

  const carryOver = getCarryOverTasks();
  const tasks = day.tasks || [];
  const sortedTasks = [...tasks].sort((a, b) => Number(a.done) - Number(b.done));

  const tasksHtml =
    sortedTasks.length === 0
      ? `<div class="empty-state">No tasks added for this day yet. Add your top priority above.</div>`
      : sortedTasks
          .map(
            (task) => `
            <div class="task-item ${task.done ? 'done' : ''}">
              <button
                type="button"
                class="check-btn ${task.done ? 'checked' : ''}"
                data-task-toggle="${task.id}"
                aria-pressed="${task.done}"
                aria-label="Toggle task ${escapeHtml(task.title)}"
              >
                ${icon('check')}
              </button>
              <span class="task-title">${escapeHtml(task.title)}</span>
              <span class="priority-pill priority-${escapeHtml(task.priority || 'medium')}">${escapeHtml(task.priority || 'medium')}</span>
              <button
                type="button"
                class="icon-btn"
                data-task-delete="${task.id}"
                aria-label="Delete task ${escapeHtml(task.title)}"
              >
                ${icon('trash')}
              </button>
            </div>
          `
          )
          .join('');

  const timerLabel = appState.timer.countsAsFocus
    ? `${appState.timer.minutes}m Focus`
    : `${appState.timer.minutes}m Break`;
  const dateLabel = formatDisplayDate(dateKey, appState.todayKey).relative || dateKey;

  workspace.innerHTML = `
    <section class="hero-card" aria-label="Daily progress summary">
      <div class="hero-left">
        <div class="ring-wrap" aria-label="Daily completion ${stats.percent}%">
          <svg class="ring-svg" viewBox="0 0 84 84">
            <circle class="ring-track" cx="42" cy="42" r="${radius}"></circle>
            <circle
              class="ring-fill"
              cx="42"
              cy="42"
              r="${radius}"
              stroke-dasharray="${circumference.toFixed(2)}"
              stroke-dashoffset="${offset.toFixed(2)}"
            ></circle>
          </svg>
          <span class="ring-text">${stats.percent}%</span>
        </div>
        <div>
          <h2 class="hero-title">${getHeroHeadline(stats.percent, isFuture)}</h2>
          <p class="hero-subtitle">
            ${stats.tasksCompleted}/${stats.tasksTotal} tasks completed &bull; ${stats.focusMinutes}m deep focus logged
          </p>
          <div class="hero-pills">
            <span class="metric-pill">${icon('flame')} ${computeStreaks(appState.data, appState.todayKey).current}d streak</span>
            <span class="metric-pill">${icon('clock')} ${stats.focusSessions} focus session${stats.focusSessions === 1 ? '' : 's'}</span>
            ${stats.mood ? `<span class="metric-pill">${MOOD_OPTIONS.find((m) => m.value === stats.mood)?.emoji || ''} ${MOOD_OPTIONS.find((m) => m.value === stats.mood)?.label || ''}</span>` : ''}
          </div>
        </div>
      </div>

      <div class="hero-actions">
        ${
          appState.data.isSeededDemo
            ? `<button id="clear-demo-btn" class="btn btn-sm" type="button">Sample data loaded &bull; Start Fresh</button>`
            : ''
        }
      </div>
    </section>

    ${
      carryOver.length > 0
        ? `
      <div class="banner-strip" role="region" aria-label="Carry over unfinished tasks">
        <span>You have <strong>${carryOver.length}</strong> unfinished task${carryOver.length === 1 ? '' : 's'} from yesterday.</span>
        <button id="carry-over-btn" class="btn btn-primary btn-sm" type="button">
          ${icon('arrowRight')} Carry over to Today
        </button>
      </div>
    `
        : ''
    }

    <div class="dashboard-grid">
      <div class="column-stack">
        <!-- Tasks Card -->
        <section class="card" aria-labelledby="tasks-heading">
          <div class="card-header">
            <h3 id="tasks-heading" class="card-title">${icon('check')} Daily Tasks &amp; Intentions</h3>
            <span class="card-meta">${stats.tasksCompleted}/${stats.tasksTotal}</span>
          </div>
          <form id="new-task-form" class="task-form">
            <input
              id="new-task-input"
              class="input task-input"
              type="text"
              placeholder="Add an intention or task (press N)..."
              maxlength="140"
              required
            />
            <select id="new-task-priority" class="select" aria-label="Task priority">
              <option value="high">High</option>
              <option value="medium" selected>Med</option>
              <option value="low">Low</option>
            </select>
            <button class="btn btn-primary" type="submit">Add</button>
          </form>
          <div class="task-list">${tasksHtml}</div>
        </section>
      </div>

      <div class="column-stack">
        <!-- Adjustable Focus Timer Card -->
        <section class="card" aria-labelledby="timer-heading">
          <div class="card-header">
            <h3 id="timer-heading" class="card-title">${icon('clock')} Deep Focus Timer</h3>
            <button
              id="timer-sound-btn"
              class="icon-btn"
              type="button"
              aria-label="${appState.data.soundEnabled ? 'Mute timer chime' : 'Enable timer chime'}"
              title="${appState.data.soundEnabled ? 'Sound on' : 'Sound muted'}"
            >
              ${appState.data.soundEnabled ? icon('volume') : icon('volumeOff')}
            </button>
          </div>

          <div class="timer-modes" role="group" aria-label="Timer preset durations">
            ${TIMER_PRESETS.map((preset) => {
              const isActive =
                preset.minutes === appState.timer.minutes &&
                preset.countsAsFocus === appState.timer.countsAsFocus;
              return `
                <button
                  type="button"
                  class="timer-mode-btn ${isActive ? 'active' : ''}"
                  data-timer-preset="${preset.id}"
                >${preset.label}</button>
              `;
            }).join('')}
          </div>

          <div class="timer-display-box">
            <div id="timer-clock" class="timer-clock">${formatTimerClock(appState.timer.remainingSeconds)}</div>
            <div id="timer-status-text" class="timer-status-text">
              ${appState.timer.running ? `${timerLabel} in progress...` : `Ready • ${appState.timer.countsAsFocus ? `Logs to ${dateLabel}` : 'Rest interval'}`}
            </div>
          </div>

          <div class="timer-adjust-row" aria-label="Adjust timer duration">
            <div class="timer-step-group">
              <button class="btn btn-sm" type="button" data-timer-adjust="-5" aria-label="Decrease timer by 5 minutes">-5m</button>
              <button class="btn btn-sm" type="button" data-timer-adjust="-1" aria-label="Decrease timer by 1 minute">-1m</button>
              <button class="btn btn-sm" type="button" data-timer-adjust="1" aria-label="Increase timer by 1 minute">+1m</button>
              <button class="btn btn-sm" type="button" data-timer-adjust="5" aria-label="Increase timer by 5 minutes">+5m</button>
            </div>
            <label class="timer-custom-wrap" for="timer-custom-minutes">
              <span>Minutes:</span>
              <input
                id="timer-custom-minutes"
                class="input timer-min-input"
                type="number"
                min="1"
                max="180"
                value="${appState.timer.minutes}"
              />
            </label>
          </div>

          <input
            id="timer-range-slider"
            class="timer-slider"
            type="range"
            min="1"
            max="120"
            value="${Math.min(120, appState.timer.minutes)}"
            aria-label="Timer duration slider in minutes"
          />

          <div class="timer-controls">
            <button id="timer-toggle-btn" class="btn btn-primary" type="button">
              ${appState.timer.running ? `${icon('pause')} Pause` : `${icon('play')} Start`}
            </button>
            <button id="timer-reset-btn" class="btn" type="button">
              ${icon('reset')} Reset
            </button>
            <button id="timer-quicklog-btn" class="btn" type="button" title="Log 15 minutes of offline deep work to this day">
              +15m Log
            </button>
          </div>
        </section>

        <!-- Reflection & Mood Card -->
        <section class="card" aria-labelledby="reflection-heading">
          <div class="card-header">
            <h3 id="reflection-heading" class="card-title">${icon('book')} Daily Reflection</h3>
            <span id="reflection-save-status" class="card-meta">Auto-saved</span>
          </div>

          <div class="field-group">
            <span class="field-label">Mood &amp; Energy</span>
            <div class="mood-row" role="group" aria-label="Select today's mood">
              ${MOOD_OPTIONS.map(
                (m) => `
                <button
                  type="button"
                  class="mood-btn ${day.mood === m.value ? 'active' : ''}"
                  data-mood-value="${m.value}"
                  aria-pressed="${day.mood === m.value}"
                >
                  <span class="mood-emoji" aria-hidden="true">${m.emoji}</span>
                  <span>${m.label}</span>
                </button>
              `
              ).join('')}
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="reflection-win">Win of the day</label>
            <input
              id="reflection-win"
              class="input"
              type="text"
              placeholder="One highlight you feel proud of..."
              value="${escapeHtml(day.win || '')}"
              data-reflection-field="win"
            />
          </div>

          <div class="field-group">
            <label class="field-label" for="reflection-notes">Notes &amp; lessons</label>
            <textarea
              id="reflection-notes"
              class="textarea"
              placeholder="What went well? What got in the way?"
              data-reflection-field="notes"
            >${escapeHtml(day.notes || '')}</textarea>
          </div>

          <div class="field-group">
            <label class="field-label" for="reflection-tomorrow">Next day's #1 focus</label>
            <input
              id="reflection-tomorrow"
              class="input"
              type="text"
              placeholder="Set tomorrow's anchor priority..."
              value="${escapeHtml(day.tomorrowFocus || '')}"
              data-reflection-field="tomorrowFocus"
            />
          </div>
        </section>
      </div>
    </div>
  `;
}

function buildTrendSvg(trend) {
  const width = 560;
  const height = 165;
  const padX = 16;
  const padTop = 14;
  const padBottom = 26;
  const chartH = height - padTop - padBottom;
  const barGap = 8;
  const barW = (width - padX * 2 - barGap * (trend.length - 1)) / trend.length;

  const bars = trend
    .map((item, idx) => {
      const x = padX + idx * (barW + barGap);
      const h = Math.max(4, Math.round((item.percent / 100) * chartH));
      const y = padTop + chartH - h;
      const fill =
        item.percent === 100
          ? 'var(--success)'
          : item.percent >= 50
            ? 'var(--accent)'
            : 'var(--border-strong)';
      const dayNum = item.dateKey.slice(8);
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h}" rx="4" fill="${fill}">
            <title>${item.dateKey}: ${item.percent}%</title>
          </rect>
          <text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${dayNum}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="14-day progress bar chart">
      <line x1="${padX}" y1="${padTop + chartH / 2}" x2="${width - padX}" y2="${padTop + chartH / 2}" stroke="var(--border-color)" stroke-dasharray="4 4" />
      ${bars}
    </svg>
  `;
}

function renderInsightsView(workspace) {
  const streaks = computeStreaks(appState.data, appState.todayKey);
  const trend14 = getRecentTrend(appState.data, appState.todayKey, 14);
  const trend30 = getRecentTrend(appState.data, appState.todayKey, 30);
  const avg30 =
    trend30.length > 0
      ? Math.round(trend30.reduce((sum, d) => sum + d.percent, 0) / trend30.length)
      : 0;

  const totalFocusMins = Object.values(appState.data.days || {}).reduce(
    (sum, d) => sum + (d.focusMinutes || 0),
    0
  );

  const heatmapDays = getHeatmapDays(appState.data, appState.todayKey, 20);
  const priorityStats = getPriorityBreakdown(appState.data, appState.todayKey, 30);
  const badges = evaluateBadges(appState.data, appState.todayKey);

  const priorityColors = {
    high: 'var(--danger)',
    medium: 'var(--accent)',
    low: 'var(--success)',
  };

  workspace.innerHTML = `
    <section class="kpi-grid" aria-label="Key performance metrics">
      <div class="kpi-card">
        <div class="kpi-label">Current Streak</div>
        <div class="kpi-number">${streaks.current} days</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Best Streak</div>
        <div class="kpi-number">${streaks.best} days</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">30-Day Average</div>
        <div class="kpi-number">${avg30}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Deep Focus</div>
        <div class="kpi-number">${(totalFocusMins / 60).toFixed(1)} hrs</div>
      </div>
    </section>

    <section class="card" aria-labelledby="heatmap-heading">
      <div class="card-header">
        <h3 id="heatmap-heading" class="card-title">${icon('calendar')} 20-Week Activity Heatmap</h3>
        <span class="card-meta">Click any square to open that day</span>
      </div>
      <div class="heatmap-scroll">
        <div class="heatmap-grid">
          ${heatmapDays
            .map((d) => {
              const lvl = getProgressLevel(d);
              return `
                <button
                  type="button"
                  class="heat-cell lvl-${lvl}"
                  data-jump-date="${d.dateKey}"
                  title="${d.dateKey}: ${d.percent}% (${d.focusMinutes}m focus)"
                  aria-label="Open ${d.dateKey}, ${d.percent}% complete"
                ></button>
              `;
            })
            .join('')}
        </div>
      </div>
    </section>

    <div class="insights-two-col">
      <section class="card" aria-labelledby="trend-heading">
        <div class="card-header">
          <h3 id="trend-heading" class="card-title">${icon('chart')} Last 14 Days Trend</h3>
          <span class="card-meta">Daily Score %</span>
        </div>
        ${buildTrendSvg(trend14)}
      </section>

      <section class="card" aria-labelledby="priority-heading">
        <div class="card-header">
          <h3 id="priority-heading" class="card-title">${icon('sliders')} 30-Day Priority Completion</h3>
        </div>
        <div class="category-bars">
          ${priorityStats
            .map(
              (p) => `
            <div class="cat-bar-row">
              <div class="cat-bar-head">
                <span>${escapeHtml(p.label)} (${p.completed}/${p.total})</span>
                <span>${p.percent}%</span>
              </div>
              <div class="cat-bar-track">
                <div class="cat-bar-fill" style="width:${p.percent}%;background:${priorityColors[p.key]}"></div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </section>
    </div>

    <section class="card" aria-labelledby="badges-heading">
      <div class="card-header">
        <h3 id="badges-heading" class="card-title">${icon('trophy')} Milestones &amp; Badges</h3>
        <span class="card-meta">${badges.filter((b) => b.unlocked).length}/${badges.length} unlocked</span>
      </div>
      <div class="badges-grid">
        ${badges
          .map(
            (b) => `
          <div class="badge-card ${b.unlocked ? 'unlocked' : ''}">
            <div class="badge-icon">${icon(b.icon)}</div>
            <div>
              <h4 class="badge-title">${escapeHtml(b.title)}</h4>
              <p class="badge-desc">${escapeHtml(b.desc)}</p>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    </section>
  `;
}

function renderWorkspace() {
  const workspace = document.getElementById('main-workspace');
  if (!workspace) return;
  if (appState.activeView === 'insights') {
    renderInsightsView(workspace);
  } else {
    renderDailyView(workspace);
  }
}

function renderAll() {
  applyThemeAndPalette();
  renderSidebar();
  renderTopbarDate();
  renderWorkspace();
}

function renderDataModal() {
  const body = document.getElementById('data-modal-body');
  if (!body) return;
  const totalDays = Object.keys(appState.data.days || {}).length;
  body.innerHTML = `
    <p style="margin:0;font-size:13px;color:var(--text-secondary)">
      All progress is stored locally in your browser (<code>localStorage</code>).
      Currently tracking <strong>${totalDays}</strong> recorded days.
    </p>

    <button id="export-json-btn" class="btn" type="button">${icon('download')} Export JSON Backup</button>

    <label class="btn" style="cursor:pointer">
      ${icon('upload')} Import JSON Backup
      <input id="import-json-input" type="file" accept=".json,application/json" hidden />
    </label>

    <hr style="border:none;border-top:1px solid var(--border-color);width:100%" />

    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button id="load-demo-btn" class="btn" type="button" style="flex:1">Load Demo Data</button>
      <button id="reset-fresh-btn" class="btn btn-danger" type="button" style="flex:1">Clear &amp; Start Fresh</button>
    </div>
  `;
}

function openModal(id) {
  if (id === 'data-modal') renderDataModal();
  const overlay = document.getElementById(id);
  if (overlay) overlay.hidden = false;
}

function closeModal(id) {
  const overlay = document.getElementById(id);
  if (overlay) overlay.hidden = true;
}

function closeAllModals() {
  document.querySelectorAll('.modal-overlay').forEach((el) => {
    el.hidden = true;
  });
}

function stopTimer() {
  if (appState.timer.intervalId) {
    clearInterval(appState.timer.intervalId);
    appState.timer.intervalId = null;
  }
  appState.timer.running = false;
}

function completeTimerSession() {
  stopTimer();
  const mins = appState.timer.minutes;
  const countsAsFocus = appState.timer.countsAsFocus;
  playCompletionChime(appState.data.soundEnabled);

  if (countsAsFocus) {
    const day = getOrCreateDay(appState.selectedDate);
    day.focusMinutes = (day.focusMinutes || 0) + mins;
    day.focusSessions = (day.focusSessions || 0) + 1;
    persist();
    showToast(`Logged ${mins}m focus session to ${appState.selectedDate}!`);
  } else {
    showToast('Break complete! Ready for the next focus sprint.');
  }

  appState.timer.remainingSeconds = mins * 60;
  renderAll();
}

function startTimer() {
  if (appState.timer.running) return;
  appState.timer.running = true;
  appState.timer.intervalId = setInterval(() => {
    appState.timer.remainingSeconds -= 1;
    if (appState.timer.remainingSeconds <= 0) {
      completeTimerSession();
      return;
    }
    const clockEl = document.getElementById('timer-clock');
    if (clockEl) {
      clockEl.textContent = formatTimerClock(appState.timer.remainingSeconds);
    }
  }, 1000);
  renderWorkspace();
}

function bindStaticControls() {
  document.getElementById('cal-prev-month').innerHTML = icon('chevronLeft');
  document.getElementById('cal-next-month').innerHTML = icon('chevronRight');
  document.getElementById('day-prev-btn').innerHTML = icon('chevronLeft');
  document.getElementById('day-next-btn').innerHTML = icon('chevronRight');
  document.getElementById('sidebar-toggle-btn').innerHTML = icon('sidebar');
  document.getElementById('open-data-modal-btn').innerHTML = `${icon('download')} Backup & Data`;

  document.getElementById('sidebar-toggle-btn').addEventListener('click', toggleSidebar);
  document.getElementById('sidebar-close-btn').addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

  document.getElementById('cal-prev-month').addEventListener('click', () => {
    const next = stepMonth(appState.calendarYear, appState.calendarMonth, -1);
    appState.calendarYear = next.year;
    appState.calendarMonth = next.month;
    renderSidebar();
  });

  document.getElementById('cal-next-month').addEventListener('click', () => {
    const next = stepMonth(appState.calendarYear, appState.calendarMonth, 1);
    appState.calendarYear = next.year;
    appState.calendarMonth = next.month;
    renderSidebar();
  });

  document.getElementById('cal-today-btn').addEventListener('click', () => {
    appState.todayKey = toDateKey();
    selectDate(appState.todayKey);
  });

  document.getElementById('cal-grid').addEventListener('click', (e) => {
    const cell = e.target.closest('[data-cal-date]');
    if (cell) {
      selectDate(cell.dataset.calDate);
    }
  });

  document.getElementById('day-prev-btn').addEventListener('click', () => {
    selectDate(addDays(appState.selectedDate, -1));
  });

  document.getElementById('day-next-btn').addEventListener('click', () => {
    selectDate(addDays(appState.selectedDate, 1));
  });

  document.querySelectorAll('.view-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.activeView = btn.dataset.view;
      renderAll();
    });
  });

  document.getElementById('palette-picker').addEventListener('click', (e) => {
    const dot = e.target.closest('[data-palette-id]');
    if (!dot) return;
    const chosen = PALETTES.find((p) => p.id === dot.dataset.paletteId);
    appState.data.palette = dot.dataset.paletteId;
    persist();
    applyThemeAndPalette();
    if (chosen) showToast(`${chosen.label} theme applied`);
  });

  document.getElementById('theme-toggle-btn').addEventListener('click', () => {
    appState.data.theme = appState.data.theme === 'dark' ? 'light' : 'dark';
    persist();
    applyThemeAndPalette();
  });

  document.getElementById('shortcuts-btn').addEventListener('click', () => openModal('shortcuts-modal'));
  document.getElementById('open-data-modal-btn').addEventListener('click', () => openModal('data-modal'));

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });

  document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });

  const workspace = document.getElementById('main-workspace');
  workspace.addEventListener('click', (e) => {
    const target = e.target;

    const toggleTaskBtn = target.closest('[data-task-toggle]');
    if (toggleTaskBtn) {
      const id = toggleTaskBtn.dataset.taskToggle;
      const day = getOrCreateDay(appState.selectedDate);
      const task = day.tasks.find((t) => t.id === id);
      if (task) {
        task.done = !task.done;
        persist();
        renderAll();
      }
      return;
    }

    const deleteTaskBtn = target.closest('[data-task-delete]');
    if (deleteTaskBtn) {
      const id = deleteTaskBtn.dataset.taskDelete;
      const day = getOrCreateDay(appState.selectedDate);
      day.tasks = day.tasks.filter((t) => t.id !== id);
      persist();
      renderAll();
      return;
    }

    if (target.closest('#carry-over-btn')) {
      const carry = getCarryOverTasks();
      const day = getOrCreateDay(appState.todayKey);
      for (const t of carry) {
        day.tasks.push({ id: createId('tsk'), title: t.title, priority: t.priority || 'medium', done: false });
      }
      persist();
      showToast(`Carried over ${carry.length} task${carry.length === 1 ? '' : 's'} to Today.`);
      renderAll();
      return;
    }

    if (target.closest('#clear-demo-btn')) {
      appState.data = createEmptyState();
      persist();
      showToast('Started fresh with a clean workspace.');
      renderAll();
      return;
    }

    const presetBtn = target.closest('[data-timer-preset]');
    if (presetBtn) {
      const preset = TIMER_PRESETS.find((p) => p.id === presetBtn.dataset.timerPreset);
      if (preset) {
        setTimerDuration(preset.minutes, preset.countsAsFocus);
        renderWorkspace();
      }
      return;
    }

    const adjustBtn = target.closest('[data-timer-adjust]');
    if (adjustBtn) {
      const delta = Number(adjustBtn.dataset.timerAdjust);
      setTimerDuration(appState.timer.minutes + delta, appState.timer.countsAsFocus);
      renderWorkspace();
      return;
    }

    if (target.closest('#timer-toggle-btn')) {
      if (appState.timer.running) {
        stopTimer();
        renderWorkspace();
      } else {
        startTimer();
      }
      return;
    }

    if (target.closest('#timer-reset-btn')) {
      stopTimer();
      appState.timer.remainingSeconds = appState.timer.minutes * 60;
      renderWorkspace();
      return;
    }

    if (target.closest('#timer-quicklog-btn')) {
      const day = getOrCreateDay(appState.selectedDate);
      day.focusMinutes = (day.focusMinutes || 0) + 15;
      day.focusSessions = (day.focusSessions || 0) + 1;
      persist();
      showToast(`+15m focus logged to ${appState.selectedDate}`);
      renderAll();
      return;
    }

    if (target.closest('#timer-sound-btn')) {
      appState.data.soundEnabled = !appState.data.soundEnabled;
      persist();
      renderWorkspace();
      return;
    }

    const moodBtn = target.closest('[data-mood-value]');
    if (moodBtn) {
      const val = Number(moodBtn.dataset.moodValue);
      const day = getOrCreateDay(appState.selectedDate);
      day.mood = day.mood === val ? null : val;
      persist();
      renderAll();
      return;
    }

    const jumpCell = target.closest('[data-jump-date]');
    if (jumpCell) {
      appState.activeView = 'daily';
      selectDate(jumpCell.dataset.jumpDate);
    }
  });

  workspace.addEventListener('submit', (e) => {
    if (e.target.id === 'new-task-form') {
      e.preventDefault();
      const input = document.getElementById('new-task-input');
      const priority = document.getElementById('new-task-priority');
      const title = input.value.trim();
      if (!title) return;
      const day = getOrCreateDay(appState.selectedDate);
      day.tasks.push({
        id: createId('tsk'),
        title,
        priority: priority ? priority.value : 'medium',
        done: false,
      });
      persist();
      renderAll();
    }
  });

  workspace.addEventListener('input', (e) => {
    if (e.target.id === 'timer-range-slider' || e.target.id === 'timer-custom-minutes') {
      const val = Number(e.target.value);
      if (!Number.isFinite(val) || val < 1) return;
      setTimerDuration(val, true);
      updateTimerDomOnly();
      return;
    }

    const field = e.target.dataset?.reflectionField;
    if (!field) return;
    const day = getOrCreateDay(appState.selectedDate);
    const hadNoteBefore = getDayProgress(appState.data, appState.selectedDate).hasReflection;
    day[field] = e.target.value;
    persist();
    const status = document.getElementById('reflection-save-status');
    if (status) status.textContent = 'Saved';
    const hasNoteAfter = getDayProgress(appState.data, appState.selectedDate).hasReflection;
    if (hadNoteBefore !== hasNoteAfter) {
      renderSidebar();
    }
  });

  const dataBody = document.getElementById('data-modal-body');
  dataBody.addEventListener('click', (e) => {
    if (e.target.closest('#export-json-btn')) {
      const blob = new Blob([JSON.stringify(appState.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `daymark-backup-${appState.todayKey}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported JSON backup.');
    }

    if (e.target.closest('#load-demo-btn')) {
      appState.data = createSeedState(appState.todayKey);
      persist();
      closeModal('data-modal');
      showToast('Demo progress data loaded.');
      renderAll();
    }

    if (e.target.closest('#reset-fresh-btn')) {
      appState.data = createEmptyState();
      persist();
      closeModal('data-modal');
      showToast('Workspace cleared.');
      renderAll();
    }
  });

  dataBody.addEventListener('change', (e) => {
    if (e.target.id === 'import-json-input' && e.target.files?.[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          appState.data = validateImportedState(parsed);
          persist();
          closeModal('data-modal');
          showToast('Backup restored successfully!');
          renderAll();
        } catch (err) {
          showToast(err.message || 'Invalid backup file.');
        }
      };
      reader.readAsText(file);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllModals();
      closeMobileSidebar();
      return;
    }

    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === '[') {
      selectDate(addDays(appState.selectedDate, -1));
    } else if (e.key === ']') {
      selectDate(addDays(appState.selectedDate, 1));
    } else if (e.key.toLowerCase() === 't') {
      appState.todayKey = toDateKey();
      selectDate(appState.todayKey);
    } else if (e.key.toLowerCase() === 'n') {
      e.preventDefault();
      if (appState.activeView !== 'daily') {
        appState.activeView = 'daily';
        renderAll();
      }
      document.getElementById('new-task-input')?.focus();
    } else if (e.key === '1') {
      appState.activeView = 'daily';
      renderAll();
    } else if (e.key === '2') {
      appState.activeView = 'insights';
      renderAll();
    } else if (e.key === '?') {
      openModal('shortcuts-modal');
    }
  });
}

function init() {
  bindStaticControls();
  renderAll();
}

init();
