#!/usr/bin/env python3
"""Optional end-to-end smoke test for CLUTCHLINE (Playwright + headless Chromium).

Developed to verify the real game loop: attract -> countdown -> play -> result ->
initials -> leaderboard save -> booth display. Not part of the unit test suite
(requires ``pip install playwright`` and a Chromium build).

    python3 scripts/e2e_playwright.py --out ../shots
"""

from __future__ import annotations

import argparse
import json
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from booth.booth_server import create_server  # noqa: E402
from booth.leaderboard import LeaderboardStore  # noqa: E402

DEFAULT_CHROME = "/workspace/.cache/chrome-libs/chrome-headless-wrapper"


def start_server(db_path: Path):
    store = LeaderboardStore(db_path)
    server = create_server(ROOT, store, host="127.0.0.1", port=0)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, store, f"http://127.0.0.1:{server.server_address[1]}"


def snapshot(page):
    return page.evaluate("window.__clutch ? window.__clutch.snapshot() : null")


def auto_play(page, out_dir: Path, tag: str, shoot_at=(8.0, 21.0), max_seconds=50.0):
    """Play like a decent human: click the newest targets near their centre."""
    start = time.time()
    shots = 0
    clicked = set()
    overdrive_shot = False
    while time.time() - start < max_seconds:
        snap = snapshot(page)
        if not snap:
            time.sleep(0.05)
            continue
        if snap["state"] != "playing":
            break
        elapsed = snap["runElapsed"]
        # click targets (oldest first: closest to expiring, but centre is easiest bullseye)
        targets = sorted(snap["targets"], key=lambda t: -t["age"])
        for tg in targets:
            if tg["kind"] != "target":
                continue
            key = (round(tg["x"]), round(tg["y"]), round(tg["age"], 1))
            if key in clicked:
                continue
            clicked.add(key)
            page.mouse.click(tg["x"], tg["y"])
            break
        if snap["charge"] >= 10 and snap["overdriveLeft"] <= 0:
            page.mouse.click(640, 678)
        if shots < len(shoot_at) and elapsed >= shoot_at[shots]:
            page.screenshot(path=str(out_dir / f"{tag}-play-{shots + 1}.png"))
            shots += 1
        if snap["overdriveLeft"] > 0 and not overdrive_shot and elapsed > 20:
            page.screenshot(path=str(out_dir / f"{tag}-overdrive.png"))
            overdrive_shot = True
        time.sleep(0.03)
    time.sleep(0.3)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=str(ROOT.parent / "shots"))
    parser.add_argument("--chrome", default=DEFAULT_CHROME)
    parser.add_argument("--db", default=str(Path(ROOT.parent) / "e2e-booth.sqlite3"))
    args = parser.parse_args()

    from playwright.sync_api import sync_playwright

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    server, store, base = start_server(Path(args.db))
    report = {"base": base, "console_errors": [], "steps": []}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=args.chrome, headless=True, args=["--no-sandbox"])
            ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
            page = ctx.new_page()
            page.on("console", lambda m: report["console_errors"].append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: report["console_errors"].append(str(e)))
            page.goto(base + "/", wait_until="networkidle")
            page.wait_for_function("window.__clutch !== undefined")
            time.sleep(0.7)
            page.screenshot(path=str(out / "01-attract.png"))
            snap = snapshot(page)
            report["steps"].append({"step": "attract", "state": snap["state"], "mode": snap["mode"]})

            # start the run by clicking the START button area
            page.mouse.click(640, 374)
            time.sleep(0.8)
            page.screenshot(path=str(out / "02-countdown.png"))
            snap = snapshot(page)
            report["steps"].append({"step": "countdown", "state": snap["state"]})
            page.wait_for_function("window.__clutch.snapshot().state === 'playing'", timeout=8000)

            auto_play(page, out, "03", shoot_at=(7.0, 18.0))
            page.wait_for_function("window.__clutch.snapshot().state === 'result'", timeout=8000)
            time.sleep(0.4)
            page.screenshot(path=str(out / "04-result-before-save.png"))
            snap = snapshot(page)
            report["steps"].append(
                {
                    "step": "result",
                    "score": snap["score"],
                    "hits": snap["hits"],
                    "clicks": snap["clicks"],
                    "bullseyes": snap["bullseyes"],
                    "qualify": snap["qualify"],
                    "saved": snap["saved"],
                }
            )

            if snap["qualify"] and not snap["saved"]:
                page.keyboard.type("tst")
                page.keyboard.press("Enter")
                time.sleep(0.8)
                snap = snapshot(page)
                report["steps"].append({"step": "saved", "saved": snap["saved"], "rank": snap["savedRank"], "board": snap["board"]})
            page.screenshot(path=str(out / "05-result-saved.png"))

            # pause/resume check on a brief second run
            page.keyboard.press("Space")
            page.wait_for_function("window.__clutch.snapshot().state === 'playing'", timeout=8000)
            time.sleep(0.5)
            page.keyboard.press("p")
            time.sleep(0.25)
            paused = snapshot(page)
            report["steps"].append({"step": "paused", "state": paused["state"]})
            page.screenshot(path=str(out / "06-paused.png"))
            page.keyboard.press("p")
            time.sleep(0.25)
            resumed = snapshot(page)
            report["steps"].append({"step": "resumed", "state": resumed["state"]})
            page.keyboard.press("Escape")
            time.sleep(0.2)

            # booth display page (second screen) at 1920x1080
            display = ctx.new_page()
            display.set_viewport_size({"width": 1920, "height": 1080})
            display.on("console", lambda m: report["console_errors"].append("display: " + m.text) if m.type == "error" else None)
            display.on("pageerror", lambda e: report["console_errors"].append("display: " + str(e)))
            display.goto(base + "/display.html", wait_until="networkidle")
            time.sleep(1.0)
            display.screenshot(path=str(out / "07-display-1920.png"))
            rows = display.locator("#board .board-row").count()
            mode_badge = display.locator("#mode-badge").inner_text()
            report["steps"].append({"step": "display", "rows": rows, "mode": mode_badge})
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
        store.close()

    (out / "e2e-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if not report["console_errors"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
