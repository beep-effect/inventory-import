import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"

import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
import { Secret } from "@beep/github-actions/Secret"

import { sourceModules, sourceOf } from "./support/sourceGraph.ts"

const recordingOutputs = () => {
  const masked: Array<string> = []
  const service = ActionOutputs.makeTest({
    setSecret: (value) =>
      Effect.sync(() => {
        masked.push(value)
      })
  })
  return { masked, service }
}

const configFrom = (values: Record<string, string>): ConfigProvider.ConfigProvider =>
  ConfigProvider.make((path) =>
    Effect.succeed(
      O.match(R.get(values, A.join(A.map(path, String), "_")), {
        onNone: () => undefined,
        onSome: (value) => ConfigProvider.makeValue(value)
      })
    )
  )

describe("Secret", () => {
  describe("forChildEnv", () => {
    it.effect(
      "returns plaintext for a child process",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const outputs = recordingOutputs()
        const env = yield* Secret.forChildEnv({ TOKEN: Redacted.make("s3cr3t") }).pipe(
          Effect.provideService(ActionOutputs, outputs.service)
        )
        assert.deepStrictEqual(env, { TOKEN: "s3cr3t" })
      })
    )

    it.effect(
      "masks every value it declassifies",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const outputs = recordingOutputs()
        const env = yield* Secret.forChildEnv({ A: Redacted.make("aaa"), B: Redacted.make("bbb") }).pipe(
          Effect.provideService(ActionOutputs, outputs.service)
        )
        assert.deepStrictEqual(outputs.masked, ["aaa", "bbb"])
        assert.deepStrictEqual(env, { A: "aaa", B: "bbb" })
      })
    )

    it.effect(
      "preserves an own __proto__ entry and masks every value in order",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const outputs = recordingOutputs()
        const env = yield* Secret.forChildEnv({
          ["__proto__"]: Redacted.make("proto-secret"),
          NORMAL: Redacted.make("normal-secret")
        }).pipe(Effect.provideService(ActionOutputs, outputs.service))
        assert.isTrue(R.has(env, "__proto__"))
        assert.deepStrictEqual(env, { ["__proto__"]: "proto-secret", NORMAL: "normal-secret" })
        assert.deepStrictEqual(outputs.masked, ["proto-secret", "normal-secret"])
      })
    )

    it.effect(
      "masks a value before that value is in the returned record",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const seen: Array<string> = []
        const service = ActionOutputs.makeTest({
          setSecret: (value) =>
            Effect.sync(() => {
              seen.push(`mask:${value}`)
            })
        })
        const env = yield* Secret.forChildEnv({ A: Redacted.make("aaa") }).pipe(
          Effect.provideService(ActionOutputs, service)
        )
        seen.push(`returned:${env.A}`)
        assert.deepStrictEqual(
          seen,
          ["mask:aaa", "returned:aaa"],
          "the ordering is the invariant: a mask after the caller holds plaintext is a mask the caller could skip"
        )
      })
    )

    it.effect(
      "returns an empty record for no entries, masking nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const outputs = recordingOutputs()
        const forChildEnv1 = yield* Secret.forChildEnv({}).pipe(Effect.provideService(ActionOutputs, outputs.service))
        assert.deepStrictEqual(forChildEnv1, {})
        assert.lengthOf(outputs.masked, 0)
      })
    )
  })

  describe("forRunnerFile", () => {
    it.effect(
      "masks then returns the plaintext",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const outputs = recordingOutputs()
        const forRunnerFile2 = yield* Secret.forRunnerFile(Redacted.make("ghs_abc")).pipe(
          Effect.provideService(ActionOutputs, outputs.service)
        )
        assert.strictEqual(forRunnerFile2, "ghs_abc")
        assert.deepStrictEqual(outputs.masked, ["ghs_abc"])
      })
    )
  })

  describe("forProcessEnv", () => {
    it.effect(
      "masks then returns the plaintext",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const outputs = recordingOutputs()
        const forProcessEnv3 = yield* Secret.forProcessEnv(Redacted.make("ghs_env")).pipe(
          Effect.provideService(ActionOutputs, outputs.service)
        )
        assert.strictEqual(forProcessEnv3, "ghs_env")
        assert.deepStrictEqual(outputs.masked, ["ghs_env"])
      })
    )

    it.effect(
      "masks before the caller holds the plaintext",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const seen: Array<string> = []
        const service = ActionOutputs.makeTest({
          setSecret: (value) =>
            Effect.sync(() => {
              seen.push(`mask:${value}`)
            })
        })
        const plaintext = yield* Secret.forProcessEnv(Redacted.make("bridged")).pipe(
          Effect.provideService(ActionOutputs, service)
        )
        seen.push(`returned:${plaintext}`)
        assert.deepStrictEqual(
          seen,
          ["mask:bridged", "returned:bridged"],
          "a mask after the caller holds plaintext is one it could skip on the way into process.env"
        )
      })
    )

    it.effect(
      "behaves identically to forRunnerFile — same mechanism, distinct audit name",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const outputs = recordingOutputs()
        const viaRunnerFile = yield* Secret.forRunnerFile(Redacted.make("same-secret")).pipe(
          Effect.provideService(ActionOutputs, outputs.service)
        )
        const viaProcessEnv = yield* Secret.forProcessEnv(Redacted.make("same-secret")).pipe(
          Effect.provideService(ActionOutputs, outputs.service)
        )
        assert.strictEqual(viaProcessEnv, viaRunnerFile)
        assert.deepStrictEqual(outputs.masked, ["same-secret", "same-secret"])
      })
    )
  })

  describe("mask", () => {
    it.effect(
      "registers the value with the log filter and resolves void",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const outputs = recordingOutputs()
        const result = yield* Secret.mask(Redacted.make("register-only")).pipe(
          Effect.provideService(ActionOutputs, outputs.service)
        )
        assert.isUndefined(result)
        assert.deepStrictEqual(outputs.masked, ["register-only"])
      })
    )

    it.effect(
      "registers through the same route as forRunnerFile — one mechanism, observed identically",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const outputs = recordingOutputs()
        yield* Secret.forRunnerFile(Redacted.make("same-route")).pipe(
          Effect.provideService(ActionOutputs, outputs.service)
        )
        yield* Secret.mask(Redacted.make("same-route")).pipe(Effect.provideService(ActionOutputs, outputs.service))
        assert.deepStrictEqual(outputs.masked, ["same-route", "same-route"])
      })
    )

    it("never hands back plaintext — the success channel is void, by type", () => {
      const witness: (secret: Redacted.Redacted<string>) => Effect.Effect<void, never, ActionOutputs> = Secret.mask
      assert.strictEqual(
        witness,
        Secret.mask,
        "the proof is the typed witness: a mask returning plaintext (A = string) would not be assignable to void"
      )
    })
  })

  describe("adopt", () => {
    it.effect(
      "re-wraps a plaintext handoff as Redacted",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const adopted = yield* Secret.adopt("HANDOFF_TOKEN").pipe(
          Effect.provideService(ConfigProvider.ConfigProvider, configFrom({ HANDOFF_TOKEN: "from-parent" }))
        )
        assert.strictEqual(Redacted.value(adopted), "from-parent")
        assert.notInclude(String(adopted), "from-parent", "a Redacted must not leak through coercion")
      })
    )

    it.effect(
      "fails when the handoff variable is absent, rather than yielding an empty secret",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const exit = yield* Effect.exit(
          Secret.adopt("ABSENT_TOKEN").pipe(Effect.provideService(ConfigProvider.ConfigProvider, configFrom({})))
        )
        assert.isTrue(Exit.isFailure(exit))
      })
    )
  })

  describe("the declassification invariant", () => {
    const stripComments = (source: string): string =>
      pipe(source, Str.replace(/(^|\n)\s*\/\/.*/g, "$1"), Str.replace(/\/\*[\s\S]*?\*\//g, ""))

    const unwrappingModules = (): ReadonlyArray<string> =>
      A.filter(sourceModules, (module) => Str.includes("Redacted.value")(stripComments(sourceOf(module))))

    it("only Secret.rules.ts unwraps a Redacted", () => {
      assert.deepStrictEqual(
        unwrappingModules(),
        ["Secret.rules.ts"],
        "declassification stays coupled to masking only because nothing else may unwrap a Redacted"
      )
    })

    it("the guard can fail — it is asserting on a non-empty set", () => {
      assert.isAbove(
        unwrappingModules().length,
        0,
        "without this control the guard passes if Redacted were unused or the comment stripper blinded the scan"
      )
    })

    it("the comment stripper removes comments and only comments", () => {
      assert.notInclude(
        stripComments("/** mentions Redacted.value in TSDoc */\nconst a = 1;"),
        "Redacted.value",
        "a raw scan reads TSDoc as code, reporting a module that explains it does not unwrap as unwrapping"
      )
      assert.include(
        stripComments("// a note\nconst t = Redacted.value(s);"),
        "Redacted.value",
        "the stripper is load-bearing for the invariant, so it is tested rather than trusted"
      )
    })

    it("stripping order survives a `/*`-bearing token inside a LINE comment", () => {
      const fixture = "// note: see src/* for glob patterns\nconst v = Redacted.value(s);\n/** trailing doc */\n"
      assert.include(
        stripComments(fixture),
        "Redacted.value",
        "lines strip first: to a regex src/* or @octokit/* opens a block that eats real code up to the next */"
      )
    })
  })
})
