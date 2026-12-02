# Sudoku product and implementation plan

The product is an original web app for playing, learning, analyzing, constructing, and sharing Sudoku. It aims to cover the public workflows of sudoku.coach with its own visual design, puzzle library, and lessons. The repository starts empty. This document sets the scope, product rules, architecture, sequencing, and release criteria. The [reference feature inventory](REFERENCE-FEATURE-INVENTORY.md) tracks the individual workflows and their evidence.

**Status.** R1 through R3 core workflows are implemented. Live account activation requires a Supabase project and email setup. R4 includes the variant catalog and validator, Constructor, Edit scratchpad, Studio sharing, classic image import, and Print. The remaining parity work includes SCv compatibility, advanced variant solve paths, public discovery, and the remaining player annotation tools and rating calibration.

## 1. Release scope and sequencing

| Release | Scope | Exit criterion |
|---|---|---|
| **R1 · Classic player and explainable hints** | Original classic puzzles, import and manual entry, mobile and keyboard play, pencil marks, undo/redo, save/resume, timer, and basic logic hints | A guest can import a classic puzzle, take notes, get a sound hint, reload midway, finish, and open the puzzle in the basic Solver. |
| **R2 · Coaching** | Advanced classic Solver, versioned ratings, Learn library, Practice, Campaign, and expanded annotation tools | Every in-scope classic technique has verified logic and a usable explanation and drill. The first campaign can be completed using its prerequisite sequence. |
| **R3 · Catalog and sync** | Daily publishing and archive, themed collections, accounts, cloud progress, achievements, and distribution of offline content | Daily and collection links stay stable. Two devices converge on progress while preserving diverging in-progress boards. |
| **R4 · Construction, variants, and sharing** | Constructor, variant rules and catalog, generation controls and batches, named sharing, interchange, image import, print, and remaining workflow parity | A setter can validate and share each supported rule family. Shared puzzles reopen faithfully. Every inventory item has an acceptance result and each outstanding reference behavior has been resolved. |

R1 includes three initial puzzle bands, **Easy**, **Medium**, and **Hard**, limited to techniques the first solver supports. Start with at least 30 pre-generated original puzzles per band, with stable IDs and an option to start another without replacing the current attempt. Add all eleven reference-equivalent classic bands across R2–R4 as the solver and catalog support them. Final band names and cutoffs follow our own rating profile. Rich generation filters belong to Construct.

**Planning estimate.** Assuming one full-time developer, budget roughly 4–8 weeks for R1 and 4–8 months total for broad public feature parity. These are planning ranges. Re-estimate after an end-to-end R1 slice, a benchmark of advanced technique search, and the first variant editor prototype. Content authoring can run alongside engineering once fixture and lesson formats are established.

## 2. Information architecture and interface

| Surface | Default layout and entry points |
|---|---|
| **Home / Play** | Resume the latest session, start classic play by difficulty, browse variants or daily puzzles, or import. Provide stable links to recent sessions and accessible status labels for loading, errors, and completion. |
| **Play workspace** | Keep the board and primary actions visible together. On desktop place controls alongside the board, with a collapsible secondary tools area. On phones put a compact keypad and input mode control below the board. Place the hint panel close to the grid and keep puzzle rules a tap away. |
| **Solver** | Open from Play, import, or manual entry. Put puzzle status and the selected move near the board. Provide keyboard step controls, timeline scrub, a technique summary, an ordered list, and an available-moves view. |
| **Learn / Practice / Campaign** | A searchable technique index with prerequisites and linked drills, a focused drill workspace, and a campaign map with lesson, exercise, puzzle, and resume states. All examples use the shared board with appropriate controls enabled. |
| **Construct** | Split editor, rule inspector, analysis results, and generation tools into panels. Mobile panels stack. Drafts autosave. Preview Play and Solver without mutating the draft. |
| **Edit** | Provide a scratchpad for making grid diagrams and testing annotations, with label entry, candidate formatting, thick borders, and position-shift tools. Reuse the shared board. |
| **Daily / Collections** | Date-based archive, collection detail and completion count, variant categories, and stable individual puzzle links. |
| **Search** | Keep quick navigation results, discoverable puzzles, and discoverable user profiles in distinct search views. Each public result has a stable back-navigation path. |
| **Print / Settings / Account** | Print preview and layout controls. Settings are available in game as well as through navigation. Separate local preferences, sync status, and account controls. |

