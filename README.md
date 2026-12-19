# Thinker

Thinker is a small Windows app that asks you three things every day:

1. How many **AI pomodoros** (30-minute focus sessions) you did. The goal is 3.
2. The **new opportunity** you found today (what it is, its conditions, a link and a deadline).
3. Your **weight**.

Everything is saved on your own PC. At 8 PM you get a reminder if something is missing, and at
10 PM a soft alarm plays until you check in or snooze it.

---

## Install it on Windows

1. Open https://github.com/Joe4689/habit-tracker/releases/latest
2. Under **Assets**, click `Thinker-Setup-<version>.exe` to download it.
3. Double-click the downloaded file and follow the steps.
4. Windows may say **"Windows protected your PC"** because the installer isn't signed with a paid
   certificate. Click **More info**, then **Run anyway**.

After installing, Thinker is in the Start menu and on your desktop, starts with Windows, and keeps
running in the tray (bottom-right, near the clock) when you close its window. To quit it fully,
right-click the tray icon and choose **Quit Thinker**.

### Updates are automatic

You only install Thinker once. After that it keeps itself up to date:

- It looks for a new version a few seconds after it starts and then every 4 hours, and downloads
  it in the background.
- It installs the new version while Thinker is in the tray (its window closed) and no alarm is on
  screen. This takes a few seconds and Thinker goes back to the tray by itself.
- If the window is open when the download finishes, a bar at the top says
  **"Thinker x.y.z is ready"**. Click **Restart now**, or just close the window and it installs
  by itself. Quitting Thinker from the tray also installs it.
- **Settings, then Updates** shows your version and has a **Check for updates** button.

Updates never touch your data (see "Where your data lives" below). Before a new version changes
how data is stored, Thinker makes a safety backup automatically.

---

## Run it from the source code (for trying changes)

You don't need this to use Thinker. It is for running a version that isn't released yet.

### Step 1: Install two free tools (one time only)

Open **PowerShell** (press the Windows key, type `PowerShell`, press Enter) and paste these two
lines, one at a time, pressing Enter after each:

```powershell
winget install --id OpenJS.NodeJS.LTS -e
winget install --id astral-sh.uv -e
```

- **Node.js** runs the desktop window.
- **uv** runs the part that stores your data. It also downloads the right version of Python by
  itself, so you don't need to install Python.

