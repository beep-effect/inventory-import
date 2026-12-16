import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertFalse, assertInstanceOf, assertTrue, assertUndefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import {
  CommandFailedError,
  CommandFailureKind,
  CommandOutput,
  CommandOutputError,
  CommandOutputKind,
  Run,
  RunOptions
} from "@beep/commands/Run"
import type { ScriptCompletion, SpawnScript } from "@beep/commands/ScriptedSpawner"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

import { OutputTooLarge } from "../src/internal/capture.ts"
import { $I } from "../src/internal/identity.ts"

const tool = ChildProcess.make("tool", [])

/** One byte of output, on each stream in turn. */
const oneByteScripts: ReadonlyArray<ScriptCompletion.Encoded> = [{ stdout: "x" }, { stderr: "x" }]

/** A program that needs a spawner, and the script answering its spawns. */
interface Scripted<A, E, R> {
  readonly program: () => Effect.Effect<A, E, R>
  readonly script: SpawnScript
}

/** Runs the program against a scripted spawner. */
const withScript = <A, E, R>(
  scripted: Scripted<A, E, R>
): Effect.Effect<A, E, Exclude<R, ChildProcessSpawner.ChildProcessSpawner>> =>
  scripted.program().pipe(providedBy(ScriptedSpawner.make(scripted.script).layer))

/** Whether an optional captured stream mentions the text. */
const mentions =
  (stream: string | undefined) =>
  (text: string): boolean =>
    O.exists(O.fromUndefinedOr(stream), Str.includes(text))

/** The decoded payload of the Run.json tests. */
class Info extends S.Opaque<Info, { readonly brand: unique symbol }>()(
  S.Struct({ version: S.String }).pipe($I.annotate("Info", { description: "A version report." }))
) {}

/** The decoded payload of the `Run.jsonLine` tests. */
class Payload extends S.Opaque<Payload, { readonly brand: unique symbol }>()(
  S.Struct({ ok: S.Boolean }).pipe($I.annotate("Payload", { description: "A one-line protocol payload." }))
) {}

