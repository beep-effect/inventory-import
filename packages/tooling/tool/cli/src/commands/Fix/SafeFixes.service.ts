/**
 * The safe fixes of one file: its text read once, parsed once, given to every law that has a `fix`, the rewrites
 * written through the one applier, pass after pass until a pass writes nothing or the cap is reached. It formats
 * nothing: the caller runs oxfmt once after. The one thing not to break: it never fails on a file, so a text that
 * cannot be read is left as it was, a pass that breaks the text keeps only the laws before the one that broke it, a fix
 * that throws is listed and passed over, and a rewrite that meets another waits for a later pass. Guarded, as the edit
 * hook and `lint:fix` run it, a law's fix leaves a file its ledger holds places for to the sweep that lowers it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { hashedKitFiles } from "../Laws/internal/kit.ts"
import type { Ledger } from "../Laws/internal/ledger.ts"
import { readLedger } from "../Laws/internal/ledger.ts"
import type { ListedSpec } from "../Laws/internal/listed.ts"
import { scopedToUi } from "../Laws/internal/listed.ts"
import { sourceRootOf, uiPackages } from "../Laws/internal/uiPackages.ts"
import type { FixOutcome, LedgerGuard } from "./Fix.schema.ts"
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
   * written, what was left and how it ended
   *
   * **Details**
   *
   * Nothing is written to the file. `input.file` is read as a law's run reads a file it is asked about: from the folder
   * the command was started in, or absolute, and then taken from the repository's root. A file outside the root is not
   * fixed: its text comes back unchanged, with no pass, `Settled`.
   */
  readonly fixFile: (input: { readonly file: string; readonly source: string }) => Effect.Effect<FixOutcome>
}

/** The files of the kit held by their hashes, read only when a law of `specs` leaves the kit out. */
const kitOf = (specs: ReadonlyArray<ListedSpec>): Effect.Effect<ReadonlyArray<string>, RepoError, Repo> =>
  A.some(specs, (spec) => spec.leavesHashedKit) ? hashedKitFiles() : Effect.succeed(A.empty<string>())

/** The UI packages' source roots, as `uiPackages` lists them from the workspaces' manifests. */
const uiPackageRoots: Effect.Effect<ReadonlyArray<string>, RepoError, Repo> = uiPackages().pipe(
  Effect.map(A.map(sourceRootOf))
)

/**
 * Whether a law the UI packages scope could read a file: its `readsUi` reads the file when the file's own path is
 * taken as a root, so a file it can never read (a `.ts` for props-types) asks for no roots.
 */
const mayReadUi =
  (specs: ReadonlyArray<ListedSpec>) =>
  (file: string): boolean =>
    A.some(specs, (spec) => spec.readsUi !== undefined && spec.readsUi([file])(file))

/** Whether a path taken from the repository's root climbs out of it. */
const outsideRoot = (fromRoot: string): boolean => fromRoot === ".." || Str.startsWith("../")(fromRoot)

/**
 * What the members of `SafeFixes` are made from: the laws, in order, how the UI packages' roots are read, and whether a
 * law's fix leaves a file its ledger holds places for.
 */
interface SafeFixesInput {
  readonly specs: ReadonlyArray<ListedSpec>
  readonly uiRoots: Effect.Effect<ReadonlyArray<string>, RepoError, Repo>
  readonly guard: LedgerGuard
}

/** One law's ledger, by the law's check name. */
interface LawLedger {
  readonly check: string
  readonly ledger: Ledger
}

/**
 * The ledgers of the laws of `specs`, as the listed harness reads them: a law with none, and a ledger that is missing
 * or cannot be read, hold nothing.
 */
const ledgersOf = (specs: ReadonlyArray<ListedSpec>): Effect.Effect<ReadonlyArray<LawLedger>, never, Repo> =>
  Effect.forEach(
    specs,
    (spec) =>
      spec.ledger.pipe(
        O.match({
          onNone: (): Effect.Effect<Ledger, RepoError, Repo> => Effect.succeed({}),
          onSome: (path) => readLedger(path).pipe(Effect.map(Result.getOrElse((): Ledger => ({}))))
        }),
        Effect.orElseSucceed((): Ledger => ({})),
        Effect.map((ledger): LawLedger => ({ check: spec.check, ledger }))
      ),
    { concurrency: 1 }
  )

