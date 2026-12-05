/**
 * The safe fixes of one file: its text read once, parsed once, given to every law that has a `fix`, the rewrites
 * written through the one applier, pass after pass until a pass writes nothing or the cap is reached. It formats
 * nothing: the caller runs oxfmt once after. The one thing not to break: it never fails on a file, so a text that
 * cannot be read is left as it was, a pass that breaks the text keeps only the laws before the one that broke it, a fix
 * that throws is listed and passed over, and a rewrite that meets another waits for a later pass.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { hashedKitFiles } from "../Laws/internal/kit.ts"
import type { ListedSpec } from "../Laws/internal/listed.ts"
import { scopedToUi } from "../Laws/internal/listed.ts"
import { sourceRootOf, uiPackages } from "../Laws/internal/uiPackages.ts"
import type { FixOutcome } from "./Fix.schema.ts"
import { FixSubject } from "./Fix.schema.ts"
import { safeFixSpecs } from "./SafeFixes.data.ts"
import { fixedPoint, leftAsIs } from "./SafeFixes.rules.ts"

/**
 * What the edit hook and `lint:fix` ask of the safe fixes.
 *
 * @category services
 */
export interface SafeFixesShape {
  /**
   * The safe fixes of every law that reads `input.file` applied to `input.source`, pass after pass, with what was
   * written, what was left and how it ended. Nothing is written to the file.
   *
   * `input.file` is read as a law's run reads a file it is asked about: from the folder the command was started in, or
   * absolute, and then taken from the repository's root. A file outside the root is not fixed: its text comes back
   * unchanged, with no pass, `Settled`.
   */
  readonly fixFile: (input: { readonly file: string; readonly source: string }) => Effect.Effect<FixOutcome>
}

/** The files of the kit held by their hashes, read only when a law of `specs` leaves the kit out. */
const kitOf = (specs: ReadonlyArray<ListedSpec>): Effect.Effect<ReadonlyArray<string>, RepoError, Repo> =>
  A.some(specs, (spec) => spec.leavesHashedKit) ? hashedKitFiles() : Effect.succeed(A.empty<string>())

/** The source roots of the UI packages, read only when the UI packages decide the files of a law of `specs`. */
const uiSourcesOf = (specs: ReadonlyArray<ListedSpec>): Effect.Effect<ReadonlyArray<string>, RepoError, Repo> =>
  A.some(specs, (spec) => spec.readsUi !== undefined)
    ? uiPackages().pipe(Effect.map(A.map(sourceRootOf)))
    : Effect.succeed(A.empty<string>())

/** Whether a path taken from the repository's root climbs out of it. */
const outsideRoot = (fromRoot: string): boolean => fromRoot === ".." || Str.startsWith("../")(fromRoot)

/**
 * The members of `SafeFixes` over `specs`: the files of the kit held by their hashes and the UI packages' source roots
 * read once, each when a law asks for it, and every file inside the repository fixed to its fixed point.
 */
const safeFixesOf = Effect.fn("SafeFixes.safeFixesOf")(function* (
  specs: ReadonlyArray<ListedSpec>
): Effect.fn.Return<SafeFixesShape, RepoError, Repo> {
  const repo = yield* Repo
  const hashedKit = yield* kitOf(specs)
  const sources = yield* uiSourcesOf(specs)
  const scoped = A.map(specs, scopedToUi(sources))
  const fixFile: SafeFixesShape["fixFile"] = (input) =>
    Effect.sync(() => {
      const file = repo.relative(repo.resolve(repo.cwd, input.file), repo.root)
      return outsideRoot(file)
        ? leftAsIs(input.source)
        : fixedPoint(FixSubject.make({ file, source: input.source, hashedKit }), scoped)
    })
  return { fixFile }
})

/**
 * The safe fixes of one file.
 *
 * @category services
 */
export class SafeFixes extends Context.Service<SafeFixes, SafeFixesShape>()($I.id("SafeFixes")) {
  /**
   * The fixes of `specs`, in that order: for a test, a list of laws of its own.
   *
   * @category layers
   */
  static readonly layerOf = (specs: ReadonlyArray<ListedSpec>): Layer.Layer<SafeFixes, RepoError, Repo> =>
    safeFixesOf(specs).pipe(Effect.map(SafeFixes.of), Layer.effect(SafeFixes))

  /**
   * The fixes of every law listed in `safeFixSpecs`, over the repository's kit.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<SafeFixes, RepoError, Repo> = SafeFixes.layerOf(safeFixSpecs)
}
