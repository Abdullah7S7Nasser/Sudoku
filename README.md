# Sudoku Studio

Sudoku Studio is an original Sudoku player, learning app, and constructor. Play classic or variant Sudoku, work through daily puzzles and collections, inspect a classic solve path, practice 46 techniques, or follow the 17-stage Campaign. Game and learning progress are saved on the device and can sync to a configured account.

## Run locally

Use Node.js 20 or newer.

```sh
npm ci
npm run dev
```

Open the local URL Vite prints. Choose a difficulty, import an 81-character classic puzzle, paste a compatible share link, or enter a puzzle by hand.

## Daily puzzles and offline play

Daily puzzles reset at midnight UTC and the archive starts January 1, 2026. Each date and collection puzzle has a stable link. The dated schedule and collections use the frozen v1 publication catalog in `src/publications-v1.json`. Future expansions should preserve links to the published entries.

Use `npm run build` followed by `npm run preview` to try offline play. The first connected visit caches the app, Solver, lessons, and public puzzle catalog. Saved boards and completion records are stored in IndexedDB.

## Construct, share, import, and print

- **Variants** includes original X-Sudoku, Windoku, Jigsaw, Killer, Consecudoku, 9×9 Futoshiki, and Entropy puzzles. Variant validation counts solutions. Hints and the timeline explain rule-based singles and compatible classic moves. Fog puzzles reveal clues during play and use their verified solution to drive the reveal.
- **Construct** saves your draft on this device. Set givens, regions, and rules, check uniqueness, and preview the solution. Seeded batches support forced and blocked clues, a desired clue count, and classic difficulty and technique filters. Use **Edit diagram** for a separate scratchpad with notes, labels, colors, and links.
- **Share** preserves the grid, rules, title, and setter in a Studio link or JSON file. Share links use the origin from which the app is served. Import accepts Studio data, plain 81-character grids, and Sudoku Coach URLs containing a plain grid. Encoded Sudoku Coach SCv links require a separate format adapter.
- **Import → Image** reads printed classic digits locally. Choose a clear, straight-on image, adjust the crop or rotation, and review and correct the detected givens before loading.
- **Print** supports A4 and Letter with one, two, or six puzzles per page. Choose a difficulty, mix difficulties, or load custom puzzles and batch files. Use **Save PNG** for an image of a board.

## Enable accounts

1. Create or select a Supabase project. Apply the [workspace migration](supabase/migrations/202612020001_workspace.sql) in that project.
2. Enable Email authentication. Set the **Confirm signup** and **Magic Link** email templates to show the email code using `{{ .Token }}`. Check that the project can deliver email for your intended audience. [Supabase email OTP documentation](https://supabase.com/docs/guides/auth/auth-email-passwordless)
3. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Use the project's publishable key. Restart the dev server or rebuild so the environment values are included. [Supabase publishable keys](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)
4. Open Account and sign in with the code. **Bring over guest progress** copies the current device’s guest workspace into the account. Divergent edits to the same board are retained as separate saved games. Use a second browser to confirm account sync and email delivery in your project.

## Verify the build

```sh
npm test
npm run build
```

The engine suite checks the 90 generated puzzles, 136 coaching positions, deduction correctness, history, and backup validation. Some teaching positions use a curated candidate list that preserves the original puzzle’s unique solution. To verify classic play and coaching in the browser, start the development server in another terminal and run the smoke suites using Playwright Chromium or an existing Chrome installation.

```sh
npx playwright install chromium
npm run test:browser
npm run test:coaching
```

Set `SUDOKU_CHROME_EXECUTABLE` to use an installed Chrome binary or `SUDOKU_TEST_URL` to test a different local URL. Run `npm run catalog` and `npm run practice:catalog` to regenerate the puzzle and practice catalogs from their fixed seeds.

Run `npm run test:construction` against the dev server to verify rule editing, a variant share link opened in a separate browser context, image import, PDF pagination, and generation. Run `npm run variants:catalog` to rebuild the original variant starter puzzles.

Run `npm run test:catalog` against a production preview on port 4173 to test completion and offline reload. For the mock account test, launch `VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_PUBLISHABLE_KEY=local-test-key npm run dev -- --host 127.0.0.1 --port 5174`, then run `npm run test:account`. The browser test handles the mock API requests and sends no email.

Solver presents estimates using the versioned Studio Classic 2 profile. Its candidate and proof searches have explicit limits, and the available-moves list shows when it reaches its display limit.

## Project plan

- [Product and implementation plan](docs/PRODUCT-AND-IMPLEMENTATION-PLAN.md)
- [Reference feature inventory](docs/REFERENCE-FEATURE-INVENTORY.md)