Use original typography, color, navigation, puzzle diagrams, annotations, copy, and assets. Start with a warm off-white light theme, a charcoal dark theme, and a teal accent reserved for actions and selection. Use a tabular digit font on the board and simple sans-serif UI labels. Test the palette and digit legibility before treating these visual defaults as final. Use a semantic HTML grid with independently rendered overlays and visible focus. Keyboard navigation uses a single tab stop with arrow-key cell navigation, and touch uses explicit controls for actions that otherwise require a modifier. Test at 360, 768, and 1280 CSS pixels, with portrait and landscape phone layouts and browser zoom. Use a 44 CSS pixel target for primary controls where space allows. Sudoku cells remain individually addressable by keyboard and assistive technology when the 9×9 grid constrains cell size. Announce row, column, value, and given status, and summarize notes on demand. Announce mode changes, conflicts, and hint updates without flooding the live region. Use both color and a second cue for meaning. Ensure dialogs trap and restore focus, keyboard shortcuts are documented, and reduced motion preferences are honored.

## 3. Player behavior

- **Selection and input.** Arrow keys move the active cell. Click or tap selects. Modifier selection and a touch multi-select mode both support selecting several cells. Enter a digit through the keypad or keyboard. Provide normal, center-note, corner-note, and color modes. Offer digit-first input as a setting, and document mode toggle, delete, undo, and redo. Ignore puzzle shortcuts while an input, editable field, or modal owns focus. Give every shortcut a corresponding visible control.
- **Cell edits.** Givens are immutable in Play. Standard entry edits one cell at a time by default. Multi-cell note and color edits are atomic and toggle consistently. Deleting a selected value leaves unrelated cells untouched. Clear and restart seek confirmation when they would discard progress. Restart creates a new attempt or explicitly resets the current one, according to the chosen action. Undo/redo restores the full affected puzzle state, including note pruning, in one step. A fresh edit after undo clears redo.
- **Candidates.** Support both displayed candidate layouts with separate durable center and corner marks. Automatic candidates reflect applicable constraints and react to edits and undo. Filling missing notes is a distinct action from auto mode. Optional auto-elimination and auto-placement of naked singles have settings and explicit history entries. Auto mode never silently overwrites manual marks. Hints use engine candidates. A separate candidate diagnostic can flag notes that conflict with the current grid and can identify a missing candidate when justified. Partial personal notes should remain usable.
- **Feedback and completion.** Default to collision feedback. Offer feedback at completion and immediate checks against a unique answer when available. A complete grid is validated against the declared rules and givens. An imported puzzle with multiple solutions can be viewed in Solver and played as custom with a clear status. Any valid completion is accepted in that mode. Invalid givens and unsatisfiable puzzles return actionable feedback.
- **Timer and save.** Count active play time while the tab is visible and play is unpaused. Save committed actions and elapsed time locally. Resume preserves the attempt identity, board, notes, annotations, bookmarks, elapsed time, and history where supported. A failed write stays visible with a retry or export path. A session opened in two tabs should detect the changed local revision and offer reload or a separate copy before stale state overwrites a newer save.
- **Visual aids.** Add matching-digit and region highlights, annotations on cells and candidates, color dots, strong and weak links, arrows, freehand drawing, layer visibility, bookmarks, and focus controls. Keep author clues visually distinct from player markup. Hiding a drawing layer preserves its data. A bookmark records a named board checkpoint. Restoring one creates an undoable action. Annotation changes leave rule evaluation unchanged.
- **Mode transfer.** Explicitly offer original puzzle or current position when opening Play in Solver. Passing the current position snapshots values and explicitly selected analysis notes. Returning preserves the Play session. Copy defaults to the puzzle and offers an explicit current-progress export. A share link created from normal Play contains puzzle definition only.

