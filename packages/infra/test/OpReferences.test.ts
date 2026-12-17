/**
 * Which references a stack asks 1Password for: only lines of `env/op.env` that are references, only the names its
 * stage's plan reads as secrets, and none at all in a workflow. 1Password itself is never contacted here: the tests
 * stop at the references that would be handed to Alchemy's provider.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertExitFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClient from "effect/http/HttpClient"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import * as OnePassword from "@alchemy.run/1password"
import * as Alchemy from "alchemy"
import { AlchemyContext } from "alchemy/AlchemyContext"
import { AuthProvidersLive, ProfileStore } from "alchemy/Auth"
import { vi } from "vitest"

import { ReferenceValue, opEnvFile, ownEnvFile, referencesIn, secretNamesOf } from "@beep/infra/OpReferences"
import type { OpReferencesFailure } from "@beep/infra/OpReferencesSecrets"
import {
  ReferenceFileUnreadable,
  SecretReferencesError,
  opEnvReferences,
  referencesWanted
} from "@beep/infra/OpReferencesSecrets"

import { planOf } from "./planOf.ts"

/** A value that must reach nothing. */
const secret = "sk-live-do-not-hand-on"

const names = (stage: string) => secretNamesOf(planOf(stage))

vi.mock("@alchemy.run/1password", { spy: true })

const requested = ["OPENROUTER_API_KEY", "PREVIEW_TEST_ACCOUNT_PASSWORD", "PREVIEW_CLOUDFLARE_API_TOKEN"]
const wanted = referencesWanted(requested)
const text =
  "OPENROUTER_API_KEY=op://vault/model/credential\nPREVIEW_TEST_ACCOUNT_PASSWORD=op://vault/preview/password\n"
const own = 'PREVIEW_CLOUDFLARE_API_TOKEN="op://A Vault/Second Account/TOKEN"\nOPENROUTER_API_KEY=op://vault/own/key\n'
const committedReferences = {
  OPENROUTER_API_KEY: "op://vault/model/credential",
  PREVIEW_TEST_ACCOUNT_PASSWORD: "op://vault/preview/password"
}
const localReferences = {
  OPENROUTER_API_KEY: "op://vault/own/key",
  PREVIEW_CLOUDFLARE_API_TOKEN: "op://A Vault/Second Account/TOKEN"
}

const fixtures = (readFileString: FileSystem.FileSystem["readFileString"]) =>
  Layer.mergeAll(
    Path.layer,
    Layer.succeed(FileSystem.FileSystem, FileSystem.makeNoop({ readFileString })),
    ConfigProvider.layer(ConfigProvider.fromEnv({ env: R.singleton("CI", "true") }))
  )

const packagePath = Str.slice(0, -"/test".length)(import.meta.dirname)
const absentFiles = FileSystem.makeNoop({})
const files = (contents: R.ReadonlyRecord<string, string>) =>
  fixtures((file) =>
    O.match(R.get(contents, Str.slice(packagePath.length + 1)(file)), {
      onSome: Effect.succeed,
      onNone: () => absentFiles.readFileString(file)
    })
  )

/** The process's environment for one case, put back afterwards. */
const inProcess: {
  (env: Record<string, string | undefined>): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  <A, E, R>(effect: Effect.Effect<A, E, R>, env: Record<string, string | undefined>): Effect.Effect<A, E, R>
} = dual(2, <A, E, R>(effect: Effect.Effect<A, E, R>, env: Record<string, string | undefined>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      // This check itself may run in a workflow: every case states the `CI` it means.
      vi.stubEnv("CI", undefined)
      A.forEach(requested, (name) => vi.stubEnv(name, undefined))
      A.forEach(R.toEntries(env), ([name, value]) => vi.stubEnv(name, value))
    }),
    () => effect,
    () => Effect.sync(() => vi.unstubAllEnvs())
  )
)

