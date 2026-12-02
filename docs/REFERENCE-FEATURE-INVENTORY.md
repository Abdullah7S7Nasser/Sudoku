# Sudoku reference feature inventory

This inventory maps sudoku.coach's public workflows to our implementation plan. It includes observations from the rendered public site and its documentation, reviewed on December 2, 2026. Controls present in the rendered page establish that a feature exists. Their exact behavior may still need an interactive check. The acceptance column specifies our intended behavior for a corresponding feature. Codes refer to the release milestones in the [product and implementation plan](PRODUCT-AND-IMPLEMENTATION-PLAN.md).

## Navigation, catalog, and accounts

| ID | Reference workflow | Release | Acceptance |
|---|---|---|---|
| NAV-01 | Home and navigation between Campaign, Play, Solver, Construct, Learn, Practice, Print, Collections, and Edit | R1–R4 | Shipped modes are reachable from global navigation. Deep links open their intended tools. Back navigation preserves the last usable view. |
| NAV-02 | Settings, language picker, controls/help, error reporting, and informational links | R1–R4 | Settings and keyboard help are reachable from Play. A report can include diagnostics by choice. Locale links preserve the current public resource where translated. |
| NAV-03 | Global search with Quick, Users, and Puzzles views | R3–R4 | Quick search finds public navigation and content. Puzzle search returns public records and opens their stable links. User search shows only discoverable public profiles. Actual reference search filters and visibility require verification. |
| NAV-04 | Featured or recently shared puzzles on Home | R3–R4 | The home catalog can surface curated and discoverable published puzzles. Each card identifies the puzzle and available attribution and links into Play. |
| NAV-05 | Community and support links | R4 | Support and community navigation point to project-owned destinations when available. |
| CAT-01 | Classic catalog with eleven difficulty choices | R1–R4 | Select a supported band and open a validated puzzle. The final classic catalog exposes eleven distinct calibrated bands. |
| CAT-02 | Killer, Jigsaw, X-Sudoku, Consecudoku, Windoku, Entropy, and Futoshiki | R4 | Each named category opens playable examples with the correct rules, clues, and completion validation. |
| CAT-03 | Today's puzzle and past dailies | R3 | A daily release resolves consistently across devices, its date can be shared, and past dates keep opening stable entries. |
| CAT-04 | Themed, seasonal, special, and daily archive collections | R3 | Browse collections, start a member puzzle, and see solved and total counts after returning. |
| ACC-01 | Register and log in | R3 | Create an account, authenticate, sign out, return, and recover access without losing synced progress. |
| ACC-02 | Points, achievements, campaign status, solved games, and cross-device progression | R3 | Record qualifying events idempotently and restore the resulting progress on another device. Confirm the exact reference account tabs, scoring, and visibility during the account audit. |
| ACC-03 | Guest saves, installed app, offline use, update notification | R1–R3 | Resume a local classic save after reload. After caching, reopen supported modes offline. App updates preserve saved progress and disclose when there is an update ready. |

