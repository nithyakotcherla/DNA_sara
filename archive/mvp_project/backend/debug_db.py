import sqlite3
import json
import sys

DB_PATH = "ntd_scout.db"
conn = sqlite3.connect(DB_PATH)
runs = conn.execute("SELECT run_id, tasks_json FROM runs ORDER BY created_at DESC LIMIT 3").fetchall()
for run_id, tasks_json in runs:
    data = json.loads(tasks_json)
    print(f"\nRun: {run_id[:8]}")
    for k, t in data.get("tasks", {}).items():
        print(f"  Task {k}: status={t['status']}, error={t.get('error','')[:80]}")
conn.close()