describe("the references a stack asks 1Password for", () => {
  it("only a line that is a reference is handed on: no comment, no template, no value typed by mistake", () => {
    const text = A.join(
      [
        "# OPENROUTER_API_KEY=op://vault/item/commented",
        "A=op://vault/item/field",
        'B="op://A Vault/An Item/section/field"',
        "C=op://A Vault/An Item/field",
        "D=op://<vault>/<item>/<field>",
        `E=${secret}`,
        "F=op://vault/item/first",
        "  F=op://vault/item/last  ",
        "G=op://vault/item/not-asked-for",
        'I="op://<vault>/<item>/<field>"',
        "J=op://vault/item"
      ],
      "\n"
    )
    expect(referencesIn({ text, names: ["OPENROUTER_API_KEY", "A", "B", "C", "D", "E", "F", "H", "I", "J"] })).toEqual({
      A: "op://vault/item/field",
      B: "op://A Vault/An Item/section/field",
      F: "op://vault/item/last"
    })
  })

  it("keeps quoted reference bytes, ignores CRLF and Unicode edge whitespace, and lets an invalid last line win", () => {
    expect(
      referencesIn({
        text: '\u00a0A="op://A Vault/An Item/ field "\ufeff\r\nB=op://v/i/first\r\nB=not-a-reference\r\n',
        names: ["A", "B"]
      })
    ).toEqual({ A: "op://A Vault/An Item/ field " })
  })

  it.each(["op://vault/item/field", '"op://A Vault/An Item/ field "'])("writes %s back as it was read", (text) => {
    assertSuccess(Result.flatMap(ReferenceValue.decodeResult(text), ReferenceValue.encodeResult), text)
  })

  it("a stage is asked only for what its plan reads: a test stage for nothing, production for its key and sign-up list, a preview for its gate", () => {
    expect(names("prod")).toEqual(["OPENROUTER_API_KEY", "TYPESAFE_AI_API_KEY", "DISCORD_BOT_TOKEN", "SIGN_UP"])
    expect(names("pr-42")).toEqual(["PREVIEW_TEST_ACCOUNT_PASSWORD", "PREVIEW_ACCESS"])
    expect(names("staging")).toEqual(["STAGING_TEST_ACCOUNT_PASSWORD"])
    expect(names("test_ben")).toEqual([])
    // A personal stage's stack names no secrets provider: its plan names no secret.
    expect(names("dev_ben")).toEqual([])
  })
})

type ReferenceServices = FileSystem.FileSystem | Path.Path
type ReferenceFailure = Config.ConfigError | ReferenceFileUnreadable

describe("the references a stack reads from its files", () => {
  layer(files({ [opEnvFile]: text, [ownEnvFile]: own }))((it) => {
    it.effect(
      "the owner's reference wins over a committed reference of the same name",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReferenceFailure, ReferenceServices> {
        const references = yield* inProcess(wanted, {})
        expect(references).toEqual({ ...committedReferences, ...localReferences })
      })
    )
  })

  layer(files(R.singleton(opEnvFile, text)))((it) => {
    it.effect.each(["false", "0", ""])(
      "reads the committed file with CI=%j and no local file",
      Effect.fnUntraced(function* (CI: string): Effect.fn.Return<void, ReferenceFailure, ReferenceServices> {
        const references = yield* inProcess(wanted, { CI })
        expect(references).toEqual(committedReferences)
      })
    )

    it.effect.each(["", "synthetic shell value"])(
      "skips a name whose exported value is %j",
      Effect.fnUntraced(function* (value: string): Effect.fn.Return<void, ReferenceFailure, ReferenceServices> {
        const references = yield* inProcess(wanted, { OPENROUTER_API_KEY: value })
        expect(references).toEqual({
          PREVIEW_TEST_ACCOUNT_PASSWORD: committedReferences.PREVIEW_TEST_ACCOUNT_PASSWORD
        })
      })
    )
  })

  layer(fixtures(() => Effect.die(new Cause.NoSuchElementError("CI must never read the references files"))))((it) => {
    it.effect.each(["true", " ", "yes"])(
      "does not read either file with CI=%j",
      Effect.fnUntraced(function* (CI: string): Effect.fn.Return<void, ReferenceFailure, ReferenceServices> {
        const references = yield* inProcess(wanted, { CI })
        expect(references).toEqual({})
      })
    )
  })

  layer(files(R.singleton(ownEnvFile, own)))((it) => {
    it.effect(
      "reads a local file when the committed file is absent",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReferenceFailure, ReferenceServices> {
        const references = yield* inProcess(wanted, {})
        expect(references).toEqual(localReferences)
      })
    )
  })

  layer(files({}))((it) => {
    it.effect(
      "asks for nothing when both files are absent",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReferenceFailure, ReferenceServices> {
        const references = yield* inProcess(wanted, {})
        expect(references).toEqual({})
      })
    )
  })
})

