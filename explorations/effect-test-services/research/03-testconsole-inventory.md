---
type: Research
title: "TestConsole: an inventory of places to use it"
description: "17 places to use effect/testing/TestConsole: 2 tests that capture output by hand (A), 10 places where output is printed through Console or Effect.log and nothing asserts it (B), and 5 that need a code change first (C). Of the 76 effect/cli commands with a handler, 4 have a test that reads what they print."
from: explorations/effect-test-services
---

# TestConsole: an inventory

Swept `apps/` and `packages/` on the worktree at `0729900d` (source and tests, no `node_modules`, `dist`, `generated`
or vendored kit) for every signal in the TestConsole table of [01](01-the-three-modules.md). Each hit was read and
classified. Nothing was run except one probe of the installed `effect` 4.1.7 (TO-14). Throughout, "not run" means
the claim comes from reading the code and was not seen in a test run.

## Summary

| Class | Count | What it means |
| --- | --- | --- |
| A | 2 | A test captures log lines with a hand-made `Logger.make` sink |
| B | 10 | Code prints through `Console`, `Effect.log*` or `effect/cli`, and nothing asserts what it prints |
| C | 5 | TestConsole cannot reach the output until the code changes |
| D | 15 rows | Looks like a signal, but TestConsole is the wrong tool |

**The command census.**

- 36 files end `.command.ts` under `apps/` and `packages/`. 16 of them are `@alchemy.run/domain` `Domain.Command`
  blocks (`packages/catalog/domain` 15, `packages/usage/domain` 1), not CLIs. 20 are files of `@beep/repo-cli`,
  mounted on the one CLI entry in the tree, `packages/tooling/tool/cli/src/bin.main.ts`: 18 `effect/cli` modules,
  plus `Check/CheckAffects.command.ts` and `Check/CheckChanged.command.ts`, which hold the plain `Effect.fn` handlers
  that `Check.command.ts` mounts. The app's
  CLI (`apps/inventory/cli`) does not exist yet. The ontology still runs two scripts (TO-16).
- The 20 files make 90 commands: 14 groups and 76 with a handler (75 leaves, plus the `schema-idioms` group, which
  prints its usage).
- How they print. 61 leaves go through `emit` (`src/Report.schema.ts:101`): the rule returns typed findings, `render`
  turns them into lines, and `emit` sends each line to `Console.log` or `Console.error`. 13 leaves and the
  `schema-idioms` group print with `Console.*` themselves: `check run`, `check changed`, `check affects`,
  `decisions list`, `infra setup`, `infra export`, the three `pr` commands, `schema-idioms index`, `lookup` and
  `hint`, and `laws scripts-hook`. `mutants` uses `emit`, and also prints progress through a `said` callback.
  `hook bash` writes bytes through `Stdio`. The CLI source has no raw `console.*` and no `process.stdout.write`; the
  only `console.log` hits are in doc comments (`src/commands/Vendor/VendorSubset.data.ts:143`).
- Tests. Only two command files are imported by a test. `SchemaIdiomsCommand.test.ts` runs the `schema-idioms`
  command with `Command.runWith` and asserts what it printed through TestConsole: 4 handlers. `CheckSummary.test.ts`
  imports `checkRun` through `Check.command.ts` and asserts exit codes, not output. A third file is reached through
  a subprocess: `Release.test.ts:1206` runs `bin.main.ts release verify-head` and asserts the exit code and the
  output file. Below the commands, most rules have tests. 43 of the 72 test files in the CLI's `test/` read a
  rule's rendered lines through `printed` (`test/support/tree.ts:76`) or the rule's sentence function, so the words
  are pinned without a console. `emit` itself, which every one of the 61 depends on, has no test.
- How output-bearing tests run. In the CLI's tests there are 616 `it.effect` call sites, 3 `it.live` (all in
  `Vitest.test.ts`) and 249 plain `it` (the pure sentence and render tests). In the whole tree there are about 1,868
  `it.effect`, 243 `it.live` and 1,216 plain `it` (counted by pattern). The two tests that read TestConsole today both
  use `layer(...)` with `it.effect`: `SchemaIdiomsCommand.test.ts` and `apps/inventory/test/server/Observability.test.ts`.
  The one console spy, `SayError.test.ts`, is a plain vitest `it`.

## Existing rules, lints and helpers

- **Effect diagnostics `globalConsole` and `globalConsoleInEffect`** are errors in `tsconfig.base.json:154`, in
  every file, tests included. They are turned off for `packages/ui`'s components and hooks
  (`packages/ui/tsconfig.base.json:119`).