## 4. Engine, analysis, and generation

### Board and solution verification

Use zero-based row-major cell indexes internally and row/column labels in user copy. Represent classic digits as compact masks inside the engine where useful. Represent units explicitly so rows, columns, classic boxes, custom regions, windows, and diagonals use a single all-different model. Keep the public file format descriptive. Use a constraint registry where each rule defines input validation, partial-state checks, optional propagation, and full-grid validation. Rendering and editing consume rule metadata independently of solver logic.

Use deterministic depth-first search with propagation and a minimum-remaining-values choice for exact verification. Count only up to two solutions and return a status of zero, one, at least two, or unknown if interrupted. A single found solution with unsearched branches is unknown for uniqueness. This engine verifies puzzle definitions, validates author submissions, and provides an independent check on logic moves. Perform expensive tasks in a Web Worker. Every request carries an ID and input revision. Discard stale replies after edits, and support cancellation and bounded searches. Provide slower batch work with progress and a partial-result option.

### Human-style solver and hint contract

A technique produces a structured step containing its stable technique ID, input-state revision, placements, eliminations, supporting cells and candidates, optional links, and explanation parameters. An evidence overlay and localized text render from that same step. A step must make progress, apply to its exact pre-state, preserve all solutions that satisfy its assumptions, and use only declared rules. Uniqueness techniques require a proven unique classic puzzle in the initial implementation. Give puzzle authoring and imports independent capability reporting for exact validation, rating, and human-style explanations.

Use stable technique order, stable tie-breaking, and versions for the technique registry and rating policy. Implement full house, hidden singles in boxes and lines, naked singles, locked candidates in both directions, and naked and hidden pairs first. Then add larger subsets, basic and finned/sashimi fish through Jellyfish, Skyscraper, Two-String Kite, Crane, Empty Rectangle, Y/XYZ and higher Y-Wings, W-Wing, coloring, grouped and ungrouped X-Chains, 3D Medusa, XY-Chains, AIC, Unique Rectangles 1–5, BUG+1, and Nishio, cell and region forcing chains and nets. Publish each technique only after fixture and lesson checks pass. Track the exact practice list in the inventory.

Hint progression is **technique → highlighted evidence → explanation and deduction → deliberate apply**. If the board already conflicts or is impossible, diagnose the blocking state before offering deductions. If no supported step is found, say so and offer Solver analysis. An exact solution reveal is explicit. Solver replay supports previous/next, scrub, reset, explanation, selected-technique filters, and before/after or equivalent visualization. Compute available moves for the viewed position with an explicit completion or limit status. Use periodic checkpoints to keep scrubbing responsive on large traces.

### Difficulty and generation

Score a deterministic solve path with technique difficulty, estimated work, and step counts. Rate only a completed path under the standard profile. Store path/version metadata with published puzzles, so later rater changes preserve historical results. A customized solver profile shows its own result and a changed-profile label. For advanced parity, expose approximate SE and HoDoKu values only for calibrated techniques, clearly identified as estimates. Start with three published bands and map eleven bands once the corpus supports meaningful thresholds. Keep grading separate from the clue count.

Generate classic puzzles by constructing a solved grid from a reproducible seed, removing clues in a chosen order, checking uniqueness after removal, and rating the result. Choose and store the seed, generator version, target difficulty, symmetry choice if applicable, and content provenance. Deduplicate published puzzles by definition fingerprint and flag obvious digit relabelings during catalog review. Provide deterministic generation in tests, bounded retries, cancellation, and an explicit result when a target cannot be reached. For advanced construction apply enforced and blocked cells, clue-count bounds, and min/max counts for named techniques. Accept a partial batch with per-puzzle results and expose failed targets to the setter. Use queued offline generation for large catalog batches. Serve finished puzzles to players.

## 5. Teaching and content design