When both say "Successfully installed", **close PowerShell**. (If `winget` isn't found, download
Node.js "LTS" from https://nodejs.org and install uv by following https://docs.astral.sh/uv/getting-started/installation/.)

### Step 2: Get the code

Download it from GitHub (green **Code** button, then **Download ZIP**) or run `git pull` in your
copy. Avoid folders synced by OneDrive if you can; they slow down the first setup.

### Step 3: Try it

Double-click **`run-thinker.bat`** in that folder.

The first time, it downloads what it needs (a few minutes). Then the Thinker window opens.
Keep the black window open while you use Thinker this way; closing it closes the app.
This copy doesn't update itself, and it uses the same data as the installed app, so quit the
installed Thinker from the tray first.

To build an installer on your own PC instead of downloading one, double-click
**`build-installer.bat`**. The file appears in `desktop\release`.

---

## Using Thinker

- **First launch:** pick the date tracking starts (usually today) and a theme.
- **Today:** tap **+1** after each pomodoro (it saves instantly). Type your weight and the
  opportunity, then **Save check-in**. The ring turns green when all three are done.
  You can add more than one opportunity per day.
- **Opportunities:** everything you found, nearest deadline first. Change the status (Open,
  Applied, Done, Dropped), edit, open the link. Open and Applied ones get reminders 3 days before,
  1 day before, and at 9 AM on the deadline day.
- **History:** every day since you started. Days you missed show as "Missed". You can edit or delete
  past days; deleted days can be restored for 30 days. New check-ins are only for today.
- **Charts:** weight trend with a 7-day average, pomodoros per day with the minimum line, and your
  current and longest streak.
- **Settings:** theme (Dark, Light, Light Red), reminder time, alarm sound and volume, start date,
  "Start with Windows", backups, and updates.

### Where your data lives

`%APPDATA%\Thinker` (paste that into the File Explorer address bar).

- `thinker.db` is your data.
- `backups\` has an automatic backup from every day (the newest 14 are kept), plus any you make
  from Settings.
- `logs\` has technical logs. They contain dates and counts only, never your notes.

Updates and reinstalls never change this folder. Uninstalling asks whether to delete it. The answer
is **No** unless you choose Yes.

---

## Troubleshooting

| What you see | What to do |
| --- | --- |
| "uv is not installed yet" or "Node.js is not installed yet" | Do step 1 again, then **restart your PC** so Windows picks up the new tools. |
| "Thinker couldn't start" screen | Click **Try again**. If it keeps happening, open "Technical details" on that screen and send me the text. |
| "Your data file needs repair" screen | Click **Restore latest backup**. Your damaged file is never deleted. |
| `build-installer.bat` fails with "Cannot create symbolic link" | Turn on Developer Mode (Settings, then Privacy & security, then For developers) and run it again. |
| Antivirus warns about `thinker-backend.exe` | This happens with some apps packaged by PyInstaller. Allow it; the file is built on your own PC from this source code. |
| `publish-update.bat` fails while building | It runs the same build as `build-installer.bat`, so the rows above and below apply. |
| "Couldn't check for updates" in Settings | Check your internet connection and click **Check for updates**. Thinker also retries by itself every 4 hours. Details are in `%APPDATA%\Thinker\logs\updater.log`. |
| An update never seems to install | Close Thinker's window (it keeps running in the tray) and wait a minute, or click **Restart now** in Settings. |
| No reminders appear | Check that Windows notifications are on for Thinker and that Focus Assist / Do not disturb is off. The 10 PM alarm window plays its own sound either way. |

---

## What was built

- **Desktop app** (`desktop/`): Electron + React + TypeScript + Vite, Chart.js for charts, Inter
  font bundled. Seven screens: Setup, Today, Opportunities, History, Charts, Settings, and the
  alarm window. Tray icon, Windows notifications, start with Windows, single instance.
- **Backend** (`backend/`): FastAPI on `127.0.0.1` only, at a random port with a secret token per
  launch. Structured MVC: `api/routers` (controllers), `schemas` (Pydantic v2 validation),
  `services` (all rules), `repositories` (database queries), `models` (SQLAlchemy 2.0 tables).
  SQLite in WAL mode, Alembic migrations, integrity check at start, daily online backups.
  APScheduler runs housekeeping every minute.
- **Installer:** PyInstaller builds `thinker-backend.exe`; electron-builder (NSIS) wraps everything
  into `Thinker-Setup-<version>.exe` with Start menu entry, desktop shortcut and uninstaller.
- **Automatic updates:** electron-updater reads the newest GitHub release of this repo
  (`desktop/src/main/updater.ts`). Releases are published by `publish-update.bat` or by the
  GitHub Actions workflow (see "Releasing an update").
- **Tests:** 77 backend tests (pytest, 95% coverage, 95 to 98% on services) covering every
  acceptance criterion in the spec, and 3 Playwright tests that drive the real Electron app:
  first run and check-in, Settings, and the alarm window with snooze.

### Defaults I chose (all changeable later)

These answer the open questions at the end of the spec, using what the spec proposed:

- Assumptions A1 to A7 are implemented as written.
- Each opportunity has a **short title** (3 to 120 characters) used in lists and reminders.
- Daily reminder at **8 PM**; deadline reminders 3 days before, 1 day before and 9 AM on the day.
- Weight must be **20 to 400 kg**; a change of **more than 5 kg** from the last entry asks
  "Is that weight right?" and still saves if you say yes.
- Deleting a past day is a **soft delete**, restorable for 30 days.
- The alarm fires **every day**, weekends included.
- **React** for the UI.
- The name stays **Thinker**, with a simple thought-bubble icon.
- Pomodoros, weight and opportunities can be saved separately during the day (for example,
  pomodoros in the morning, weight in the evening). The ring shows what's still missing.
- Unsaved typing on the Today page is kept as a draft and comes back after a crash or restart.
- Alarm sounds: soft rising chime (default), gentle bell, calm pulse. The alarm starts quietly and
  rises to your chosen volume over 20 seconds.

### Known limitations

- Reminders and the alarm only work while Thinker is running (it runs in the tray and starts with
  Windows after you install it, so normally it always is). If the PC was asleep at 10 PM, the
  alarm rings when it wakes, until midnight.
- The installer isn't code-signed, so Windows shows a warning the first time you install it.
  Updates install without that warning.
- Updates come from this GitHub repository, so it has to stay **public**. If it becomes private,
  installed copies can no longer find updates (they keep working, just without updating).
- The alarm time is fixed at 10 PM in the screen (it is a setting in the database, so a picker
  can be added easily).
- The `npm audit` warnings come from build tools (electron-builder), not from the app itself.

### Suggested next steps

1. CSV/Excel export of history and opportunities.
2. Goals (for example "lose 5 kg by June") using the empty `goal` table that already exists.
3. Weekly AI summary of your check-ins (the `summary` table is ready for it).
4. Code-signing the installer to remove the Windows warning.

---

## For developers

```text
thinker/
  backend/        FastAPI app (app/), Alembic migrations, tests/, PyInstaller spec, Dockerfile
  desktop/        Electron main (src/main), preload bridge (src/preload), React UI (src/renderer)
  run-thinker.bat, build-installer.bat, publish-update.bat, docker-compose.yml
  .github/        release workflow and the Windows install/update test
```

Backend (from `backend/`):

```bash
uv sync                                  # install
uv run pytest --cov=app                  # tests with coverage
uv run ruff check . && uv run ruff format --check . && uv run mypy   # lint, format, types
THINKER_TOKEN= THINKER_DEV_CORS=1 uv run python -m app            # API on http://127.0.0.1:8765, docs at /docs
uv run alembic revision --autogenerate -m "describe change"       # new migration (review it by hand)
```

Desktop (from `desktop/`):

```bash
npm install
npm run dev          # app with hot reload; starts the backend from ../backend/.venv
npm run typecheck && npm run lint
npm run build && npm run test:ui     # Playwright drives the built Electron app
npm run build:win    # Windows installer (needs backend/dist from PyInstaller first)
```

### Releasing an update

Every update needs a higher `"version"` in `desktop/package.json` (for example 1.1.0 to 1.2.0).
Claude raises it in each pull request that should become an update.

**From your PC** (the way it works today):

1. One time only, in PowerShell: `winget install --id GitHub.cli -e`, close PowerShell, open it
   again, and run `gh auth login` (choose GitHub.com, HTTPS, and "Login with a web browser").
   You also need Node.js and uv from step 1 above, and Git (`winget install --id Git.Git -e`).
2. Merge the pull request on GitHub.
3. Double-click **`publish-update.bat`**. It gets the latest code, builds the installer, and
   publishes release `v1.2.0` with `Thinker-Setup-1.2.0.exe`, its `.blockmap` and `latest.yml`.
   If that version is already published, it says so and does nothing.
4. Installed copies find it within 4 hours and install it at a quiet moment. To update your own PC
   straight away, click **Check for updates** in Settings.

**Automatically on GitHub** (once GitHub Actions can run on this account): the **Build and
release** workflow (`.github/workflows/release.yml`) does steps 3 and 4 by itself on every merge.
It also runs all tests on Windows and checks that installing an update over a running copy keeps
the user's data. It skips versions that are already published, so both ways can be used together.

Docker (development and CI only): `docker compose run --rm test` runs the backend tests;
`docker compose up api` serves the API on port 8765.

Environment variables the backend reads: `THINKER_DATA_DIR` (default `%APPDATA%\Thinker`),
`THINKER_PORT`, `THINKER_TOKEN` (required by every request when set), `THINKER_WATCH_STDIN`
(exit when Electron closes), `THINKER_DEV_CORS` (allow a browser UI on localhost; development only).
