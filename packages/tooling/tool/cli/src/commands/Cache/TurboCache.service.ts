/**
 * What a turbo run's cache plan reads from the host: the environment's cache variables, the machine's enrollment file,
 * the pins and the runtimes on `PATH`, and the token's 1Password reference. It never fails: whatever cannot be read is
 * read as absent or unread, and the rule (`TurboCache.rules.ts`) turns that into a local run with why.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { CacheEnrollmentJson, machineFileOf } from "./CacheEnrollment.schema.ts"
import { cachePlanOf, referenceOf, runtimePinsOf, settingsOf } from "./TurboCache.rules.ts"
import { CacheEnvironment, CacheInputs, CachePlan, MachineFile, TokenReading } from "./TurboCache.schema.ts"

/**
 * What a run's cache plan reads from the host.
 *
 * @category services
 */
export interface TurboCacheShape {
  /** The rule's inputs for a turbo run with these arguments, and the plan the rule makes of them. */
  readonly read: (
    args: ReadonlyArray<string>
  ) => Effect.Effect<{ readonly inputs: CacheInputs; readonly plan: CachePlan }>
  /** Reads a 1Password reference with `op read --no-newline`; a failure is `Unread`, with why. */
  readonly readToken: (reference: string) => Effect.Effect<TokenReading>
}

/** A variable of the environment, none when unset or unreadable. */
const variable = (name: string): Effect.Effect<O.Option<string>> =>
  Config.option(Config.String(name)).pipe(Effect.orElseSucceed(() => O.none<string>()))

/** The host as a run's cache plan reads it. */
const hostLive = Effect.fnUntraced(function* (): Effect.fn.Return<
  TurboCacheShape,
  never,
  Repo | FileSystem.FileSystem
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem

  const environment = Effect.gen(function* () {
    const ci = yield* variable("CI")
    const token = yield* Config.option(Config.Redacted("TURBO_TOKEN")).pipe(
      Effect.orElseSucceed(() => O.none<Redacted.Redacted<string>>())
    )
    return CacheEnvironment.make({
      ci: O.exists(ci, (value) => Str.trim(value) === "true"),
      turboCache: yield* variable("TURBO_CACHE"),
      turboCacheDir: yield* variable("TURBO_CACHE_DIR"),
      api: yield* variable("TURBO_API"),
      team: yield* variable("TURBO_TEAM"),
      token,
      home: yield* variable("HOME"),
      configHome: yield* variable("XDG_CONFIG_HOME")
    })
  })

  /** The machine's file: absent, malformed with why, or what it holds. */
  const machineOf = Effect.fnUntraced(function* (env: CacheEnvironment): Effect.fn.Return<MachineFile> {
    const where = machineFileOf({ configHome: env.configHome, home: env.home })
    if (O.isNone(where)) return MachineFile.cases.Absent.make({ file: O.none() })
    const file = where.value
    const text = yield* fs.readFileString(file).pipe(
      Effect.asSome,
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone),
      Effect.result
    )
    if (Result.isFailure(text))
      return MachineFile.cases.Malformed.make({ file, fault: `it could not be read: ${text.failure.message}` })
    if (O.isNone(text.success)) return MachineFile.cases.Absent.make({ file: where })
    return yield* S.decodeEffect(CacheEnrollmentJson)(text.success.value).pipe(
      Effect.map((enrollment) => MachineFile.cases.Enrolled.make({ file, enrollment })),
      Effect.catch((error) => Effect.succeed(MachineFile.cases.Malformed.make({ file, fault: error.message })))
    )
  })

  /** What a tool printed when it ran and passed; none otherwise. */
  const answer = (call: {
    readonly command: string
    readonly args: ReadonlyArray<string>
  }): Effect.Effect<O.Option<string>> =>
    repo.run(call.command, call.args).pipe(
      Effect.map((reply) => (reply.code === 0 ? O.some(reply.stdout) : O.none())),
      Effect.orElseSucceed(() => O.none<string>())
    )

  /** A file of the repository's root, none when it cannot be read. */
  const rootFile = (name: string): Effect.Effect<O.Option<string>> =>
    repo.text(repo.join(repo.root, name)).pipe(Effect.option)

  const readToken: TurboCacheShape["readToken"] = (reference) =>
    repo.run("op", ["read", "--no-newline", reference]).pipe(
      Effect.map((reply) =>
        reply.code !== 0
          ? TokenReading.cases.Unread.make({ why: "op read failed" })
          : Str.isEmpty(reply.stdout)
            ? TokenReading.cases.Unread.make({ why: "op read answered nothing" })
            : TokenReading.cases.Read.make({ token: Redacted.make(reply.stdout) })
      ),
      Effect.orElseSucceed(() => TokenReading.cases.Unread.make({ why: "op could not be run" }))
    )

  const read: TurboCacheShape["read"] = Effect.fnUntraced(function* (
    args: ReadonlyArray<string>
  ): Effect.fn.Return<{ readonly inputs: CacheInputs; readonly plan: CachePlan }> {
    const env = yield* environment
    // On CI the workflow owns the cache: nothing more is read.
    if (env.ci) {
      const inputs = CacheInputs.make({
        environment: env,
        machine: MachineFile.cases.Absent.make({ file: O.none() }),
        args,
        pins: [],
        reading: TokenReading.cases.NotAsked.make({})
      })
      return { inputs, plan: cachePlanOf(inputs) }
    }
    const machine = yield* machineOf(env)
    const reference = referenceOf(settingsOf({ environment: env, machine }))
    const [toolVersions, bunVersion, node, bun, reading] = yield* Effect.all(
      [
        rootFile(".tool-versions"),
        rootFile(".bun-version"),
        answer({ command: "node", args: ["--version"] }),
        answer({ command: "bun", args: ["--version"] }),
        O.match(reference, { onNone: () => Effect.succeed(TokenReading.cases.NotAsked.make({})), onSome: readToken })
      ],
      { concurrency: 5 }
    )
    const inputs = CacheInputs.make({
      environment: env,
      machine,
      args,
      pins: runtimePinsOf({ toolVersions, bunVersion, node, bun }),
      reading
    })
    return { inputs, plan: cachePlanOf(inputs) }
  })

  return { read, readToken }
})