describe("Run.collect", () => {
  it.effect(
    "returns stdout, stderr and exit code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const output = yield* withScript({
        program: () => Run.collect(tool),
        script: () => ({
          stdout: "out",
          stderr: "err",
          exit: 0
        })
      })
      assertInstanceOf(output, CommandOutput)
      assert.strictEqual(output.stdout, "out")
      assert.strictEqual(output.stderr, "err")
      assert.strictEqual(output.exitCode, 0)
    })
  )

  it.effect(
    "a NON-ZERO exit is a successful result, not an error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const output = yield* withScript({ program: () => Run.collect(tool), script: () => ({ stdout: "", exit: 42 }) })
      assert.strictEqual(
        output.exitCode,
        42,
        "core's contract: collect reports what happened; text, lines and json fail a non-zero exit"
      )
    })
  )

  it.effect(
    "a spawn failure fails typed as CommandFailedError with kind Spawn",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.collect(ChildProcess.make("missing", [])),
          script: () => ScriptedSpawner.notFound("missing")
        })
      )
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.Spawn)
      assert.strictEqual(error.command, "missing")
      assertTrue(error.notFound, "a NotFound system error must set notFound")
    })
  )

  it.effect(
    "a non-NotFound spawn failure is still kind Spawn but not notFound",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.collect(ChildProcess.make("blocked", [])),
          script: () => ScriptedSpawner.permissionDenied("blocked")
        })
      )
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.Spawn)
      assertFalse(error.notFound)
    })
  )

  it.effect(
    "fails typed when captured output exceeds maxOutputBytes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.collect(tool, { maxOutputBytes: 8 }),
          script: () => ({ stdout: "0123456789", exit: 0 })
        })
      )
      assertInstanceOf(error, CommandOutputError)
      assert.strictEqual(error.kind, CommandOutputKind.Enum.TooLarge)
      assertInstanceOf(error.cause, OutputTooLarge)
      assert.strictEqual(error.cause.limit, 8)
    })
  )

  it.effect(
    "output exactly at the cap is accepted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const output = yield* withScript({
        program: () => Run.collect(tool, { maxOutputBytes: 4 }),
        script: () => ({ stdout: "abcd", exit: 0 })
      })
      assert.strictEqual(output.stdout, "abcd")
    })
  )

  it.effect(
    "negative-infinity budget fails typed after spawning and consuming output",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      for (const script of oneByteScripts) {
        const spawner = ScriptedSpawner.make(() => script)
        const error = yield* Effect.flip(
          Run.collect(tool, { maxOutputBytes: Number.NEGATIVE_INFINITY }).pipe(providedBy(spawner.layer))
        )
        assert.lengthOf(spawner.spawns, 1)
        assertInstanceOf(error, CommandOutputError)
        assert.strictEqual(error.kind, CommandOutputKind.Enum.TooLarge)
        assertInstanceOf(error.cause, OutputTooLarge)
        assert.strictEqual(error.cause.limit, Number.NEGATIVE_INFINITY)
      }
    })
  )

  it.effect(
    "negative-infinity budget allows empty streams and preserves spawn failures",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const output = yield* withScript({
        program: () => Run.collect(tool, { maxOutputBytes: Number.NEGATIVE_INFINITY }),
        script: () => ({})
      })
      assert.strictEqual(output.stdout, "")
      assert.strictEqual(output.stderr, "")
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.collect(tool, { maxOutputBytes: Number.NEGATIVE_INFINITY }),
          script: () => ScriptedSpawner.notFound("tool")
        })
      )
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.Spawn)
    })
  )

  it.effect(
    "Infinity and NaN budgets retain captured output",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      for (const maxOutputBytes of [Number.POSITIVE_INFINITY, Number.NaN]) {
        const output = yield* withScript({
          program: () => Run.collect(tool, { maxOutputBytes }),
          script: () => ({ stdout: "out", stderr: "err" })
        })
        assert.strictEqual(output.stdout, "out")
        assert.strictEqual(output.stderr, "err")
      }
    })
  )

  it.effect(
    "with no timeout option, a hanging command does NOT fail on its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const fiber = yield* Effect.forkChild(
        withScript({ program: () => Run.collect(tool), script: () => ({ hang: true }) })
      )
      yield* TestClock.adjust("10 minutes")

      assertUndefined(fiber.pollUnsafe()) // the run is still pending with no timeout
      yield* Fiber.interrupt(fiber)
    })
  )

  it.effect(
    "an opted-in timeout fails typed with kind Timeout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const fiber = yield* withScript({
        program: () => Run.collect(tool, { timeout: "30 seconds" }),
        script: () => ({ hang: true })
      }).pipe(Effect.flip, Effect.forkChild)
      yield* TestClock.adjust("31 seconds")
      const error = yield* Fiber.join(fiber)
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.Timeout)
    })
  )
})

describe("Run.text", () => {
  it.effect(
    "returns trimmed stdout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const text = yield* withScript({
        program: () => Run.text(tool),
        script: () => ({ stdout: "  value\n", exit: 0 })
      })
      assert.strictEqual(text, "value")
    })
  )

  it.effect(
    "a non-zero exit fails with kind NonZero, carrying exitCode and stderr",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.text(ChildProcess.make("tool", ["build"])),
          script: () => ({ stderr: "boom", exit: 2 })
        })
      )
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.NonZero)
      assert.strictEqual(error.exitCode, 2)
      assert.strictEqual(error.stderr, "boom")
      assert.deepStrictEqual([...error.args], ["build"])
    })
  )

  it.effect(
    "the message surfaces stderr, falling back to stdout when stderr is empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({ program: () => Run.text(tool), script: () => ({ stdout: "npm error here", exit: 1 }) })
      )
      assert.include(error.message, "npm error here")
    })
  )
})

describe("Run.lines", () => {
  it.effect(
    "splits, trims and drops blank lines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const lines = yield* withScript({
        program: () => Run.lines(tool),
        script: () => ({
          stdout: "a\n  b  \n\n c\n",
          exit: 0
        })
      })
      assert.deepStrictEqual([...lines], ["a", "b", "c"])
    })
  )

  it.effect(
    "handles CRLF output",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const lines = yield* withScript({
        program: () => Run.lines(tool),
        script: () => ({ stdout: "a\r\nb\r\n", exit: 0 })
      })
      assert.deepStrictEqual([...lines], ["a", "b"])
    })
  )
})