- **Laws text.** `docs/laws.md:136` says logs go through `Effect.log`, never `console`.
  `docs/standards/config-and-logs.md:23` says the same for the server; its check is `rg "console\." src/server`.
  The same standard (lines 30–31) asks that a log "names who acted and what failed, never what is secret", checked by
  reading the log of one import and one refused request. No test does that over HTTP (TO-15).
- **No oxlint `no-console` rule** in any `.oxlintrc*`. `vitest.shared.ts` sets no `onConsoleLog` and no `silent`.
- **The CLI's recorded design** (`Report.schema.ts:2-4`): "A rule hands back typed findings ... and never prints;
  ... A test reads the findings, and the same lines the person would." The helper for that is `printed`
  (`packages/tooling/tool/cli/test/support/tree.ts:76`), which renders a `Report` as `out: ...` / `err: ...` strings.
- **A TestConsole helper that lives in one file only**: `consoleMark` and `printedSince`
  (`packages/tooling/tool/cli/test/SchemaIdiomsCommand.test.ts:33`). It marks the line counts before a run and
  reads only what that run printed, which a `layer()` block needs because its context, and so its TestConsole, is
  built once for all its tests. `Observability.test.ts:25` has a small `written` reader and uses
  `buildPerTest: true` instead. Any new command test (TO-4 to TO-6, TO-11, TO-12) would reuse `printedSince`, so it
  belongs in `test/support/`.
- **`docs/building.md:119` ("Tests")** names `TestClock` for anything timed (line 123) and says nothing about output.

Two catches apply to every row below.

1. The default logger writes `Effect.log*` as one console call whose first argument is a prefix:
   `log("[1970-01-01T00:00:00.000Z] WARN (#12):", "message", annotations)`. `logLines` flattens the arguments, so an
   assertion looks for the message with `A.some` or `toContain`, or provides a format logger first. The date is
   fixed under `it.effect` (TestClock at 0); the fiber id is not.
2. `Effect.logError` lands in `logLines`, and a `Debug` line is below the default minimum level, so it is not
   captured.

## A. A test captures output by hand

| id | file:line | what it is | the TestConsole version | size | risk or catch |
| --- | --- | --- | --- | --- | --- |
| TO-1 | `packages/drivers/openrouter/test/OpenRouter.test.ts:79` | `captureWarnings`: a `Logger.make` that keeps `Warn` entries, formatted with `formatStructured`, in a `MutableRef`. Used at lines 271, 355 and 633 to assert "Model call failed" and its `ai.detail` annotation. | `Logger.layer([Logger.consoleStructured])`, then read the objects in `TestConsole.logLines` and filter by `logLevel`. | S | Low gain. The hand-made sink already keeps the level and the annotations as data; TestConsole adds a filtering step and saves about 10 lines. |
| TO-2 | `packages/drivers/better-auth/test/BetterAuth.layer.test.ts:52` | `warningLog`: a `Logger.make` that pushes `Warn` messages into a module-level `Array` (line 51), asserted at line 136 ("warns once"). | Drop the sink. In the same `layer(...)` block, assert that `logLines` holds the `BETTER_AUTH_SECRET is not set` sentence exactly once. | S | The warning is written while the layer is built, so it is captured only if `layer()` builds the layer with its test services merged (it does unless `excludeTestServices`). The module-level array also stops being shared state. |

## B. Printed through `Console` or `Effect.log*`, with no assertion

