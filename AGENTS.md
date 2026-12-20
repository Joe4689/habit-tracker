# Thinker: handoff guide for any AI (or developer)

Read this first. It tells you what the app is, who it is for, how it is built, how to change it
safely, and how an update reaches the user. Keep it up to date when you change things.

## 1. What Thinker is
A small **Windows desktop app** for one person (Youssef, not a programmer, uses Windows, talks to
you through an AI chat, not a terminal). Every day it asks three things:
1. How many **AI pomodoros** (30 min focus sessions); goal is 3.
2. The **new opportunity** found today (title, conditions, link, deadline).
3. **Weight**.
Data stays on the PC. Reminder at 8 PM if something is missing, a soft alarm at 10 PM until he
checks in or snoozes. Screens: Setup, Today, Opportunities, History, Charts, Settings, alarm window.
User-facing docs are in `README.md`. The original spec PDF is in the project files, not this repo.

## 2. Who you are working for (non-negotiable rules)
- Plain language, no jargon, in the UI and in your replies. Give step-by-step instructions a
  beginner can follow (he uses PowerShell/double-click .bat files).
- Simple and proven beats clever. Few dependencies. Never block the UI; respond in about 100 ms.
- **Never lose user data.** Validate input on both client and server, handle every failure with a
  human error message that says how to fix it, confirm or offer undo for destructive actions.
- Basic accessibility, responsive layout, consistent wording.
- Add or update tests for every change to a core flow. Run them before finishing.
- Secrets never go in code. No notes or personal data in logs.
- Every change ships as a **pull request** he reviews and merges. Do not push to `main`.

## 3. Layout
```
backend/   FastAPI + SQLAlchemy 2 + Alembic + SQLite (uv, Python 3.12), tests in backend/tests
  app/api/routers (controllers) -> services (ALL business rules) -> repositories (queries) -> models
  app/schemas (Pydantic v2 validation), app/core (config, db, clock, errors, migrations),
  app/scheduler (APScheduler housekeeping), alembic/versions (migrations)
desktop/   Electron + React + TypeScript (electron-vite), Chart.js
  src/main (window, tray, alarm, reminders, backend launcher), src/preload (bridge), src/renderer (UI)
run-thinker.bat        dev run on Windows
build-installer.bat    builds backend exe (PyInstaller) + installer (electron-builder NSIS)
publish-update.bat     builds and publishes a GitHub Release (see section 6)
.github/               release workflow + installer test (currently NOT usable, see section 6)
```
The backend listens only on `127.0.0.1` at a random port with a per-launch secret token; Electron
starts it and passes the token. User data: `%APPDATA%\Thinker` (`thinker.db`, `backups\`, `logs\`).

## 4. Decisions already made (do not silently reverse)
- Opportunity has a short title (3 to 120 chars). Reminders: 8 PM daily, deadlines 3 days before,
  1 day before, and 9 AM on the day. Alarm at 10 PM every day including weekends, rises to the
  chosen volume over 20 s; sounds: soft rising chime (default), gentle bell, calm pulse.
- Weight 20 to 400 kg; a change of more than 5 kg asks "Is that weight right?" but still saves.
- Pomodoros, weight and opportunities can be saved separately during the day (weight nullable).
- Deleting a past day is a soft delete, restorable for 30 days. New check-ins only for today.
- Themes: Dark, Light, Light Red. Unsaved Today input is kept as a draft.
- Daily automatic backup (newest 14 kept). Integrity check at start; a repair screen offers
  "Restore latest backup" and never deletes the damaged file.
- Future-ready empty tables: `goal`, `summary` (ideas: goals, weekly AI summary).
These were the spec's own proposals; Youssef has not formally confirmed every one.

## 5. Develop and test
Backend (from `backend/`):
```
uv sync
uv run pytest --cov=app
uv run ruff check . && uv run ruff format --check . && uv run mypy
THINKER_TOKEN= THINKER_DEV_CORS=1 uv run python -m app     # API on :8765, docs at /docs
uv run alembic revision --autogenerate -m "what changed"   # review the migration by hand
```
Desktop (from `desktop/`): `npm install`, `npm run dev`, `npm run typecheck && npm run lint`,
`npm run build && npm run test:ui` (Playwright drives the real Electron app).
Env vars: `THINKER_DATA_DIR`, `THINKER_PORT`, `THINKER_TOKEN`, `THINKER_WATCH_STDIN`,
`THINKER_DEV_CORS` (dev only).
**Database changes must be an Alembic migration that upgrades existing user databases without
data loss.** Test it against a database created by the previous version.
Cloud/Linux sandboxes can run the backend tests and typecheck/lint but cannot build the Windows
installer; say so rather than claiming it was verified.

## 6. How an update reaches Youssef (the release flow)
The installed app uses `electron-updater` against **public GitHub Releases** of
`Joe4689/habit-tracker` (the repo must stay public). It checks every 4 hours, and Settings has
"Check for updates". User data is kept across updates.

To ship a change:
1. Make the change on a branch, with tests, and open a PR. **Raise `"version"` in
   `desktop/package.json`** (1.1.0 at time of writing) in the same PR; without that, nothing
   is published. Patch bump for fixes, minor for features.
2. Youssef merges the PR.
3. Youssef double-clicks `publish-update.bat` in `D:\habit-tracker` (his local clone). It pulls
   `main`, builds, and uploads `Thinker-Setup-<version>.exe`, `.blockmap` and `latest.yml` as the
   release `v<version>`. It needs git, Node, uv and the GitHub CLI signed in (`gh auth login`).
4. His installed Thinker finds it within 4 hours (or he clicks Check for updates) and installs it.

`.github/workflows/release.yml` would do step 3 automatically on merge, but the GitHub account's
Actions were blocked for billing on 2026-12-19, so the PC route is the working one. If Actions is
restored, check whether the workflow and the .bat would double-publish the same version
(the .bat skips a version that already has a release).
First install was `build-installer.bat` or the Releases page; the installer is unsigned, so
Windows shows "Windows protected your PC" (More info, Run anyway).

## 7. Known quirks on Youssef's PC
- His npm uses the npmmirror registry, and npm 11 blocks install scripts, so the Electron binary
  may need `node node_modules\electron\install.js`.
- `build-installer.bat` can fail with "Cannot create symbolic link": turn on Developer Mode.
- Avoid OneDrive-synced folders for builds. Antivirus may flag `thinker-backend.exe` (PyInstaller).
- Reminders and the alarm only work while the app runs (tray, starts with Windows).

## 8. Known limitations and ideas
Alarm time is fixed at 10 PM in the UI (setting exists in the DB); unsigned installer; no CSV
export. Ideas: CSV/Excel export, goals, weekly summary, code signing, Actions-based release.

## 9. Checklist before you say "done"
- [ ] Tests, lint, typecheck pass (report any you could not run)
- [ ] Migration added and tested if the schema changed
- [ ] `version` raised if Youssef should receive it as an update
- [ ] README and this file updated if behavior or setup changed
- [ ] PR opened; reply tells him in plain steps what to click next (merge, then publish-update.bat)
