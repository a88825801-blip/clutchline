# AI-Assisted Workflow Story — building CLUTCHLINE in one session with PyCharm and an AI coding agent

*Bonus prize entry: Best AI-Powered Workflow Story*

## TL;DR

CLUTCHLINE (game + offline booth server + tests + this documentation) was designed, implemented, tested and inspected in a single working session by the entrant working **with an AI coding assistant (Claude, via Pickle AI)** and **JetBrains PyCharm Community Edition 2025.3** as the IDE/inspection engine for all Python code. The AI did not just "write code": it was used as a **reviewer and test author** that proposed the scoring model, generated adversarial test cases, and — together with PyCharm's own static analysis — caught and fixed concrete defects before the build was submitted.

## The workflow

| Stage | What the AI did | What JetBrains did |
| --- | --- | --- |
| 1. Concept | Produced 6 booth-game concepts; the entrant chose the "reflex combine" direction and the booth-leaderboard requirement | — |
| 2. Rules design | Drafted the scoring table (ring-shrink = timer, bullseye zone, combo steps, Sky Meter / overdrive, decoy penalty) and the tier thresholds | — |
| 3. Implementation | Wrote the first version of `assets/core.js`, `game.js`, `audio.js`, `leaderboard.js`, `display.js`, `booth/*.py`, tests and docs in ~1,900 lines | PyCharm project (`.idea/`) with source roots, project dictionary and two shared run configurations |
| 4. Test generation | Wrote 14 Node tests + 20 Python tests, including boundary cases (combo 4→5, ring ratio 0.33, tie-breakers, malformed JSON, oversized bodies, path traversal) | `Unit Tests (unittest)` run configuration; PyCharm inspection report |
| 5. Bug hunt | A headless-browser E2E script (Playwright) played a full 45-second run through real pointer events; this found a 3-character initials bug (`C9` + typed `tst` became `C9T`) and a result-screen overlap, both fixed with a "dirty" initials flag and a new layout | — |
| 6. Inspection | Fixed issues surfaced by PyCharm: unused `functools.partial` import, unused local `acc`, duplicate `var px` declaration, unused `path` parameter, CSS font fallback | `bin/inspect.sh` (PyCharm 2025.3) run over `booth/`, `tests/`, `scripts/`; raw XML kept in `docs/inspection/` |
| 7. Documentation | Drafted README, METHODOLOGY and this story; the entrant reviewed them | PyCharm's project view for the final pass |

## Why this is an *AI-powered workflow* story and not "AI wrote it"

- **The AI worked as the pair, with JetBrains tools as the ground truth for Python.** The editor/project config, run configurations and the inspection engine were real JetBrains tooling; the inspection output was read back and drove changes (not decorative). The inspection report in `docs/inspection/` is the unedited PyCharm output.
- **Verification was automated, not promised.** The AI wrote the tests *and then ran them through the loop*: 20 Python tests, 14 Node tests, a real HTTP-server test suite, and a full-game headless browser run. Two real UX defects were caught by that loop and fixed.
- **Scope discipline from the rules.** The hackathon rules said JetBrains trial codes were out of supply as of Dec 29, 2026, so the workflow used the **free PyCharm Community Edition** (eligible: PyCharm is on the accepted tools list) and the **bundled OFL JetBrains Mono font**. No paid tool, no licence key, no external service was needed.
- **Booth constraints stayed first.** The AI was explicitly constrained to produce an offline, asset-free, 45-second, mouse-only game — which is why the sounds are synthesised, the art is Canvas-drawn and the leaderboard works with no network.

## What the AI struggled with

- Choosing between a GRID-data-driven scout game and a pure reflex game: with the ESPORTS data licensed only for the hackathon and Category 3 not requiring it, the AI recommended the reflex game so the demo could be hosted publicly without licensing risk.
- The first version of the initials entry appended to a prefilled `C9`, producing `C9T`; the E2E test (written by the AI, reading its own UI state) exposed it and the fix was a "first keypress replaces" flag.
- The headless build container could not show PyCharm's GUI, so the AI drove the IDE through `inspect.sh` and kept the Python-SDK limitation documented instead of hiding it.

## Reproduce the workflow

```bash
python3 -m unittest discover -s tests -v        # 20 tests
node --test tests/js/core.test.js               # 14 tests
python3 scripts/e2e_playwright.py --out ../shots # full browser run
# PyCharm headless inspection (PyCharm Community 2025.3)
#   bin/inspect.sh "$PROJECT_DIR" -e <out> -d "$PROJECT_DIR/booth"
```

## Eligible tools used

- **JetBrains PyCharm Community Edition 2025.3** (IDE + project + inspections + run configurations)
- **JetBrains Mono** (OFL, bundled)
- AI coding assistant: Claude (Anthropic), through Pickle AI's workspace tools
