# CLUTCHLINE — Sky's The Limit Reflex Combine

**A 45-second reflex mini game for a Cloud9 booth.** Click the cyan targets before their ring closes, dodge the red decoys, charge the Sky Meter with bullseyes, and pop OVERDRIVE for ×2 points. Type your initials and your name goes straight onto the booth leaderboard — no internet needed.

> **Hackathon:** Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — **Category 3: Event Mini Game**
> **Live demo:** https://a88825801-blip.github.io/clutchline/
> **Booth display (second screen):** https://a88825801-blip.github.io/clutchline/display.html

![CLUTCHLINE title screen](docs/screenshots/01-attract.png)

| Gameplay | Overdrive | Result & leaderboard |
| --- | --- | --- |
| ![gameplay](docs/screenshots/02-gameplay.png) | ![overdrive](docs/screenshots/03-overdrive.png) | ![result](docs/screenshots/04-result.png) |

![booth display](docs/screenshots/05-booth-display.png)

---

## How to play

- **One run = 45 seconds.** Mouse only (works with touch/pointer too).
- **Click a cyan target** while it is alive. Its outer ring shrinks as the timer runs out; the dashed inner circle is the **BULLSEYE** zone.
- **Do not click red decoys.** A decoy click costs 250 points, breaks your combo and counts as a miss.
- **Combo:** every 5 consecutive hits raises your multiplier by +0.5× (max 4× without overdrive). A miss, a decoy click or a leaked target resets it.
- **Sky Meter:** every bullseye fills one of 10 segments. When full, click the **OVERDRIVE READY** pill (or press `Space`) for 8 seconds of ×2 points, faster spawns and gold targets.
- **Rank tier** is awarded at the end of the run: ROOKIE → ACADEMY (3,000) → STARTER (6,000) → PRO (10,000) → STAR PLAYER (16,000) → **C9 LEGEND** (25,000+).

| Action | Base points | Multiplier |
| --- | --- | --- |
| BULLSEYE (≤33% of ring radius) | 150 | × combo × overdrive |
| HIT (≤75%) | 100 | × combo × overdrive |
| GRAZE (≤100%) | 60 | × combo × overdrive |
| Empty click / leak | 0 | combo resets |
| Decoy click | −250 | combo resets |

Run stats (accuracy, bullseyes, best streak, average reaction time, leaks) are shown on the result screen and stored with the score.

### Booth-ready by design

- **Reset between players in one click**: the result screen auto-returns to the attract screen after 30 s idle (and saves a pending top-10 score first).
- **Zero-install, zero-network**: one static page; fonts, art and sound are all bundled/generated at runtime (Web Audio synth, Canvas 2D, no external assets, no copyrighted music).
- **Local live leaderboard**: scores live in `localStorage` on a single kiosk, and sync live to the `display.html` big-screen view through `BroadcastChannel` + `storage` events. No Wi-Fi required.
- **Optional booth LAN server**: `booth/booth_server.py` (Python stdlib + SQLite) serves the game and a JSON API so a second screen on the venue network can show the live board; the game auto-detects it (`/api/health`).
- **Kiosk ergonomics**: pause (`P`), fullscreen (`F`), sound toggle (`M`), on-screen initials keyboard (mouse-only entry), `ESC` to menu, auto-save of a pending score on "Play again".
- **Accessible**: `aria-live` status region, pointer + keyboard controls, crisp 16:9 scaling from a laptop to a 1080p booth monitor.

---

## Run it

### 1. Static (what GitHub Pages serves)

```bash
python3 -m http.server 8000
# open http://localhost:8000/            (game)
# open http://localhost:8000/display.html (second screen / same browser window works)
```

> Opening `index.html` from the file system also works; the booth API check simply falls back to localStorage mode. On GitHub Pages the tiny static file `api/health` answers `{"booth": false}` so the game quietly stays in local mode (shared across tabs of the same browser via `BroadcastChannel`).

### 2. Booth server (recommended for events, offline)

```bash
python3 booth/booth_server.py --port 8080 --host 0.0.0.0
# game:    http://localhost:8080/
# display: http://localhost:8080/display.html
# data:    booth_data/leaderboard.sqlite3 (auto-created, git-ignored)
```

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health` | GET | `{"booth": true, "scores": n}` — tells the game to use the booth back-end |
| `/api/scores?limit=50` | GET | ranked scores |
| `/api/scores` | POST | validate + store a run, returns `{rank, entry}` (400 on bad payload) |
| `/api/reset` | POST | clear the board (the in-game "CLEAR BOARD" button asks for a second click) |

The server blocks dotfiles, `booth_data/`, SQLite files and directory listings, caps request bodies at 4 KB, and keeps the board bounded to the best 200 runs (top 10 displayed).

### 3. Tests

```bash
# Python: leaderboard store + real HTTP server tests (20 tests, stdlib unittest)
python3 -m unittest discover -s tests -v

