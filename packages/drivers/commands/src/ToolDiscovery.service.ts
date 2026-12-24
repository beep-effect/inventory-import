/**
 * Finding a command-line tool: probing its global and project-local copies, reading their versions, and choosing the
 * copy its policy asks for.
 *
 * **Details**
 *
 * What a probe found is cached per tool name and version probe. A found tool is remembered until it is invalidated; a
 * missing one is probed again on the next ask, so a tool installed meanwhile is seen.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cache from "effect/Cache"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnknownValue } from "@beep/schema/Wire"
import { getSomesStruct } from "@beep/utils/Option"

import { ExecContext, LocalExec, LocalExecError } from "./LocalExec.service.ts"
import { Run } from "./Run.schema.ts"
import type { Tool } from "./Tool.schema.ts"
import { MismatchPolicy, ToolSource, VersionProbe } from "./Tool.schema.ts"
import { $I } from "./internal/identity.ts"

/** A member of the test double that no override stubs was used. */
class ToolDiscoveryUnstubbedError extends S.TaggedError<ToolDiscoveryUnstubbedError, { readonly brand: unique symbol }>(
  $I.id("ToolDiscoveryUnstubbedError")
)(
  "ToolDiscoveryUnstubbedError",
  { message: S.String },
  { description: "An unstubbed tool-discovery test-double member was exercised." }
) {}

/** How many tools' probe results the cache keeps. */
const CACHE_CAPACITY = 256

/** The first `major.minor.patch` in a text, with any pre-release or build suffix. */
const DEFAULT_VERSION_PATTERN = /(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)/

/**
 * Where a tool was resolved from: its global copy or its project-local one.
 *
 * **Example** (Tell a project-local resolution)
 *
 * ```ts
 * import { ResolvedSource } from "@beep/commands/ToolDiscovery"
 *
 * ResolvedSource.is.Local("Local")
 * // => true
 * ```
 *
 * @see {@link ResolvedSource.Encoded} for the input alternatives `"Global"` and `"Local"`
 * @category models
 */
export const ResolvedSource = LiteralKit(["Global", "Local"]).pipe(
  $I.annotate("ResolvedSource", {
    description: "Where a tool was resolved from: its global copy or its project-local one."
  })
)

export type ResolvedSource = typeof ResolvedSource.Type

export declare namespace ResolvedSource {
  /**
   * {@link ResolvedSource} as it is encoded.
   *
   * @see {@link ResolvedSource} for the schema that distinguishes the cases `"Global"` and `"Local"`
   * @category models
   */
  export type Encoded = "Global" | "Local"
}

/**
 * A tool that was found, with everything discovery learned about it.
 *
 * **Example** (Build the command of a global tool)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as ChildProcess from "effect/process/ChildProcess"
 *
 * import { ResolvedTool } from "@beep/commands/ToolDiscovery"
 *
 * const tool = ResolvedTool.make({
 *   name: "biome",
 *   source: "Global",
 *   version: O.some("1.9.4"),
 *   globalVersion: O.some("1.9.4"),
 *   localVersion: O.none(),
 *   mismatch: false
 * })
 * const command = tool.command("check")
 * ChildProcess.isStandardCommand(command) && command.command
 * // => "biome"
 * ```
 *
 * @see {@link ResolvedTool.Encoded} for fields such as `name` and `source`
 * @category models
 */