/** The laws whose ledger holds places for `at.file`, by their check names. */
const ledgeredIn = (at: { readonly ledgers: ReadonlyArray<LawLedger>; readonly file: string }): ReadonlyArray<string> =>
  A.map(
    A.filter(at.ledgers, ({ ledger }) => O.exists(R.get(ledger, at.file), (places) => places > 0)),
    ({ check }) => check
  )

/**
 * The members of `SafeFixes` over `input.specs`: the files of the kit held by their hashes read once, when a law
 * leaves the kit out; the UI packages' roots read once, at the first file a law they scope could read, and none when
 * that read fails, so such a law reads no file while every other law goes on; the laws' ledgers read once, at the
 * first file, when the guard is on; and every file inside the repository fixed to its fixed point.
 */
const safeFixesOf = Effect.fn("SafeFixes.safeFixesOf")(function* (
  input: SafeFixesInput
): Effect.fn.Return<SafeFixesShape, RepoError, Repo> {
  const repo = yield* Repo
  const hashedKit = yield* kitOf(input.specs)
  const roots = yield* Effect.cached(
    input.uiRoots.pipe(
      Effect.provideService(Repo, repo),
      Effect.catchCause(() => Effect.succeed(A.empty<string>()))
    )
  )
  const ledgers = yield* Effect.cached(ledgersOf(input.specs).pipe(Effect.provideService(Repo, repo)))
  const mayRead = mayReadUi(input.specs)
  const rootsFor = (file: string): Effect.Effect<ReadonlyArray<string>> =>
    mayRead(file) ? roots : Effect.succeed(A.empty<string>())
  const ledgeredFor = (file: string): Effect.Effect<ReadonlyArray<string>> =>
    input.guard === "Bypassed"
      ? Effect.succeed(A.empty<string>())
      : Effect.map(ledgers, (read) => ledgeredIn({ ledgers: read, file }))
  const fixFile: SafeFixesShape["fixFile"] = Effect.fnUntraced(function* (given: {
    readonly file: string
    readonly source: string
  }): Effect.fn.Return<FixOutcome> {
    const file = repo.relative(repo.resolve(repo.cwd, given.file), repo.root)
    if (outsideRoot(file)) return leftAsIs(given.source)
    const sources = yield* rootsFor(file)
    const ledgered = yield* ledgeredFor(file)
    return fixedPoint(
      FixSubject.make({ file, source: given.source, hashedKit, ledgered }),
      A.map(input.specs, scopedToUi(sources))
    )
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
   * The fixes of `input.specs`, in that order, with the UI packages' roots read by `input.uiRoots`, and the ledgers
   * guarded or not as `input.guard` says: for a test that stands in for that read, and for a sweep, which lowers the
   * ledger it fixes past.
   *
   * @category layers
   */
  static readonly layerWith = (input: SafeFixesInput): Layer.Layer<SafeFixes, RepoError, Repo> =>
    safeFixesOf(input).pipe(Effect.map(SafeFixes.of), Layer.effect(SafeFixes))

  /**
   * The fixes of `specs`, in that order, guarded: for a test, a list of laws of its own.
   *
   * @category layers
   */
  static readonly layerOf = (specs: ReadonlyArray<ListedSpec>): Layer.Layer<SafeFixes, RepoError, Repo> =>
    SafeFixes.layerWith({ specs, uiRoots: uiPackageRoots, guard: "Guarded" })

  /**
   * The fixes of every law listed in `safeFixSpecs`, over the repository's kit and its UI packages.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<SafeFixes, RepoError, Repo> = SafeFixes.layerOf(safeFixSpecs)

  /**
   * The fixes of every law listed in `safeFixSpecs` with no ledger guarded: for a sweep, which fixes the files the
   * ledgers hold places for and then lowers the ledgers.
   *
   * @category layers
   */
  static readonly layerSweep: Layer.Layer<SafeFixes, RepoError, Repo> = SafeFixes.layerWith({
    specs: safeFixSpecs,
    uiRoots: uiPackageRoots,
    guard: "Bypassed"
  })
}
