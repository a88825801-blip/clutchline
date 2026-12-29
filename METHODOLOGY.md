# Methodology — how CLUTCHLINE solves a booth's problem

## The problem

A Cloud9 booth has a line of fans, a laptop and a screen. A mini game has to do four things at once:

1. **Understandable in three seconds** — no tutorial, no controller knowledge, no reading. A player in line should know what to do from the first target on screen.
2. **Finish in under a minute** — the line has to keep moving, so a run is 45 seconds including the score screen.
3. **Reward a gamer skill** — not a dice roll. The mechanics should measure something competitive players practise: flick precision, target switching, reaction time, and decision-making under pressure.
4. **Survive an event day offline** — repeated sessions, clean resets between players, no network dependency, and a scoreboard that keeps fans standing around to watch.

## The approach

**A reflex combine, not a quiz.** CLUTCHLINE takes the structure of an esports "combine test" and turns it into a 45-second arcade loop:

- **Flick precision** — each target's shrinking outer ring is its timer; the dashed inner zone is the bullseye. Clicking early feels easy, but the bullseye zone shrinks with the ring, so speed and precision are scored, not just "did you click".
- **Target switching & pacing** — up to four targets coexist, spawn interval and ring life tighten every 9 seconds across five levels.
- **Decision-making under pressure** — red decoys share the same space and timing as targets. They punish shotgun clicking with a −250 penalty and a broken combo.
- **Risk/reward resource** — every bullseye fills one of 10 Sky Meter segments. Overdrive (8 s, ×2 points, faster spawns, gold targets, no decoys) is manual: knowing when to pop it is the skill ceiling. It rewards streaks (the combo multiplier caps at 4× and doubles during overdrive), so a confident run can swing the score by 8×.
- **Evidence, not vibes** — the result screen shows accuracy, bullseyes, best streak, average reaction time and leaks, and every entry stores them next to the score. Ties are broken by bullseyes, then accuracy, then earliest submission (identical in `assets/core.js` and `booth/leaderboard.py`).

**Why a booth will actually run it:**

- **Attract → play → result → attract** is the whole state machine. The attract screen teaches the three rules in one line each. The result screen auto-resets after 30 seconds so an abandoned kiosk never stays stuck mid-score.
- **Initials entry is on-screen** (clickable A–Z, 0–9, DEL) so a mouse-only kiosk works; a keyboard works too (`Enter` to save, `Space` to play again). Existing initials are pre-filled for repeat players; typing replaces them.
- **The leaderboard is local-first.** `localStorage` + `BroadcastChannel` mean the game and the second-screen `display.html` stay in sync on one laptop with no internet. When the optional Python booth server is running, the exact same client uses `/api/scores`, so a second device on the venue LAN can show the live board and scores survive a browser refresh. The server is also the trust boundary: validation, clamping, body-size caps and a bounded board.
- **No external assets.** Every sound is synthesised with the Web Audio API, every visual is drawn with Canvas 2D (plus one pre-rendered background), and the only bundled file is the JetBrains Mono font (OFL). Nothing to load, nothing to license, nothing to break on venue Wi-Fi.
- **Resilient**: `visibilitychange` pauses a running round, `P` pauses, `F` fullscreen, `M` mute. Audio unlock happens on the first pointer/key event as browsers require.

## Validation

- **Unit tests** (Python, 20): leaderboard normalization, clamping and rejection; ranking & tie-breaks; rank of new entries; id replacement; bounding; clear; real-socket HTTP tests for `/api/*`, static files, blocked paths, directory listings, bad payloads.
- **Unit tests** (Node, 14): the shared scoring rules — multipliers, bullseye/hit/graze/miss thresholds, tier boundaries, ranking, top-10 qualification, 50-entry trim.
- **End-to-end** (`scripts/e2e_playwright.py`): a headless browser plays a full 45-second run by reading the live target list and clicking targets with real pointer events, saves initials, pauses/resumes, and checks that `display.html` shows the saved row with `LIVE · LAN` mode. The run fails on any console error.
- **PyCharm inspection report** in `docs/inspection/`.

## Limits & next steps

- Scores submitted from a booth kiosk are self-reported by the client; the server validates ranges but cannot verify a score came from honest play. At an attended booth this is fine; for a competitive season a signed run log would be the next step.
- GRID esports data was optional for Category 3 and is not used. A future version could seed daily "pro cadence" spawn patterns from GRID round timings, as aggregate parameters only.
- The display screen is a web page; a native fullscreen kiosk build would be added if the booth wants auto-launch on boot.
