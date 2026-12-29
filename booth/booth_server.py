#!/usr/bin/env python3
"""CLUTCHLINE booth server.

Serves the static game (index.html / display.html) and a tiny JSON leaderboard
API backed by SQLite. Run it on the booth laptop; works with no internet:

    python3 booth/booth_server.py --port 8080 --host 0.0.0.0

Then open:
    http://localhost:8080/            -> the game (kiosk screen)
    http://localhost:8080/display.html -> the big leaderboard screen (second monitor)

On GitHub Pages (no Python) the game still works: it falls back to localStorage
and BroadcastChannel between tabs.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.parse
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

# Allow running both as `python3 booth/booth_server.py` and `python3 -m booth.booth_server`.
if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from leaderboard import LeaderboardStore  # type: ignore
else:
    from .leaderboard import LeaderboardStore

MAX_BODY = 4096
BLOCKED_PARTS = {".git", "booth_data", "booth_data.sqlite3", "__pycache__", ".idea"}


class BoothHandler(SimpleHTTPRequestHandler):
    """Static files + /api endpoints. One shared store per server instance."""

    store: LeaderboardStore
    site_root: Path

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(self.site_root), **kwargs)

    # ------------------------------------------------------------ helpers
    def end_headers(self):
        if urllib.parse.urlsplit(self.path).path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):  # keep the booth console clean
        return

    def _send_json(self, status: int, body: dict):
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _read_json(self) -> dict:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError as exc:
            raise ValueError("bad Content-Length") from exc
        if length <= 0 or length > MAX_BODY:
            raise ValueError("request body missing or too large")
        raw = self.rfile.read(length)
        try:
            body = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError("invalid JSON") from exc
        if not isinstance(body, dict):
            raise ValueError("JSON object expected")
        return body

    def translate_path(self, path: str) -> str:
        # Reject traversal and block private booth files by name.
        parsed = urllib.parse.urlsplit(path)
        parts = [p for p in parsed.path.split("/") if p]
        if any(p in BLOCKED_PARTS or p.startswith(".") for p in parts):
            return str(self.site_root / "__forbidden__")
        if any(p.lower().endswith((".sqlite3", ".db", ".sqlite")) for p in parts):
            return str(self.site_root / "__forbidden__")
        clean_path = "/index.html" if parsed.path in ("", "/") else path
        return super().translate_path(clean_path)

    def list_directory(self, path):  # no directory listings
        self.log_message("directory listing denied: %s", path)
        self.send_error(HTTPStatus.NOT_FOUND, "File not found")
        return None

    # ------------------------------------------------------------ routes
    def do_GET(self):  # noqa: N802 (BaseHTTPRequestHandler API)
        route = urllib.parse.urlsplit(self.path).path
        if route == "/api/health":
            self._send_json(
                HTTPStatus.OK,
                {"booth": True, "name": "clutchline-booth", "scores": self.store.count()},
            )
            return
        if route == "/api/scores":
            limit = 50
            query = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            if "limit" in query:
                try:
                    limit = int(query["limit"][0])
                except ValueError:
                    limit = 50
            self._send_json(HTTPStatus.OK, {"scores": self.store.top(limit)})
            return
        if route.startswith("/api/"):
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "unknown endpoint"})
            return
        super().do_GET()

    def do_POST(self):  # noqa: N802 (BaseHTTPRequestHandler API)
        route = urllib.parse.urlsplit(self.path).path
        if route == "/api/scores":
            try:
                body = self._read_json()
                result = self.store.add(body)
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return
            self._send_json(HTTPStatus.CREATED, result)
            return
        if route == "/api/reset":
            try:
                self._read_json()
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return
            cleared = self.store.clear()
            self._send_json(HTTPStatus.OK, {"ok": True, "cleared": cleared})
            return
        self._send_json(HTTPStatus.NOT_FOUND, {"error": "unknown endpoint"})


def create_server(
    root: str | Path,
    store: LeaderboardStore,
    host: str = "127.0.0.1",
    port: int = 8080,
) -> ThreadingHTTPServer:
    """Build (but do not start) a booth HTTP server. Useful for tests."""
    handler = type(
        "BoundBoothHandler",
        (BoothHandler,),
        {"store": store, "site_root": Path(root).resolve()},
    )
    server = ThreadingHTTPServer((host, port), handler)
    server.daemon_threads = True
    return server


def main(argv: list[str] | None = None) -> int:
    default_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="CLUTCHLINE booth server")
    parser.add_argument("--host", default="127.0.0.1", help="bind address (0.0.0.0 for LAN display)")
    parser.add_argument("--port", type=int, default=8080, help="port (default 8080)")
    parser.add_argument("--root", default=str(default_root), help="folder with index.html")
    parser.add_argument(
        "--db",
        default=str(default_root / "booth_data" / "leaderboard.sqlite3"),
        help="SQLite file for the leaderboard",
    )
    args = parser.parse_args(argv)

    store = LeaderboardStore(args.db)
    server = create_server(args.root, store, host=args.host, port=args.port)
    shown_host = "localhost" if args.host in ("127.0.0.1", "0.0.0.0") else args.host
    print(f"CLUTCHLINE booth server: http://{shown_host}:{args.port}/")
    print(f"  leaderboard display : http://{shown_host}:{args.port}/display.html")
    print(f"  database            : {args.db}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping booth server.")
    finally:
        server.server_close()
        store.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