/**
 * The host a turbo run's cache plan is read from.
 *
 * @category services
 */
export class TurboCache extends Context.Service<TurboCache, TurboCacheShape>()($I.id("TurboCache")) {
  /**
   * The real host: the process's environment, the machine's file, the repository's pin files, and `node`, `bun` and
   * `op` on `PATH`.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<TurboCache, never, Repo | FileSystem.FileSystem> = hostLive().pipe(
    Effect.map(TurboCache.of),
    Layer.effect(TurboCache)
  )

  /**
   * A host held in memory, for a test: every run reads `inputs` with its own arguments, and every reference reads as
   * `reading`.
   *
   * @category constructors
   */
  static readonly inMemory = (input: {
    readonly inputs: CacheInputs
    readonly reading: TokenReading
  }): TurboCacheShape => {
    const read: TurboCacheShape["read"] = (args) => {
      const inputs = CacheInputs.make({ ...input.inputs, args })
      return Effect.succeed({ inputs, plan: cachePlanOf(inputs) })
    }
    const readToken: TurboCacheShape["readToken"] = () => Effect.succeed(input.reading)
    return { read, readToken }
  }

  /**
   * The host held in memory (`inMemory`), as a layer.
   *
   * @category layers
   */
  static readonly layerOf = (input: {
    readonly inputs: CacheInputs
    readonly reading: TokenReading
  }): Layer.Layer<TurboCache> =>
    Layer.sync(TurboCache, () => {
      const host = TurboCache.inMemory(input)
      const read: TurboCacheShape["read"] = host.read
      const readToken: TurboCacheShape["readToken"] = host.readToken
      return TurboCache.of({ read, readToken })
    })
}