export class ResolvedTool extends S.Class<ResolvedTool, { readonly brand: unique symbol }>($I.id("ResolvedTool"))(
  {
    name: S.String.pipe(S.annotateKey({ description: "The executable name." })),
    source: ResolvedSource.pipe(S.annotateKey({ description: "Which copy this resolution selected." })),
    version: S.Option(S.String).pipe(
      S.annotateKey({ description: "The selected copy's version, when one could be read." })
    ),
    globalVersion: S.Option(S.String).pipe(
      S.annotateKey({ description: "The global copy's version, when it exists and reports one." })
    ),
    localVersion: S.Option(S.String).pipe(
      S.annotateKey({ description: "The project-local copy's version, when it exists and reports one." })
    ),
    mismatch: S.Boolean.pipe(S.annotateKey({ description: "Whether the two copies reported different versions." })),
    context: S.optionalKey(ExecContext).pipe(
      S.annotateKey({ description: "The project-local execution context, when ResolvedTool.source is `Local`." })
    )
  },
  { description: "A tool that was found, with everything discovery learned about it." }
) {
  /**
   * The command that runs this copy of the tool with the arguments: through its execution context when it is the
   * project-local copy.
   *
   * **Example** (Run a project-local tool through its launcher)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { ExecContext } from "@beep/commands/LocalExec"
   * import { ResolvedTool } from "@beep/commands/ToolDiscovery"
   *
   * const tool: ResolvedTool = ResolvedTool.make({
   *   name: "biome",
   *   source: "Local",
   *   version: O.none(),
   *   globalVersion: O.none(),
   *   localVersion: O.none(),
   *   mismatch: false,
   *   context: ExecContext.make({
   *     label: "pnpm",
   *     prefix: ["pnpm", "exec"],
   *     dlxPrefix: ["pnpm", "dlx"],
   *     scriptPrefix: ["pnpm", "run"]
   *   })
   * })
   * const command = tool.command("check")
   * ChildProcess.isStandardCommand(command) && command.args
   * // => ["exec", "biome", "check"]
   * ```
   *
   * @category constructors
   */
  command(...args: ReadonlyArray<string>): ChildProcess.Command {
    const bare = ChildProcess.make(this.name, args)
    if (!ResolvedSource.is.Local(this.source)) return bare
    return O.match(O.fromUndefinedOr(this.context), {
      onNone: () => bare,
      onSome: (context) => context.apply(bare)
    })
  }
}