| id | file:line | what it is | the TestConsole version | size | risk or catch |
| --- | --- | --- | --- | --- | --- |
| TO-3 | `packages/tooling/tool/cli/src/Report.schema.ts:101` | `emit`: the one print path of 61 commands. It sends `out` lines to `Console.log` and `err` lines to `Console.error`, fails with `CheckFailed` when any line is `err`, and returns the count. No test calls it. | One `it.effect`: emit a mix of findings, then assert `logLines` and `errorLines` in order, the `CheckFailed` failure, and the count for an all-`out` report. This covers the stream each line goes to for every rule at once. | S | None. It is the cheapest high-value row: today a swap of the two streams passes every test. |
| TO-4 | `packages/tooling/tool/cli/src/commands/Check/CheckAffects.command.ts:53` | `check affects` prints its sentence, then `run=true` or `run=false` as the last line. CI reads that line as a contract: `.github/workflows/ci.yml:311-312` pipes the output through `tail -n 1 >> "$GITHUB_OUTPUT"`. Only the pure `affectsVerdict` is tested. | `checkAffects({ base, subjects })` on a fixture repository (`inTree` plus `onMain` from `test/support/tree.ts`), then assert that `A.last(logLines)` is `run=true`, and `run=false` for a docs-only change. | M | It needs `git` in the temporary tree, which other CLI tests already use. This row is what keeps a reworded last line from silently switching CI's two-reviewer job off. |
| TO-5 | `packages/tooling/tool/cli/src/commands/Laws/Scripts.check.ts:432` | `scriptsHookMain` (`beep laws scripts-hook`, `Laws.command.ts:136`). It reads the payload through `Stdio`, prints every refusal line to `Console.error` (line 444, `out` lines included), and fails with `HookRefused` (exit 2). This is what Claude Code shows the agent. The tests check `scriptsHook` and the exit code separately (`Scripts.test.ts:300-337`). | Provide a `Stdio` fake with the payload (as `PrHook.test.ts:129` does), run `scriptsHookMain`, then assert that `errorLines` equals the rendered refusal and that it fails with `HookRefused`. Also assert that a `.ts` file prints nothing. | S | None. |
| TO-6 | `packages/tooling/tool/cli/src/commands/Check/CheckRunner.task.ts:101` | When `check run` fails, it prints `\nCheck failures` and then each failure sentence, or the `NoRun` sentence, to `Console.error`. It also has four "could not be saved/pruned/read" lines (lines 77, 97, 113, 124). `CheckSummary.test.ts:222` already runs the failing case under `it.effect`, so the lines are captured, but only the exit code 7 is asserted. | In that test, add: `errorLines` contains `Check failures` and the `NoRun` sentence. | S | None. This is what the person reads when `bun run check` fails. |
| TO-7 | `apps/inventory/src/server/AddressLimit.service.ts:51` | A rate-limit counter that fails logs "The address limit could not be counted; the request went on" with its cause, and lets the request on. `AddressLimit.test.ts:181` runs exactly this case under `it.effect` and asserts only `true`. | Add: `logLines` contains the sentence and the cause (`the binding is down`). | S | None. The line is captured today and goes unread. |
| TO-8 | `apps/inventory/src/server/SameOrigin.layer.ts:50` | `logRefused`, the warning for a refused cross-site write, annotated with `http.origin` and `http.sec_fetch_site`. It is also used by `Model.route.ts:65`. It is exported, and no test calls it. | `logRefused(RequestSource.make({...}))` under `it.effect`, then assert that `logLines` holds the message and an annotations object with the origin and fetch-site and nothing else. This is the standard's "names who acted and what failed, never what is secret". | S | The annotations arrive as one object argument after the message (catch 1). |
| TO-9 | `apps/inventory/src/server/Models.service.ts:149` | When the model Worker cannot be reached, `usageMember` logs "The model's Worker did not answer over the binding" and answers 502. No test covers that path. `ModelGateway.test.ts:108` has the `unreachable` binding and `gatewayOver` (line 113), but tests only `take`. | Over `unreachable`, call `usageMember`, then assert the 502 and that `logLines` holds the sentence and the cause. | M | It needs an `HttpServerRequest` for the call. `ModelGateway.test.ts` already builds one (`answering`). |
| TO-10 | `apps/inventory/src/server/Observability.layer.ts:75` | `logReporter` writes "one line per cause" (a `WeakSet` dedupe, because the HTTP layer can report one cause twice). The standard's check "`LOG_LEVEL=Warn` hides info lines" has no test either: `Observability.test.ts:29` covers only production JSON at `Info`. | In the same file: report one `Cause` twice and see one line; at `LOG_LEVEL: "Warn"`, see an `Info` line dropped; with `production: false`, see the `pretty` default. | S | Use `buildPerTest: true`, as the file already does. |
| TO-11 | `packages/tooling/tool/cli/src/commands/Infra/Infra.command.ts:100` (and `:147`) | When `infra setup` or `infra export` stops, the command prints the stop message to `Console.error` and fails with `CheckFailed`. The tests check `result.stopped` from `setup()` and `databaseDump()` (`InfraSetup.test.ts:715`), not the command. | Run `infraSetupCommand` with `Command.runWith`, the existing `Workstation` fake and a `HOME`, then assert `errorLines` and the `CheckFailed` failure. | M | `setup` reads `USER` and `export` reads `HOME` through `Config`, so the test provides a `ConfigProvider`. Medium value: this is the sentence Benjamin reads when his own setup stops. |
| TO-12 | `packages/tooling/tool/cli/src/Root.command.ts:34` | The root `beep` command. Its `--help` lists its 17 subcommands (14 groups, plus `config-sync`, `mutants` and `version-sync`), and an unknown flag or command prints `effect/cli`'s error to `Console.error`. Nothing checks that a group is mounted, or what a typo prints. | `Command.runWith(rootCommand, { version })(["--help"])`, then `logLines` names every group. Then `["laws", "--nope"]`, and `errorLines` names the flag. | M | `runWith(rootCommand)` needs every service the subcommands ask for (bin.main's `services`), or stand-ins. Parsing alone runs none of them, but the types still ask for them. |

