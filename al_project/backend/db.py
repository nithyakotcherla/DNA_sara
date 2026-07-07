import asyncio
import aiosqlite
import json
import uuid
from datetime import datetime
from pathlib import Path

DB_PATH = Path(__file__).parent / "ntd_scout.db"
_WRITE_LOCK = asyncio.Lock()


async def init_db():
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA journal_mode=WAL")
        await db.execute("""
            CREATE TABLE IF NOT EXISTS runs (
                run_id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                stage INTEGER DEFAULT 1,
                status TEXT DEFAULT 'pending',
                tasks_json TEXT DEFAULT '{}'
            )
        """)
        await db.commit()


async def create_run(params: dict) -> dict:
    run_id = str(uuid.uuid4())
    created_at = datetime.utcnow().isoformat()
    tasks_json = json.dumps({
        "1": {"status": "pending", "result": None, "approved": False},
        "2": {"status": "pending", "result": None, "approved": False},
        "3": {"status": "pending", "result": None, "approved": False},
        "4": {"status": "pending", "result": None, "approved": False},
    })
    session = {
        "run_id": run_id,
        "created_at": created_at,
        "stage": 1,
        "status": "pending",
        "params": params,
        "tasks": json.loads(tasks_json),
    }
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA journal_mode=WAL")
        await db.execute(
            "INSERT INTO runs (run_id, created_at, stage, status, tasks_json) VALUES (?, ?, ?, ?, ?)",
            (run_id, created_at, 1, "pending", json.dumps(session)),
        )
        await db.commit()
    return session


async def get_run(run_id: str) -> dict | None:
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA journal_mode=WAL")
        async with db.execute("SELECT tasks_json FROM runs WHERE run_id = ?", (run_id,)) as cur:
            row = await cur.fetchone()
    if row is None:
        return None
    return json.loads(row[0])


async def list_runs(limit: int = 30) -> list[dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA journal_mode=WAL")
        async with db.execute(
            "SELECT tasks_json FROM runs ORDER BY created_at DESC LIMIT ?", (limit,)
        ) as cur:
            rows = await cur.fetchall()
    return [json.loads(row[0]) for row in rows]


async def delete_run(run_id: str) -> None:
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA journal_mode=WAL")
        await db.execute("DELETE FROM runs WHERE run_id = ?", (run_id,))
        await db.commit()


async def update_run(run_id: str, session: dict):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA journal_mode=WAL")
        await db.execute(
            "UPDATE runs SET stage = ?, status = ?, tasks_json = ? WHERE run_id = ?",
            (session.get("stage", 1), session.get("status", "pending"), json.dumps(session), run_id),
        )
        await db.commit()


async def update_task(run_id: str, task_num: int, fields: dict):
    """Atomically update only a single task's fields using SQL json_set.
    No read-modify-write: the UPDATE is a single SQL statement, so no race condition."""
    key = str(task_num)
    async with _WRITE_LOCK:
        async with aiosqlite.connect(DB_PATH) as db:
            await db.execute("PRAGMA journal_mode=WAL")
            # Build chained json_set: json_set(json_set(tasks_json, path1, val1), path2, val2)
            expr = "tasks_json"
            params: list = []
            for field_name, field_value in fields.items():
                path = f'$.tasks."{key}".{field_name}'
                if field_value is None:
                    expr = f"json_set({expr}, ?, NULL)"
                    params.append(path)
                elif isinstance(field_value, (dict, list)):
                    expr = f"json_set({expr}, ?, json(?))"
                    params.extend([path, json.dumps(field_value)])
                else:
                    expr = f"json_set({expr}, ?, ?)"
                    params.extend([path, field_value])
            await db.execute(
                f"UPDATE runs SET tasks_json = {expr} WHERE run_id = ?",
                params + [run_id],
            )
            await db.commit()