export declare namespace ResolvedTool {
  /**
   * {@link ResolvedTool} as it is encoded.
   *
   * @see {@link ResolvedTool} for the schema that checks fields such as `name` and `source`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly source: ResolvedSource.Encoded
    readonly version: O.Option<string>
    readonly globalVersion: O.Option<string>
    readonly localVersion: O.Option<string>
    readonly mismatch: boolean
    readonly context?: ExecContext.Encoded
  }
}

/**
 * A tool could not be found where it was required.
 *
 * **Example** (Name a missing tool)
 *
 * ```ts
 * import { ToolNotFoundError } from "@beep/commands/ToolDiscovery"
 *
 * ToolNotFoundError.make({ tool: "biome", searched: ["Global", "Local"] }).message
 * // => "Tool not found: biome (required Global and Local)"
 * ```
 *
 * @see {@link ToolNotFoundError.Encoded} for fields such as `_tag` and `tool`
 * @category errors
 */
export class ToolNotFoundError extends S.TaggedError<ToolNotFoundError, { readonly brand: unique symbol }>(
  $I.id("ToolNotFoundError")
)(
  "ToolNotFoundError",
  {
    tool: S.String.pipe(S.annotateKey({ description: "The tool that was looked for." })),
    searched: S.Array(ResolvedSource).pipe(
      S.annotateKey({ description: "The locations its `source` requirement demanded." })
    )
  },
  { description: "A tool could not be found where it was required." }
) {
  /**
   * The failure in words: the tool and the places it was required in.
   *
   * **Example** (Read a missing-tool failure)
   *
   * ```ts
   * import { ToolNotFoundError } from "@beep/commands/ToolDiscovery"
   *
   * const error: ToolNotFoundError = ToolNotFoundError.make({ tool: "biome", searched: ["Local"] })
   * error.message
   * // => "Tool not found: biome (required Local)"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `Tool not found: ${this.tool} (required ${A.join(this.searched, " and ")})`
  }
}

export declare namespace ToolNotFoundError {
  /**
   * {@link ToolNotFoundError} as it is encoded.
   *
   * @see {@link ToolNotFoundError} for the schema that checks fields such as `_tag` and `tool`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ToolNotFoundError"
    readonly tool: string
    readonly searched: ReadonlyArray<ResolvedSource.Encoded>
  }
}

/**
 * The global and project-local copies disagree, and the tool's policy is `Fail`.
 *
 * **Example** (Name a version mismatch)
 *
 * ```ts
 * import { ToolVersionMismatchError } from "@beep/commands/ToolDiscovery"
 *
 * ToolVersionMismatchError.make({ tool: "biome", globalVersion: "1.0.0", localVersion: "2.0.0" }).message
 * // => "Version mismatch for biome: global 1.0.0 vs local 2.0.0"
 * ```
 *
 * @see {@link ToolVersionMismatchError.Encoded} for fields such as `_tag` and `tool`
 * @category errors
 */
export class ToolVersionMismatchError extends S.TaggedError<
  ToolVersionMismatchError,
  { readonly brand: unique symbol }
>($I.id("ToolVersionMismatchError"))(
  "ToolVersionMismatchError",
  {
    tool: S.String.pipe(S.annotateKey({ description: "The tool." })),
    globalVersion: S.String.pipe(S.annotateKey({ description: "The global copy's version." })),
    localVersion: S.String.pipe(S.annotateKey({ description: "The project-local copy's version." }))
  },
  { description: "The global and project-local copies disagree, and the tool's policy is `Fail`." }
) {
  /**
   * The failure in words: the tool and its two versions.
   *
   * **Example** (Read a mismatch failure)
   *
   * ```ts
   * import { ToolVersionMismatchError } from "@beep/commands/ToolDiscovery"
   *
   * const error: ToolVersionMismatchError = ToolVersionMismatchError.make({
   *   tool: "tsc",
   *   globalVersion: "5.0.0",
   *   localVersion: "5.4.0"
   * })
   * error.message
   * // => "Version mismatch for tsc: global 5.0.0 vs local 5.4.0"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `Version mismatch for ${this.tool}: global ${this.globalVersion} vs local ${this.localVersion}`
  }
}

export declare namespace ToolVersionMismatchError {
  /**
   * {@link ToolVersionMismatchError} as it is encoded.
   *
   * @see {@link ToolVersionMismatchError} for the schema that checks fields such as `_tag` and `tool`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ToolVersionMismatchError"
    readonly tool: string
    readonly globalVersion: string
    readonly localVersion: string
  }
}

/**
 * A tool name that cannot safely be spawned was refused before any process started.
 *
 * **Example** (Refuse a flag-like name)
 *
 * ```ts
 * import { ToolRefusedError } from "@beep/commands/ToolDiscovery"
 *
 * ToolRefusedError.make({ tool: "-rf" }).message
 * // => 'Refused the tool name "-rf": a leading "-" would be read as a flag'
 * ```
 *
 * @see {@link ToolRefusedError.Encoded} for the `_tag` and `tool` fields
 * @category errors
 */
export class ToolRefusedError extends S.TaggedError<ToolRefusedError, { readonly brand: unique symbol }>(
  $I.id("ToolRefusedError")
)(
  "ToolRefusedError",
  { tool: S.String.pipe(S.annotateKey({ description: "The refused name." })) },
  { description: "A tool name that cannot safely be spawned was refused before any process started." }
) {
  /**
   * The refusal in words: an empty name, or a name a process would read as a flag.
   *
   * **Example** (Read the refusal of an empty name)
   *
   * ```ts
   * import { ToolRefusedError } from "@beep/commands/ToolDiscovery"
   *
   * const error: ToolRefusedError = ToolRefusedError.make({ tool: "" })
   * error.message
   * // => "Refused an empty tool name"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return Str.isEmpty(this.tool)
      ? "Refused an empty tool name"
      : `Refused the tool name "${this.tool}": a leading "-" would be read as a flag`
  }
}

export declare namespace ToolRefusedError {
  /**
   * {@link ToolRefusedError} as it is encoded.
   *
   * @see {@link ToolRefusedError} for the schema that checks the `_tag` and `tool` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ToolRefusedError"
    readonly tool: string
  }
}

/**
 * Every typed failure of tool resolution.
 *
 * **Example** (Tell a missing tool)
 *
 * ```ts
 * import { ToolNotFoundError, ToolResolutionFailure } from "@beep/commands/ToolDiscovery"
 *
 * ToolResolutionFailure.guards.ToolNotFoundError(ToolNotFoundError.make({ tool: "biome", searched: ["Global"] }))
 * // => true
 * ```
 *
 * @see {@link ToolResolutionFailure.Encoded} for the input alternatives including `ToolNotFoundError.Encoded` and `ToolVersionMismatchError.Encoded`
 * @category models
 */
export const ToolResolutionFailure = S.Union([
  ToolNotFoundError,
  ToolVersionMismatchError,
  ToolRefusedError,
  LocalExecError
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("ToolResolutionFailure", { description: "Every typed failure of tool resolution." })
)

export type ToolResolutionFailure = typeof ToolResolutionFailure.Type

export declare namespace ToolResolutionFailure {
  /**
   * {@link ToolResolutionFailure} as it is encoded.
   *
   * @see {@link ToolResolutionFailure} for the schema that distinguishes the cases including `ToolNotFoundError.Encoded` and `ToolVersionMismatchError.Encoded`
   * @category models
   */
  export type Encoded =
    | ToolNotFoundError.Encoded
    | ToolVersionMismatchError.Encoded
    | ToolRefusedError.Encoded
    | LocalExecError.Encoded
}

/** What probing one location found: whether the executable ran, and the version it reported, if any. */
interface Probe {
  readonly found: boolean
  readonly version: O.Option<string>
}

/** What discovery learned of a tool, whatever its policy: both probes, and the local launcher context, if any. */
interface Evidence {
  readonly global: Probe
  readonly local: Probe
  readonly context: O.Option<ExecContext>
}

/** The cache key: everything a probe's outcome depends on, and nothing else. */
class EvidenceKey extends S.Opaque<EvidenceKey, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(
      S.annotateKey({
        description:
          "The executable being probed globally and project-locally, used to identify cached discovery evidence"
      })
    ),
    probe: VersionProbe.pipe(
      S.annotateKey({
        description:
          "How the tool is asked for its version and how its output is interpreted, distinguishing cached discovery evidence"
      })
    )
  }).pipe(
    $I.annotate("EvidenceKey", {
      description: "The cache key: everything the probe outcome depends on, and nothing else."
    })
  )
) {}

declare namespace EvidenceKey {
  export interface Encoded {
    readonly name: string
    readonly probe: VersionProbe.Encoded
  }
}

/** The probe of a location where the tool did not run. */
const missing: Probe = { found: false, version: O.none() }

/** The non-empty words of a flag, as arguments. */
const flagWords = (flag: string): ReadonlyArray<string> => A.filter(Str.split(/\s+/)(flag), Str.isNonEmpty)

/** The arguments a probe passes; a presence-only probe still asks `--version`, to see the executable run. */
const probeArgs = VersionProbe.match({
  VersionFlag: (probe) => flagWords(probe.flag),
  VersionJson: (probe) => flagWords(probe.flag),
  VersionNone: () => ["--version"]
})

/** The version a flag probe's pattern reads out of the output: its first capture group, else its whole match. */
const versionByPattern = (reading: { readonly probe: { readonly pattern?: string }; readonly stdout: string }) => {
  const pattern = O.match(O.fromUndefinedOr(reading.probe.pattern), {
    onNone: () => DEFAULT_VERSION_PATTERN,
    onSome: (source) => new RegExp(source)
  })
  return pipe(
    O.fromNullishOr(pattern.exec(reading.stdout)),
    O.flatMap((match) => O.orElse(O.fromUndefinedOr(match[1]), () => O.fromUndefinedOr(match[0])))
  )
}

/** The version a JSON probe reads at its dotted path, when the output is JSON and a string is there. */
const versionAtPath = (reading: { readonly path: string; readonly stdout: string }): O.Option<string> =>
  A.reduce(Str.split(".")(reading.path), UnknownValue.FromJson.decodeUnknownOption(reading.stdout), (current, key) =>
    O.flatMap(current, (value) =>
      P.isObjectKeyword(value) && !P.isFunction(value) && P.hasProperty(value, key) ? O.some(value[key]) : O.none()
    )
  ).pipe(O.filter(P.isString))

/** The version a probe reads out of a copy's output. */
const extractVersion: {
  (stdout: string): (probe: VersionProbe) => O.Option<string>
  (probe: VersionProbe, stdout: string): O.Option<string>
} = dual(2, (probe: VersionProbe, stdout: string): O.Option<string> =>
  VersionProbe.match(probe, {
    VersionFlag: (flag) => versionByPattern({ probe: flag, stdout }),
    VersionJson: (json) => versionAtPath({ path: json.path, stdout }),
    VersionNone: () => O.none()
  })
)

/** Runs one copy of the tool with the probe and says what it found; any failure means it was not found. */
const probeLocation: {
  (
    probe: VersionProbe
  ): (command: ChildProcess.Command) => Effect.Effect<Probe, never, ChildProcessSpawner.ChildProcessSpawner>
  (
    command: ChildProcess.Command,
    probe: VersionProbe
  ): Effect.Effect<Probe, never, ChildProcessSpawner.ChildProcessSpawner>
} = dual(
  2,
  (
    command: ChildProcess.Command,
    probe: VersionProbe
  ): Effect.Effect<Probe, never, ChildProcessSpawner.ChildProcessSpawner> =>
    Run.collect(command).pipe(
      Effect.map((output): Probe => ({ found: true, version: extractVersion(probe, output.stdout) })),
      Effect.orElseSucceed(() => missing)
    )
)

/**
 * What the tool discovery service offers.
 *
 * @category services
 */
export interface ToolDiscoveryShape {
  /**
   * Forgets what was learned of one tool, so its next resolution probes again.
   */
  readonly invalidate: (tool: Tool) => Effect.Effect<void>
  /**
   * Forgets what was learned of every tool.
   */
  readonly invalidateAll: Effect.Effect<void>
  /**
   * Whether the tool resolves; every failure answers `false`.
   */
  readonly isAvailable: (tool: Tool) => Effect.Effect<boolean>
  /**
   * Finds the tool where its policy requires it, with its versions, or fails saying why not.
   */
  readonly resolve: (tool: Tool) => Effect.Effect<ResolvedTool, ToolResolutionFailure>
}

/** The locations a source requirement demands. */
const requiredSources = ToolSource.match({
  Any: (): ReadonlyArray<ResolvedSource> => [ResolvedSource.Enum.Global, ResolvedSource.Enum.Local],
  Both: (): ReadonlyArray<ResolvedSource> => [ResolvedSource.Enum.Global, ResolvedSource.Enum.Local],
  Global: (): ReadonlyArray<ResolvedSource> => [ResolvedSource.Enum.Global],
  Local: (): ReadonlyArray<ResolvedSource> => [ResolvedSource.Enum.Local]
})

/** Whether the evidence satisfies a source requirement. */
const isSatisfied = (check: { readonly source: ToolSource; readonly evidence: Evidence }): boolean => {
  const { global, local } = check.evidence
  return ToolSource.match(check.source, {
    Any: () => global.found || local.found,
    Both: () => global.found && local.found,
    Global: () => global.found,
    Local: () => local.found
  })
}

/** The two versions, when both copies ran, both reported a version, and the versions differ. */
const mismatchedVersions = (evidence: Evidence): O.Option<readonly [string, string]> =>
  evidence.global.found && evidence.local.found
    ? pipe(
        O.all([evidence.global.version, evidence.local.version] as const),
        O.filter(([globalVersion, localVersion]) => globalVersion !== localVersion)
      )
    : O.none()

/** The copy a resolution selects: the one its source names, else the one its mismatch policy or the evidence picks. */
const selectSource = (choice: {
  readonly tool: Tool
  readonly evidence: Evidence
  readonly mismatch: boolean
}): ResolvedSource => {
  const { tool, evidence, mismatch } = choice
  const either = (): ResolvedSource =>
    (mismatch && MismatchPolicy.is.PreferGlobal(tool.onMismatch)) || !evidence.local.found
      ? ResolvedSource.Enum.Global
      : ResolvedSource.Enum.Local
  return ToolSource.match(tool.source, {
    Any: either,
    Both: either,
    Global: () => ResolvedSource.Enum.Global,
    Local: () => ResolvedSource.Enum.Local
  })
}

/** The cache key of a tool. */
const keyOf = (tool: Tool): EvidenceKey => EvidenceKey.make({ name: tool.name, probe: tool.version })

/** Whether a probe found the tool in either place, so its evidence is worth remembering. */
const foundAnywhere = (evidence: Evidence): boolean => evidence.global.found || evidence.local.found

/** Whether a tool name is refused before any probe: an empty name, or one that would read as a flag. */
const isRefusedName = (name: string): boolean => Str.isEmpty(name) || Str.startsWith("-")(name)

/** The resolution of a tool its evidence satisfies: the selected copy, its version, and its context when local. */
const resolvedFrom = (choice: {
  readonly tool: Tool
  readonly evidence: Evidence
  readonly mismatch: boolean
}): ResolvedTool => {
  const { tool, evidence, mismatch } = choice
  const selected = selectSource({ tool, evidence, mismatch })
  const isLocal = ResolvedSource.is.Local(selected)
  return ResolvedTool.make({
    name: tool.name,
    source: selected,
    version: isLocal ? evidence.local.version : evidence.global.version,
    globalVersion: evidence.global.version,
    localVersion: evidence.local.version,
    mismatch,
    ...getSomesStruct({ context: O.filter(evidence.context, () => isLocal) })
  })
}

/** The service, over the local execution context and the spawner. */
const make = Effect.fnUntraced(function* (): Effect.fn.Return<
  ToolDiscoveryShape,
  never,
  LocalExec | ChildProcessSpawner.ChildProcessSpawner
> {
  const local = yield* LocalExec
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

  const cache = yield* Cache.makeWith(
    Effect.fnUntraced(function* (
      key: EvidenceKey
    ): Effect.fn.Return<Evidence, LocalExecError, ChildProcessSpawner.ChildProcessSpawner> {
      const context = yield* local.context
      const args = probeArgs(key.probe)
      const globalProbe = yield* probeLocation(ChildProcess.make(key.name, args), key.probe)
      const localProbe = yield* O.match(context, {
        onNone: () => Effect.succeed(missing),
        onSome: (execContext) => probeLocation(execContext.apply(ChildProcess.make(key.name, args)), key.probe)
      })
      return { global: globalProbe, local: localProbe, context }
    }),
    {
      capacity: CACHE_CAPACITY,
      timeToLive: (exit: Exit.Exit<Evidence, LocalExecError>) =>
        Exit.isSuccess(exit) && foundAnywhere(exit.value) ? Duration.infinity : Duration.zero
    }
  ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner))

  const resolve: ToolDiscoveryShape["resolve"] = Effect.fn("ToolDiscovery.resolve")(function* (
    tool: Tool
  ): Effect.fn.Return<ResolvedTool, ToolResolutionFailure> {
    if (isRefusedName(tool.name)) {
      return yield* ToolRefusedError.make({ tool: tool.name })
    }
    const evidence = yield* Cache.get(cache, keyOf(tool))
    if (!isSatisfied({ source: tool.source, evidence })) {
      return yield* ToolNotFoundError.make({ tool: tool.name, searched: requiredSources(tool.source) })
    }
    const versions = mismatchedVersions(evidence)
    if (O.isSome(versions) && MismatchPolicy.is.Fail(tool.onMismatch)) {
      const [globalVersion, localVersion] = versions.value
      return yield* ToolVersionMismatchError.make({ tool: tool.name, globalVersion, localVersion })
    }
    return resolvedFrom({ tool, evidence, mismatch: O.isSome(versions) })
  })

  const isAvailable: ToolDiscoveryShape["isAvailable"] = Effect.fn("ToolDiscovery.isAvailable")(function* (
    tool: Tool
  ): Effect.fn.Return<boolean> {
    return yield* resolve(tool).pipe(
      Effect.as(true),
      Effect.orElseSucceed(() => false)
    )
  })

  const invalidate: ToolDiscoveryShape["invalidate"] = (tool) => Cache.invalidate(cache, keyOf(tool))

  const invalidateAll: ToolDiscoveryShape["invalidateAll"] = Cache.invalidateAll(cache)

  return ToolDiscovery.of({ resolve, isAvailable, invalidate, invalidateAll })
})

/** A member of the test double no override stubs: there is no honest default, so using it dies saying so. */
const notStubbed = (member: string) => (): Effect.Effect<never> =>
  Effect.die(
    ToolDiscoveryUnstubbedError.make({
      message: `ToolDiscovery.makeTest: ${member}() was called but not stubbed — no honest default exists for a test double; pass a \`${member}\` override.`
    })
  )

/** A test double of the service: every member dies until an override stubs it. */
const makeTest = (overrides?: Partial<ToolDiscoveryShape>): ToolDiscoveryShape => {
  const given: ToolDiscoveryShape = {
    resolve: notStubbed("resolve"),
    isAvailable: notStubbed("isAvailable"),
    invalidate: notStubbed("invalidate"),
    invalidateAll: Effect.die(
      ToolDiscoveryUnstubbedError.make({
        message: "ToolDiscovery.makeTest: invalidateAll was used but not stubbed — pass an `invalidateAll` override."
      })
    ),
    ...overrides
  }
  const resolve: ToolDiscoveryShape["resolve"] = given.resolve
  const isAvailable: ToolDiscoveryShape["isAvailable"] = given.isAvailable
  const invalidate: ToolDiscoveryShape["invalidate"] = given.invalidate
  const invalidateAll: ToolDiscoveryShape["invalidateAll"] = given.invalidateAll
  return { resolve, isAvailable, invalidate, invalidateAll }
}

/**
 * Finds command-line tools where their policy requires them, globally or through the project's launcher.
 *
 * **Example** (Ask whether a tool is available)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { Tool } from "@beep/commands/Tool"
 * import { ToolDiscovery } from "@beep/commands/ToolDiscovery"
 *
 * Effect.isEffect(
 *   Effect.gen(function* () {
 *     const discovery = yield* ToolDiscovery
 *     return yield* discovery.isAvailable(Tool.named("biome"))
 *   })
 * )
 * // => true
 * ```
 *
 * @category services
 */
export class ToolDiscovery extends Context.Service<ToolDiscovery, ToolDiscoveryShape>()($I.id("ToolDiscovery")) {
  /**
   * The service, probing with the spawner and the project's execution context.
   *
   * **Example** (Provide discovery)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ToolDiscovery } from "@beep/commands/ToolDiscovery"
   *
   * Layer.isLayer(ToolDiscovery.layer)
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ToolDiscovery, never, ChildProcessSpawner.ChildProcessSpawner | LocalExec> =
    Layer.effect(ToolDiscovery, make())

  /**
   * A test double of the service: every member dies until an override stubs it.
   *
   * **Example** (Stub availability)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Tool } from "@beep/commands/Tool"
   * import { ToolDiscovery } from "@beep/commands/ToolDiscovery"
   *
   * const double = ToolDiscovery.makeTest({ isAvailable: () => Effect.succeed(true) })
   * Effect.isEffect(double.isAvailable(Tool.named("biome")))
   * // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = makeTest

  /**
   * The layer of a test double: every member dies until an override stubs it.
   *
   * **Example** (Provide a stubbed discovery)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { ToolDiscovery } from "@beep/commands/ToolDiscovery"
   *
   * Layer.isLayer(ToolDiscovery.layerTest({ isAvailable: () => Effect.succeed(false) }))
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<ToolDiscoveryShape>): Layer.Layer<ToolDiscovery> =>
    Layer.sync(ToolDiscovery, () => {
      const shape = makeTest(overrides)
      const resolve: ToolDiscoveryShape["resolve"] = shape.resolve
      const isAvailable: ToolDiscoveryShape["isAvailable"] = shape.isAvailable
      const invalidate: ToolDiscoveryShape["invalidate"] = shape.invalidate
      const invalidateAll: ToolDiscoveryShape["invalidateAll"] = shape.invalidateAll
      return ToolDiscovery.of({ resolve, isAvailable, invalidate, invalidateAll })
    })
}
