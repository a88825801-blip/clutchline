# PyCharm inspection report (headless)

**IDE:** JetBrains PyCharm Community Edition 2025.3, build `PY-253.28294.336` (Linux, headless).
**Command:** `bin/inspect.sh "$PROJECT_DIR" -e <output-dir> -d "$PROJECT_DIR/<dir>" -v2`
(project profile `Project Default`, using the committed `.idea/` project).

The container that built this project has no display and could not register a Python interpreter with the IDE.
The inspection therefore reports the expected interpreter notices and assumes an older language level for union
type hints. Everything else in the Python folders is clean.

## `booth/` — 8 notices, all environment-related

| Inspection | Count | Detail | Assessment |
| --- | --- | --- | --- |
| `PyInterpreterInspection` | 3 | "No Python interpreter configured for the project" (one per Python file) | Environment: the IDE has no interpreter in this headless container. Tests run with Python 3.12.16. |
| `PyTypeHintsInspection` | 3 | `str \| Path`, `list[str] \| None` flagged as invalid type hints | Valid on the project's Python 3.12 target; PyCharm falls back to an older language level without an interpreter. |
| `HttpUrlsUsage` | 2 | `http://` in the local server's startup banner (`booth_server.py:177-178`) | Intentional: the booth server is a local-only HTTP server; HTTPS is not applicable offline. |

No unused imports, unused variables, unreachable code, naming or shadowing issues in `booth/`.

## `tests/` — test-framework conventions

| Inspection | Count | Detail |
| --- | --- | --- |
| `PyInterpreterInspection` | 2 | environment (as above) |
| `PyPep8NamingInspection` | 5 | unittest-mandated names `setUpClass`, `tearDownClass`, `setUp`, `tearDown` (camelCase by framework API) |
| `PyAttributeOutsideInitInspection` | 4 | attributes assigned in `setUp` / `setUpClass` (standard unittest pattern) |
| `JSUnresolvedReference` | 102 | `core.test.js` Node globals (`require`, `__dirname`) unknown to the unconfigured JS analyzer |

## `scripts/` — 4 notices

| Inspection | Count | Detail |
| --- | --- | --- |
| `PyInterpreterInspection` | 1 | environment (as above) |
| `GrazieStyle` | 3 | English style suggestions on prose comments |

## Findings fixed during the build (from earlier inspection passes)

- `booth/booth_server.py`: removed an unused `functools.partial` import; stopped assigning `self.path` outside `__init__`
  (the `/` → `/index.html` mapping now happens in `translate_path`); added `# noqa: N802` to the stdlib override names
  `do_GET`/`do_POST`; used the `list_directory(path)` parameter in a log line.
- `assets/game.js`: renamed a duplicate `var px` declaration in `drawHud`, removed an unused `acc` local, removed a
  trailing `return`.
- `assets/leaderboard.js`: removed an unused `self` alias.
- `assets/audio.js`: removed an unused `isEnabled` method.
- `assets/styles.css`: replaced `font-family: var(--font)` with an explicit stack ending in a generic family.
- `.idea/dictionaries/clutchline.xml`: project dictionary for game-specific words (clutchline, bullseye, decoy, …).

## Raw files

- `py-booth/` + `py-booth.log`
- `py-tests/` + `py-tests.log`
- `py-scripts/` + `py-scripts.log`

XML files are the verbatim output of PyCharm's `inspect.sh` (`<problems>` documents); a folder only lists inspection classes that produced at least one problem.