describe("Run.json", () => {
  it.effect(
    "parses and DECODES stdout through the schema",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const info = yield* withScript({
        program: () => Run.json(tool, Info),
        script: () => ({
          stdout: '{"version":"1.2.3"}',
          exit: 0
        })
      })
      assert.deepStrictEqual(info, { version: "1.2.3" })
    })
  )

  it.effect(
    "unparseable stdout fails with kind NotJson",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({ program: () => Run.json(tool, Info), script: () => ({ stdout: "not json", exit: 0 }) })
      )
      assertInstanceOf(error, CommandOutputError)
      assert.strictEqual(error.kind, CommandOutputKind.Enum.NotJson)
    })
  )

  it.effect(
    "a schema mismatch fails with kind Schema — distinguishable from NotJson",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({ program: () => Run.json(tool, Info), script: () => ({ stdout: '{"version":7}', exit: 0 }) })
      )
      assertInstanceOf(error, CommandOutputError)
      assert.strictEqual(error.kind, CommandOutputKind.Enum.Schema)
    })
  )

  it.effect(
    "a non-zero exit fails as a command failure, never as an output failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({ program: () => Run.json(tool, Info), script: () => ({ stderr: "no", exit: 1 }) })
      )
      assertInstanceOf(error, CommandFailedError)
    })
  )
})

