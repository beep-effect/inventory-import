---
type: History
title: "The one edit hook, designed"
description: "How the four edit hooks of 2026-12-05 fold into one command that reads the file once, applies the safe fixes in memory, formats, judges and writes once, with its service, failure rules, local record, migration, measurement and the questions left for Benjamin."
date: 2026-12-05
---

# The one edit hook, designed

Read on 2026-12-05 in the worktree of `explorations/codemods`, with main at `8760d26aa`. No hook, law, test or check was
run. The figures for today's hooks are the ones in
[the hooks before the fold](2026-12-05-the-hooks-before-the-fold.md). The fixes this hook applies are designed in
[the seven fixes](2026-12-05-fix-designs.md). The decision it carries out is
[one edit hook parses once](../../../explorations/codemods/decisions/2026-12-05-one-edit-hook-parses-once.md).

## 1. What the four hooks do today

`.claude/settings.json` runs four commands under `PostToolUse` with the matcher `Edit|Write|MultiEdit`. Each command
has a 20 s timeout and is started as `PATH="$HOME/.local/share/mise/shims:$PATH" bun "$CLAUDE_PROJECT_DIR"/packages/tooling/tool/cli/src/bin.main.ts <command>`.
A fifth, `hook schema-idiom`, runs under the matcher `Edit|Write` with a 5 s timeout and stays its own command. No other
harness's settings name these commands (`rg` over `.codex`, `.cursor`, `.grok`, `.junie`, `.gemini`, `.agents`,
`AGENTS.md` and `opencode.jsonc`).

| Command | Where | Reads | Does | Says |
| --- | --- | --- | --- | --- |
| `laws format-hook` | `Laws/FormatHook.task.ts`, `formatHookCommand` in `Laws.command.ts` | the payload's `tool_input.file_path`, if it ends `.js`, `.ts`, `.jsx`, `.tsx`, `.json`, `.jsonc` or `.css` and its variants | runs the checkout's `node_modules/.bin/oxfmt --no-error-on-unmatched-pattern <file>`, which rewrites the file in place | nothing. It always exits 0 and never tells the agent the file changed. |
| `hook defaults` | `lawHooks.defaults` in `Hook/EditHook.task.ts` | a `.ts` or `.tsx` file | `defaults([file], { write: false, exempt })` from `Defaults.check.ts`. That call lists every file git knows (`listedWithVendor`), checks each exists, reads the baseline and `git` at the base, then reads the file with `readDefaults` (its own parse). | exit 2 and the refusal on standard error, or nothing |
| `hook shapes` | `lawHooks.shapes` | a `.ts` or `.tsx` file | `sweepFiles([file])`: nine `ListedSpec`s, each reading its ledger and parsing the file. Then `unionsFiles([file])`, which parses again and may read other files for `declaredWords`. | exit 2 and the refusals, or nothing |
| `hook idioms` | `lawHooks.idioms` | any code file, `.js` to `.tsx` | ten listed laws (`empty-checks`, `module-headers`, `native-arrays`, `collections`, `squash`, `cause-string`, `swallow`, `reporting`, `die`, `runs`), each through `listedLawOf`, which lists git and parses the file again. When nothing is refused, `idiomAdvice` reads the switches (`readSwitches`) and the filter and time hints (`filterIdiomHints`, `temporalIdiomHints`), each with its own parse. | exit 2 and the refusals; or exit 0 and, if there is a hint, the JSON `{"hookSpecificOutput":{"hookEventName":"PostToolUse","additionalContext":"…"}}` on standard output |

The three `hook` commands share `lawHookMain` in `EditHook.task.ts`:

- `editedIn` decodes the payload with `FormatHookInput`, resolves the path, checks the ending and that the file exists,
  and finds the checkout with `checkoutOf`.
- When the file is in another checkout, `askItsCheckout` runs that checkout's own `bun <root>/…/bin.main.ts hook <name>`.
  It does that only if the other checkout's `Hook.command.ts` contains `Command.make("<name>"`. That literal search is
  why each hook's name is a string the other checkout must hold.
- `lawWords` runs the laws one at a time. A law that fails on its own account says nothing.
- `fromHere` catches every failure, so a hook never exits with a code other than 0 or 2.

