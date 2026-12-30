---
name: verify-import
description: Prove that the inventory import works in the real app by driving it as a person does - launch a fresh local Dev stack, import the sample file from the first screen through Review and Confirm to the Result step, check that the Result step's counts agree with what was confirmed and add up to the rows in the file, keep screenshots and a record in .scratch/shots/, and stop what was started. Use before calling a change to the import's screens, its counts or its confirm done, when CLAUDE.md's "Look at it" asks for a change to be seen on screen, or when asked to verify, smoke-test or screenshot the import.
---

# Verify the import

This skill drives Inventory's import in a headless browser on a fresh local stack and keeps the evidence, so "it
works" rests on what the screens said. Every step is a command of this repository; run them as written, from the root
of the checkout you are verifying. Nothing here edits code or stored rows.

It follows the contract of pstack's `create-verification-skill` (Lauren Tan, MIT): Launch, Doctor, Drive, Evidence,
Cleanup, Helpers, and a feature map in [`features/`](features/README.md). Its first end-to-end run is written up in
`explorations/verification-ladder/research/04-trial-3-a-generated-verify-skill.md`.

## Two ways to run it

- **On a fresh database** (the default): `bun run beep app journey import-series`. It starts its own empty stack, puts
  the seeded test accounts in their organizations, drives the sample file as [Drive](#drive) describes, goes on to two
  more imports and a take-back, and stops the stack. Run step 1 of Launch first, skip the rest of Launch and Doctor,
  then look at the evidence and confirm with `leftovers stacks` that nothing is left.
- **On a stack you keep running**, to look at a screen by hand or to drive one journey against it: Launch, Doctor,
  Drive, Evidence, Cleanup, in that order. Stop if Doctor fails. Run Cleanup after a failed run too, so no stack is
  left behind.

`bun run beep infra dev` alone is neither. Its stack is empty at every start and its test accounts belong to no
organization, so a new browser never reaches the first screen. The journeys that start their own stack create the
organizations through the app before they open a browser.

## Launch

The stack is `bun run dev`: the site Worker and the model Worker on Alchemy's local providers. It reaches no account
and needs no sign-in: a new browser is signed in as Dana Whitfield of Example Works (test). It **keeps its data**
between starts, so what an earlier run imported is still there.

1. Check nothing of this checkout is running:

   ```sh
   bun run beep leftovers stacks
   ```

   It must not list a `dev stack` whose `Where` is this checkout. If one is listed with its `alchemy dev` still
   running, another run of yours is using it: stop that one first (Cleanup). Never drive or stop a stack another
   checkout started.

2. Start the stack **in the background** with your harness's background option (Claude Code: `run_in_background`),
   with its output in a log file, and keep the task or process id it gives you:

   ```sh
   mkdir -p .scratch/verify-import && NO_COLOR=1 bun run dev > .scratch/verify-import/launch.log 2>&1
   ```

3. Ready is the line `Local app: https://<host>.localhost:<port>` in the log. The command gives up by itself when the
   site has not answered within three minutes. Wait for the line; this prints it and returns as soon as it is there:

   ```sh
   for i in $(seq 120); do grep -m1 "Local app:" .scratch/verify-import/launch.log && break; sleep 2; done
   ```

   Do not wait with `tail -f | grep -m1`: `tail` keeps the pipe open, so it returns only at its timeout.

   The address on that line is **the origin**. Read it from the line. The site answers sign-in only on that address,
   not on the `http://localhost:<port>` the log names before it. The browser must trust the certificate behind it:
   [Local development in a worktree](../../../docs/local-development.md#one-time-workstation-setup) has the setup.

## Doctor

One read-only check that the instance is worth driving. Run both; both must hold.

```sh
curl -s -o /dev/null -w '%{http_code}\n' <origin>/api/v1/system/status
bun run beep leftovers stacks
```

- The status answers `200` or `401` (401 is the site listening before sign-in). `000` means nothing listens, or curl
  does not trust the certificate: read the end of `.scratch/verify-import/launch.log` for why.
- `leftovers stacks` lists exactly one `dev stack` whose `Where` is this checkout, its `alchemy dev` running. Its
  `Size` was 3.6 GiB: on a machine short of memory, run one stack and one browser at a time.

Run Doctor again after any failed drive before driving again. When a failed `import-sample` drive had already confirmed
the sample, drive again with `--repeatable`. For `take-back`, retry on the same site with the same evidence folder so
the journey can recover its own pending import.

## Drive

The import of the sample file, from the first screen to the Result step
([feature](features/import-sample.md)):

```sh
bun run beep app journey import-sample --origin <origin>               # the sample was never imported here
bun run beep app journey import-sample --origin <origin> --repeatable  # it was, or you do not know
```

`import-series` runs the first form on its fresh stack, then the second one, then `take-back`. Both make the checks below. The
second uploads a copy of the sample with its own name and fresh SKUs, and also checks that Items grew by 155.

It opens Chromium (the one `CHROME_PATH` names, or the system's), and does what a person does: on the first screen it
presses **Use items_messy.csv**, waits for the Review's "200 rows read" line, reads the **Show** counts, presses the
Review's **Import 155, skip 45**, reads the confirm's **Import 155 items**, presses it, waits for the heading
**Imported items_messy.csv** and reads the **Rows to show** counts. It took 29 seconds on 2026-12-09.
With `--repeatable` it chooses its copy with **Choose file** instead of the sample's button.

It prints one line a step, then its verdict as the last line:

- `import-sample PASS  confirmed 155, the Result step agrees, and its counts add up to the 200 rows read`, exit 0.
- `import-sample FAIL  <why>`, exit 1, each disagreement on standard error first, naming the step, the count and both
  numbers, as `Result: it says Imported 154, but the confirm said "Import 155 items"`.

What it checks: the Review's outcomes add up to its All, and All is the rows read; the confirm imports what the Review
counted Ready; the Result step's Imported (and Updated) is what the confirm said; the Result step's Not imported,
Imported, Updated and Already there add up to its All, which is the rows read; and no page threw.

`import-series` ends with `import-series PASS  0 → 155 → 310 → 465 → 310, TJF-4602 preserved. Evidence in <folder>`.

A FAIL is a finding. Report it with the evidence; never change the journey to make it pass.

Each run prints its own `run-*` directory. Use `--evidence` to choose the parent directory.

To verify a take-back instead, run `bun run beep app journey take-back --origin <origin>` on an empty or populated stack.
It uploads a run-specific copy of the sample, takes it back on the Result step, and checks that the Items count
returns to its starting value and that the Result step and Activity record this file's take-back
([feature](features/take-back.md)). Its evidence goes to `.scratch/shots/verify-import/take-back/run-*/`.

For the [changed-item case](features/take-back.md#keeping-a-changed-item), run
`bun run beep app journey take-back-kept`. It starts and stops its own disposable stack.

## Evidence

The journey writes to `.scratch/shots/verify-import/run-*/` (git-ignored; from the checkout's root):

| File | What it holds |
| --- | --- |
| `01-first-screen.png` | The first screen with the sample files, before anything was pressed |
| `02-review.png` | The Review of `items_messy.csv` with its counts |
| `03-confirm.png` | The confirm dialog, before it was pressed |
| `04-result.png` | The Result step after the import |
| `record.txt` | One line a step of what was read, then every disagreement |
| `record.json` | The same as data, with the origin and the verdict |

`import-series` keeps the same files for each of its imports under `.scratch/shots/verify-import/import-series/run-*/`:
the first one is in `original/run-*/`.

While the run is incomplete the records say `INTERRUPTED` and name the last completed checkpoint.
A handled failure leaves `FAIL`. After sign-in the browser also tries to save `failure.png` with form
fields masked. A missing screenshot can mean the browser was already closed. Keep any pending take-back
receipt in the parent directory when retrying.

Then **look at it** (`CLAUDE.md`, "Look at it"): open `02-review.png` and `04-result.png` with your image reader, and
write in your report what you read on them, in the form "Review: Needs a decision 24, Cannot import 21, Ready 155, All
200; confirm: Import 155 items; Result: Not imported 45, Imported 155, Already there 0, All 200". Quote
`record.txt`'s lines and the last line the journey printed. A record you did not open is not evidence you can cite.

## Cleanup

Kill only what you started.

1. Stop the background launch by the id you kept (Claude Code: `TaskStop` on its task; otherwise `kill -INT` on the
   process id of the `bun run dev` you started). Interrupting it ends the whole stack, its Workers
   included.
2. Confirm:

   ```sh
   bun run beep leftovers stacks
   ```

   It must not list this checkout. If it lists a stack of this checkout whose `alchemy dev` is gone, run
   `bun run beep leftovers stacks --remove`, which removes only such orphans.
3. Remove the scratch state, never the evidence, and confirm the evidence is still there:

   ```sh
   rm -r .scratch/verify-import && ls -l .scratch/shots/verify-import
   ```

## Helpers

There is no script. The one helper is the journey command, code of the app's CLI:

- `apps/inventory/cli/src/commands/Journey/ImportSample.command.ts`: the drive (Playwright on the page's roles and
  names) and the evidence it writes.
- `apps/inventory/cli/src/commands/Journey/ImportSample.rules.ts`: how it reads a count and judges what it read.
- `apps/inventory/cli/test/ImportSample.test.ts`: the judging, on the counts read on 2026-12-09.
- `apps/inventory/cli/src/commands/Journey/TakeBack.command.ts` and `TakeBack.rules.ts`: the take-back's drive and
  judging; `apps/inventory/cli/test/TakeBack.test.ts` its tests.

`bun run beep app journey import-sample --help` prints its flags.

## Gotchas

- **A second import on the same stack** finds the sample stored: the Review counts Already there 155 and nothing
  Ready. Without `--repeatable` the journey stops with "this app has imported items_messy.csv before". Use
  `--repeatable`, or `import-series` for a fresh database; never take the import back by hand to reach a fresh state.
- **Other journeys start their own stack** (`import-series`, `take-back-kept`, `two-reviewers`, `browser-accounts`,
  `browser-handoff`, `username`, `api-reference`). Stop yours before running one of them.
- **No browser**: the journey says where it looked. Set `CHROME_PATH` to a Chromium or Chrome binary.
- **The Result step opens on Not imported** when rows were left out; the counts are on the **Rows to show** buttons,
  whichever is pressed.
- **The screens show a count only when it holds rows**: Left out and Already there are absent from the Review of a
  fresh stack, Updated from the Result step. The journey reads an absent count as 0.
- **`.scratch/shots/` is the checkout's own**: a worktree's evidence is under that worktree's root.
- **A worktree needs its own `node_modules`**: if `node_modules/` is missing in a worktree, Vite resolves
  `@inventory/*` packages up the directory tree to the primary clone and silently tests the wrong checkout. Run
  `bun install --frozen-lockfile` in the worktree before Launch.

## Keeping it true

When a screen's words change (the sample's button, "rows read", the **Show** group, the confirm's button, the Result
heading or **Rows to show**), the journey fails at that step with what it waited for. Change the journey and its test
in the same change as the screen, and run this skill once to see it pass. The feature map's files say which features
have a journey; a feature without one is driven by hand from its file until it has one.
