---
type: Research
title: "TestClock, TestConsole and TestSchema: what they do and how to spot a place for them"
description: "The API and behaviour of effect/testing/TestClock, TestConsole and TestSchema as installed here (effect and @effect/vitest 4.1.7), checked against the Effect reference checkout at ddc5b589c6, with the code patterns that signal an opportunity and the cases where each is the wrong tool. The briefing the inventory agents read."
from: explorations/effect-test-services
---

# The three modules

Read from `~/YeeBois/references/effect/effect/packages/effect/src/testing/` at `ddc5b589c6` and compared with
`node_modules/effect/src/testing/`. Installed: `effect` 4.1.7, `@effect/vitest` 4.1.7, `vitest` 5.1.2. Each module is
imported whole from its own path (`import * as TestClock from "effect/testing/TestClock"`), per
`docs/standards/effect-imports.md`. TestConsole and TestSchema are marked unstable (`@stability unstable`). TestClock
is marked stable.

## What `@effect/vitest` already gives a test

- `it.effect` runs the test with `TestEnv = Layer.mergeAll(TestConsole.layer, TestClock.layer())`
  (`@effect/vitest` `src/internal/internal.ts:68`, `:490`). So in every `it.effect` test **time is already frozen at 0
  and console output is already captured**, whether the test knows it or not.
- `it.live` gives neither: the real clock and the real console.
- `it.layer(L)` merges `TestEnv` unless `excludeTestServices: true`. Its context is built once for the block, so
  captured console lines carry over between the block's tests unless `buildPerTest: true`.
- A plain `it(...)` that calls `Effect.runPromise` gets neither.

## TestClock

A `Clock` whose time moves only when the test says so.

- `TestClock.adjust(duration)`: moves time forward and runs every sleep due by then, in order.
- `TestClock.setTime(millis)`: jumps to an absolute time.
- `TestClock.withLive(effect)`: runs one effect on the real clock.
- `TestClock.layer({ warningDelay? })`: for providing it by hand. `make` alone leaves out the tracking scheduler.
- Not installed: `stateUnsafe()` (in the reference, absent from 4.1.7).

Follows the test clock, because it reads `Clock`: `Effect.sleep`, `Effect.delay`, `Effect.timeout`, `Schedule` and so
`Effect.retry` and `Effect.repeat`, `Clock.currentTimeMillis`, `DateTime.now`, `Stream.debounce`, `Cache` time to
live.

Does not follow it: `Date.now()`, `new Date()`, `setTimeout`, `performance.now()` and `DateTime.nowUnsafe`.

The pattern is fork, adjust, join: a sleep in the test's own fiber hangs the test, since nothing moves the clock.
If the test has not moved the clock yet, after `warningDelay` (1 second of real time by default) it logs "A test is
using time, but is not advancing the test clock" to the real console. Once the test has called `adjust` or
`setTime`, a later hang prints no warning.

```ts
const fiber = yield* work.pipe(Effect.delay("10 hours"), Effect.forkChild)
yield* TestClock.adjust("9 hours")   // fiber still waiting
yield* TestClock.adjust("1 hour")    // fiber done
yield* Fiber.join(fiber)
```

Signals of a place for it:

| Signal | Pattern to search |
| --- | --- |
| A real wait in a test | `setTimeout`, `new Promise(.*setTimeout`, `Effect.sleep` under `it.live` or plain `it` |
| Vitest's fake timers | `vi\.(useFakeTimers\|advanceTimersByTime\|setSystemTime\|runAllTimers)` |
| Time read outside `Clock` in code | `Date\.now\(\)`, `new Date\(\)`, `performance\.now\(\)`, `DateTime\.nowUnsafe` |
| A hand-made clock port | `now: \(\) =>`, `nowFn`, `getNow`, a `Clock`-like service of our own |
| Timing logic with no test of the time | `Effect\.(retry\|repeat\|timeout\|delay)`, `Schedule\.`, `timeToLive`, `expires`, `ttl`, `debounce`, `throttle` |
| A test that asserts on a real timestamp | `expect.any(Date)`, `toBeGreaterThan(.*Date`, `createdAt` compared loosely |

Wrong tool for: a real elapsed-time measurement; a test against a real database, network or Worker runtime whose own
timers must run; a pure function that takes the time as an argument (pass the value).

## TestConsole

A `Console` that records every call instead of printing.

- Readers, each `Effect<ReadonlyArray<unknown>>`: `TestConsole.logLines`, `errorLines`, `warnLines`, `infoLines`,
  `debugLines`, `traceLines`.
- `TestConsole.layer`: for providing it by hand.
- A reader returns the parameters of every call, flattened in order: `log("a", {k: 1}); log("b")` reads
  `["a", {k: 1}, "b"]`. Call boundaries are lost. `group`, `table`, `dir` and the rest are recorded with no reader.

Captured: `Console.*`; `Effect.log*` with the default logger (**`Effect.logError` lands in `logLines`**, not
`errorLines`); the console loggers (`consolePretty`, `consoleJson`, `consoleStructured`, `consoleLogFmt`);
`effect/cli` help and version (through `Console.log`); on an invalid invocation, the help through `Console.log` and
the errors through `Console.error`; user errors (`Console.error`).