# JavaScript: scoring / ranking / qualifiers (14 tests, Node 18+)
node --test tests/js/core.test.js

# Optional end-to-end smoke test with a headless browser (needs `pip install playwright`)
python3 scripts/e2e_playwright.py --out ../shots
```

The E2E script drives the real game through the whole loop (attract → countdown → play → result → initials → save → booth display) and fails if the page logs a console error.

---

## JetBrains tools used

**JetBrains PyCharm Community Edition 2025.3** (free edition; build PY-253.28294.336) was the IDE for the Python side of the project: the booth server, SQLite leaderboard store, tests and E2E script.

- **Committed PyCharm project (`.idea/`)** — module + source roots (`.idea/clutchline.iml`), project dictionary (`.idea/dictionaries/clutchline.xml`), VCS mapping, and two shared run configurations:
  - `Unit Tests (unittest)` — runs the Python test suite from the project root.
  - `Booth Server (local)` — starts `booth/booth_server.py --port 8080`.
- **PyCharm headless code inspections** — `bin/inspect.sh "$PROJECT_DIR" -e <out> -d <dir>` was run for `booth/`, `tests/` and `scripts/`. Raw XML reports and logs are kept in [`docs/inspection/`](docs/inspection/README.md). Findings that were fixed: unused `functools.partial` import, an unused local variable, a duplicate `var` declaration in `game.js`, an unused method parameter, and a CSS font-family fallback. The review also drove the deliberate validation rules in `booth/leaderboard.py` (`sanitize_entry` clamps and rejects untrusted run payloads).
- **PyCharm project interpreter / test runner configs** — the Python code targets 3.12 and uses only the standard library (`http.server`, `sqlite3`, `unittest`, `argparse`).
- **JetBrains Mono** (SIL Open Font License 1.1) is bundled for the UI (`assets/fonts/`, licence in `OFL.txt`).

Notes for judges: the hackathon JetBrains trial codes were already out of supply when this project was built, so the free PyCharm Community edition was used. The headless build container has no display and could not register a Python interpreter with the IDE; the inspection report therefore includes three expected `PyInterpreterInspection` notices per Python folder and PyCharm's union-type hint check assuming a pre-3.10 interpreter. Those are environment artifacts — see [`docs/inspection/README.md`](docs/inspection/README.md). The JavaScript front-end was covered by Node unit tests and the Playwright E2E run rather than by PyCharm's JS analyzer.

---

## How it is built

```
index.html, display.html        game screen + booth display screen
assets/
  core.js                       pure rules: scoring, combo, tiers, ranking, qualification (browser + Node)
  game.js                       Canvas 2D game engine: states, spawning, HUD, result screen, input
  audio.js                      procedural Web Audio sound effects (no sample files)
  leaderboard.js                leaderboard client: localStorage/BroadcastChannel or booth API
  display.js                    second-screen leaderboard renderer
  styles.css                    shared styles, bitmap-free 16:9 layout
  fonts/                        JetBrains Mono woff2 + OFL licence
  img/favicon.svg
booth/
  leaderboard.py                SQLite store; validation + ordering identical to core.js
  booth_server.py               stdlib HTTP server: static files + /api endpoints
tests/
  test_leaderboard.py           store + validation tests
  test_booth_server.py          real-socket HTTP API + static + security tests
  js/core.test.js               Node test runner tests for the shared rules
scripts/
  e2e_playwright.py             optional full-loop browser test / demo recorder
docs/                           screenshots + PyCharm inspection report
.idea/                          committed PyCharm project (run configs, dictionary)
```

**One rule set, two languages.** `assets/core.js` is a dependency-free UMD module: the browser calls it for live scoring, Node tests it directly, and `booth/leaderboard.py` mirrors the same ordering (`score`, then `bullseyes`, `accuracy`, `ts`) so a run saved on the kiosk and a run validated by the server always rank the same.

**Fair play on the booth network.** The client is untrusted: the server re-validates every field, clamps ranges, ignores unknown keys and caps body size. Nothing in the repo depends on GRID data (GRID was optional for Category 3); no licensed data is included.

See [`METHODOLOGY.md`](METHODOLOGY.md) for the design rationale and [`AI_SHOWCASE.md`](AI_SHOWCASE.md) for the AI-assisted workflow story (bonus prize entry).

---

## Licence

Code: [MIT](LICENSE) © 2026 Lee Gyu-yeong.
Bundled font: JetBrains Mono, SIL Open Font License 1.1 ([`assets/fonts/OFL.txt`](assets/fonts/OFL.txt)).
"Cloud9" and "JetBrains" are named only to identify the hackathon; this project uses original names, artwork and assets and includes no Riot Games or Cloud9 copyrighted material.
