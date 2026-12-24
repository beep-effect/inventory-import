/**
 * How to run a project-local binary: the package manager's exec, fetch-and-run and script prefixes, and the service
 * that says which apply where a command runs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as ChildProcess from "effect/process/ChildProcess"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { getSomesStruct } from "@beep/utils/Option"

import { $I } from "./internal/identity.ts"

/**
 * The package managers whose project-local exec argv this package knows.
 *
 * **Example** (Check a launcher)
 *
 * ```ts
 * import { Launcher } from "@beep/commands/LocalExec"
 *
 * Launcher.is.pnpm("pnpm")
 * // => true
 * ```
 *
 * @see {@link Launcher.Encoded} for the input alternatives including `"npm"` and `"pnpm"`
 * @category models
 */
// literal-case: package managers' executable names, spawned as written
export const Launcher = LiteralKit(["npm", "pnpm", "yarn", "bun"]).pipe(
  $I.annotate("Launcher", { description: "The package managers whose project-local exec argv this package knows." })
)

export type Launcher = typeof Launcher.Type

export declare namespace Launcher {
  /**
   * {@link Launcher} as it is encoded.
   *
   * @see {@link Launcher} for the schema that distinguishes the cases including `"npm"` and `"pnpm"`
   * @category models
   */
  export type Encoded = "npm" | "pnpm" | "yarn" | "bun"
}

/**
 * Per-launcher exec, dlx and script argv prefixes.
 *
 * **Example** (Read pnpm's script prefix)
 *
 * ```ts
 * import { LocalExec } from "@beep/commands/LocalExec"
 *
 * LocalExec.prefixes("pnpm").scriptPrefix
 * // => ["pnpm", "run"]
 * ```
 *
 * @see {@link LauncherPrefixes.Encoded} for fields such as `prefix` and `dlxPrefix`
 * @category models
 */
export class LauncherPrefixes extends S.Opaque<LauncherPrefixes, { readonly brand: unique symbol }>()(
  S.Struct({
    prefix: S.Array(S.String).pipe(S.annotateKey({ description: "argv for project-local execution." })),
    dlxPrefix: S.Array(S.String).pipe(S.annotateKey({ description: "argv for package fetch and execution." })),
    scriptPrefix: S.Array(S.String).pipe(S.annotateKey({ description: "argv for package script execution." }))
  }).pipe($I.annotate("LauncherPrefixes", { description: "Per-launcher exec, dlx and script argv prefixes." }))
) {}

export declare namespace LauncherPrefixes {
  /**
   * {@link LauncherPrefixes} as it is encoded.
   *
   * @see {@link LauncherPrefixes} for the schema that checks fields such as `prefix` and `dlxPrefix`
   * @category models
   */
  export interface Encoded {
    readonly prefix: ReadonlyArray<string>
    readonly dlxPrefix: ReadonlyArray<string>
    readonly scriptPrefix: ReadonlyArray<string>
  }
}

/**
 * The prefixes of each launcher. npm's exec prefix ends in `--` and carries `--no`, so `npx` neither installs a
 * missing binary nor reads the command's own flags as its own.
 */
const PREFIXES: R.ReadonlyRecord<Launcher, LauncherPrefixes> = {
  npm: LauncherPrefixes.make({ prefix: ["npx", "--no", "--"], dlxPrefix: ["npx"], scriptPrefix: ["npm", "run", "--"] }),
  pnpm: LauncherPrefixes.make({ prefix: ["pnpm", "exec"], dlxPrefix: ["pnpm", "dlx"], scriptPrefix: ["pnpm", "run"] }),
  yarn: LauncherPrefixes.make({ prefix: ["yarn", "exec"], dlxPrefix: ["yarn", "dlx"], scriptPrefix: ["yarn", "run"] }),
  bun: LauncherPrefixes.make({
    prefix: ["bun", "x", "--no-install"],
    dlxPrefix: ["bun", "x"],
    scriptPrefix: ["bun", "run"]
  })
}

/** One prefixing: the command, the prefix to put before it, and the directory it must run in, if any. */
interface Prefixing {
  readonly command: ChildProcess.StandardCommand
  readonly prefix: ReadonlyArray<string>
  readonly directory: O.Option<string>
}