[Home](https://sudoku.coach/en/home) · [Search](https://sudoku.coach/en/search) · [Play](https://sudoku.coach/en/play) · [Collections](https://sudoku.coach/en/collections) · [Release notes](https://sudoku.coach/fr/about/whats-new)

## Play and board tools

| ID | Reference workflow | Release | Acceptance |
|---|---|---|---|
| PLAY-01 | Classic and variant play with puzzle rules, metadata, and difficulty | R1/R4 | Start or resume with the correct givens, variant rules and attribution. Completion checks the declared rules. |
| PLAY-02 | Manual entry, paste or load text and links, image import | R1/R4 | Validate text, URL, or manually entered givens. Image import previews recognition and allows corrections. Opaque formats are tracked under IO-02. |
| PLAY-03 | Keyboard, touch and mouse entry, selection, and an on-screen keypad | R1 | Demonstrate each pathway in the same puzzle. Select a cell, enter or erase a value, and move focus independently of annotations. |
| PLAY-04 | Selection helpers, digit-first mode, quick mode switching, multi-cell note entry | R1–R2 | Change input mode with a visible control or documented shortcut. Digit-first entry is optional. Select a group by matching digit or color and apply a single atomic edit. |
| PLAY-05 | Box and cell candidates, fixed-position standard notation, candidate-fill and elimination helpers | R1–R2 | Both candidate types persist independently. Layout choice preserves existing marks. Fill, auto-eliminate, and auto-candidate behavior can be independently exercised. |
| PLAY-06 | Optional automatic naked singles | R2 | Enabled mode records placements consistently, and undo recovers the board state before the triggering edit. |
| PLAY-07 | Undo and redo, clearing, timer, pause/continue, autosave and resume | R1 | Reload a partially solved game and continue with saved state. Pausing stops the timer. Undo and redo can restore notes and values. Clear and restart give intentional recovery paths. |
| PLAY-08 | Error modes | R1 | Collision, immediate incorrect-value feedback when uniqueness is known, and completion-only feedback behave independently. |
| PLAY-09 | Cell, region and digit highlights, multiple colors, given colors, and hidden aesthetics | R1–R2 | Toggle visibility without losing stored annotation. Alternate visual cues distinguish a selection, clue, conflict, and hint. |
| PLAY-10 | Quick draw, color dots, candidate colors, arrows and links, and drawing layers | R2 | Annotate candidates and cells, toggle individual layers or annotation categories, undo drawing, and restore saved drawings. |
| PLAY-11 | Bookmarks, focus, grid sizing, and legibility options | R2 | Save and restore a board checkpoint. Focus controls remain keyboard-usable, and changing display size keeps the active cell and board data. Exact reference bookmark mechanics remain open. |
| PLAY-12 | Hint, candidate diagnosis, and multiple available techniques | R1–R2 | Show progressive help from technique to evidence to deduction. Highlight a supported note issue and offer other valid moves when the current position can be searched. |
| PLAY-13 | Copy/paste between modes, open current puzzle in Solver | R1/R4 | Transfer the original definition or an explicit position snapshot. Play progress survives mode changes. Variant transfers preserve every supported constraint. |
| PLAY-14 | Puzzle sharing and board download | R1/R4 | A share link opens the same public puzzle definition. Image export includes visible clues and respects export settings. |

[Text import](https://sudoku.coach/en/play/from-text) · [Example Play workspace](https://sudoku.coach/en/play/250000804600005090000301000001009050000500000403001030900007008000025) · [Candidate notation](https://sudoku.coach/en/learn/full-candidate-notation) · [Release notes](https://sudoku.coach/fr/about/whats-new)

## Solver and coaching

| ID | Reference workflow | Release | Acceptance |
|---|---|---|---|
| SOL-01 | Analyze a manually entered, imported, or currently played puzzle | R1 | The Solver accepts each entry path and shows the puzzle data from that path. |
| SOL-02 | Number of solutions, given count, technique summary, tediousness, estimated ratings and difficulty | R1–R2 | Report exact and human-logic results separately. Every metric names the applicable profile and handles unavailable or limited analyses. The product implements tediousness as an explicitly labeled estimate once calibrated. |
| SOL-03 | Replay, timeline slider, technique list, and explanation | R1–R2 | Move backward and forward and scrub to any generated step. The before/after cells and candidates match the step. Open the relevant lesson when available. |
| SOL-04 | Summary, list, and all applicable techniques; customized techniques | R2 | Browse moves for a selected position, filter techniques, and distinguish custom solver settings from the standard rating profile. |
| SOL-05 | Optional cell-candidate analysis; fog caution | R2/R4 | Analyze explicitly supplied cell notes when requested. Show whether the current variant and visibility rules support explainable moves. |
| LEARN-01 | Technique index, rules, uniqueness, notation, solving and rating basics | R2 | Each topic has original content, diagrams, examples, and a stable URL. Browse by name or technique family. |
| LEARN-02 | Interactive lesson mode and example handoffs | R2 | Step through authored board states and open supported positions in Play, Solver, and Practice as appropriate. |
| PRA-01 | Choose a technique and practice difficulty; hints, answer and next problem | R2 | Select any released practice technique and difficulty, attempt its verified position, reveal with intent, and move to another exercise. |
| CAM-01 | Chapter map, level counts, guided lessons, and increasing difficulty | R2 | Navigate from chapter to lesson and puzzle. Completion updates local progress and permits review. |
| CAM-02 | Bonus difficulty chapters, advanced branches, and a variant chapter | R2/R4 | Bonus puzzles and advanced branches are reachable under the declared progression rules. Variant lessons open the corresponding type of puzzle. Chapter counts are based on our original curriculum. |
| CAM-03 | Stored campaign progress | R2–R3 | Resume the latest chapter and completed nodes after reload. Signed-in progress follows the account. |

[Solver input](https://sudoku.coach/en/solver/enter-sudoku) · [Difficulty](https://sudoku.coach/en/learn/sudoku-difficulty) · [Learn](https://sudoku.coach/en/learn) · [Practice](https://sudoku.coach/en/practice) · [Campaign](https://sudoku.coach/en/campaign)

### Classic technique coverage

| Family | Scope |
|---|---|
| Foundations | Candidate elimination, last digit/full house, hidden single in a box, hidden single in a line, naked single. |
| Subsets and interactions | Hidden and naked pairs, triples, and quadruples. Locked candidates in pointing and claiming directions. Teach disjoint groups and complements as related concepts. |
| Fish | X-Wing, Swordfish, Jellyfish, with finned and sashimi forms where applicable. |
| Single-digit patterns | Skyscraper, Two-String Kite, Crane, Empty Rectangle. |
| Wings | Y-Wing, XYZ-Wing, WXYZ-Wing and higher Y-Wings through 8-Y-Wing, W-Wing. |
| Coloring and chains | Simple Coloring, X-Chains, grouped X-Chains, 3D Medusa, XY-Chains, alternating inference chains. |
| Uniqueness | Unique Rectangle Types 1–5 and BUG+1, gated by their assumptions. |
| Forcing | Nishio, cell and region forcing chains, cell and region forcing nets. |

Teach chain and link concepts alongside their practical use. Some reference topics are grouped in Learn and split into multiple drills in Practice. Audit the final solver filters against the practice list before signing off on R2.

[Technique overview](https://sudoku.coach/en/learn/technique-overview) · [Practice technique list](https://sudoku.coach/en/practice) · [Uniqueness assumptions](https://sudoku.coach/en/learn/unique-rectangle)

## Editor, construction, and distribution

| ID | Reference workflow | Release | Acceptance |
|---|---|---|---|
| EDIT-01 | Standalone Edit mode with copy/paste, digits or labels, color, candidates, draw links, thick borders, focus, move, and grid actions | R2–R4 | Open an independent board scratchpad. Apply notes, labels, colors, and presentation changes. Copy a usable diagram and reopen supported puzzle data. Puzzle sessions and shared definitions stay independent of the scratchpad. |
| CON-01 | Editor for givens, regions, cages and other constraints, with style options | R4 | Set and edit a constraint and see the same clue in the workspace and a Play preview. Validation reports malformed or incompatible rules. |
| CON-02 | Automatic or manual checks, exact and logic previews, use of setter notes | R4 | Toggle analysis, view exact and logical outcomes, and see candidate and found-solution previews. Draft notes stay private until explicitly exported. |
| CON-03 | Generation by difficulty and clue count, blocked and forced cells, technique count bounds, and template or batch generation | R4 | Check parameter feasibility, cancel long jobs, obtain verified results, and export a batch. |
| CON-04 | Manual solution helpers and accept or clear generation results | R4 | Copy or paste an authored solution or find one, see its validation, and accept or discard a generated board deliberately. |
| CON-05 | Named publication and setter attribution | R4 | Publish a validated revision, open the public link as a guest, and see the title and attribution. Manage withdrawal through the owner. |
| VAR-01 | Diagonal, Windoku, custom Jigsaw regions, and inequalities | R4 | Round-trip rules through editor, save, link import, and play. Exact solver respects every rule. |
| VAR-02 | Killer cages, consecutive clues, Entropy, parity, XV, thermometers, renban, Sandwich, differences and ratios | R4 | Render and edit established clue conventions. A validated example and boundary cases cover each supported rule. |
| VAR-03 | Fog puzzle visibility | R4 | Imported and authored supported fog puzzles reveal clues through legal play. Confirm exact reference reveal and import semantics by fixture. |
| IO-01 | Plain classic string, manual entry, native share and clipboard import/export | R1/R4 | Parsed board agrees with source. Serialization preserves supported rules and publishes puzzle data independently of private progress. |
| IO-02 | SCv7 example, reference puzzle links, and additional encodings where evidenced | R4 | Supported reference formats preserve the tested givens, constraints, metadata, and visibility. Unsupported or lossy conversions are explicit. |
| IO-03 | Text/image entry point and image recognition | R4 | A user can import a photo or screenshot, review recognized digits, fix mistakes, and start a valid classic puzzle. Exact reference input options remain open. |
| IO-04 | Print single, mixed and custom sets, configurable density and page count | R4 | Print preview matches filter selections. One, two, and six puzzles per page print without clipping in supported paper sizes. |
| IO-05 | Image or batch text export | R4 | Export a legible board image and machine-readable batch output. Verify that each exported puzzle maps back to the chosen definition. |

[Edit](https://sudoku.coach/en/edit) · [Construct](https://sudoku.coach/en/construct) · [Fog example](https://sudoku.coach/en/s/5vwB) · [Text/image import](https://sudoku.coach/en/play/from-text) · [Print](https://sudoku.coach/en/print) · [Release notes](https://sudoku.coach/en/about/whats-new)

## Remaining evidence before a parity claim

| Question | Evidence to collect | Latest required point |
|---|---|---|
| What do settings and keyboard help expose in each mode? | Exercise desktop/mobile controls and record actual defaults, shortcut modifiers, theme and display settings, and hidden tools. The navigation and controls are visible in the rendered public app. | Before the final acceptance pass for PLAY-03–12 and NAV-02. |
| How are bookmarks, drawing, focus, and scratchpad data persisted or exported? | Create, restore, reload, export and re-import a public test board. Check selection, bookmark and visibility behavior. | Before advanced board tools and Edit acceptance. |
| How do campaign unlocks, bonus nodes and completion interact? | Compare first-time guest progression with returning progress and inspect a representative branching chapter. The chapter map already establishes bonus and variant chapters. | Before campaign progression acceptance. |
| What is public and searchable, and what account fields or actions exist? | Search for published puzzles and discoverable users using public results. Verify account settings and progression with an authorized test account. The search tabs and guest authentication entry points are visible. | Before account and discovery acceptance. |
| What is the complete import and constraint matrix? | Exercise the image selector, publish/import examples, and documented format versions. Record supported payload samples, exact rule semantics, fog, and any variants the reference solver cannot explain. | Before R4 implementation choices depend on the affected rules or codecs. |
| How are sharing, print answers, generated puzzles and archive dates handled at boundaries? | Compare preview and print behavior, fresh puzzle requests, and dated archive visibility near the day boundary. Verify what named publication exposes. | Before release checks for those workflows. |

The live audit rendered public routes in a fresh browser session. It did not create a reference account, post a puzzle, or exercise account-only flows. The open items above affect their associated releases. The R1 baseline is specified independently of those unanswered details.
