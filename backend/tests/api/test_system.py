from pathlib import Path

from fastapi.testclient import TestClient

from app.core.clock import FixedClock
from app.core.config import Config
from app.main import create_app
from tests.conftest import NOW, TODAY


def test_health(client: TestClient) -> None:
    body = client.get("health").json()
    assert body["status"] == "ok"
    assert body["db_revision"] == "0001"
    assert body["integrity_ok"] is True


def test_token_required(tmp_path: Path) -> None:
    config = Config(data_dir=tmp_path, host="127.0.0.1", port=0, token="s3cret", watch_stdin=False)
    app = create_app(config, FixedClock(NOW), run_scheduler=False, log_to_file=False)
    with TestClient(app) as c:
        r = c.get("/api/v1/health")
        assert r.status_code == 401
        assert r.json()["error"]["code"] == "unauthorized"
        assert c.get("/api/v1/health", headers={"x-thinker-token": "wrong"}).status_code == 401
        assert c.get("/api/v1/health", headers={"x-thinker-token": "s3cret"}).status_code == 200


def test_wal_mode_and_foreign_keys(client: TestClient) -> None:
    db = client.app.state.db  # type: ignore[attr-defined]
    with db.engine.connect() as conn:
        assert conn.exec_driver_sql("PRAGMA journal_mode").scalar() == "wal"
        assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1


def test_daily_backup_made_on_start(client: TestClient, config: Config) -> None:
    names = [b["name"] for b in client.get("backups").json()]
    assert any(n.startswith(f"thinker-{TODAY:%Y%m%d}-") and n.endswith("-daily.db") for n in names)
    assert (config.backup_dir).is_dir()


def test_backup_and_restore(ready: TestClient) -> None:
    ready.put("entries/today", json={"pomodoros": 2})
    backup = ready.post("backups").json()
    ready.put("entries/today", json={"pomodoros": 9})
    r = ready.post(f"backups/{backup['name']}/restore")
    assert r.status_code == 200
    assert ready.get("entries/today").json()["entry"]["pomodoros"] == 2
    names = [b["name"] for b in ready.get("backups").json()]
    assert any("pre-restore" in n for n in names)


def test_restore_rejects_bad_names(ready: TestClient) -> None:
    assert ready.post("backups/..%2Fthinker.db/restore").status_code == 404
    assert ready.post("backups/thinker-20260101-000000.db/restore").status_code == 404


def test_keeps_newest_14_backups(ready: TestClient, clock: FixedClock) -> None:
    from datetime import timedelta

    for n in range(20):
        clock.set(NOW + timedelta(seconds=n))
        ready.post("backups")
    assert len(ready.get("backups").json()) == 14


def test_damaged_database_offers_recovery(tmp_path: Path) -> None:
    config = Config(data_dir=tmp_path, host="127.0.0.1", port=0, token="", watch_stdin=False)
    clock = FixedClock(NOW)
    # First run: create a DB and a backup with data.
    with TestClient(create_app(config, clock, run_scheduler=False, log_to_file=False)) as c:
        c.post("/api/v1/setup", json={"start_date": str(TODAY)})
        c.put("/api/v1/entries/today", json={"pomodoros": 5})
        c.post("/api/v1/backups")
    # Damage the database file.
    for suffix in ("-wal", "-shm"):
        (tmp_path / f"thinker.db{suffix}").unlink(missing_ok=True)
    data = bytearray(config.db_path.read_bytes())
    data[100:4096] = b"\xff" * (4096 - 100)
    config.db_path.write_bytes(bytes(data))

    with TestClient(create_app(config, clock, run_scheduler=False, log_to_file=False)) as c:
        assert c.get("/api/v1/health").json()["integrity_ok"] is False
        assert c.get("/api/v1/entries/today").status_code == 503
        r = c.post("/api/v1/backups/restore-latest")
        assert r.json()["integrity_ok"] is True
        assert c.get("/api/v1/entries/today").json()["entry"]["pomodoros"] == 5


def test_start_fresh_when_damaged(tmp_path: Path) -> None:
    config = Config(data_dir=tmp_path, host="127.0.0.1", port=0, token="", watch_stdin=False)
    clock = FixedClock(NOW)
    config.db_path.write_bytes(b"this is not a database" * 500)
    with TestClient(create_app(config, clock, run_scheduler=False, log_to_file=False)) as c:
        assert c.get("/api/v1/health").json()["integrity_ok"] is False
        assert c.post("/api/v1/backups/start-fresh").json() == {"integrity_ok": True}
        assert c.get("/api/v1/setup").json()["done"] is False
    assert any(p.name.startswith("thinker-damaged-") for p in tmp_path.iterdir())


def test_error_shape_for_unknown_route(client: TestClient) -> None:
    r = client.get("nope")
    assert r.status_code == 404
    assert set(r.json()["error"]) == {"code", "message", "fields"}