describe("Run.jsonLine", () => {
  it.effect(
    "parses and decodes a clean single-line payload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const payload = yield* withScript({
        program: () => Run.jsonLine(tool, Payload),
        script: () => ({ stdout: '{"ok":true}', exit: 0 })
      })
      assert.deepStrictEqual(payload, { ok: true })
    })
  )

  it.effect(
    "takes the LAST non-empty line — noise before the payload is tolerated",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const payload = yield* withScript({
        program: () => Run.jsonLine(tool, Payload),
        script: () => ({ stdout: 'hook says hello\n{not json either\n{"ok":true}', exit: 0 })
      })
      assert.deepStrictEqual(payload, { ok: true })
    })
  )

  it.effect(
    "trailing newlines and whitespace-only lines after the payload are ignored",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const payload = yield* withScript({
        program: () => Run.jsonLine(tool, Payload),
        script: () => ({ stdout: '{"ok":false}\n \n\n', exit: 0 })
      })
      assert.deepStrictEqual(payload, { ok: false })
    })
  )

  it.effect(
    "handles CRLF framing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const payload = yield* withScript({
        program: () => Run.jsonLine(tool, Payload),
        script: () => ({ stdout: 'noise\r\n{"ok":true}\r\n', exit: 0 })
      })
      assert.deepStrictEqual(payload, { ok: true })
    })
  )

  it.effect(
    "a NON-ZERO exit with a valid payload still succeeds — the payload outranks the exit code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const payload = yield* withScript({
        program: () => Run.jsonLine(tool, Payload),
        script: () => ({ stdout: '{"ok":false}', stderr: "crashed after reporting", exit: 7 })
      })
      assert.deepStrictEqual(
        payload,
        { ok: false },
        "a child that crashes after flushing its payload still reported; Run.json keeps exit-code semantics"
      )
    })
  )

  it.effect(
    "empty stdout fails with kind NotJson, carrying exit code and stderr as context",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.jsonLine(tool, Payload),
          script: () => ({ stdout: "", stderr: "boom from node", exit: 7 })
        })
      )
      assertInstanceOf(error, CommandOutputError)
      assert.strictEqual(error.kind, CommandOutputKind.Enum.NotJson)
      assert.strictEqual(error.exitCode, 7)
      assert.strictEqual(error.stderr, "boom from node")
      assert.include(error.message, "exit 7")
      assert.include(error.message, "boom from node")
    })
  )

  it.effect(
    "a garbage last line fails with kind NotJson, carrying the captured stdout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.jsonLine(tool, Payload),
          script: () => ({ stdout: "definitely not json\nnor this\n", exit: 0 })
        })
      )
      assertInstanceOf(error, CommandOutputError)
      assert.strictEqual(error.kind, CommandOutputKind.Enum.NotJson)
      assert.strictEqual(error.exitCode, 0)
      assert.strictEqual(error.stdout, "definitely not json\nnor this\n")
    })
  )

  it.effect(
    "a schema mismatch fails with kind Schema — distinguishable from NotJson",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({ program: () => Run.jsonLine(tool, Payload), script: () => ({ stdout: '{"ok":"yes"}', exit: 0 }) })
      )
      assertInstanceOf(error, CommandOutputError)
      assert.strictEqual(error.kind, CommandOutputKind.Enum.Schema)
      assert.strictEqual(error.exitCode, 0)
    })
  )

  it.effect(
    "a spawn failure still fails as CommandFailedError, never an output failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.jsonLine(ChildProcess.make("missing", []), Payload),
          script: () => ScriptedSpawner.notFound("missing")
        })
      )
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.Spawn)
    })
  )

  it.effect(
    "the context carried on the error is redacted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.jsonLine(tool, Payload, { redact: [Redacted.make("s3cr3t")] }),
          script: () => ({ stdout: "token is s3cr3t", stderr: "auth failed for s3cr3t", exit: 1 })
        })
      )
      assertInstanceOf(error, CommandOutputError)
      assertFalse(mentions(error.stdout)("s3cr3t"))
      assertFalse(mentions(error.stderr)("s3cr3t"))
      assert.notInclude(error.message, "s3cr3t")
    })
  )

  it.effect(
    "a trailing log line AFTER the payload is tolerated — the exit-hook case (#292)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const payload = yield* withScript({
        program: () => Run.jsonLine(tool, Payload),
        script: () => ({ stdout: '{"ok":true}\ncleanup: hook exiting\n', exit: 0 })
      })
      assert.deepStrictEqual(
        payload,
        { ok: true },
        "a pnpmfile process.on('exit') hook logs after the payload flushed; the scan from the end walks past it"
      )
    })
  )

  it.effect(
    "a trailing line that is valid JSON but fails the schema does not displace the payload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const payload = yield* withScript({
        program: () => Run.jsonLine(tool, Payload),
        script: () => ({ stdout: '{"ok":true}\n{"cleanup":"done"}\n', exit: 0 })
      })
      assert.deepStrictEqual(payload, { ok: true })
    })
  )

  it.effect(
    "noise on BOTH sides of the payload is tolerated",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const payload = yield* withScript({
        program: () => Run.jsonLine(tool, Payload),
        script: () => ({ stdout: 'hook says hello\n{"ok":false}\nnot json at all\n \n', exit: 0 })
      })
      assert.deepStrictEqual(payload, { ok: false })
    })
  )

  it.effect(
    "when MULTIPLE lines decode under the schema, the LAST one wins — the documented consequence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const payload = yield* withScript({
        program: () => Run.jsonLine(tool, Payload),
        script: () => ({ stdout: '{"ok":true}\n{"ok":false}\n', exit: 0 })
      })
      assert.deepStrictEqual(payload, { ok: false })
    })
  )

  it.effect(
    "nothing decodes but a line parsed as JSON: kind Schema with the LAST parseable line's issue",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.jsonLine(tool, Payload),
          script: () => ({ stdout: '{"ok":"yes"}\ntrailing garbage line\n', stderr: "hook stderr", exit: 3 })
        })
      )
      assertInstanceOf(error, CommandOutputError)
      assert.strictEqual(error.kind, CommandOutputKind.Enum.Schema)
      assert.strictEqual(error.exitCode, 3)
      assert.strictEqual(error.stderr, "hook stderr")
      // the last parseable line, the most probable intended payload, gives the cause even with garbage after it
      assertDefined(error.cause)
    })
  )

  it.effect(
    "no line anywhere is JSON: kind NotJson, still carrying the run context",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.jsonLine(tool, Payload),
          script: () => ({ stdout: "line one\nline two\n", exit: 5 })
        })
      )
      assertInstanceOf(error, CommandOutputError)
      assert.strictEqual(error.kind, CommandOutputKind.Enum.NotJson)
      assert.strictEqual(error.exitCode, 5)
      assert.strictEqual(error.stdout, "line one\nline two\n")
    })
  )
})

describe("Run.exitCode", () => {
  it.effect(
    "returns a non-zero code without failing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const code = yield* withScript({ program: () => Run.exitCode(tool), script: () => ({ exit: 3 }) })
      assert.strictEqual(code, 3)
    })
  )

  it.effect(
    "still fails typed when the spawn itself fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.exitCode(ChildProcess.make("x", [])),
          script: () => ScriptedSpawner.notFound("x")
        })
      )
      assertInstanceOf(error, CommandFailedError)
    })
  )
})

