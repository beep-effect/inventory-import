/**
 * Readers for the env preamble pnpm writes ahead of a `pnpm-lock.yaml`: the pinned package manager and the recorded
 * config dependencies.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as HashMap from "effect/HashMap"
import type * as O from "effect/Option"

import type { ConfigDependencyLock } from "./ConfigDependencyLock.schema.ts"
import { LockfileFramingError, LockfileParseError } from "./Lockfile.ts"
import type { PackageManagerLock } from "./PackageManagerLock.schema.ts"
import { readPnpmConfigDependencies, readPnpmPackageManager } from "./internal/pnpmEnv.ts"
import { ParseFailure } from "./internal/shared.ts"

const materialize = Effect.mapError((failure: ParseFailure): LockfileParseError | LockfileFramingError =>
  ParseFailure.match(failure, {
    Syntax: ({ cause }) => LockfileParseError.make({ format: "pnpm", stage: "Syntax", cause }),
    Validation: ({ cause }) => LockfileParseError.make({ format: "pnpm", stage: "Validation", cause }),
    Framing: ({ reason, documents }) => LockfileFramingError.make({ format: "pnpm", reason, documents })
  })
)

const packageManager = Effect.fn("PnpmEnvLockfile.packageManager")(
  (content: string): Effect.Effect<O.Option<PackageManagerLock>, LockfileParseError | LockfileFramingError> =>
    readPnpmPackageManager(content).pipe(materialize)
)

const configDependencies = Effect.fn("PnpmEnvLockfile.configDependencies")(
  (
    content: string
  ): Effect.Effect<HashMap.HashMap<string, ConfigDependencyLock>, LockfileParseError | LockfileFramingError> =>
    readPnpmConfigDependencies(content).pipe(materialize)
)

/**
 * Readers over the env preamble document of a `pnpm-lock.yaml`.
 *
 * **Details**
 *
 * A `pnpm-lock.yaml` is a YAML stream. When a workspace declares `devEngines.packageManager` or `configDependencies`,
 * pnpm writes an env preamble document ahead of the lockfile proper: the preamble is always the first of two documents,
 * the lockfile always the last. `Lockfile.parse` reads the last; these readers read the first.
 *
 * @category models
 */
export interface PnpmEnvLockfileReaders {
  /**
   * Read the config dependencies a `pnpm-lock.yaml` records, each with its recorded integrity.
   *
   * **Details**
   *
   * Returns an empty `HashMap` when the lockfile records none (a single-document lockfile, or a preamble whose root
   * importer declares no `configDependencies`).
   *
   * **Gotchas**
   *
   * Fails with {@link LockfileParseError} for broken YAML (`stage: "Syntax"`) or a malformed preamble
   * (`stage: "Validation"`), and with {@link LockfileFramingError} (`reason: "UnexpectedDocuments"`) for more than two
   * documents. A recorded entry the lockfile cannot back fails at `stage: "Validation"`.
   *
   * **Example** (Read a lockfile with no config dependencies)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as HashMap from "effect/HashMap"
   * import { PnpmEnvLockfile } from "@beep/lockfiles/PnpmEnvLockfile"
   *
   * const dependencies = Effect.runSync(PnpmEnvLockfile.configDependencies("lockfileVersion: '9.0'"))
   * HashMap.size(dependencies) // => 0
   * ```
   */
  readonly configDependencies: (
    content: string
  ) => Effect.Effect<HashMap.HashMap<string, ConfigDependencyLock>, LockfileParseError | LockfileFramingError>
  /**
   * Read the package manager a `pnpm-lock.yaml` pins, with its recorded integrity.
   *
   * **Details**
   *
   * Returns `Option.none()` when the lockfile records no package manager (a single-document lockfile, or a preamble
   * whose root importer declares no `pnpm` in `packageManagerDependencies`).
   *
   * **Gotchas**
   *
   * Fails with {@link LockfileParseError} when the text is not well-formed YAML (`stage: "Syntax"`), or when the
   * preamble is malformed or records a claim it cannot back (`stage: "Validation"`). Fails with
   * {@link LockfileFramingError} (`reason: "UnexpectedDocuments"`) when the stream carries more than two documents.
   *
   * **Example** (Read a lockfile with no manager pin)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { PnpmEnvLockfile } from "@beep/lockfiles/PnpmEnvLockfile"
   *
   * const manager = Effect.runSync(PnpmEnvLockfile.packageManager("lockfileVersion: '9.0'"))
   * O.isNone(manager) // => true
   * ```
   */
  readonly packageManager: (
    content: string
  ) => Effect.Effect<O.Option<PackageManagerLock>, LockfileParseError | LockfileFramingError>
}

/**
 * Readers over the env preamble document of a `pnpm-lock.yaml`.
 *
 * **Example** (Read the env preamble)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as HashMap from "effect/HashMap"
 * import * as O from "effect/Option"
 * import { PnpmEnvLockfile } from "@beep/lockfiles/PnpmEnvLockfile"
 *
 * const content = "lockfileVersion: '9.0'"
 * const program = Effect.gen(function* () {
 *   const lock = yield* PnpmEnvLockfile.packageManager(content)
 *   const configDependencies = yield* PnpmEnvLockfile.configDependencies(content)
 *   return {
 *     pnpm: O.map(lock, (pm) => pm.integrity),
 *     plugin: configDependencies.pipe(
 *       HashMap.get("@effected/pnpm-plugin-effect"),
 *       O.map((dep) => dep.integrity)
 *     )
 *   }
 * })
 *
 * O.isNone(Effect.runSync(program).pnpm) // => true
 * ```
 *
 * @see {@link PnpmEnvLockfileReaders} for the reader contract
 * @category constants
 */
export const PnpmEnvLockfile: PnpmEnvLockfileReaders = { packageManager, configDependencies }