- **Progression.** Start with units, givens, and completing a unit. Introduce hidden singles in boxes, then lines, notation and naked singles, locked candidates, and groups. Follow with fish and single-digit patterns, wings, coloring, uniqueness and its assumptions, chains, and forcing families. Campaign unlocks use prerequisites. Finishing one node does not imply all future nodes in the chapter are complete.
- **Lesson unit.** Each lesson defines prerequisites, a written explanation, a board snapshot, staged highlights, one counterexample or misconception check where useful, an interactive verification step, and links to practice. Use stable lesson and step IDs and authored examples. Editorial review checks explanations against what the engine illustrates.
- **Practice.** Precompute curated positions using original or licensed puzzles and a known valid target deduction. Label difficulty based on the visibility and setup of the pattern. Accept equivalent correct target moves if the fixture permits them. Give immediate feedback, a progressive hint, reveal, retry, and a new position. Show a distinction between finding another valid move and matching the requested technique. Retain attempt history locally before accounts ship.
- **Campaign.** Combine readings, guided drills, and full puzzles. Save the last lesson step, unlocked nodes, solved puzzles, and completion state. Allow review of completed lessons. Use a completion rule per node and preserve earned progress when lesson copy changes. Track assisted completion separately if a score uses that distinction.
- **Content release.** Store versioned, reviewable content in the repository first. Every public puzzle has provenance, a validated solution count for its declared rules, and an appropriate rating or status. Every drill has a known expected outcome. Recheck fixture metadata when a solver version changes. Publish original themed daily puzzles and collections. A dated entry is immutable after release except for documented corrections.

## 6. Construction, variants, formats, and print

- **Constructor.** Support givens, custom regions, constraint selection and editing, value and note tools, cosmetics, and editable solution previews. Show solution-count and logic-analysis statuses separately, with manual and automatic checks. Wait briefly after edits before automatic recomputation and cancel stale checks. Let authors adopt or clear generated candidates without affecting saved drafts until accepted. Support templates, clue placement masks, batch import/export, and a public puzzle title and setter name.
- **Variants.** Build Diagonal and Windoku first since they reuse unit handling. Then add Jigsaw region maps and Futoshiki inequalities. Follow with consecutive clues, parity, XV sums, ratios and differences, thermometer and renban lines, Killer cages, Sandwich clues, and Entropy. Ship the visible variant catalog when each rule has editing, rendering, validation, exact solving, and round-trip fixture coverage. Each variant rule defines such details as cage repeat policy, omitted consecutive marks, and rule precedence. Fog is a separate visibility mechanism. Test legal reveal and play behavior with spoiler-aware interfaces. Provide capability messages when the human solver cannot reason from the player's visible clues.
- **Formats.** Accept 81-character classic strings using digits and zero/dot blanks, optionally separated by human-readable whitespace. Reject other tokens with precise feedback. Also accept validated classic puzzle URLs and define a versioned native JSON export for constraints and metadata. Publish through a short stable puzzle link. Keep optional progress export distinct from puzzle export. After gathering documented or publicly observable examples, implement supported sudoku.coach format versions as import adapters and check them with a compatibility fixture corpus. Report unsupported or lossy rules before a user accepts the import. Scope any additional third-party codecs based on the reference inventory.
- **Image import.** Accept local images, identify the grid and likely givens, then require a preview and correction step before creating a classic puzzle. Prefer on-device processing, supported raster types, and visible size limits. Offer manual crop, rotation, and manual entry fallback. Verify recognizer behavior on clean screenshots, skewed photos, light glare, partial boards, and handwritten entries. Do not persist source photos by default. Variant recognition scope follows the reference audit.
- **Print and exports.** Print selected difficulty, a mix of difficulties, or custom puzzles. Include 1, 2, or 6 per page with page count controls, A4 and Letter preview, and clear variant clues when present. Support browser print/PDF and clean board image export. A print preview reflects the user's puzzle selection and omits app controls. Verify margins and page breaks in two browser print engines. A solution sheet can ship if the reference audit establishes it or the user requests it.