Not captured: raw `console.*`, `process.stdout.write`, a logger that never reads the `Console` reference (tracer,
OTLP, a custom `Logger.make` sink), and `Prompt` rendering, which goes to `Terminal.display`.

`Console.Console` is a reference whose default is the real console, so a test that forgets the layer fails nothing:
it prints.

```ts
yield* Command.runWith(command, { version: "1.0.0" })(["--nope"]).pipe(Effect.ignore, Effect.provide(NodeServices.layer))   // NodeServices from @effect/platform-node; its layer does not replace Console
const stderr = yield* TestConsole.errorLines
assert.isTrue(stderr.some((line) => String(line).includes("Unrecognized flag")))
```

Signals of a place for it:

| Signal | Pattern to search |
| --- | --- |
| A console spy | `spyOn\((globalThis\.)?console` |
| Output captured by hand | `process\.(stdout\|stderr)\.write`, `stdout.write =` |
| Raw console in Effect code | `console\.(log\|error\|warn\|info)\(` outside tests |
| A hand-made console fake | `provideService\([^)]*Console`, `Object.create(console)` |
| A command test that reads no output | `Command\.run(With)?\(` in a test with no `TestConsole` |
| A log nobody asserts | `Effect\.log(Error\|Warning\|Info)?\(` whose test reads no `logLines` |
| A test that turns logging off | `Logger\.layer\(\[\]\)`, `MinimumLogLevel.*None` |

Wrong tool for: bytes on a stream, exit codes, a child process's output, prompts; anything needing call boundaries;
an OTLP or file logger.

## TestSchema

Assertions for one schema: what it decodes, what it encodes, what it rejects and with which words, and a generated
round trip. It throws through `node:assert`, not vitest's `expect`. It needs no `fast-check`: generation is Effect's
own `effect/Arbitrary`.

- `new TestSchema.Asserts(schema)`.
- `.decoding({ parseOptions? })` and `.encoding(...)`: `succeed(input, expected?)`, `fail(input, message)`, the
  `succeedEffect` and `failEffect` forms, and `provide(key, impl)` for a schema that needs a service.
- `.make(options?)`: the same four for `Schema.make` (constructor defaults and checks).
- `.verifyRoundTrip(options?)` and `.verifyRoundTripEffect(options?)`: for generated values of the decoded type,
  encode then decode and compare with `Schema.toEquivalence(schema)`. Default 100 runs (the built-in default;
  `Arbitrary.configureGlobal` can change it). The options are `Arbitrary.CheckOptions`: `runs`, `seed`, `size`,
  `concurrency`, `maxDiscards`, `maxShrinks`, `replay`. It does not check the other direction (decode then encode of a wire value).
- `.arbitrary().verifyGeneration(options?)`: every generated value passes `Schema.is(schema)`.

The plain forms of `decoding()`, `encoding()`, `make()` and `verifyRoundTrip` return promises (await them in a plain
`it`). `arbitrary().verifyGeneration` is synchronous, returns `void` and defaults to 20 runs. The `Effect` forms run in the caller's fiber, so inside
`it.effect` they see the test clock; a mismatch is a defect, not a failure.

**`fail` compares the whole message exactly** with `SchemaIssue.defaultFormatter`: `Expected string`,
`Expected a value greater than 0`, or with a path, ``Missing key\n  at ["b"]["c"]``.

```ts
const asserts = new TestSchema.Asserts(S.FiniteFromString.check(S.isGreaterThan(0)))
await asserts.decoding().succeed("1", 1)
await asserts.decoding().fail("-1", "Expected a value greater than 0")
await asserts.verifyRoundTrip({ runs: 20, seed: "lossless" })
```

Limits: an opaque declaration with no `toCodecArbitrary` annotation cannot be generated ("Unable to derive an
arbitrary for ..."); a strict custom filter with no `arbitraryConstraint` annotation exhausts the generator; a
normalising codec (trims, lower-cases) fails the round trip by design.

Signals of a place for it:

| Signal | Pattern to search |
| --- | --- |
| A round trip written by hand | `encode...` then `decode...` in a test, `S\.toEquivalence\(` |
| Decode then compare | `S\.decode(Unknown)?(Effect\|Result\|Option\|Exit\|Sync)\(` followed by `expect(...).toEqual` |
| A rejection whose words nobody checks | `\.toThrow\(\)`, `isNone\(S\.decodeUnknownOption`, `S\.is\(X\)\(...\)\)\.toBe\(false\)` |
| A property that only re-checks the schema | `it(\.effect)?\.prop\(` whose body is `S.is(` |
| A codec with no round-trip test at all | `S\.decodeTo\(`, `SchemaTransformation\.`, `S\.declare\(` in source, then look for its test |
| A constructor-default test by hand | `\.make\(\{` then `expect` |

Wrong tool for: a law about a domain function (totals, idempotence): that is `it.prop`; a decode that is a step of
a larger scenario; a codec that is lossy on purpose (use `decoding()` and `encoding()`, never the round trip).