describe("Run.succeeds", () => {
  it.effect(
    "negative-infinity overflow is false while empty streams still succeed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      for (const script of oneByteScripts) {
        const withScript1 = yield* withScript({
          program: () => Run.succeeds(tool, { maxOutputBytes: Number.NEGATIVE_INFINITY }),
          script: () => script
        })
        assertFalse(withScript1)
      }
      const withScript2 = yield* withScript({
        program: () => Run.succeeds(tool, { maxOutputBytes: Number.NEGATIVE_INFINITY }),
        script: () => ({})
      })
      assertTrue(withScript2)
    })
  )

  it.effect(
    "true for a zero exit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const withScript3 = yield* withScript({ program: () => Run.succeeds(tool), script: () => ({ exit: 0 }) })
      assertTrue(withScript3)
    })
  )

  it.effect(
    "false for a non-zero exit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const withScript4 = yield* withScript({ program: () => Run.succeeds(tool), script: () => ({ exit: 1 }) })
      assertFalse(withScript4)
    })
  )

  it.effect(
    "false — never a failure — when the executable is absent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const withScript5 = yield* withScript({
        program: () => Run.succeeds(ChildProcess.make("missing", [])),
        script: () => ScriptedSpawner.notFound("missing")
      })
      assertFalse(withScript5)
    })
  )
})

describe("Run redaction", () => {
  const token = Redacted.make("s3cr3t")

  it.effect(
    "a declared secret never reaches the error's args",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.text(ChildProcess.make("npm", ["publish", "--token", "s3cr3t"]), { redact: [token] }),
          script: () => ({ stderr: "denied", exit: 1 })
        })
      )
      assertInstanceOf(error, CommandFailedError)
      assert.notInclude(A.join(error.args, " "), "s3cr3t")
      assert.notInclude(error.message, "s3cr3t")
    })
  )

  it.effect(
    "a declared secret never reaches the error's captured output",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.text(tool, { redact: [token] }),
          script: () => ({ stderr: "auth failed for s3cr3t", exit: 1 })
        })
      )
      assertInstanceOf(error, CommandFailedError)
      assertFalse(mentions(error.stderr)("s3cr3t"))
      assert.notInclude(error.message, "s3cr3t")
    })
  )

  it.effect(
    "the flag heuristic redacts an UNDECLARED secret in the error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.text(ChildProcess.make("npm", ["publish", "--token", "undeclared"])),
          script: () => ({ stderr: "denied", exit: 1 })
        })
      )
      assertInstanceOf(error, CommandFailedError)
      assert.notInclude(A.join(error.args, " "), "undeclared")
    })
  )

  it.effect(
    "captured output on the SUCCESS path is redacted too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const output = yield* withScript({
        program: () => Run.collect(tool, { redact: [token] }),
        script: () => ({ stdout: "token is s3cr3t", exit: 0 })
      })
      assert.notInclude(output.stdout, "s3cr3t")
    })
  )
})

describe("Run.collectTee", () => {
  it.effect(
    "tees stdout and stderr to Stdio while still collecting them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const seen: Array<string> = []
      const capture = (): Sink.Sink<void, string | Uint8Array, never, PlatformError.PlatformError> =>
        Sink.forEach((chunk: string | Uint8Array) =>
          Effect.sync(() => {
            seen.push(P.isString(chunk) ? chunk : new TextDecoder().decode(chunk))
          })
        )
      const output = yield* withScript({
        program: () => Run.collectTee(tool).pipe(providedBy(Stdio.layerTest({ stdout: capture, stderr: capture }))),
        script: () => ({ stdout: "hello", stderr: "warn", exit: 0 })
      })

      assert.strictEqual(output.stdout, "hello")
      assert.strictEqual(output.stderr, "warn")
      assert.include(A.join(seen, ""), "hello")
      assert.include(A.join(seen, ""), "warn")
    })
  )
})

describe("Run.stream", () => {
  it.effect(
    "emits decoded lines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const lines = yield* withScript({
        program: () => Stream.runCollect(Run.stream(tool)),
        script: () => ({ stdout: "one\ntwo\n", exit: 0 })
      })
      assert.deepStrictEqual([...lines], ["one", "two"])
    })
  )
})

