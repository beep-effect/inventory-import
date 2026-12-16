import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import type { ActionOutputError } from "@beep/github-actions/ActionOutputs"
import {
  ActionOutputs,
  DetachedOutputError,
  InvalidOutputNameError,
  OutputEncodeError,
  RunnerFileUnavailableError
} from "@beep/github-actions/ActionOutputs"
import { Secret } from "@beep/github-actions/Secret"
import { deliberatelyInvalid } from "@beep/schema-tests/DeliberatelyInvalid"

import { $I } from "../src/internal/identity.ts"
import { UnstubbedMemberError } from "../src/internal/testDouble.ts"
import { quoted } from "./support/quoted.ts"
import { runnerFiles } from "./support/runnerFiles.ts"

class ActionOutputsTestPayload extends S.Opaque<ActionOutputsTestPayload, { readonly brand: unique symbol }>()(
  S.Struct({ count: S.Finite, tag: S.String }).pipe(
    $I.annotate("ActionOutputsTestPayload", { description: "A payload with a count and a tag." })
  )
) {}

class ActionOutputsTestReport extends S.Opaque<ActionOutputsTestReport, { readonly brand: unique symbol }>()(
  S.Struct({ count: S.Int }).pipe(
    $I.annotate("ActionOutputsTestReport", { description: "A report with a whole count." })
  )
) {}

class ActionOutputsTestStamped extends S.Opaque<ActionOutputsTestStamped, { readonly brand: unique symbol }>()(
  S.Struct({ at: S.DateFromString }).pipe(
    $I.annotate("ActionOutputsTestStamped", { description: "A value stamped with a date." })
  )
) {}

const FILES = {
  GITHUB_OUTPUT: "/rf/output",
  GITHUB_ENV: "/rf/env",
  GITHUB_PATH: "/rf/path",
  GITHUB_STEP_SUMMARY: "/rf/summary"
}

type RunnerFiles = ReturnType<typeof runnerFiles>

/** The output layer over a set of recorded runner files and the environment that names them. */
const outputLayer: {
  (env: Readonly<Record<string, string>>): (files: RunnerFiles) => Layer.Layer<ActionOutputs>
  (files: RunnerFiles, env: Readonly<Record<string, string>>): Layer.Layer<ActionOutputs>
} = dual(2, (files: RunnerFiles, env: Readonly<Record<string, string>>): Layer.Layer<ActionOutputs> =>
  ActionOutputs.layer.pipe(Layer.provide(Layer.mergeAll(ActionEnvironment.layerTest(env), files.layer)))
)

/** The text a runner file holds, failing the test when nothing was written to it. */
const writtenText: {
  (path: string): (files: RunnerFiles) => Effect.Effect<string, Cause.NoSuchElementError>
  (files: RunnerFiles, path: string): Effect.Effect<string, Cause.NoSuchElementError>
} = dual(2, (files: RunnerFiles, path: string): Effect.Effect<string, Cause.NoSuchElementError> =>
  Effect.fromOption(files.written.text(path))
)