/** The command behind its prefix, run in the directory when one is named. */
const withPrefix = (prefixing: Prefixing): ChildProcess.Command => {
  const { command, prefix, directory } = prefixing
  const prefixed = A.isReadonlyArrayNonEmpty(prefix)
    ? ChildProcess.prefix(command, A.headNonEmpty(prefix), A.tailNonEmpty(prefix))
    : command
  return O.match(directory, {
    onNone: () => prefixed,
    onSome: (cwd) => ChildProcess.setCwd(prefixed, cwd)
  })
}

/**
 * How to run a project-local binary here.
 *
 * **Example** (Run a project-local binary through pnpm)
 *
 * ```ts
 * import * as ChildProcess from "effect/process/ChildProcess"
 *
 * import { ExecContext } from "@beep/commands/LocalExec"
 *
 * const context = ExecContext.make({
 *   label: "pnpm",
 *   prefix: ["pnpm", "exec"],
 *   dlxPrefix: ["pnpm", "dlx"],
 *   scriptPrefix: ["pnpm", "run"]
 * })
 * const command = context.apply(ChildProcess.make("biome", ["check"]))
 * ChildProcess.isStandardCommand(command) && command.command
 * // => "pnpm"
 * ```
 *
 * @see {@link ExecContext.Encoded} for fields such as `label` and `prefix`
 * @category models
 */
export class ExecContext extends S.Class<ExecContext, { readonly brand: unique symbol }>($I.id("ExecContext"))(
  {
    label: S.String.pipe(S.annotateKey({ description: 'Human label of the launcher, e.g. `"pnpm"`. Reporting only.' })),
    prefix: S.Array(S.String).pipe(
      S.annotateKey({ description: 'argv prefix that runs a project-local binary, e.g. `["pnpm", "exec"]`.' })
    ),
    dlxPrefix: S.Array(S.String).pipe(
      S.annotateKey({ description: 'argv prefix that fetch-and-runs a package binary, e.g. `["pnpm", "dlx"]`.' })
    ),
    scriptPrefix: S.Array(S.String).pipe(
      S.annotateKey({ description: 'argv prefix that runs a `package.json` script, e.g. `["pnpm", "run"]`.' })
    ),
    directory: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: 'Directory the prefix must run in. Omitted means "wherever the caller is".' })
    )
  },
  { description: "How to run a project-local binary here." }
) {
  /**
   * The command run as a project-local binary.
   *
   * **Example** (Prefix a project-local binary)
   *
   * ```ts
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { ExecContext } from "@beep/commands/LocalExec"
   *
   * const context: ExecContext = ExecContext.make({
   *   label: "bun",
   *   prefix: ["bun", "x", "--no-install"],
   *   dlxPrefix: ["bun", "x"],
   *   scriptPrefix: ["bun", "run"]
   * })
   * const command = context.apply(ChildProcess.make("biome", ["check"]))
   * ChildProcess.isStandardCommand(command) && command.args
   * // => ["x", "--no-install", "biome", "check"]
   * ```
   *
   * @category combinators
   */
  apply(command: ChildProcess.StandardCommand): ChildProcess.Command {
    return withPrefix({ command, prefix: this.prefix, directory: O.fromUndefinedOr(this.directory) })
  }

  /**
   * The command run as a fetched package binary.
   *
   * **Example** (Fetch and run a package binary)
   *
   * ```ts
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { ExecContext } from "@beep/commands/LocalExec"
   *
   * const context: ExecContext = ExecContext.make({
   *   label: "pnpm",
   *   prefix: ["pnpm", "exec"],
   *   dlxPrefix: ["pnpm", "dlx"],
   *   scriptPrefix: ["pnpm", "run"]
   * })
   * const command = context.applyDlx(ChildProcess.make("cowsay", ["hi"]))
   * ChildProcess.isStandardCommand(command) && command.args
   * // => ["dlx", "cowsay", "hi"]
   * ```
   *
   * @category combinators
   */
  applyDlx(command: ChildProcess.StandardCommand): ChildProcess.Command {
    return withPrefix({ command, prefix: this.dlxPrefix, directory: O.fromUndefinedOr(this.directory) })
  }

  /**
   * The command run as a `package.json` script.
   *
   * **Example** (Run a package script)
   *
   * ```ts
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { ExecContext } from "@beep/commands/LocalExec"
   *
   * const context: ExecContext = ExecContext.make({
   *   label: "pnpm",
   *   prefix: ["pnpm", "exec"],
   *   dlxPrefix: ["pnpm", "dlx"],
   *   scriptPrefix: ["pnpm", "run"],
   *   directory: "/repo"
   * })
   * const command = context.applyScript(ChildProcess.make("build", []))
   * ChildProcess.isStandardCommand(command) && command.options.cwd
   * // => "/repo"
   * ```
   *
   * @category combinators
   */
  applyScript(command: ChildProcess.StandardCommand): ChildProcess.Command {
    return withPrefix({ command, prefix: this.scriptPrefix, directory: O.fromUndefinedOr(this.directory) })
  }
}