## C. Needs a code change first

| id | file:line | what it is | the TestConsole version | size | risk or catch |
| --- | --- | --- | --- | --- | --- |
| TO-13 | `packages/tooling/tool/cli/src/bin.main.ts:48` | Every command's failure contract: a `RepoError` prints its one sentence (line 48), and a defect prints whole with `Cause.pretty` (line 49), both through `Console.error`. The module runs on import (`BunRuntime.runMain`), so no test can call it. | Move the pipeline before `runMain` into an exported effect (for example `run(args)` in `src/Cli.program.ts`). `bin.main.ts` then runs it, and a test asserts `errorLines` for a `RepoError` (one sentence, no stack) and for a defect. | M | The fast start of `Startup.test.ts` must hold: the new module must not add to what `bin.main.ts` loads at start (that test's note asks for a fast path that loads only the command asked for, if the budget fails). |
| TO-14 | `packages/client/src/SayError.rules.ts:183` | `sayError` logs the raw failure with `Effect.runFork(logOnce(error))` (line 183; `logOnce` is defined at line 164). That fork runs on Effect's default runtime, outside any test fiber, so TestConsole cannot see it. Separately, the nine `vi.spyOn(console, "error")` in `SayError.test.ts` (lines 67, 77, 99, 130, 156, 254, 274, 289, 309) silence nothing. The default logger writes every level, `Error` included, through `console.log` (installed `effect`, `src/internal/effect.ts:6975`). A probe of the installed 4.1.7 confirmed it: `runFork(Effect.logError(...))` made one `console.log` call and no `console.error` call. So the test run prints `[failure]` lines to standard output (not run). "In the console once" has no test. | Either log in the caller's fiber, with a `logFailure` effect run by the atom that shows the error (then TestConsole asserts "once"), or keep the fork and spy on `console.log` (see the question below). | M | 11 source files call `sayError` (17 mention it). Moving the log changes where it runs for each of them. |
| TO-15 | `apps/inventory/test/server/support/app.ts:256` | The app's loggers (`Observability.layer`) run inside `HttpRouter.toWebHandler`'s own runtime (`App.layer.ts:211`), so the app's logs go to the real console, never to the test's TestConsole. The harness keeps them down with `LOG_LEVEL: "Warn"` (`app.ts:77`, "quiet logs"). The warnings still print unread: the three refused writes of `Security.test.ts:112`, the 429s of `AddressLimit.test.ts:131`, and the sign-in refusal of `packages/access/host/src/SignIn.route.ts:103` (not run). | In `TestFetch.layer`, read the building fiber's `Console.Console` and give it to the app layer with `Layer.succeed(Console.Console, ...)`. Server tests then stop printing, and can assert that a refused request's log names the origin and no secret, and that a request that dies is reported once with its cause (both checks in `config-and-logs.md`). | M | One change reaches every server test file. Inside a `layer()` block the lines carry over between tests, so use `printedSince` or `buildPerTest`. |
| TO-16 | `packages/ontology/scripts/write.ts:39` | `ontology:write` prints `wrote ...: N triples`, and `reason.ts:182-184` prints `reason OK` or `reason FAIL`. Both go through `Console`, but each module runs on import and has no test. | When `goals/commands-only` wave 5 moves them to `packages/ontology/src/bin.main.ts`: `Command.runWith(write)`, then assert that `logLines` names the three files and that a second run prints the same. For `reason`, assert the FAIL sentence for a refusal. | M | It comes with the port. `reason` needs Java, so only its refusal path is a fast test. |
| TO-17 | `apps/inventory/scripts/migrate-local.mjs:38` | 10 app scripts print with raw `console.*` (`migrate-local.mjs` also uses `process.stderr.write`, lines 38-42 and 63-64). They are outside Effect altogether and held by the scripts ledger. | `goals/commands-only` waves 2–3 port each one to the app's CLI. The SPEC requires a proof of standard output, standard error and exit code per port, and a TestConsole test of the new command keeps that proof (see the question below). | L | The port is the work. The TestConsole test is a small part of it. |

## Not opportunities (D)