describe("ActionOutputs", () => {
  describe("runner files", () => {
    for (const os of ["Windows", "Linux", "macOS"]) {
      const files = runnerFiles()
      it.layer(outputLayer(files, { ...FILES, RUNNER_OS: os }), { timeout: "30 seconds" })((it) => {
        it.effect(
          `uses ${os} framing without changing terminal CR, CRLF or LF in outputs and variables`,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const outputs = yield* ActionOutputs
            const newline = os === "Windows" ? "\r\n" : "\n"
            let expected = ""
            for (const value of ["\r", "abc\r", "abc\r\n", "abc\n"]) {
              yield* outputs.set("result", value)
              yield* outputs.exportVariable("result", value)
              expected += `result<<EFFECTED_EOF${newline}${value}${newline}EFFECTED_EOF${newline}`
              assertSome(files.written.text(FILES.GITHUB_OUTPUT), expected)
              assertSome(files.written.text(FILES.GITHUB_ENV), expected)
            }
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "rejects CR and LF in PATH entries before writing",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const outputs = yield* ActionOutputs
            for (const path of ["/opt/a\r/opt/b", "/opt/a\n/opt/b", "/opt/a\r\n/opt/b", "/opt/a\n"]) {
              const error = yield* Effect.flip(outputs.addPath(path))
              assert.instanceOf(error, InvalidOutputNameError)
              assert.strictEqual(error.file, "GITHUB_PATH")
              assert.strictEqual(error.outputName, path)
              assertNone(files.written.text(FILES.GITHUB_PATH))
            }
            yield* outputs.addPath("/opt/a=b<<c")
            assert.deepStrictEqual(
              files.written.text(FILES.GITHUB_PATH),
              O.some("/opt/a=b<<c\n"),
              "PATH entries have no heredoc separator restrictions"
            )
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "writes an output as a delimited block",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            yield* (yield* ActionOutputs).set("version", "1.2.3")
            const body = yield* writtenText(files, FILES.GITHUB_OUTPUT)
            const lines = A.fromIterable(Str.linesIterator(body))
            const head = yield* Effect.fromOption(A.head(lines))
            assert.isTrue(Str.startsWith("version<<")(head), `unexpected head: ${head}`)
            assertSome(A.get(lines, 1), "1.2.3")
            assertSome(A.get(lines, 2), Str.slice("version<<".length)(head))
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "round-trips a multiline value, which is the point of the delimiter",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            yield* (yield* ActionOutputs).set("notes", "line one\nline two\n\nline four")
            const body = yield* writtenText(files, FILES.GITHUB_OUTPUT)
            const lines = A.fromIterable(Str.linesIterator(body))
            const head = yield* Effect.fromOption(A.head(lines))
            const delimiter = Str.slice("notes<<".length)(head)
            assert.deepStrictEqual(pipe(lines, A.drop(1), A.dropRight(1)), ["line one", "line two", "", "line four"])
            assertSome(A.last(lines), delimiter)
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "derives a delimiter the value cannot contain",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            yield* (yield* ActionOutputs).set("evil", "EFFECTED_EOF\nsmuggled=1")
            const body = yield* writtenText(files, FILES.GITHUB_OUTPUT)
            const lines = A.fromIterable(Str.linesIterator(body))
            const head = yield* Effect.fromOption(A.head(lines))
            const delimiter = Str.slice("evil<<".length)(head)
            assert.notStrictEqual(
              delimiter,
              "EFFECTED_EOF",
              "a fixed delimiter inside the value would end the block early and corrupt every later entry"
            )
            assert.isFalse(Str.includes(delimiter)("EFFECTED_EOF\nsmuggled=1"), "delimiter must not occur in the value")
            assertSome(A.last(lines), delimiter)
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "appends rather than truncating, so two outputs both survive",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const outputs = yield* ActionOutputs
            yield* outputs.set("a", "1")
            yield* outputs.set("b", "2")
            const body = yield* writtenText(files, FILES.GITHUB_OUTPUT)
            assert.include(body, "a<<")
            assert.include(body, "b<<")
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "routes exportVariable, addPath and summary to their own files",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const outputs = yield* ActionOutputs
            yield* outputs.exportVariable("FOO", "bar")
            yield* outputs.addPath("/opt/bin")
            yield* outputs.summary("## Results\n")
            const env = yield* writtenText(files, FILES.GITHUB_ENV)
            assert.include(env, "FOO<<")
            assertSome(files.written.text(FILES.GITHUB_PATH), "/opt/bin\n")
            assertSome(files.written.text(FILES.GITHUB_STEP_SUMMARY), "## Results\n")
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "encodes setJson through the schema",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            yield* (yield* ActionOutputs).setJson(
              "result",
              ActionOutputsTestPayload.make({ count: 2, tag: "x" }),
              ActionOutputsTestPayload
            )
            const body = yield* writtenText(files, FILES.GITHUB_OUTPUT)
            assert.include(body, '{"count":2,"tag":"x"}')
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, {}), { timeout: "30 seconds" })((it) => {
        it.effect(
          "fails typed when the runner file variable is not set",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const error = yield* Effect.flip((yield* ActionOutputs).set("a", "1"))
            assert.instanceOf(error, RunnerFileUnavailableError)
            assert.strictEqual(error.file, "GITHUB_OUTPUT")
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "refuses a name containing the delimiter syntax",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const error = yield* Effect.flip((yield* ActionOutputs).set("bad\nname", "1"))
            assert.instanceOf(error, InvalidOutputNameError)
            assert.strictEqual(files.written.paths().length, 0, "nothing may be written when the name is refused")
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "refuses a name containing the runner-file separators",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const forEquals = yield* Effect.flip((yield* ActionOutputs).set("bad=name", "1"))
            assert.instanceOf(
              forEquals,
              InvalidOutputNameError,
              "the runner reads up to the first = or <<, so a name with = parses as key=value before the block opens"
            )
            const forHeredoc = yield* Effect.flip((yield* ActionOutputs).set("bad<<name", "1"))
            assert.instanceOf(
              forHeredoc,
              InvalidOutputNameError,
              "a name with << splits at the wrong delimiter and corrupts every later entry"
            )
            const forEnv = yield* Effect.flip((yield* ActionOutputs).exportVariable("bad=name", "1"))
            assert.instanceOf(forEnv, InvalidOutputNameError)
            const forJson = yield* Effect.flip((yield* ActionOutputs).setJson("bad<<name", 1, S.Finite))
            assert.instanceOf(forJson, InvalidOutputNameError)
            const forTrailing = yield* Effect.flip((yield* ActionOutputs).set("bad<", "1"))
            assert.instanceOf(
              forTrailing,
              InvalidOutputNameError,
              "a trailing < composes a<<<DELIM, whose first << matches early, so the terminator never matches"
            )
            const forJsonTrailing = yield* Effect.flip((yield* ActionOutputs).setJson("<", 1, S.Finite))
            assert.instanceOf(forJsonTrailing, InvalidOutputNameError)
            assert.strictEqual(files.written.paths().length, 0, "nothing may be written when the name is refused")
          })
        )
      })
    }
  })

  describe("workflow commands", () => {
    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "masks a secret",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            yield* (yield* ActionOutputs).setSecret("s3cr3t")
            const lines = yield* TestConsole.logLines
            assert.include(quoted(lines), "::add-mask::s3cr3t")
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "escapes a masked value that spans lines",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            yield* (yield* ActionOutputs).setSecret("a\nb")
            const lines = yield* TestConsole.logLines
            assert.include(quoted(lines), "::add-mask::a%0Ab")
          })
        )
      })
    }

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "emits setFailed as an error annotation",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            yield* (yield* ActionOutputs).setFailed("it broke")
            const lines = yield* TestConsole.logLines
            assert.include(quoted(lines), "::error::it broke")
          })
        )
      })
    }
  })

  describe("layerDetached", () => {
    const S3_SIGNING_SECRET = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"

    const consoleTranscript = TestConsole.logLines.pipe(
      Effect.zip(TestConsole.errorLines),
      Effect.map(([logs, errors]) => quoted(A.appendAll(logs, errors)))
    )
    it.layer(ActionOutputs.layerDetached, { timeout: "30 seconds" })((it) => {
      it.effect(
        "the incident, as regression: a signing secret never reaches a detached worker's log",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
          const key = yield* Secret.forSigning(Redacted.make(S3_SIGNING_SECRET))
          assert.strictEqual(
            key,
            S3_SIGNING_SECRET,
            "under layerDetached an S3-style signer declassifying via Secret.forSigning still gets raw HMAC bytes"
          )
          const captured1 = yield* consoleTranscript
          assert.notInclude(
            captured1,
            S3_SIGNING_SECRET,
            "a detached worker's stdout is a log no runner parses, so a mask masks nothing and writes the plaintext"
          )
        })
      )
    })

    {
      const files = runnerFiles()
      it.layer(outputLayer(files, FILES), { timeout: "30 seconds" })((it) => {
        it.effect(
          "the control: the REAL layer writes ::add-mask::<plaintext> — the shipped inversion",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            yield* Secret.forSigning(Redacted.make(S3_SIGNING_SECRET))
            const captured2 = yield* consoleTranscript
            assert.include(
              captured2,
              `::add-mask::${S3_SIGNING_SECRET}`,
              "a uses: step's runner consumes this line; under ActionOutputs.layer in a detached worker it is the leak"
            )
          })
        )
      })
    }
    it.layer(ActionOutputs.layerDetached, { timeout: "30 seconds" })((it) => {
      it.effect(
        "setSecret is a silent no-op — the value must not be written anywhere",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
          yield* (yield* ActionOutputs).setSecret("s3cr3t")
          const captured3 = yield* consoleTranscript
          assert.strictEqual(captured3, "[]", "a detached worker must write nothing for a mask")
        })
      )
    })
    it.layer(ActionOutputs.layerDetached, { timeout: "30 seconds" })((it) => {
      it.effect(
        "every runner-file member fails typed, naming its file",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
          const outputs = yield* ActionOutputs
          const cases: ReadonlyArray<readonly [Effect.Effect<void, ActionOutputError>, string]> = [
            [outputs.set("version", "1.2.3"), "GITHUB_OUTPUT"],
            [outputs.setJson("result", { a: 1 }, S.Struct({ a: S.Finite })), "GITHUB_OUTPUT"],
            [outputs.exportVariable("FOO", "bar"), "GITHUB_ENV"],
            [outputs.addPath("/opt/bin"), "GITHUB_PATH"],
            [outputs.summary("## Results\n"), "GITHUB_STEP_SUMMARY"]
          ]
          for (const [call, file] of cases) {
            const error = yield* Effect.flip(call)
            assert.instanceOf(error, DetachedOutputError)
            assert.strictEqual(error.file, file)
            assert.include(error.message, "detached worker")
          }
          const captured4 = yield* consoleTranscript
          assert.strictEqual(captured4, "[]", "failing typed, not silently: nothing was logged on the way")
        })
      )
    })
    it.layer(ActionOutputs.layerDetached, { timeout: "30 seconds" })((it) => {
      it.effect(
        "setFailed degrades to a plain log line, with no workflow-command syntax",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
          yield* (yield* ActionOutputs).setFailed("it broke")
          const errors = yield* TestConsole.errorLines
          assert.include(quoted(errors), "it broke")
          const captured5 = yield* consoleTranscript
          assert.notInclude(
            captured5,
            "::error::",
            "::error:: means nothing in a worker's log file; emitting it would pretend a runner is listening"
          )
        })
      )
    })
  })

  describe("test double", () => {
    it.layer(ActionOutputs.layerTest(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "an unstubbed member dies loudly",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
          const exit = yield* Effect.exit((yield* ActionOutputs).set("a", "1"))
          assertExitFailure(
            exit,
            Cause.die(
              UnstubbedMemberError.make({
                message: "ActionOutputs.makeTest: set() was called but not stubbed — pass a `set` override."
              })
            )
          )
        })
      )
    })
    it.layer(ActionOutputs.layerTest({ setSecret: () => Effect.void }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "layerTest serves a stubbed member",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
          yield* (yield* ActionOutputs).setSecret("x")
        })
      )
    })

    describe("setJson always encodes first (#636)", () => {
      const drifted = deliberatelyInvalid<ActionOutputsTestReport>({ count: "3" })
      it.layer(
        ActionOutputs.layerTest({
          setJson: dual(3, <A, I>(_name: string, _value: A, schema: S.Codec<A, I>) =>
            Effect.sync(() => {
              void schema
            })
          )
        }),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect(
          "the #636 trap: an override that ignores `schema` can no longer hide a drift",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const error = yield* Effect.flip((yield* ActionOutputs).setJson("result", drifted, ActionOutputsTestReport))
            assert.instanceOf(
              error,
              OutputEncodeError,
              "the natural override accepts schema and never reads it; setJson encodes first so the drift still fails"
            )
            assert.strictEqual(error.outputName, "result")
          })
        )
      })

      it.effect(
        "a valid value reaches the override with the ORIGINAL name, value and schema",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          let seen: ReadonlyArray<{ readonly name: string; readonly value: unknown; readonly schema: unknown }> = []
          const value = ActionOutputsTestReport.make({ count: 3 })
          const outputs = ActionOutputs.makeTest({
            setJson: dual(3, <A, I>(name: string, value: A, schema: S.Codec<A, I>) =>
              Effect.sync(() => {
                seen = A.append(seen, { name, value, schema })
              })
            )
          })
          yield* outputs.setJson("result", value, ActionOutputsTestReport)
          assert.strictEqual(seen.length, 1)
          const first = yield* Effect.fromOption(A.head(seen))
          assert.strictEqual(first.name, "result")
          assert.strictEqual(first.value, value, "the override receives the decoded value, not the encoded one")
          assert.strictEqual(first.schema, ActionOutputsTestReport)
        })
      )
      it.layer(ActionOutputs.layerTest(), { timeout: "30 seconds" })((it) => {
        it.effect(
          "no override + a valid value still dies unimplemented",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const exit = yield* Effect.exit(
              (yield* ActionOutputs).setJson(
                "result",
                ActionOutputsTestReport.make({ count: 3 }),
                ActionOutputsTestReport
              )
            )
            assertExitFailure(
              exit,
              Cause.die(
                UnstubbedMemberError.make({
                  message: "ActionOutputs.makeTest: setJson() was called but not stubbed — pass a `setJson` override."
                })
              )
            )
            assert.isTrue(Cause.hasDies(exit.cause), "a valid value with no override is a die, not a typed failure")
            assert.include(Cause.pretty(exit.cause), "setJson() was called but not stubbed")
          })
        )
      })
      it.layer(ActionOutputs.layerTest(), { timeout: "30 seconds" })((it) => {
        it.effect(
          "no override + an invalid value fails typed — the encode runs before the die",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const error = yield* Effect.flip((yield* ActionOutputs).setJson("result", drifted, ActionOutputsTestReport))
            assert.instanceOf(error, OutputEncodeError)
            assert.strictEqual(error.outputName, "result")
          })
        )
      })
    })
  })

  describe("recording", () => {
    {
      const recorder = ActionOutputs.recording()
      it.layer(recorder.layer, { timeout: "30 seconds" })((it) => {
        it.effect(
          "rejects CR and LF in PATH entries before recording",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const outputs = yield* ActionOutputs
            for (const path of ["/opt/a\r/opt/b", "/opt/a\n/opt/b", "/opt/a\r\n/opt/b", "/opt/a\n"]) {
              const error = yield* Effect.flip(outputs.addPath(path))
              assert.instanceOf(error, InvalidOutputNameError)
              assert.strictEqual(error.file, "GITHUB_PATH")
              assert.strictEqual(error.outputName, path)
              assert.strictEqual(recorder.entries().length, 0)
            }
            yield* outputs.addPath("/opt/a=b<<c")
            assert.deepStrictEqual(
              A.map(recorder.entries(), (entry) => [entry.member, entry.value]),
              [["addPath", "/opt/a=b<<c"]]
            )
          })
        )
      })
    }

    {
      const recorder = ActionOutputs.recording()
      it.layer(recorder.layer, { timeout: "30 seconds" })((it) => {
        it.effect(
          "setJson records the ENCODED JSON string, not the decoded value",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const at = DateTime.toDateUtc(DateTime.makeUnsafe("2026-09-13T00:00:00.000Z"))
            yield* (yield* ActionOutputs).setJson(
              "result",
              ActionOutputsTestStamped.make({ at }),
              ActionOutputsTestStamped
            )
            const entries = recorder.entries()
            assert.strictEqual(entries.length, 1)
            const entry = yield* Effect.fromOption(A.head(entries))
            assert.strictEqual(entry.member, "setJson")
            assert.strictEqual(entry.name, "result")
            assert.strictEqual(entry.value, '{"at":"2026-09-13T00:00:00.000Z"}')
          })
        )
      })
    }

    {
      const recorder = ActionOutputs.recording()
      it.layer(recorder.layer, { timeout: "30 seconds" })((it) => {
        it.effect(
          "setJson fails typed on a drift and records nothing",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const error = yield* Effect.flip(
              (yield* ActionOutputs).setJson(
                "result",
                { count: deliberatelyInvalid<number>("3") },
                S.Struct({ count: S.Int })
              )
            )
            assert.instanceOf(error, OutputEncodeError)
            assert.strictEqual(recorder.entries().length, 0)
          })
        )
      })
    }

    {
      const recorder = ActionOutputs.recording()
      it.layer(recorder.layer, { timeout: "30 seconds" })((it) => {
        it.effect(
          "every member records in call order with its member, name and value",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const outputs = yield* ActionOutputs
            yield* outputs.set("version", "1.2.3")
            yield* outputs.exportVariable("FOO", "bar")
            yield* outputs.addPath("/opt/bin")
            yield* outputs.summary("## Results\n")
            yield* outputs.setFailed("it broke")
            yield* outputs.setSecret("s3cr3t")
            yield* outputs.setJson("n", 2, S.Finite)
            assert.deepStrictEqual(
              A.map(recorder.entries(), (entry) => [entry.member, entry.name, entry.value]),
              [
                ["set", "version", "1.2.3"],
                ["exportVariable", "FOO", "bar"],
                ["addPath", undefined, "/opt/bin"],
                ["summary", undefined, "## Results\n"],
                ["setFailed", undefined, "it broke"],
                ["setSecret", undefined, "s3cr3t"],
                ["setJson", "n", "2"]
              ]
            )
          })
        )
      })
    }

    {
      // Sets one output through the services a layer builds, closing them when the write is done.
      const setThrough = ({
        layer,
        name,
        value
      }: {
        readonly layer: Layer.Layer<ActionOutputs>
        readonly name: string
        readonly value: string
      }): Effect.Effect<void, ActionOutputError> =>
        Layer.build(layer).pipe(
          Effect.flatMap((services) =>
            ActionOutputs.pipe(
              Effect.flatMap((outputs) => outputs.set(name, value)),
              Effect.provideContext(services)
            )
          ),
          Effect.scoped
        )
      const first = ActionOutputs.recording()
      const second = ActionOutputs.recording()
      it.effect(
        "two recording() calls are independent journals",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          yield* setThrough({ layer: first.layer, name: "a", value: "1" })
          yield* setThrough({ layer: second.layer, name: "b", value: "2" })
          assert.deepStrictEqual(
            A.map(first.entries(), (entry) => entry.name),
            ["a"]
          )
          assert.deepStrictEqual(
            A.map(second.entries(), (entry) => entry.name),
            ["b"]
          )
        })
      )
    }

    {
      const recorder = ActionOutputs.recording()
      it.layer(recorder.layer, { timeout: "30 seconds" })((it) => {
        it.effect(
          "an invalid output name fails typed and records nothing",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
            const outputs = yield* ActionOutputs
            const forSet = yield* Effect.flip(outputs.set("bad\nname", "1"))
            assert.instanceOf(forSet, InvalidOutputNameError)
            const forEnv = yield* Effect.flip(outputs.exportVariable("", "1"))
            assert.instanceOf(forEnv, InvalidOutputNameError)
            const forJson = yield* Effect.flip(outputs.setJson("bad\nname", 1, S.Finite))
            assert.instanceOf(forJson, InvalidOutputNameError)
            const forEquals = yield* Effect.flip(outputs.set("bad=name", "1"))
            assert.instanceOf(forEquals, InvalidOutputNameError)
            const forSeparator = yield* Effect.flip(outputs.exportVariable("bad<<name", "1"))
            assert.instanceOf(forSeparator, InvalidOutputNameError)
            const forJsonSeparator = yield* Effect.flip(outputs.setJson("bad=name", 1, S.Finite))
            assert.instanceOf(forJsonSeparator, InvalidOutputNameError)
            const forTrailing = yield* Effect.flip(outputs.set("bad<", "1"))
            assert.instanceOf(forTrailing, InvalidOutputNameError)
            const forTrailingJson = yield* Effect.flip(outputs.setJson("bad<", 1, S.Finite))
            assert.instanceOf(forTrailingJson, InvalidOutputNameError)
            assert.strictEqual(recorder.entries().length, 0)
          })
        )
      })
    }
  })
})
