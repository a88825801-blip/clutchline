"""CLUTCHLINE booth leaderboard storage.

A tiny SQLite-backed store (Python standard library only) used by the optional
booth server. It validates every submitted run and keeps the same ordering as
the browser's ``ClutchCore`` (score, then bullseyes, accuracy, earliest time).
"""

from __future__ import annotations

import re
import sqlite3
import threading
import time
from pathlib import Path

MAX_SCORES = 10
INITIALS_MAX = 3
KEEP_MAX = 200
_NON_ALNUM = re.compile(r"[^A-Z0-9]")

_ORDER_SQL = "score DESC, bullseyes DESC, accuracy DESC, ts ASC, created_at ASC"


def normalize_initials(raw: object, fallback: str = "C9") -> str:
    """Uppercase A-Z0-9 only, at most three characters; falls back to 'C9'."""
    cleaned = _NON_ALNUM.sub("", str("" if raw is None else raw).upper())[:INITIALS_MAX]
    if cleaned:
        return cleaned
    fb = _NON_ALNUM.sub("", str(fallback).upper())[:INITIALS_MAX]
    return fb or "C9"


def _clamp_int(value: object, low: int, high: int, default: int = 0) -> int:
    try:
        number = int(round(float(value)))  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default
    return max(low, min(high, number))


def sanitize_entry(payload: object) -> dict:
    """Validate one score submission. Raises ValueError when it is unusable."""
    if not isinstance(payload, dict):
        raise ValueError("entry must be a JSON object")
    if "score" not in payload:
        raise ValueError("score is required")
    try:
        score = int(round(float(payload.get("score"))))
    except (TypeError, ValueError) as exc:
        raise ValueError("score must be a number") from exc
    if score < 0 or score > 1_000_000:
        raise ValueError("score out of range")
    entry = {
        "initials": normalize_initials(payload.get("initials")),
        "score": score,
        "accuracy": _clamp_int(payload.get("accuracy"), 0, 100),
        "bullseyes": _clamp_int(payload.get("bullseyes"), 0, 100_000),
        "hits": _clamp_int(payload.get("hits"), 0, 100_000),
        "bestStreak": _clamp_int(payload.get("bestStreak"), 0, 100_000),
        "leaks": _clamp_int(payload.get("leaks"), 0, 100_000),
        "avgReactionMs": _clamp_int(payload.get("avgReactionMs"), 0, 60_000),
        "ts": _clamp_int(payload.get("ts"), 0, 4_102_444_800),  # up to year 2100 in seconds
    }
    raw_id = payload.get("id")
    entry["id"] = str(raw_id)[:64] if raw_id else ""
    return entry


class LeaderboardStore:
    """Thread-safe SQLite store for booth scores."""

    def __init__(self, db_path: str | Path):
        self.db_path = str(db_path)
        if self.db_path != ":memory:":
            Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute(
            """
            CREATE TABLE IF NOT EXISTS scores (
                id TEXT PRIMARY KEY,
                initials TEXT NOT NULL,
                score INTEGER NOT NULL,
                accuracy INTEGER NOT NULL DEFAULT 0,
                bullseyes INTEGER NOT NULL DEFAULT 0,
                hits INTEGER NOT NULL DEFAULT 0,
                best_streak INTEGER NOT NULL DEFAULT 0,
                leaks INTEGER NOT NULL DEFAULT 0,
                avg_reaction_ms INTEGER NOT NULL DEFAULT 0,
                ts INTEGER NOT NULL DEFAULT 0,
                created_at REAL NOT NULL
            )
            """
        )
        self._conn.commit()
        self._seq = 0

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    @staticmethod
    def _to_dict(row: sqlite3.Row) -> dict:
        return {
            "id": row["id"],
            "initials": row["initials"],
            "score": row["score"],
            "accuracy": row["accuracy"],
            "bullseyes": row["bullseyes"],
            "hits": row["hits"],
            "bestStreak": row["best_streak"],
            "leaks": row["leaks"],
            "avgReactionMs": row["avg_reaction_ms"],
            "ts": row["ts"],
        }

    def add(self, payload: object) -> dict:
        """Store a validated entry, trim old lows, and return the entry with its rank."""
        entry = sanitize_entry(payload)
        with self._lock:
            if not entry["id"]:
                self._seq += 1
                entry["id"] = f"booth-{int(time.time() * 1000)}-{self._seq}"
            now = time.time()
            self._conn.execute(
                """
                INSERT OR REPLACE INTO scores
                    (id, initials, score, accuracy, bullseyes, hits, best_streak, leaks,
                     avg_reaction_ms, ts, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    entry["id"],
                    entry["initials"],
                    entry["score"],
                    entry["accuracy"],
                    entry["bullseyes"],
                    entry["hits"],
                    entry["bestStreak"],
                    entry["leaks"],
                    entry["avgReactionMs"],
                    entry["ts"],
                    now,
                ),
            )
            # Keep the board bounded on long event days.
            self._conn.execute(
                f"""
                DELETE FROM scores WHERE id NOT IN (
                    SELECT id FROM scores ORDER BY {_ORDER_SQL} LIMIT ?
                )
                """,
                (KEEP_MAX,),
            )
            self._conn.commit()
            ranked = self._conn.execute(f"SELECT * FROM scores ORDER BY {_ORDER_SQL}").fetchall()
        rank = 0
        for index, row in enumerate(ranked, start=1):
            if row["id"] == entry["id"]:
                rank = index
                break
        return {"entry": entry, "rank": rank}

    def top(self, limit: int = MAX_SCORES) -> list[dict]:
        limit = max(1, min(KEEP_MAX, int(limit)))
        with self._lock:
            rows = self._conn.execute(
                f"SELECT * FROM scores ORDER BY {_ORDER_SQL} LIMIT ?", (limit,)
            ).fetchall()
        result = []
        for index, row in enumerate(rows, start=1):
            item = self._to_dict(row)
            item["rank"] = index
            result.append(item)
        return result

    def count(self) -> int:
        with self._lock:
            row = self._conn.execute("SELECT COUNT(*) AS n FROM scores").fetchone()
        return int(row["n"])

    def clear(self) -> int:
        with self._lock:
            row = self._conn.execute("SELECT COUNT(*) AS n FROM scores").fetchone()
            self._conn.execute("DELETE FROM scores")
            self._conn.commit()
        return int(row["n"])