describe("Run.detach", () => {
  it.effect(
    "unrefs the handle and returns the pid",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const spawner = ScriptedSpawner.make(() => ({ exit: 0 }))
      const pid = yield* Run.detach(ChildProcess.make("server", [])).pipe(providedBy(spawner.layer))
      assert.strictEqual(Number(pid), 4242)
      assertTrue(
        spawner.spawns[0]?.unrefed,
        "detach must run handle.unref before the scope closes, or the scope's release kills the child"
      )
    })
  )

  it.effect(
    "a spawn failure fails typed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        withScript({
          program: () => Run.detach(ChildProcess.make("missing", [])),
          script: () => ScriptedSpawner.notFound("missing")
        })
      )
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.Spawn)
    })
  )
})

describe("Run.extendEnv", () => {
  it.effect(
    "the spawner receives the merged env AND extendEnv true",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const spawner = ScriptedSpawner.make(() => ({ stdout: "ok", exit: 0 }))
      const command = ChildProcess.make("tool", ["x"], { env: R.singleton("FROM_CONSTRUCTION", "a") }).pipe(
        Run.extendEnv({ FROM_COMBINATOR: "b" })
      )
      yield* Run.collect(command).pipe(providedBy(spawner.layer))
      const record = spawner.spawns[0]
      assert.deepStrictEqual(record?.options.env, { FROM_CONSTRUCTION: "a", FROM_COMBINATOR: "b" })
      assert.strictEqual(record?.options.extendEnv, true)
    })
  )

  it("combinator values win over construction-time env values", () => {
    const dataFirstCommand = Run.extendEnv(
      ChildProcess.make("tool", [], { env: R.singleton("NODE_ENV", "construction") }),
      {
        NODE_ENV: "combinator"
      }
    )
    if (!ChildProcess.isStandardCommand(dataFirstCommand)) {
      assert.fail("expected a standard command")
    }
    assert.deepStrictEqual(dataFirstCommand.options.env, { NODE_ENV: "combinator" })
  })

  it("forces extendEnv true even where construction set it false — the documented contract", () => {
    const command = ChildProcess.make("tool", [], { env: { A: "1" }, extendEnv: false }).pipe(Run.extendEnv({ B: "2" }))
    if (!ChildProcess.isStandardCommand(command)) {
      assert.fail("expected a standard command")
    }
    assert.strictEqual(
      command.options.extendEnv,
      true,
      "inheriting the parent environment is the combinator's purpose; a hermetic env uses core's setEnv"
    )
  })

  it("a pipeline gets the env on BOTH sides, with the pipe's own options preserved", () => {
    const piped = ChildProcess.pipeTo(
      ChildProcess.make("producer", [], { env: R.singleton("LEFT_ONLY", "l") }),
      ChildProcess.make("consumer", []),
      { from: "stderr" }
    ).pipe(Run.extendEnv({ SHARED: "s" }))
    if (!ChildProcess.isPipedCommand(piped)) {
      assert.fail("expected a piped command")
    }
    assert.deepStrictEqual(piped.options, { from: "stderr" })
    if (!ChildProcess.isStandardCommand(piped.left) || !ChildProcess.isStandardCommand(piped.right)) {
      assert.fail("expected standard commands on both sides")
    }
    assert.deepStrictEqual(piped.left.options.env, { LEFT_ONLY: "l", SHARED: "s" })
    assert.strictEqual(piped.left.options.extendEnv, true)
    assert.deepStrictEqual(piped.right.options.env, { SHARED: "s" })
    assert.strictEqual(piped.right.options.extendEnv, true)
  })

  it.effect(
    "CONTROL: bare core setEnv reaches the spawner with extendEnv UNSET — the trap itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const spawner = ScriptedSpawner.make(() => ({ stdout: "ok", exit: 0 }))
      const command = ChildProcess.make("tool", []).pipe(ChildProcess.setEnv({ MARKER: "x" }))
      yield* Run.collect(command).pipe(providedBy(spawner.layer))
      const record = spawner.spawns[0]
      assert.deepStrictEqual(record?.options.env, { MARKER: "x" })
      // setEnv never sets extendEnv, so the child gets only these variables; if this fails, re-evaluate Run.extendEnv
      assertUndefined(record?.options.extendEnv)
    })
  )
})