All told, one edit starts four processes. The file is parsed at least fourteen times by the laws and three more times
for the hints, and git is listed eleven times. Measured on the workstation, one after another, the four take 1.61 s of
wall time, 2.41 s of processor time, and up to 171 MiB each
([the figures](2026-12-05-the-hooks-before-the-fold.md#the-figures)).

**Claude Code's side.** This was not read from Claude Code's documentation in this lane. Every line below is from
memory and **unverified**:

- All the hooks that match one event run at the same time, not one after another.
- A hook that exits 2 has its standard error given to the model as feedback on the tool call.
- A hook that exits 0 has its standard output shown in the transcript only, except a JSON object whose
  `hookSpecificOutput.additionalContext` is added to the model's context.
- Any other exit code shows standard error to the person, not the model, and the tool call stands.
- A hook that outlives its timeout is killed.
- When a file changed on disk after the model read it, the next `Edit` of that file is refused until the model reads
  it again.
- The payload holds `session_id`, `transcript_path`, `cwd`, `hook_event_name`, `tool_name`, `tool_input` and
  `tool_response`.

If the first point holds, today's hooks race. `laws format-hook` rewrites the file while `hook defaults`, `hook shapes`
and `hook idioms` read it, so a law may judge the text before the formatter or after it. A refusal's line number can
point at a line that has since moved.

## 2. The order problem, and the notice

The fixes, the import repairs and the formatter all change the file. The laws judge it. Two orders are wrong:

- **Judge, then fix.** The agent is told about places the fix then removes, and spends a turn on them.
- **Fix and format on disk, then judge from disk** (today's order, if the hooks race). The laws may read a half-written
  file, and a kill at the timeout can leave the file fixed but not formatted.

The folded hook does everything in memory and writes once, at the end: read, fix, format, parse, judge, then write.
The laws judge exactly the text that lands on disk, so a refusal's line is the line the agent will read. A kill before
the write leaves the file as the agent left it.

When the written text differs from what the agent wrote, the model must be told. Otherwise its next `Edit` meets a
changed file: if Claude Code refuses that (unverified above), a turn is lost; if not, the edit may not apply. The
notice goes in the same channel the hook already uses:

- With no refusal, it goes in `additionalContext` on standard output, before any idiom hint:

  > This file was changed after your edit: formatted, and 3 places fixed (option-identity 2, test-bodies 1). Read it
  > again before the next edit.

- With a refusal, it goes on standard error before the refusals, as the same sentence, because exit 2 sends only
  standard error to the model.

The counts name the law and how many places. They name no line, because the formatter has moved the lines and a
reader will read the file again anyway. When only the formatter changed the file, the sentence is "This file was
formatted after your edit. Read it again before the next edit." When nothing changed, there is no notice.

This is new: today a format changes the file in silence. The first pull request (section 6) adds no notice, so that
its output stays byte for byte what the three hooks say today.

## 3. The folded command

**Name and place.** `hook edit`, run as `bun run beep hook edit`. It is made in `Hook/Hook.command.ts` beside the
other three with `Command.make("edit")`, so that `askItsCheckout`'s literal search finds it in a checkout that has it.
The `EditHook` LiteralKit in `Hook/Hook.schema.ts` gains `"edit"`; `LawHook` keeps its three. The task goes in a new
`Hook/EditOnce.task.ts`, so that `EditHook.task.ts` stays the three old hooks until they are retired.

**Schema first.** In `Hook/EditOnce.schema.ts`:

```ts
/** What one law did to the edited file in one call. */
export class LawCount extends S.Class<LawCount>($I`LawCount`)({
  law: S.NonEmptyString,
  fixed: S.NonNegativeInt,
  refused: S.NonNegativeInt
}) {}

/** How one call of the edit hook ended. */
export const EditOutcome = LiteralKit(["Passed", "Refused", "Skipped", "Erred"])

/** One rewrite a law proposes: its places' edits, applied whole or not at all. */
export class Rewrite extends S.Class<Rewrite>($I`Rewrite`)({
  law: S.NonEmptyString,
  at: S.NonNegativeInt,
  what: S.String,
  edits: S.Array(S.Struct({ start: S.NonNegativeInt, end: S.NonNegativeInt, text: S.String }))
}) {}

/** What the safe fixes made of one text. */
export class Fixed extends S.Class<Fixed>($I`Fixed`)({
  text: S.String,
  applied: S.Array(Rewrite),
  deferred: S.Array(Rewrite),
  passes: S.NonNegativeInt
}) {}
```

`Rewrite` moves to the laws' harness (`Laws/internal/listed.ts`) once the first fix lands. It is shown here because
the service returns it. The encoded namespaces follow the schema standard and are left out of this sketch.

**The service.** `SafeFixes` is a `Context.Service<SafeFixes, SafeFixesShape>()($I.id("SafeFixes"))` with one
method:

```ts
interface SafeFixesShape {
  readonly fix: (read: { readonly file: string; readonly source: string }) => Effect.Effect<Fixed>
}
```

It never fails and formats nothing:

- Each pass parses the text once, asks every law's `fix` for its rewrites, sorts them by `at`, and applies each one
  whose edits do not overlap one already taken in this pass. A rewrite that overlaps is deferred.
- When anything was applied, the next pass parses the new text and asks again. It stops after a pass with nothing
  applied, or after three passes. `passes` says how many ran.
- `deferred` holds what the last pass could not apply.
- Edits are applied latest first, as `editedText` in `internal/importPathsCode.ts` already does, so earlier offsets
  stay true.

A fix that fails (a defect in a law's `fix`) drops that law's rewrites for the call. The hook records it as `Erred`
for that law; it is never a failure of the call.

Deferring an overlap to the next pass refines the decision's words, which say an overlap leaves the file as
formatted. Since every rewrite is safe on its own, any number of passes keeps behaviour, and the second pass sees the
first's output as an ordinary file. This is under Needs Benjamin.

The live layer is built from the list of laws that have a `fix`. A test layer takes a list of plain functions.

**The sequence of one call.**

1. Decode the payload with `FormatHookInput`. Resolve the file and its checkout as `editedIn` does. If the file is in
   another checkout, ask that checkout for `hook edit`, and fall back to its `hook defaults`, `hook shapes` and
   `hook idioms` plus its `laws format-hook` when it has no `edit`.
2. Read the file once: `source`.
3. If it is a code file within the source budget (`unreadable` in `internal/budget.ts`), run `SafeFixes.fix` to get
   `fixed.text`. Otherwise `fixed.text` is `source`.
4. Repair the imports on that text (`repairCode`, `repairPaths`), as rewrites of the same pass shape.
5. Format with oxfmt on standard input, `--stdin-filepath=<file>`, as `formattedAs` in `Laws/Encoded.check.ts`
   already does. The result is `final`.
6. Parse `final` once. Give the one tree and text to every law of the three old hooks and to the hints.
7. Write `final` to the file, only if it differs from `source` and the file on disk still equals `source`. When the
   file changed under the hook (another edit, another tool), write nothing, and say so in the record.
8. Print: the notice and refusals on standard error with exit 2, or the notice and hints in `additionalContext` with
   exit 0.
9. Append the record line (section 5).

**Function changes**, so that one tree serves every law. Each is a split of a reading from its file read, and each old
caller keeps working:

| Today | Becomes |
| --- | --- |
| `listedLawOf({ spec, only })` lists git and reads the file per law | `listedVerdict({ spec, read, program, ledger })` on a given tree. The reach check (`leftOut`, `leavesHashedKit`, `readsFile`) becomes one predicate on the path, with no git listing. `listedLawOf` calls it. |
| `defaults([file], …)` lists every file and checks each exists | `defaultsOfOne({ file, source, program, baseline })`, on `readDefaults`'s reading given a tree. The baseline and the base commit's text are read once per call. |
| `sweepFiles([file])` reads the ledger and parses per spec | the nine specs' `offsets` run on the one tree through `listedVerdict` |
| `unionsFiles([file])` → `readUnions({ file, source })` | `readUnions` given a tree. `declaredWords` may still read other files; that stays. |
| `readSwitches` → `readStatements` with its own parse | `readSwitches` given a tree, through `inTree` |
| `filterIdiomHints`, `temporalIdiomHints` through `parseIdiomSource` | given a tree. `parseIdiomSource` parses `.js` as TypeScript, and `parsedAs` does not, so the hint functions get a tree parsed the same way, or they keep their own parse for `.js` only. |
| `repairCode`, `repairPaths` return text | also return their edits as `Rewrite`s, so the applier can refuse an overlap |

Two oxlint fixers that `lint:fix` runs, `type-imports` and `sort-imports` (`LintFix.schema.ts`), are processes. The
hook runs neither. Running them would add two process starts to every edit. Porting them as span fixes on the tree is a
later step and is not in this goal.

**Exit-code parity.** The folded hook exits 2 exactly when one of the three hooks would have, on the same final text.
Its standard error is their refusals joined in the order defaults, shapes, idioms, after the notice. Otherwise it
exits 0, with the idiom hints in `additionalContext` exactly when `hook idioms` would have printed them, after the
notice. It never exits with any other code.

## 4. Failure rules

The hook never refuses on its own account and never fails
([the decision](../../../explorations/codemods/decisions/2026-12-05-one-edit-hook-parses-once.md)). Each case below
ends in exit 0 with nothing said, or in what the laws say:

| What goes wrong | What the hook does |
| --- | --- |
| The payload does not decode, or names no file | nothing, exit 0, record `Skipped` |
| The file is gone, outside a checkout, or not a code file | formats it if oxfmt formats that ending (the format hook's endings), else nothing. Exit 0, record `Skipped`. |
| The text is over the source budget | no fixes. Format and judge as today, where the laws say `Unread` themselves. |
| The text does not parse | no fixes. Format and judge as today, where the laws report the place they could not read. |
| A law's `fix` dies | that law's rewrites are dropped; the rest apply. Record `Erred` for that law. |
| oxfmt fails (a syntax error it cannot format, or no binary) | `final` is the fixed text, unformatted, when it parses; otherwise `source`. This is the one open choice of this table, under Needs Benjamin. |
| A law fails on its own account while judging | it says nothing, as `lawWords` does today |
| The file changed on disk between the read and the write | nothing is written. The laws' verdict on `final` is not printed, because it is not the file's text; the next edit's hook judges again. Record `Skipped`. |
| The hook nears its timeout | an internal deadline of 15 s, under the settings' 20 s. Past it, the hook stops before the write, prints nothing and exits 0. Today a kill gives a non-2 code, which shows an error to the person. |
| Anything else | caught at the top, as `fromHere` does: exit 0, record `Erred` |

## 5. The record line

[The decision](../../../explorations/codemods/decisions/2026-12-05-the-hook-records-counts-in-a-local-file.md): one
line per call in a local, git-ignored file, holding counts, with no code and no path.

The schema, `EditRecord`, in `Hook/EditOnce.schema.ts`:

| Field | Type | What |
| --- | --- | --- |
| `v` | `1` | the line's version |
| `at` | ISO date-time | when the call began |
| `hook` | `"edit"` | which hook wrote it, so a later fold can share the file |
| `commit` | short hash, optional | `HEAD` of the checkout, read from `.git` files, never by running git |
| `ending` | LiteralKit of the endings | `.ts`, `.tsx` and the others; never the path |
| `outcome` | `EditOutcome` | `Passed`, `Refused`, `Skipped` or `Erred` |
| `passes` | non-negative integer | `Fixed.passes` |
| `deferred` | non-negative integer | the overlaps left |
| `laws` | array of `LawCount` | only the laws that fixed or refused something |
| `ms` | struct | `read`, `fix`, `format`, `parse`, `judge`, `write` and `total`, whole milliseconds |

There is no path, no file name, no line, no rule text and no code. The ending and the law names are the only words.

**Where.** Two places will do:

- `<git common dir>/beep/edit-hook.ndjson`, for example `.git/beep/edit-hook.ndjson` in the primary clone. Every
  worktree writes to the same file. It survives removing a worktree, git never tracks it, and it needs no
  `.gitignore` line.
- `.beep/edit-hook.ndjson` in each checkout, with a `.beep/` line in `.gitignore`. It is easier to find, but it is lost
  with the worktree.

The first is recommended; this is under Needs Benjamin.

**The bound.** One appended write per call, as `CheckRecorder` writes `~/.cache/beep/check-records/<host>.ndjson`.
Past 2 MiB (about 8,000 lines), the file is renamed to `edit-hook.1.ndjson`, replacing the last one, and a new one is
started. That keeps at most about 4 MiB. Writing the record never fails the hook: a failed write is dropped.

A command reads it: `bun run beep hook record`, printing calls, fixes and refusals per law, and the medians of `ms`,
over the last N calls. It belongs to the goal's step 6, not to the first pull request.

## 6. Migration

**The settings.** In `.claude/settings.json`, the four entries under `PostToolUse` `Edit|Write|MultiEdit` become one:

```json
{
  "type": "command",
  "command": "PATH=\"$HOME/.local/share/mise/shims:$PATH\" bun \"$CLAUDE_PROJECT_DIR\"/packages/tooling/tool/cli/src/bin.main.ts hook edit",
  "timeout": 20
}
```

The `Edit|Write` entry for `hook schema-idiom` stays as it is.

**The old commands stay.** `hook defaults`, `hook shapes` and `hook idioms` stay as commands, because an older checkout's
settings and `askItsCheckout` in a newer one call them by name. `laws format-hook` stays, because it is offered to the
kit. They become thin: each runs the same functions `hook edit` uses, on a tree it parses itself. When no checkout in
use still names them, retiring them is a later choice.

**Tests**, under `packages/tooling/tool/cli/test/`, to run in CI:

- `Hook.test.ts`, the settings test, now expects `[hook edit, hook schema-idiom]`.
- A parity test, `EditOnce.test.ts`. On the fixtures that `Hook.test.ts` and `HookCommand.test.ts` already use, `hook
  edit` gives the same exit code and the same standard error as the three hooks run one after another on the
  formatted file, and the same `additionalContext`.
- A "never fails" test: a bad payload, a missing file, a file that does not parse, a `fix` that dies, and an oxfmt that
  fails each end in exit 0 or the laws' exit 2, never another code.
- An idempotence test for `SafeFixes`: on its own output it applies nothing.
- A record test: the line decodes with `EditRecord`, and it contains neither the file's path nor any of its text.
- `HookCommand.test.ts` gains the other-checkout case for `edit`, and the fallback to the three hooks when the other
  checkout has no `edit`.

**Docs rows** to change:

- `docs/commands.md`: the hook rows at lines 332 to 335 and the `laws format-hook` row at 398. This file is
  generated, so the change goes in the command's description, not by hand.
- `docs/laws.md`: lines 213 to 219, 302, 362, 387 to 389 and 409.
- `docs/standards/imports.md:51`.
- `docs/map.md:126`.
- `docs/agents.md`, which has no hook row today; it gains one line saying what runs after an edit.

**The smallest first pull request, with no new fix.** It adds `hook edit` and points the settings at it, and changes
nothing an agent sees:

1. It reads the file once, formats it with oxfmt on standard input, and writes it only if it changed and the file is
   still what was read.
2. It runs the three hooks' unchanged law functions on the formatted file, in the order defaults, shapes, idioms.
3. It prints what they print, with no notice.

There is no `SafeFixes`, no shared tree and no record. It ships with the settings change, the settings test and the
parity test. It already ends the race and three of four process starts. Sharing the tree is the second pull request,
`SafeFixes` with the import repairs and the notice is the third, the record is the fourth, and each fix lands on its
own after that.

## 7. What to measure, and how

The same measurement as step 3, on the same file and payload, so the two can be read side by side:

- **The file.** `packages/catalog/host/src/ImportStore.adapter.ts` at the commit measured, formatted and breaking no
  law.
- **The payload.** The same as step 3's, `tool_name` `Edit`.
- **The runs.** Ten calls of `hook edit`, one at a time, each under `/usr/bin/time -f '%e %U %S %M'`, with the load
  average written down before and after.
- **For comparison.** Ten calls of the four old commands started at the same moment, as Claude Code is believed to
  start them, timed as one, with the largest resident set summed. Step 3 timed them one after another; both figures
  are given.
- **A second file that breaks a law**, written beside the first and deleted after, as step 3 did. It shows that `hook
  edit` refuses what the three refused, with the same words.

The result goes in `goals/safe-fixes/history/<date>-the-hook-after-the-fold.md`, in step 3's table.

The command lines, from the primary clone at the commit measured:

```sh
payload='{"hook_event_name":"PostToolUse","tool_name":"Edit","cwd":"'"$PWD"'","tool_input":{"file_path":"'"$PWD"'/packages/catalog/host/src/ImportStore.adapter.ts"}}'
uptime
for i in 1 2 3 4 5 6 7 8 9 10; do
  printf '%s' "$payload" | CLAUDE_PROJECT_DIR="$PWD" PATH="$HOME/.local/share/mise/shims:$PATH" \
    /usr/bin/time -f '%e %U %S %M' bun packages/tooling/tool/cli/src/bin.main.ts hook edit
done
uptime
```

Under the repository's commands-only rule this is a measurement typed at a shell, as step 3's was, not a file
committed. If the measurement is wanted again, it belongs in a command: a new case of `check baseline` beside
`BaselineCase` in `Check/CheckBaseline.schema.ts`, `edit-hook`, which restores the file from git before each run.
On this workstation the measurement runs only with Benjamin's leave, as step 3 did.

The record line gives the same split from real edits once it lands: `bun run beep hook record` gives the median `ms`
per phase over the last N calls.

## 8. Risks

- **Claude Code's semantics are unverified here.** If hooks run one after another, the race of section 1 does not
  exist, and the saving is the sum, not the longest. If an `Edit` after an outside change is not refused, the notice
  only saves a failed edit, not a turn. Before the third pull request, someone should read the hooks page of Claude
  Code's documentation and write down what it says.
- **A fix the agent did not expect.** The file on disk differs from what the model wrote. The notice is the remedy.
  An agent that ignores it and edits from memory makes an edit that does not apply.
- **Parity drifts.** The thin old commands and `hook edit` must stay one code path. The parity test holds them
  together.
- **One process holds more memory.** The largest of today's four was 171 MiB. One process that loads oxfmt's binding
  and every law may hold more than any one of them, though less than the sum.
- **oxfmt on standard input differs from oxfmt on a file.** `--stdin-filepath` should pick the same config and
  ignores. `laws encoded` already relies on this, but the format hook does not. The parity test must include a file
  oxfmt changes, and one under an `.oxfmtrc` ignore.
- **The `.js` parse.** The hints parse `.js` as TypeScript and the laws do not. Sharing one tree must not change what
  either says about a `.js` file.
- **Another checkout.** A checkout with an older `Hook.command.ts` has no `edit`. The fallback covers it, at today's
  cost.

## Needs Benjamin

1. **The vendored places of `option-identity`.** 14 of the law's 37 ledger places are under
   `packages/foundation/ui-system/ui/src/components/`. The brief says "No sweep of the vendored components", and the
   SPEC says the ledger is empty on `main`. Both cannot hold. The fix rewrites all 14 safely.
   - **Leave the vendored folders out of the law and drop those 14 entries (recommended).** This is what was done for
     `readonly` ([the decision](../../../explorations/codemods/decisions/2026-12-05-readonly-leaves-the-vendored-components.md)).
     The vendored code stays as upstream wrote it, and the ledger empties.
   - Sweep them anyway. The ledger empties, the No-go is broken for one law, and the next upstream update brings the
     shape back.
   - Keep them in the ledger, and change the SPEC to "holds only the vendored places". Nothing in the vendored code
     changes; the ledger stays at 14.
2. **The `S` and `P` guard shape of `test-asserts`.** The census missed it: 209 places of
   `expect(S.is(X)(v)).toBe(true)` and the like can become `assertTrue(…)` and `assertFalse(…)` with no change in what
   passes or fails. The `None` fix alone clears 18 of 611.
   - **Add it to step 11 with the `None` shapes (recommended).** It is the same kind of edit and import, and it clears
     about a third of the ledger.
   - Leave it out. Step 11 clears 18, and the reviewed sweep keeps the 209.
   - Make it a later goal.
3. **Where the hook's record lives.**
   - **The git common dir, `.git/beep/edit-hook.ndjson` (recommended).** One file for every worktree; it survives
     removing a worktree and needs no ignore line.
   - A `.beep/` folder in each checkout, with a `.gitignore` line. It is easier to find, and it is lost with the
     worktree.
4. **What an overlap does, and what a failed format leaves.**
   - **Defer an overlapping rewrite to a next pass, up to three, and on an oxfmt failure keep the fixed text when it
     parses (recommended).** Each rewrite is safe alone, so any number of passes keeps behaviour, and a failed format
     does not throw away safe fixes.
   - Apply no rewrite of a law that overlaps another, as the decision's words say, and on an oxfmt failure write
     nothing.
