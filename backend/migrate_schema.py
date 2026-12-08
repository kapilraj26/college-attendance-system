"""Idempotent schema sync for existing MySQL databases.

`Base.metadata.create_all()` only creates missing *tables* - it never adds
columns to a table that already exists. Run this once after pulling model
changes, then restart the API:

    python migrate_schema.py
"""
from sqlalchemy import inspect, text

from app.core.database import engine

# table -> {column_name: column DDL used only when the column is missing}
EXPECTED_COLUMNS = {
    "attendance_sessions": {
        "session_date": "DATE NULL",
        "period_number": "INT NULL",
        "is_active": "TINYINT(1) NOT NULL DEFAULT 1",
        "created_at": "DATETIME NULL",
    },
    "attendance_records": {
        "device_ip": "VARCHAR(45) NULL",
    },
}


def migrate() -> list[str]:
    added: list[str] = []

    with engine.begin() as conn:
        inspector = inspect(conn)
        tables = set(inspector.get_table_names())

        for table, columns in EXPECTED_COLUMNS.items():
            if table not in tables:
                print(f"[skip] {table}: table missing (will be created by create_all)")
                continue

            present = {col["name"] for col in inspector.get_columns(table)}
            for name, ddl in columns.items():
                if name in present:
                    continue
                conn.execute(text(f"ALTER TABLE `{table}` ADD COLUMN `{name}` {ddl}"))
                added.append(f"{table}.{name}")
                print(f"[add ] {table}.{name} ({ddl})")

        # Backfill created_at for pre-existing session rows, then enforce NOT NULL.
        if "attendance_sessions" in tables:
            now_cols = {col["name"] for col in inspect(conn).get_columns("attendance_sessions")}
            if {"created_at", "session_date"} <= now_cols:
                conn.execute(
                    text(
                        "UPDATE attendance_sessions "
                        "SET created_at = CAST(session_date AS DATETIME) "
                        "WHERE created_at IS NULL"
                    )
                )
                conn.execute(
                    text(
                        "ALTER TABLE attendance_sessions "
                        "MODIFY created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP"
                    )
                )
                print("[ok  ] attendance_sessions.created_at backfilled and set NOT NULL")

    if not added:
        print("\nSchema already up to date.")
    else:
        print(f"\nAdded {len(added)} column(s): {', '.join(added)}")
    return added


if __name__ == "__main__":
    migrate()