## 7. Accounts, publishing, and offline behavior

Use stable puzzle, campaign node, lesson, collection, session, attempt, and event IDs. A session belongs to a profile or the browser's guest workspace. A puzzle definition has an immutable version. An attempt references that version. The dated catalog uses a single UTC release boundary across devices, with the actual puzzle date clearly displayed. A missing daily shows the latest available dated entry and its date. Preserve historic archive URLs.

Use local-first writes with a durable outbox for signed-in activity that needs sync. Retry event submissions by stable operation ID. The server checks an expected revision for mutable board state. Preserve divergent boards as user-selectable copies rather than merging individual moves. Merge campaign completions and earned achievements by stable keys. Earn points once for a qualifying event, even if a client submits it twice. Retain a completion transaction even if a subsequent preferences sync fails. Preserve import/export as a recovery path if storage is unavailable.

Ship account creation and sign-in, sign-out, recovery where relevant, account export and deletion, and a clear guest-to-account merge flow. Choose managed email sign-in initially. Account data stays private by default. Published puzzle records expose only the puzzle and the explicitly chosen attribution. Use unlisted links for ordinary user sharing. A user can explicitly opt into puzzle or profile discovery. Add editable drafts, immutable published revisions, and withdrawal behavior. Keep Home editorially curated by default.

Use a service worker for the app shell, selected public puzzle packs, and downloaded lessons. Resume cached play and learning without a network. Keep mutable session data in IndexedDB. A missing uncached puzzle gets an offline availability message. Queue signed-in progress while disconnected, then sync when the network and an authenticated session are available. Test upgrade handling so saved games survive a cached app update. Guest mode should work without third-party services. Keep analytics optional and omit puzzle contents, individual moves, and email from telemetry.

## 8. Technical decisions

| Decision | Selected approach and reason |
|---|---|
| **Application** | React, TypeScript, and Vite in one repository. A client-first application suits interactive boards and offline use. Add static build output for public lesson metadata and pages when discovery becomes relevant. Keep the rule engine independent of React and browser storage. |
| **Board and rendering** | CSS Grid and semantic DOM for input and accessibility. A board-coordinate overlay renders constraint shapes and annotations. DOM, overlay, print, and board image use the same coordinate conventions. |
| **State** | Pure game actions produce a next state and undo data. Use React state and reducers initially. Separate route/view state, durable session state, and immutable puzzle rules. Give history and persistence versioned shapes. |
| **Storage** | IndexedDB for sessions, custom puzzles, progress, settings, and sync outbox. Version migrations and apply them atomically. A portable native export provides recovery and interoperability. Device-local visual preferences stay local by default. |
| **Workers** | One worker boundary for CPU-heavy solving, classification, and generation. Give interactive hints priority over background work. Request IDs, counters, and cancellation prevent responses from mutating outdated positions. |
| **Cloud** | Use managed Postgres and Auth through Supabase when R3 starts. Version the SQL schema and enforce ownership on the server. Keep cloud access behind a small persistence interface so Play stays independent of the vendor. Static hosting for the frontend remains a deploy-time choice. |
| **Tools for verification** | Vitest for logic and reducer checks, Playwright for essential flows and browser coverage, and browser accessibility checks plus manual screen-reader passes. Pin dependency versions once coding is authorized. |
| **Localization** | Keep UI strings and lesson translations separate from technique identifiers, board values, and saved progress. English first. Plan German, French, Simplified Chinese, Polish, and Portuguese to match the observed locale selector, with locale fallback until individual content is reviewed. |

### Data contracts

