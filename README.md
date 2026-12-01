# Daymark — Everyday Progress Tracker

A lightweight, zero-dependency web application for tracking daily tasks, deep focus sessions, mood, and reflections alongside an interactive calendar sidebar and visual analytics.

## Live Demo

**[Open Daymark Live](https://aditinamdeo10.github.io/daily-progress-tracker/)**

## Features

- **Calendar Sidebar**
  - Monday-first monthly calendar grid with month navigation and a quick **Today** jump button.
  - Color-coded progress levels (`0%`, `1–49%`, `50–99%`, `100%`) and reflection indicator dots on each day.
  - Live **Current Streak**, **Best Streak**, **Month Avg**, and **Month Focus** summary tiles.
  - Collapsible on desktop and accessible as a slide-over drawer on smaller screens.
- **Daily Log Workspace**
  - **Daily Progress Ring:** Live completion percentage calculated from daily tasks, plus a one-click **Carry over to Today** prompt when the previous day has unfinished tasks.
  - **Daily Tasks & Intentions:** Add tasks with `High`, `Med`, or `Low` priority badges, toggle completion, and delete items.
  - **Adjustable Deep Focus Timer:** Quick duration presets (`15m`, `25m`, `50m`, `5m Break`), `-5m`/`-1m`/`+1m`/`+5m` steppers, numeric minute input (`1–180`), range slider (`1–120m`), `+15m Log` quick-logging, and a Web Audio API completion chime with mute toggle.
  - **Daily Reflection & Mood:** 5-level Mood & Energy selector (`Drained` to `Unstoppable`) with auto-saving fields for *Win of the day*, *Notes & lessons*, and *Next day's #1 focus*.
- **Insights & Heatmap**
  - KPI strip for Current Streak, Best Streak, 30-Day Average, and Total Deep Focus hours.
  - Clickable **20-Week Activity Heatmap** that jumps directly to any date.
  - **Last 14 Days Trend** SVG chart, **30-Day Priority Completion** breakdown, and 6 unlockable **Milestones & Badges**.
- **Themes, Backups & Shortcuts**
  - Light and Dark modes across **7 color palettes**: Blush Pink (default), Pastel Lavender, Pastel Mint, Pastel Peach, Coral & Teal, Plum & Gold, and Cobalt & Mint.
  - Local persistence in browser `localStorage` (`daymark.progress.v2`) with JSON export/import backup and a **Start Fresh** reset option.
  - Keyboard shortcuts: `[` / `]` (previous/next day), `T` (Today), `N` (focus new task input), `1` / `2` (switch views), `?` (shortcuts dialog), `Esc` (close dialogs).

## Project Structure

```text
daily-progress-tracker/
├── index.html             # Semantic application shell and modal containers
├── styles.css             # Theme variables (light/dark + 7 palettes) and layout styles
├── server.mjs             # Zero-dependency Node.js static file server (port 4173)
├── package.json           # Project metadata and npm scripts
├── src/
│   ├── app.js             # Application state, rendering, timer loop, and event handlers
│   ├── components/
│   │   ├── icons.js       # Inline SVG icon primitives
│   │   └── sound.js       # Web Audio API timer completion chime
│   ├── store/
│   │   └── storage.js     # localStorage persistence, seed data, and JSON validation
│   └── utils/
│       ├── date.js        # Local YYYY-MM-DD date and calendar grid helpers
│       └── stats.js       # Progress scoring, streaks, heatmaps, and badge evaluation
└── tests/
    └── core.test.mjs      # Unit tests using Node's built-in test runner
```

## Getting Started

### Prerequisites

- **Node.js** (v18+ recommended for `node --test` and ES modules) — no `npm install` needed since the project has zero external dependencies.

### Run Locally

```bash
npm start
```

Then open **http://127.0.0.1:4173** in your browser.

### Run Tests

```bash
npm test
```

## Deploying to GitHub Pages

Because `index.html` loads `./styles.css` and `./src/app.js` using relative paths without a build step, you can host the app directly with GitHub Pages:

1. Push this repository to GitHub.
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, and save.
4. Access your live tracker at https://aditinamdeo10.github.io/daily-progress-tracker/.

## Data & Privacy

All tasks, reflections, focus logs, and theme preferences stay locally in your browser's `localStorage`. Use **Backup & Data** in the sidebar to export or restore a `.json` backup at any time.


