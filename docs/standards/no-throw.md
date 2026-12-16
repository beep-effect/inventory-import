---
type: Standard
title: No throw statement
description: Code that can fail is an Effect, or a Result or an Option outside one, never a throw statement, in every code file and in the examples of doc comments; a test double that must fail as the platform does calls the one helper; a check that reads every file's syntax tree holds it, with what it does not read and why.
tags: [effect, engineering]
status: draft
reach: offered to beep-effect
---

No `throw` statement is written, whatever it throws: a global `Error`, a tagged error, a squashed cause. My rule,
2026-11-29, the twin of [no try statement](no-try.md): a throw hides what can fail from the type as a `try` does. A
caller sees a value, and the failure arrives as a defect nobody named.

The Effect language service does not hold this. `globalErrorInEffectFailure` refuses the global `Error` in an Effect's
failure channel, and `globalErrorInEffectCatch` refuses it as what a `catch` callback returns; no rule of @effect/tsgo
(0.74.1, the newest when this was written) reads a `throw` in plain code, so
`throw new Error("configureCatalog was not called …")` in a function passed every check. This law does.

## What to write instead

- **Inside an Effect**, `Effect.fail` with a tagged error a caller can act on, or `Effect.die` with one for a
  programming mistake; `Effect.filterOrFail` for a value that must hold:

  ```ts
  const ok = Effect.filterOrFail(answer, (response) => response.ok, () => SessionUnreadable.make({}))
  ```

- **Outside an Effect**, a `Result` when the failure says something, an `Option` when only "it did not work" matters,
  returned to the caller, who decides: `apiPrefixOf()` answers `O.Option<string>`, the stylesheet walk answers its
  files or its `problem`.
- **At a Promise boundary**, `runtime.runPromise`, which rejects with the squashed cause as the code did by hand.
- **Before something is set up**, a stand-in whose every use fails through its own channel: the catalog's runtime
  before `configureCatalog` is a `ManagedRuntime` whose layer dies with `CatalogUnbound`, so a call rejects, a fork
  dies and a run ends in that defect (`packages/catalog/web/src/Catalog.runtime.ts`).
- **In a build plugin**, the plugin API's own failure: Vite's and Rollup's `this.error(message)` in a hook.
- **In a first-party executable**, return an expected failure to `runMain`. Its default teardown sets the status.
  When the failure needs a specific status, carry it on the typed failure with `Runtime.errorExitCode`. A custom
  teardown is appropriate when the status depends on the whole `Exit`.
  [Exit-code decision](../../explorations/ideal-architecture/decisions/2026-12-05-process-exits-teardown.md).
  `bun run beep laws process-exits` refuses `process.exit` and a write to `process.exitCode` in any first-party code
  file ([laws](../laws.md)).
- **In a test**, the test runner's own: `assertTrue(S.is(X)(value), "…")` from `@effect/vitest/utils` narrows as the
  throw did, and `fail("…")` from there ends a test with words.
- **A test double that must fail as the platform does** (a `localStorage` that refuses with a `SecurityError`, a
  `fetch` that fails at once, a callback that throws) calls `throwInTest` from `@beep/test-throw`, the one function
  that throws:

  ```ts
  import { throwInTest } from "@beep/test-throw"

  const refused = (): never => throwInTest(new DOMException("The operation is insecure.", "SecurityError"))
  ```

Building an `Error` without throwing it passes: a test's `Effect.die(new Error("boom"))`, or a transport error's
`cause: new TypeError("Failed to fetch")`.

## The check

`bun run beep laws throw`, part of `bun run check` and `bun run check:full`. It reads the
syntax tree of every code file git would commit (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`),
wherever it is, a file in a new folder too, and the code examples of doc comments, read as `try:check` reads them
(the reading is shared, `internal/tryCode.ts`), and refuses each `throw` statement at its line, with what to write
instead. It also refuses `@beep/test-throw` named by a file that is no test (under a `test` folder, or named
`*.test.*`): only a test double may throw, and only through it.

What passes: a generator's `.throw` method, an `Error` built and not thrown, and the word in a name, a key, a string
or a comment.

Nothing turns it off. It reads no configuration, no ledger and no comment that excepts a file or a line, and it
refuses a comment that would turn a linter's rule against `throw` off: `oxlint-disable` or `eslint-disable` that
names `no-throw-literal`, `only-throw-error`, `no-restricted-syntax`, a rule named `no-throw…`, or no rule at all.

## What it does not read

Each by name in the law (`throwLeftOut`) and in the line it prints each time it runs, by my decisions of 2026-11-29
(explorations/ideal-architecture/DECISIONS.md, "no `throw` statement, repository wide"):

- **`.agents/`** and **`scratchpad/`**, as for [no try statement](no-try.md).
- **`packages/foundation/ui-system/ui/src/components/`** and **`packages/foundation/ui-system/ui/src/hooks/`**, the vendored kit: their throws (`useX must be used within <Provider>`) fire only on a mistake the first render
  shows.
- **`packages/foundation/modeling/utils/src/Defect.ts`**, the local helper that raises a tagged error when a kit builder receives an invalid declaration. Every other vendored file is read, so a throw a later `bun run beep vendor sync` brings in is refused
  (explorations/ideal-architecture/decisions/2026-11-29-the-throw-law-reads-the-vendored-kit.md).
- **`packages/foundation/testing/test-throw/src/throwInTest.ts`**, the helper's file, which holds the one throw.