| Record | Required shape and ownership |
|---|---|
| **Puzzle definition** | Stable ID, schema version, size, symbol set, givens, region map, typed constraints, optional author decorations, title/attribution, and revision or content fingerprint. Rules and presentation have separate fields. Share and programmatic import validate the same definition. |
| **Play session** | Attempt ID, puzzle definition reference and revision, entries, manual note sets, annotations and layers, bookmarks, assisted flags, elapsed active time, lifecycle status, and local/cloud revisions. Keep personal attempts private. |
| **Solve result and step** | Input revision, requested mode, exact solution status, human completion status, techniques, optional ratings and version, plus an ordered path of evidence-bearing steps. Serialize enough data for repeatable replay without depending on transient view state. |
| **Learning progress** | Content release ID, stable learning-node ID, completion and latest position, attempt events, and optional assisted status. Repeated events use stable IDs to prevent duplicate rewards. |
| **Catalog records** | Stable collection ID and ordered puzzle revisions. Daily entries carry an ISO release date, title, content revision, and scheduling status. Search operates on published metadata and public links only. |
| **Draft and publication** | Private drafts hold temporary notes, candidate solutions, and editor settings. Publishing projects the approved puzzle definition and attribution into an immutable public revision. Server checks the accepted size, rule schema, and ownership. |

First-party import and export migrate older known schema versions. Unknown constraints or unsupported required fields produce structured errors. Validate user-provided text and images at the boundary, cap size and computational work, and render rule text and attribution as text. The public import flow recognizes only explicitly supported link shapes. Public publishing uses rate limits and an abuse-reporting path. Service roles and deployment secrets remain server-side.

### Route and operations plan

Use stable addressable routes for Home, Play, Solver, Learn article, Practice technique, Campaign chapter/level, collections, daily date, Edit, Construct, Print, Search, and public puzzle links. Keep private drafts and sessions reachable within their owner context. Refreshing a public route should load that resource directly. Unknown IDs show recovery links. A private session identifier never grants access by itself.

Use preview, staging, and production environments when deployment is introduced. CI runs static checks, test suites, and build verification. Database migrations get a staging verification and restoration procedure before production. Keep known-good static deployments rollbackable. Track worker timeouts, save failures, and publishing errors through coarse operational counters. Include a feedback/reporting action that lets the user choose whether to attach a puzzle link or diagnostics.

## 9. Implementation backlog in dependency order

| Work package | Deliverable | Depends on |
|---|---|---|
| **1. Project foundation** | Repository structure, development commands, test harness, accessibility conventions, docs entry point | Coding authorization |
| **2. Classic domain and import** | Board model, classic rules, stable identifiers, parser, exact solution statuses, first independent fixtures | 1 |
| **3. Shared board and action model** | Responsive accessible input, notes, validation, undo/redo, and settings controls | 2 |
| **4. Local sessions** | Save, restore, multi-tab handling, timer, completion, and native export recovery | 3 |
| **5. Basic logic and Solver** | Structured steps, worker protocol, timeline, first rating profile, in-game hint progression | 2–4 |
| **6. First-release puzzle catalog** | Original labeled classics, stable links, smoke and accessibility checks, R1 release checklist | 2–5 |
| **7. Advanced classic techniques** | Technique families, available-moves views, rating calibration, advanced annotation tools | 5 |
| **8. Learning content framework** | Lesson snapshots and rendering, curated drills, campaign prerequisites, and first original chapter | 3 and 5 |
| **9. Coaching content release** | Remaining technique coverage and curriculum, drill and campaign review | 7 and 8 |
| **10. Daily, collections, and cloud sync** | Publishing calendar, archive, account ownership, revisions, outbox, progress and achievements, offline packs | 4, 6, and 8 |
| **11. Constructor and simplest variants** | Rule schema, editor draft flow, validation, previews, share/reopen; diagonal, window, and jigsaw fixtures | 2–5 |
| **12. Remaining variants and generator** | Other rule families, advanced generation, batch jobs, templates, and catalog | 7 and 11 |
| **13. Interchange and distribution** | Reference format adapters, image extraction, image export, and printing | 2 and 11 for variants |
| **14. Parity review and release** | Audit closure, cross-browser and cross-device runs, original locales, deployment and rollback checks | All shipped packages |

R1 should be built as a vertical slice before filling every player preference. Start with one imported classic puzzle, one correct explanation with visual evidence, one saved attempt, and a completed game. Then expand that workflow to the full R1 scope.

