# PyInstaller build for the backend:  uv run pyinstaller thinker-backend.spec --noconfirm
# Produces dist/thinker-backend/ (a folder, so it starts fast and stops cleanly).
from PyInstaller.utils.hooks import collect_submodules, copy_metadata

hidden = collect_submodules("uvicorn") + collect_submodules("app") + collect_submodules("apscheduler")

a = Analysis(
    ["run_backend.py"],
    pathex=["."],
    datas=[("alembic", "alembic")] + copy_metadata("apscheduler"),
    hiddenimports=hidden + ["sqlalchemy.dialects.sqlite", "logging.config"],
    excludes=["tkinter", "pytest", "mypy"],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="thinker-backend",
    console=True,  # Electron hides the window; a console app keeps stdin/stderr working.
    upx=False,
)
coll = COLLECT(exe, a.binaries, a.datas, name="thinker-backend", upx=False)
