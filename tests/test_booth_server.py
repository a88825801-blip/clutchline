"""HTTP tests for the CLUTCHLINE booth server (real socket, ephemeral port)."""

from __future__ import annotations

import json
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from booth.booth_server import create_server  # noqa: E402
from booth.leaderboard import LeaderboardStore  # noqa: E402


class BoothServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.store = LeaderboardStore(Path(cls.tmp.name) / "test.sqlite3")
        cls.server = create_server(ROOT, cls.store, host="127.0.0.1", port=0)
        cls.port = cls.server.server_address[1]
        cls.base = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.store.close()
        cls.tmp.cleanup()

    def setUp(self):
        self.store.clear()

    def request(self, method, path, payload=None, raw_body=None):
        data = None
        headers = {}
        if raw_body is not None:
            data = raw_body
            headers["Content-Type"] = "application/json"
        elif payload is not None:
            data = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=5) as res:
                body = res.read().decode("utf-8")
                return res.status, dict(res.headers), body
        except urllib.error.HTTPError as err:
            body = err.read().decode("utf-8", "replace")
            return err.code, dict(err.headers), body

    def test_health(self):
        status, headers, body = self.request("GET", "/api/health")
        self.assertEqual(status, 200)
        data = json.loads(body)
        self.assertTrue(data["booth"])
        self.assertEqual(data["name"], "clutchline-booth")
        self.assertEqual(data["scores"], 0)
        self.assertEqual(headers.get("Cache-Control"), "no-store")

    def test_static_game_and_display(self):
        status, headers, body = self.request("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn("CLUTCHLINE", body)
        self.assertIn('id="game"', body)
        status, _, body = self.request("GET", "/display.html")
        self.assertEqual(status, 200)
        self.assertIn("BOOTH LEADERBOARD", body)
        status, _, body = self.request("GET", "/assets/core.js")
        self.assertEqual(status, 200)
        self.assertIn("ClutchCore", body)

    def test_blocks_private_paths_and_directory_listing(self):
        for path in ("/booth_data/leaderboard.sqlite3", "/.git/config", "/assets/", "/booth/__pycache__/"):
            status, _, _ = self.request("GET", path)
            self.assertEqual(status, 404, path)

    def test_post_score_and_list(self):
        status, _, body = self.request(
            "POST",
            "/api/scores",
            {
                "initials": "c9",
                "score": 4321,
                "accuracy": 87,
                "bullseyes": 9,
                "hits": 41,
                "bestStreak": 18,
                "leaks": 2,
                "avgReactionMs": 380,
                "ts": 1767000000000,
            },
        )
        self.assertEqual(status, 201)
        data = json.loads(body)
        self.assertEqual(data["rank"], 1)
        self.assertEqual(data["entry"]["initials"], "C9")
        self.assertEqual(data["entry"]["score"], 4321)

        status, _, body = self.request("GET", "/api/scores?limit=5")
        self.assertEqual(status, 200)
        scores = json.loads(body)["scores"]
        self.assertEqual(len(scores), 1)
        self.assertEqual(scores[0]["rank"], 1)
        self.assertEqual(scores[0]["initials"], "C9")

        # A higher score becomes rank 1; the old one slides down.
        status, _, body = self.request("POST", "/api/scores", {"initials": "ACE", "score": 9000, "ts": 1})
        self.assertEqual(status, 201)
        self.assertEqual(json.loads(body)["rank"], 1)
        status, _, body = self.request("GET", "/api/scores")
        rows = json.loads(body)["scores"]
        self.assertEqual([r["initials"] for r in rows], ["ACE", "C9"])

    def test_rejects_bad_score_payloads(self):
        for payload in ({"initials": "ABC"}, {"score": "abc"}, {"score": -50}, {"score": 99999999}):
            status, _, body = self.request("POST", "/api/scores", payload)
            self.assertEqual(status, 400, payload)
            self.assertIn("error", json.loads(body))
        status, _, _ = self.request("POST", "/api/scores", raw_body=b"{not json")
        self.assertEqual(status, 400)
        status, _, _ = self.request("POST", "/api/scores", raw_body=b"x" * 5000)
        self.assertEqual(status, 400)
        self.assertEqual(self.store.count(), 0)

    def test_reset(self):
        self.request("POST", "/api/scores", {"score": 100, "initials": "AAA"})
        status, _, body = self.request("POST", "/api/reset", {})
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), {"ok": True, "cleared": 1})
        _, _, body = self.request("GET", "/api/scores")
        self.assertEqual(json.loads(body)["scores"], [])

    def test_unknown_api_route(self):
        status, _, body = self.request("GET", "/api/nope")
        self.assertEqual(status, 404)
        self.assertIn("error", json.loads(body))


if __name__ == "__main__":
    unittest.main()