| file:line | signal | why not, in five words |
| --- | --- | --- |
| `packages/catalog/domain/src/Import/commands/ConfirmImport.command.ts` and the other 15 `Domain.Command` files | `*.command.ts` | domain blocks, not CLI commands |
| The 43 rule tests through `printed` (`test/support/tree.ts:76`) | output asserted without a console | words already pinned; TO-3 suffices |
| `packages/tooling/tool/cli/test/PrHook.test.ts:129`, `SchemaIdiomsHook.test.ts:178` | hand-made `Stdio` capture | bytes through Stdio, not Console |
| `packages/tooling/tool/cli/test/Mutants.test.ts:228` (`said` of `Mutants.command.ts:57`) | `MutableRef` line recorder | keeps out/err order interleaved |
| `packages/tooling/tool/cli/test/InfraSetup.test.ts:171`, `DatabaseDump.test.ts:105` | `say` recorded by a fake | says interleaved with asks, runs |
| `packages/tooling/tool/cli/test/Startup.test.ts:31`, `Release.test.ts:1206` | runs `bin.main.ts` | child process, exit code, timing |
| `packages/tooling/tool/cli/test/Vitest.test.ts:25`, `Try.test.ts:86`, `Scripts.test.ts:73`, `packages/foundation/modeling/utils/test/HostProcess.test.ts:62` | `console.log` in a test | fixture text or child process |
| `packages/tooling/tool/cli/src/commands/Check/CheckChanged.command.ts:85` | `Console.log(plan.sentence)` untested | plan tested purely; handler needs turbo |
| `Decisions.command.ts:27`, `Pr.command.ts:16`, `Infra/Workstation.service.ts:126` | `Console.log` of lines | forwards already-tested lines verbatim |
| `packages/catalog/host/src/ItemStore.adapter.ts:529`, `apps/inventory/src/server/Telemetry.layer.ts:265` | `Effect.logDebug` | below default level; nobody reads it |
| `apps/inventory/src/server/App.layer.ts:184` | `logError` with no test | the fault needs injecting first |
| `apps/inventory/src/web/web.main.tsx:34`, `src/web/lib/Settings.config.ts:29`, `src/web/lib/Otlp.layer.ts:60`, `src/web/components/app/SignedIn.component.tsx:59` | `Effect.log*` in the browser | browser runtime, developer console only |
| `packages/ui/src/hooks/use-data-table.ts:187`, `packages/ui/src/components/data-table/data-table-slider-filter.tsx:94` | `Effect.runSync(logWarning)`, raw `console.warn` | React render, development-only warnings |
| `Release.command.ts:59` (`verify-head --output`) | CI reads its result | contract is a file, not console |
| `Observability.test.ts:25`, `SchemaIdiomsCommand.test.ts:33` | `TestConsole` | already uses it |

## Open questions for Benjamin

1. **Where is a command's printed output tested?**
   - Recommended: at the seams only. One test of `emit` (TO-3), plus a TestConsole test for each command that prints
     outside `emit` (TO-4 to TO-6, TO-11, TO-13). The rules keep their pure `render` tests. Reason: `render` already
     pins every word of 61 commands; the seams are where nothing is checked today, and this is about eight tests.
   - Every command gets a `Command.runWith` test that reads TestConsole. This also catches flag wiring, but it is about
     75 tests, each building `Repo` on a temporary tree.
   - Leave it: only `schema-idioms` reads its own output.
2. **Should the app's logs reach TestConsole in server tests (TO-15)?**
   - Recommended: yes. `TestFetch` gives the app the test's `Console`. Server test runs stop printing warnings, and the
     standard's checks on a refused request's log and a dying request's single report become tests. This is one
     change, in the shared harness.
   - No. Keep `LOG_LEVEL: "Warn"` and test only exported log functions directly (TO-7, TO-8). Nothing about logging is
     checked through HTTP.
   - Silence them with `LOG_LEVEL: "None"` in the harness. The runs are quiet, and no log is ever asserted through HTTP.
3. **`sayError`'s log (TO-14): the nine `console.error` spies silence nothing, and "once" is untested.**
   - Recommended: keep the fork for now, and change the spies to `console.log` and assert one call where the test
     means "once". Reason: one test file, no change to the 11 callers, and the claim gets a check.
   - Move the log into the caller's fiber (a `logFailure` effect run by the atom that shows the error). Then
     TestConsole reaches it and nothing escapes the test's services, but every caller changes.
   - Leave it: the test output keeps its `[failure]` lines, and the dead spies stay.
4. **Should each `commands-only` port keep its output proof as a TestConsole test (TO-16, TO-17)?**
   - Recommended: yes. Each ported command gets a `Command.runWith` test of what it prints for each failure its proof
     compared. Reason: the SPEC asks a test of every command, and its non-goals freeze "what it prints when it
     fails", which only such a test holds after the script is deleted.
   - No. The proof recorded in `PLAN.md` is enough, and the tests cover the logic only.
