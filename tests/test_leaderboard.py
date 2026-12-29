"""Unit tests for the CLUTCHLINE booth leaderboard store."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from booth.leaderboard import (  # noqa: E402
    KEEP_MAX,
    LeaderboardStore,
    normalize_initials,
    sanitize_entry,
)


class NormalizeInitialsTests(unittest.TestCase):
    def test_uppercases_and_limits_to_three(self):
        self.assertEqual(normalize_initials("abc"), "ABC")
        self.assertEqual(normalize_initials("abcdef"), "ABC")

    def test_strips_symbols_and_spaces(self):
        self.assertEqual(normalize_initials(" a!b c "), "ABC")

    def test_falls_back_when_empty(self):
        self.assertEqual(normalize_initials(""), "C9")
        self.assertEqual(normalize_initials(None), "C9")
        self.assertEqual(normalize_initials("!!", fallback="zz"), "ZZ")


class SanitizeEntryTests(unittest.TestCase):
    def test_requires_score(self):
        with self.assertRaises(ValueError):
            sanitize_entry({"initials": "ABC"})
        with self.assertRaises(ValueError):
            sanitize_entry("not a dict")

    def test_rejects_bad_score(self):
        with self.assertRaises(ValueError):
            sanitize_entry({"score": -1})
        with self.assertRaises(ValueError):
            sanitize_entry({"score": "abc"})
        with self.assertRaises(ValueError):
            sanitize_entry({"score": 2_000_000})

    def test_clamps_and_defaults(self):
        entry = sanitize_entry(
            {
                "initials": "q!",
                "score": 1234.6,
                "accuracy": 250,
                "bullseyes": -5,
                "hits": 12,
                "bestStreak": 7,
                "leaks": 2,
                "avgReactionMs": 999999,
                "ts": 1767000000000,
                "cheat": "ignored",
            }
        )
        self.assertEqual(entry["initials"], "Q")
        self.assertEqual(entry["score"], 1235)
        self.assertEqual(entry["accuracy"], 100)
        self.assertEqual(entry["bullseyes"], 0)
        self.assertEqual(entry["hits"], 12)
        self.assertEqual(entry["bestStreak"], 7)
        self.assertEqual(entry["leaks"], 2)
        self.assertEqual(entry["avgReactionMs"], 60_000)
        self.assertEqual(entry["ts"], 4_102_444_800)
        self.assertEqual(entry["id"], "")
        self.assertNotIn("cheat", entry)


class LeaderboardStoreTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "nested" / "scores.sqlite3"
        self.store = LeaderboardStore(self.db_path)

    def tearDown(self):
        self.store.close()
        self.tmp.cleanup()

    def add(self, score, initials="AAA", bullseyes=0, accuracy=50, ts=100, **extra):
        payload = {
            "initials": initials,
            "score": score,
            "bullseyes": bullseyes,
            "accuracy": accuracy,
            "ts": ts,
        }
        payload.update(extra)
        return self.store.add(payload)

    def test_creates_database_folder_and_persists(self):
        self.assertTrue(self.db_path.exists())
        self.add(1200, "AXE")
        self.store.close()
        reopened = LeaderboardStore(self.db_path)
        try:
            top = reopened.top()
            self.assertEqual(len(top), 1)
            self.assertEqual(top[0]["initials"], "AXE")
            self.assertEqual(top[0]["score"], 1200)
        finally:
            reopened.close()
        self.store = LeaderboardStore(self.db_path)  # for tearDown

    def test_rank_order_and_tie_breakers(self):
        self.add(3000, "LOW")
        self.add(5000, "TOP", bullseyes=3, accuracy=80, ts=2)
        self.add(5000, "SEC", bullseyes=5, accuracy=70, ts=1)
        self.add(5000, "THR", bullseyes=3, accuracy=90, ts=3)
        top = self.store.top()
        self.assertEqual([row["initials"] for row in top], ["SEC", "THR", "TOP", "LOW"])
        self.assertEqual([row["rank"] for row in top], [1, 2, 3, 4])

    def test_rank_returned_for_new_entry(self):
        self.add(1000, "ONE")
        result = self.add(4000, "TWO")
        self.assertEqual(result["rank"], 1)
        self.assertEqual(result["entry"]["initials"], "TWO")
        low = self.add(500, "LOW")
        self.assertEqual(low["rank"], 3)

    def test_same_id_replaces_entry(self):
        first = self.add(1000, "ONE", id="run-1")
        self.assertEqual(self.store.count(), 1)
        second = self.add(2500, "ONE", id="run-1")
        self.assertEqual(self.store.count(), 1)
        self.assertEqual(second["rank"], 1)
        self.assertEqual(self.store.top()[0]["score"], 2500)
        self.assertEqual(first["entry"]["id"], "run-1")

    def test_top_limit_and_clear(self):
        for i in range(12):
            self.add(1000 + i, "P" + str(i))
        self.assertEqual(len(self.store.top()), 10)
        self.assertEqual(len(self.store.top(3)), 3)
        self.assertEqual(self.store.top(1)[0]["score"], 1011)
        cleared = self.store.clear()
        self.assertEqual(cleared, 12)
        self.assertEqual(self.store.count(), 0)
        self.assertEqual(self.store.top(), [])

    def test_board_is_bounded(self):
        for i in range(KEEP_MAX + 5):
            self.add(100 + i, "B" + str(i % 10))
        self.assertEqual(self.store.count(), KEEP_MAX)
        self.assertEqual(self.store.top(1)[0]["score"], 100 + KEEP_MAX + 4)

    def test_add_rejects_invalid_payload(self):
        with self.assertRaises(ValueError):
            self.store.add({"initials": "ABC"})
        self.assertEqual(self.store.count(), 0)


if __name__ == "__main__":
    unittest.main()