export declare namespace ExecContext {
  /**
   * {@link ExecContext} as it is encoded.
   *
   * @see {@link ExecContext} for the schema that checks fields such as `label` and `prefix`
   * @category models
   */
  export interface Encoded {
    readonly label: string
    readonly prefix: ReadonlyArray<string>
    readonly dlxPrefix: ReadonlyArray<string>
    readonly scriptPrefix: ReadonlyArray<string>
    readonly directory?: string
  }
}

/**
 * The project-local execution context could not be determined.
 *
 * **Example** (Name the directory that failed)
 *
 * ```ts
 * import { LocalExecError } from "@beep/commands/LocalExec"
 *
 * LocalExecError.make({ directory: "/repo" }).message
 * // => "Could not determine the project-local execution context for /repo"
 * ```
 *
 * @see {@link LocalExecError.Encoded} for fields such as `_tag` and `directory`
 * @category errors
 */
export class LocalExecError extends S.TaggedError<LocalExecError, { readonly brand: unique symbol }>(
  $I.id("LocalExecError")
)(
  "LocalExecError",
  {
    directory: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The directory whose context could not be determined, when one is known." })
    ),
    cause: S.optionalKey(S.Defect()).pipe(S.annotateKey({ description: "The underlying failure." }))
  },
  { description: "The project-local execution context could not be determined." }
) {
  /**
   * The failure in words, naming the directory when one is known.
   *
   * **Example** (Read a failure with no directory)
   *
   * ```ts
   * import { LocalExecError } from "@beep/commands/LocalExec"
   *
   * const error: LocalExecError = LocalExecError.make({})
   * error.message
   * // => "Could not determine the project-local execution context"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return O.match(O.fromUndefinedOr(this.directory), {
      onNone: () => "Could not determine the project-local execution context",
      onSome: (directory) => `Could not determine the project-local execution context for ${directory}`
    })
  }
}

export declare namespace LocalExecError {
  /**
   * {@link LocalExecError} as it is encoded.
   *
   * @see {@link LocalExecError} for the schema that checks fields such as `_tag` and `directory`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LocalExecError"
    readonly directory?: string
    readonly cause?: S.Json
  }
}

/**
 * What the project-local execution service offers.
 *
 * @category services
 */
export interface LocalExecShape {
  /**
   * The execution context of this project, or none when binaries are run as they are.
   */
  readonly context: Effect.Effect<O.Option<ExecContext>, LocalExecError>
}

/** The options of {@link LocalExec.layerFor}: the directory the prefix runs in. */
interface LayerForOptions {
  readonly directory?: string | undefined
}

/** The layer whose context is the given one. */
const layerContext = (execContext: ExecContext): Layer.Layer<LocalExec> =>
  Layer.sync(LocalExec, () => {
    const context: LocalExecShape["context"] = Effect.succeedSome(execContext)
    return LocalExec.of({ context })
  })

/** A test double of the service: no context, unless one is given. */
const makeTest = (overrides?: Partial<LocalExecShape>): LocalExecShape => {
  const given: LocalExecShape = { context: Effect.succeedNone, ...overrides }
  const context: LocalExecShape["context"] = given.context
  return { context }
}

/**
 * The project-local execution context: how to run a binary the project installed.
 *
 * **Example** (Provide pnpm's context)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * import { LocalExec } from "@beep/commands/LocalExec"
 *
 * Effect.gen(function* () {
 *   const local = yield* LocalExec
 *   return yield* local.context
 * }).pipe(Effect.provide(LocalExec.layerFor("pnpm")), Effect.runSync, O.isSome)
 * // => true
 * ```
 *
 * @category services
 */
export class LocalExec extends Context.Service<LocalExec, LocalExecShape>()($I.id("LocalExec")) {
  /**
   * The exec, dlx and script prefixes of a launcher.
   *
   * **Example** (Read npm's prefixes)
   *
   * ```ts
   * import { LocalExec } from "@beep/commands/LocalExec"
   *
   * LocalExec.prefixes("npm").prefix
   * // => ["npx", "--no", "--"]
   * ```
   *
   * @category getters
   */
  static readonly prefixes = (launcher: Launcher): LauncherPrefixes => PREFIXES[launcher]

  /**
   * The script prefix of a launcher.
   *
   * **Example** (Read yarn's script prefix)
   *
   * ```ts
   * import { LocalExec } from "@beep/commands/LocalExec"
   *
   * LocalExec.scriptPrefix("yarn")
   * // => ["yarn", "run"]
   * ```
   *
   * @category getters
   */
  static readonly scriptPrefix = (launcher: Launcher): ReadonlyArray<string> => PREFIXES[launcher].scriptPrefix

  /**
   * The layer with no execution context: binaries are run as they are.
   *
   * **Example** (Run binaries as they are)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { LocalExec } from "@beep/commands/LocalExec"
   *
   * Layer.isLayer(LocalExec.layerNone)
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly layerNone: Layer.Layer<LocalExec> = Layer.sync(LocalExec, () => {
    const context: LocalExecShape["context"] = Effect.succeedNone
    return LocalExec.of({ context })
  })

  /**
   * The layer whose context runs binaries through a launcher, in a directory when one is named.
   *
   * @category layers
   */
  static readonly layerFor: {
    /**
     * Data-first: the launcher, then the options.
     *
     * **Example** (Run binaries through pnpm in a directory)
     *
     * ```ts
     * import * as Layer from "effect/Layer"
     *
     * import { LocalExec } from "@beep/commands/LocalExec"
     *
     * Layer.isLayer(LocalExec.layerFor("pnpm", { directory: "/repo" }))
     * // => true
     * ```
     */
    (launcher: Launcher, options?: LayerForOptions): Layer.Layer<LocalExec>
    /**
     * Data-last: the options first, the launcher after.
     *
     * **Example** (Run binaries through a launcher in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Layer from "effect/Layer"
     *
     * import { LocalExec } from "@beep/commands/LocalExec"
     *
     * Layer.isLayer(pipe("bun", LocalExec.layerFor({ directory: "/repo" })))
     * // => true
     * ```
     */
    (options?: LayerForOptions): (launcher: Launcher) => Layer.Layer<LocalExec>
  } = dual(
    (args) => P.isString(args[0]),
    (launcher: Launcher, options?: LayerForOptions): Layer.Layer<LocalExec> => {
      const { prefix, dlxPrefix, scriptPrefix } = PREFIXES[launcher]
      return layerContext(
        ExecContext.make({
          label: launcher,
          prefix,
          dlxPrefix,
          scriptPrefix,
          ...getSomesStruct({ directory: O.fromUndefinedOr(options?.directory) })
        })
      )
    }
  )

  /**
   * The layer whose context is the given one.
   *
   * **Example** (Provide a context)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ExecContext, LocalExec } from "@beep/commands/LocalExec"
   *
   * const context = ExecContext.make({ label: "x", prefix: [], dlxPrefix: [], scriptPrefix: [] })
   * Layer.isLayer(LocalExec.layerContext(context))
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly layerContext = layerContext

  /**
   * A test double of the service: no context, unless overridden.
   *
   * **Example** (Build a test double)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { LocalExec } from "@beep/commands/LocalExec"
   *
   * Effect.isEffect(LocalExec.makeTest().context)
   * // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = makeTest

  /**
   * The layer of a test double: no context, unless overridden.
   *
   * **Example** (Provide a test double)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { LocalExec } from "@beep/commands/LocalExec"
   *
   * Layer.isLayer(LocalExec.layerTest())
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<LocalExecShape>): Layer.Layer<LocalExec> =>
    Layer.sync(LocalExec, () => {
      const context: LocalExecShape["context"] = makeTest(overrides).context
      return LocalExec.of({ context })
    })
}