// The owner's file is there but cannot be read: on main it counted as absent, and the committed reference stood in.
const unreadable = PlatformError.badArgument({
  module: "FileSystem",
  method: "readFileString",
  description: "synthetic: the file is there but cannot be read"
})

describe("a references file that is there but cannot be read", () => {
  layer(fixtures((file) => (Str.endsWith(ownEnvFile)(file) ? Effect.fail(unreadable) : Effect.succeed(text))))((it) => {
    it.effect(
      "stops the stack, naming the file, and no committed reference stands in for it",
      // Flipped: the references the file would have given are the failure here.
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Record<string, string>, ReferenceServices> {
        const refusal = yield* wanted.pipe(Effect.flip, inProcess({}))
        expect(refusal).toBeInstanceOf(ReferenceFileUnreadable)
        expect(refusal).toMatchObject({ file: ownEnvFile, cause: unreadable })
        expect(refusal.message).toBe(
          "packages/infra/env/op.env.local is there but could not be read. Fix its permissions, or move it away, then run again."
        )
      })
    )
  })
})

const vaultServices = Layer.mergeAll(
  files(R.singleton(opEnvFile, text)),
  Layer.succeed(Alchemy.Stage, "prod"),
  Layer.succeed(Alchemy.Stack, {
    name: "test-references",
    stage: "prod",
    resources: {},
    bindings: {},
    actions: {}
  }),
  Layer.mock(AlchemyContext, { dotAlchemy: ".alchemy", dev: false, adopt: false }),
  AuthProvidersLive,
  Layer.mock(ProfileStore, {}),
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make(() => Effect.die(new Cause.NoSuchElementError("network is unavailable in this test")))
  ),
  Layer.mock(ChildProcessSpawner.ChildProcessSpawner, {}),
  Layer.mock(SecureRandom.SecureRandom, {})
)

const vault = vi.mocked(OnePassword.SecretReferences)
const buildReferences = opEnvReferences((stage) => (stage === "prod" ? requested : [])).layer.pipe(Layer.build)

layer(vaultServices)("the stack's vault provider", (it) => {
  it.beforeEach(() => {
    vault.mockReset()
  })

  it.effect(
    "constructs no provider when every reference is skipped",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      OpReferencesFailure,
      Layer.Success<typeof vaultServices> | Scope.Scope
    > {
      yield* inProcess(buildReferences, { CI: "true" })
      expect(vault).not.toHaveBeenCalled()
    })
  )

  it.effect(
    "hands the vault exactly the selected references",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      OpReferencesFailure,
      Layer.Success<typeof vaultServices> | Scope.Scope
    > {
      vault.mockReturnValue(new OnePassword.OnePasswordSecretsProvider({ layer: Layer.empty }))
      yield* inProcess(buildReferences, { OPENROUTER_API_KEY: "synthetic external value" })
      expect(vault).toHaveBeenCalledExactlyOnceWith({
        references: { PREVIEW_TEST_ACCOUNT_PASSWORD: committedReferences.PREVIEW_TEST_ACCOUNT_PASSWORD }
      })
    })
  )

  it.effect(
    "fails, naming the step, with the vault's refusal as the cause and no reference in its words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Layer.Success<typeof vaultServices> | Scope.Scope> {
      const cause = "synthetic vault refusal"
      vault.mockReturnValue(
        new OnePassword.OnePasswordSecretsProvider({ layer: Layer.effectDiscard(Effect.fail(cause)) })
      )
      const exit = yield* buildReferences.pipe(Effect.exit, inProcess({}))
      const refusal = SecretReferencesError.make({ cause })
      assertExitFailure(exit, Cause.fail(refusal))
      expect(refusal.message).toBe(
        "1Password did not load the secrets this stage reads by the references in packages/infra/env/op.env and packages/infra/env/op.env.local. Unlock the 1Password app and check that each reference names an item it has, or export the variable in the shell, then run again."
      )
      expect(refusal.message).not.toContain("op://")
    })
  )
})