describe("Run over core Command combinators", () => {
  it.effect(
    "honours cwd and env applied with core's own combinators",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const command = ChildProcess.make("tool", ["x"]).pipe(
        ChildProcess.setCwd("/repo"),
        ChildProcess.setEnv({ LC_ALL: "C" })
      )
      if (!ChildProcess.isStandardCommand(command)) {
        assert.fail("expected a standard command")
      }
      assert.strictEqual(
        command.options.cwd,
        "/repo",
        "RunOptions carries no cwd or env: Run consumes the core Command's"
      )
      assert.deepStrictEqual(command.options.env, { LC_ALL: "C" })
      const output = yield* withScript({
        program: () => Run.collect(command),
        script: () => ({ stdout: "ok", exit: 0 })
      })
      assert.strictEqual(output.stdout, "ok")
    })
  )
})

describe("Run schema shapes", () => {
  it.effect(
    "accepts whitespace before duration units without normalizing the input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      for (const timeout of ["1  seconds", "-1  seconds"] as const) {
        const options = RunOptions.make({ timeout })
        assertTrue(S.is(RunOptions)(options))
        assert.strictEqual((yield* S.decodeEffect(RunOptions)(options)).timeout, timeout)
      }
      for (const timeout of ["1e999 seconds", "1e999  seconds", "1 fortnight", "1seconds", "1  Seconds"]) {
        assertFalse(S.is(RunOptions)({ timeout }))
      }
    })
  )

  it("owns an integer exit-code domain across output and both errors", () => {
    for (const exitCode of [0, 42, -1]) {
      assert.strictEqual(CommandOutput.make({ stdout: "", stderr: "", exitCode }).exitCode, exitCode)
      assert.strictEqual(
        CommandFailedError.make({ kind: CommandFailureKind.Enum.NonZero, command: "tool", args: [], exitCode })
          .exitCode,
        exitCode
      )
      assert.strictEqual(
        CommandOutputError.make({ kind: CommandOutputKind.Enum.NotJson, command: "tool", exitCode }).exitCode,
        exitCode
      )
    }
    for (const exitCode of [1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(() => CommandOutput.make({ stdout: "", stderr: "", exitCode }))
      assert.throws(() =>
        CommandFailedError.make({ kind: CommandFailureKind.Enum.NonZero, command: "tool", args: [], exitCode })
      )
      assert.throws(() => CommandOutputError.make({ kind: CommandOutputKind.Enum.NotJson, command: "tool", exitCode }))
    }
    assertUndefined(
      CommandFailedError.make({ kind: CommandFailureKind.Enum.Spawn, command: "tool", args: [] }).exitCode
    )
    assertUndefined(CommandOutputError.make({ kind: CommandOutputKind.Enum.NotJson, command: "tool" }).exitCode)
  })

  it("preserves duration inputs, redacted values, exact optional keys and numeric policy", () => {
    const secret = Redacted.make("secret")
    const options = RunOptions.make({
      timeout: { seconds: 1 },
      redact: [secret],
      maxOutputBytes: Number.POSITIVE_INFINITY
    })
    assertTrue(S.is(RunOptions)(options))
    for (const timeout of [1, 1n, [1, 2], "1 second", "Infinity", "-Infinity", { milliseconds: 2 }]) {
      assertTrue(S.is(RunOptions)({ timeout }))
    }
    assertFalse(S.is(RunOptions)({ timeout: undefined, redact: undefined, maxOutputBytes: undefined }))
    assertTrue(S.is(RunOptions)({ maxOutputBytes: 1.5 }))
    assertFalse(S.is(RunOptions)({ redact: ["unwrapped"] }))
    assertFalse(S.is(RunOptions)({ timeout: "not a duration" }))
    assertFalse(S.is(RunOptions)({ maxOutputBytes: "8" }))
  })

  it.effect(
    "run helpers accept the plain encoded policy and a decoded RunOptions alike",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const plain: RunOptions.Encoded = {
        timeout: "30 seconds",
        redact: [Redacted.make("s3cr3t")],
        maxOutputBytes: 64
      }
      const decoded = yield* S.decodeEffect(RunOptions)(plain)
      for (const options of [plain, decoded]) {
        const output = yield* withScript({
          program: () => Run.text(tool, options),
          script: () => ({ stdout: "token=s3cr3t\n" })
        })
        assert.strictEqual(output, `token=${Run.REDACTED}`)
      }
    })
  )
})