### First vertical slice acceptance

1. On a narrow phone and a desktop keyboard, import an original valid classic fixture. Givens are immutable and the initial timer starts when the board is ready.
2. Enter a value and both types of notes. Undo and redo recover the same board. An invalid import in a second attempt gives specific feedback and preserves the first attempt.
3. Request a hint on the valid position. The first reveal names the technique, the next shows its evidence, and applying the move creates one undoable action. Opening Solver from the position shows the same deduction.
4. Reload and resume the original attempt with elapsed active time, notes, and history. Complete the puzzle and see a clear success state. Reopening the finished attempt preserves the result.
5. Repeat the flow with slow storage and a delayed worker. The board remains interactive, an old hint cannot affect a newer position, and a failed save offers a clear retry or recovery path.

## 10. Verification and quality gates

- **Engine correctness.** Include contradictory givens, valid partial boards, uniquely solvable, underconstrained, well-formed but impossible, and deliberately interrupted cases. For each human technique, include positive, close negative, and multi-valid-move cases. Independently test each placement by forcing a different value and each elimination by forcing the removed value. These checks detect unsound deductions under the step's preconditions. Add non-unique fixtures for techniques that should work without a uniqueness assumption. Test relabeling and grid symmetries for applicable techniques.
- **Interaction.** Verify immutable givens, modifier and touch selection, note toggling, history branching, timer pause/resume, clearing, completed states, and input while a modal owns focus. Run the full guest import → play → hint → reload → finish scenario on desktop and mobile. Test all mode transfers with anonymous and signed-in state where relevant.
- **Persistence.** Test transactional saves, partial failures, migration with an old save, a changed app shell, account merge, two-tab and cross-device conflicts, repeated event delivery, and a save made offline before sign-in expires.
- **Variant validation.** For each shipped rule, include a valid board, meaningful counterexamples, combinations with other rules, worker cancellation, print or rendering expectations, and export/import. Test any rule visibility separately from solution validity.
- **Content.** Validate puzzle uniqueness where required, rating metadata, drill answers, link integrity, reachable campaign prerequisites, and translated fallback. Test that all curated daily entries and shared published links resolve to stored revisions.
- **Operational acceptance.** Use the latest stable Chrome, Firefox, and Safari plus iOS Safari and Android Chrome at release time. Provisional R1 targets on a mid-range phone are visible response to an input within 100 ms at the 95th percentile, ordinary classic hints within 500 ms after worker warmup, and no main-thread full solve. Capture target device and sample corpus before benchmarking. Measure advanced jobs separately and show limits or progress for unusually expensive cases.
- **Definition of done.** Each inventory item links to a working route or workflow, has a verifiable expected outcome, and records the real test result. A release summary reports incomplete public behaviors and known support limits with their effect on players.

## 11. Pre-implementation decisions and remaining evidence

| Decision area | Disposition |
|---|---|
| Product scope, delivery order, first release, and architecture | Decided above. Start locally and add backend services when R3 needs them. |
| Interface and content | Original visual design, curriculum, and puzzle catalog. The interface direction and responsive layouts are defined in words. Final visual design and copy are part of implementation and content production. |
| Candidate semantics, uniqueness rules, hint stages, save behavior, and supported first import | Decided above. These are the contracts for the first vertical slice. |
| Paid services, final brand, domain, and hosting vendor | Deferred until naming or deployment matters. The first coding milestone needs none of them. |
| Reference edge cases | Track concrete questions in the [inventory](REFERENCE-FEATURE-INVENTORY.md). An unresolved late workflow does not prevent classic implementation once authorized. |
| Feasibility and benchmarks | The architecture and limits are proposals. Confirm advanced solver throughput, reference codec coverage, image correction accuracy, large batch behavior, and print output with prototypes during their designated implementation packages. |

The most consequential risks are false deductions, misunderstood import formats, and lost progress. The plan treats independently verified logic, explicit decoder limits, versioned saves, and preserved conflict copies as acceptance criteria. The release sequence keeps these checks close to the features that need them.
