/**
 * Cuts a release: work lands on `main`; a release is a
 * branch `release/<major>.<minor>` cut from `main`, and a tag `v<major>.<minor>.<patch>` on that branch is what
 * deploys production. A fix to a released version lands on `main` first and is cherry-picked onto its branch, then
 * tagged with the next patch. One version, the inventory app's (its `package.json`); the packages are internal.
 *
 * **Details**
 *
 * Must not break: a tag is made only on a `release/*` branch whose major and minor are the tag's; a version only goes
 * up; nothing is made on a tree with changes or after a red check; a major or minor release is cut from `main` exactly
 * as the remote holds it; a patch carries only commits whose change `origin/main` already holds, and no merge. "Main"
 * is always `origin/main`, fetched by the command itself: a local `main` proves nothing about what landed. It never
 * pushes: it prints the commands that do.
 *
 * `release verify`, the production deploy's guard, holds the same rules again on the tagged commit and on every release
 * of its line under it: a tag made by hand passes only when its commit is what `release` writes from its parent. The
 * one thing it does not compare is the text of the notes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { RawChanges, readCherryPickedFrom, readStatusPaths } from "../../GitAnswer.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import type { Compared } from "./ReleaseVersion.rules.ts"
import type { Version } from "./ReleaseVersion.rules.ts"
import {
  branchOf,
  comparedOf,
  computedVersion,
  linesOf,
  lockFile,
  lockWithVersion,
  notesFile,
  notesOf,
  pickedTitle,
  releaseLineOf,
  short,
  tagVersionOf,
  versionFile,
  versionInFile,
  versionOf,
  withVersion,
  written
} from "./ReleaseVersion.rules.ts"

// What the test and the command import from this path, which keeps serving them.
/**
 * Decode a Git cherry comparison or identify the first unrecognized line.
 *
 * @category converting
 */
export { comparedOf } from "./ReleaseVersion.rules.ts"

/**
 * Group the release’s commit subjects into release notes.
 *
 * @category formatting
 */
export { notesOf } from "./ReleaseVersion.rules.ts"

/**
 * Parse a version with or without the leading tag prefix.
 *
 * @category converting
 */
export { versionOf } from "./ReleaseVersion.rules.ts"

/**
 * A commit's full hash
 *
 * **Details**
 *
 * A commit's full hash, as the deploy workflow hands it: forty lowercase hexadecimal digits.
 *
 * **Example** (A commit's full hash)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { CommitSha } from "./Release.task.ts"
 *
 * S.is(CommitSha)("0123456789abcdef0123456789abcdef01234567") // => true
 * ```
 *
 * @see {@link CommitSha.Encoded} for the commit sha supplied as a string
 * @category models
 */
export const CommitSha = S.String.check(
  S.isPattern(/^[0-9a-f]{40}$/, { expected: "a commit's full hash: forty lowercase hexadecimal digits" })
).pipe(
  $I.annotate("ReleaseCommitSha", { description: "A commit's full hash" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type CommitSha = typeof CommitSha.Type

export declare namespace CommitSha {
  /**
   * The encoded value of `CommitSha`, written out.
   *
   * @see {@link CommitSha} for the schema that checks the commit sha supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** `main` as the remote holds it: the only main a release is judged against. */
const originMain = "refs/remotes/origin/main"

/**
 * Which part of the version a release moves
 *
 * **Details**
 *
 * Which part of the version a release moves: a major or a minor release cuts a new branch from `main`; a patch is
 * tagged on the release branch it is run on.
 *
 * @see {@link ReleaseKind.Encoded} for the input alternatives including `"major"` and `"minor"`
 * @category models
 */
// literal-case: typed on the command line (`beep release cut <kind>`)
export const ReleaseKind = LiteralKit(["major", "minor", "patch"]).pipe(
  $I.annotate("ReleaseKind", { description: "Which part of the version a release moves" })
)

export type ReleaseKind = typeof ReleaseKind.Type
export declare namespace ReleaseKind {
  /**
   * `ReleaseKind` encodes as `"major"`, `"minor"`, or `"patch"`.
   *
   * @see {@link ReleaseKind} for the schema that distinguishes the cases including `"major"` and `"minor"`
   * @category models
   */
  export type Encoded = "major" | "minor" | "patch"
}

/** The order of versions, lowest first. */
const byVersion: Order.Order<Version> = Order.combineAll([
  Order.mapInput(Order.Number, (version: Version) => version.major),
  Order.mapInput(Order.Number, (version: Version) => version.minor),
  Order.mapInput(Order.Number, (version: Version) => version.patch)
])

/**
 * The next version: a major or a minor release after the highest version anywhere; a patch after the highest on its
 * own branch.
 *
 * **Example** (Starting a new minor version at patch zero)
 *
 * ```ts
 * import { computedVersion } from "./ReleaseVersion.rules.ts"
 * import { next } from "./Release.task.ts"
 *
 * const from = computedVersion({ major: 0, minor: 6, patch: 1 })
 * next({ kind: "minor", from }) // => computedVersion({ major: 0, minor: 7, patch: 0 })
 * ```
 *
 * @category combinators
 */
export const next = (input: { readonly kind: ReleaseKind; readonly from: Version }): Version =>
  ReleaseKind.match(input.kind, {
    major: () => computedVersion({ major: input.from.major + 1, minor: 0, patch: 0 }),
    minor: () => computedVersion({ major: input.from.major, minor: input.from.minor + 1, patch: 0 }),
    patch: () => computedVersion({ major: input.from.major, minor: input.from.minor, patch: input.from.patch + 1 })
  })

/**
 * The release made, or why none was
 *
 * **Details**
 *
 * What `release` finds: the release it made, or why it made none.
 *
 * @see {@link ReleaseFinding.Encoded} for the input alternatives including `Released.Encoded` and `Dirty.Encoded`
 * @category models
 */
export const ReleaseFinding = S.TaggedUnion({
  Released: {
    tag: S.String.pipe(S.annotateKey({ description: "The annotated tag made, v<major>.<minor>.<patch>" })),
    branch: S.String.pipe(S.annotateKey({ description: "The release branch it is on" })),
    cut: S.Boolean.pipe(S.annotateKey({ description: "Whether the branch was made by this run" })),
    changed: S.Array(S.String).pipe(
      S.annotateKey({ description: "Each commit picked from main with changes: the approver reads these" })
    )
  },
  Dirty: {
    files: S.Array(S.String).pipe(S.annotateKey({ description: "The files with changes not committed" }))
  },
  WrongBranch: {
    branch: S.String.pipe(S.annotateKey({ description: "The branch the command was run on" })),
    kind: ReleaseKind.pipe(S.annotateKey({ description: "The release asked for" }))
  },
  NotHigher: {
    version: S.String.pipe(S.annotateKey({ description: "The version the release would have" })),
    highest: S.String.pipe(S.annotateKey({ description: "The highest version already released" }))
  },
  NoPatchBase: {
    branch: S.String.pipe(S.annotateKey({ description: "The release branch, with no tag of its own yet" }))
  },
  NothingNew: {
    tag: S.String.pipe(S.annotateKey({ description: "The last tag on the branch, which HEAD already is" }))
  },
  NotOnMain: {
    commits: S.Array(S.String).pipe(S.annotateKey({ description: "Each commit as its short hash and subject" }))
  },
  Merged: {
    commits: S.Array(S.String).pipe(S.annotateKey({ description: "Each merge commit as its short hash and subject" }))
  },
  NotOriginMain: {
    here: S.String.pipe(S.annotateKey({ description: "The commit main is at here, short" })),
    there: S.String.pipe(S.annotateKey({ description: "The commit origin/main is at, short" }))
  },
  Behind: {
    branch: S.String.pipe(S.annotateKey({ description: "The release branch as it is here" })),
    tag: S.String.pipe(S.annotateKey({ description: "The line's last release, which the branch here does not hold" }))
  },
  CheckFailed: {
    code: S.Int.pipe(S.annotateKey({ description: "What `bun run check:full` exited with" }))
  },
  BaseRefused: {
    tag: S.String.pipe(S.annotateKey({ description: "The line's last release, which the patch would stand on" })),
    why: S.Array(S.String).pipe(S.annotateKey({ description: "What the deploy guard says about that tag" }))
  },
  GitFailed: {
    step: S.String.pipe(S.annotateKey({ description: "What git was asked to do" })),
    said: S.String.pipe(S.annotateKey({ description: "What git said" }))
  }
}).pipe(
  $I.annotate("ReleaseFinding", { description: "The release made, or why none was" }),
  withStatics((schema) => ({
    /**
     * What each finding prints: one line, several for a list.
     *
     * @category rendering
     */
    releaseSentence: schema.match({
      Released: ({ branch, changed, cut, tag }) =>
        out(
          A.join(
            [
              `release OK  ${tag} is tagged on ${branch}${cut ? ", a new branch from main" : ""}. Nothing was pushed.`,
              ...pickedLines(changed),
              "  Push the branch and the tag together. Production deploys once CI passes on the branch and the production environment's reviewer approves:",
              `  BEEP_KEPT_PUSH=1 git push --atomic origin ${branch} ${tag}`
            ],
            "\n"
          )
        ),
      Dirty: ({ files }) =>
        refused([
          "the tree has changes not committed, so nothing was made: commit them or set them aside first",
          ...files
        ]),
      WrongBranch: ({ branch, kind }) =>
        refused([
          ReleaseKind.is.patch(kind)
            ? `a patch is tagged on its release branch (release/<major>.<minor>), and this is ${branch}: switch to it`
            : `a ${kind} release is cut from main, and ${branch} is not where main is: run it on main, with no release branch of that version left behind`
        ]),
      NotHigher: ({ highest, version }) =>
        refused([`v${version} is not above v${highest}, already released: a version only goes up`]),
      NoPatchBase: ({ branch }) =>
        refused([
          `${branch} has no release tag yet, so there is nothing to patch: its first release is a minor or major one`
        ]),
      NothingNew: ({ tag }) =>
        refused([`nothing has landed on this branch since ${tag}: cherry-pick a fix from main first`]),
      NotOnMain: ({ commits }) =>
        refused([
          "a patch carries only fixes already on origin/main, and these are not (land each on main, then `git cherry-pick -x` it here):",
          ...commits
        ]),
      Merged: ({ commits }) =>
        refused([
          "a patch is made of cherry-picks, and these are merges, whose changes cannot be compared with main's (take them off the branch, then `git cherry-pick -x` each fix):",
          ...commits
        ]),
      NotOriginMain: ({ here, there }) =>
        refused([
          `main here (${here}) is not where origin/main is (${there}): a release is cut from main as the remote holds it. Pull, or land what is only here through a pull request, then run it again`
        ]),
      Behind: ({ branch, tag }) =>
        refused([
          `${branch} here does not hold ${tag}, the last release of its line: pull the branch, then run it again`
        ]),
      CheckFailed: ({ code }) =>
        refused([
          `\`bun run check:full\` failed (exit ${code}), so nothing was made: a release is cut only from a green check`
        ]),
      BaseRefused: ({ tag, why }) =>
        refused([
          `${tag}, the release this patch would stand on, is not one that may deploy, so nothing on top of it may. If it was never pushed, push it with its branch; if it was made by hand, an admin deletes or replaces it. Then run it again. The deploy guard says:`,
          ...why
        ]),
      GitFailed: ({ said, step }) => refused([`git could not ${step}: ${said}`])
    })
  }))
)

export type ReleaseFinding = typeof ReleaseFinding.Type
export declare namespace ReleaseFinding {
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"Released"`.
   *
   * @category models
   */
  export type Released = Extract<ReleaseFinding, { readonly _tag: "Released" }>
  /**
   * The wire representation of the `Released` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Released {
    /**
     * The `Released` case of `ReleaseFinding` in its serialized form, with `branch`, `cut`, `changed`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Released"
      readonly tag: string
      readonly branch: string
      readonly cut: boolean
      readonly changed: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"Dirty"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type Dirty = Extract<ReleaseFinding, { readonly _tag: "Dirty" }>
  /**
   * The wire representation of the `Dirty` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Dirty {
    /**
     * The `Dirty` case of `ReleaseFinding` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Dirty"
      readonly files: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"WrongBranch"`.
   *
   * @category models
   */
  export type WrongBranch = Extract<ReleaseFinding, { readonly _tag: "WrongBranch" }>
  /**
   * The wire representation of the `WrongBranch` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace WrongBranch {
    /**
     * The `WrongBranch` case of `ReleaseFinding` in its serialized form, with `branch`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WrongBranch"
      readonly branch: string
      readonly kind: ReleaseKind.Encoded
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"NotHigher"`.
   *
   * @category models
   */
  export type NotHigher = Extract<ReleaseFinding, { readonly _tag: "NotHigher" }>
  /**
   * The wire representation of the `NotHigher` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotHigher {
    /**
     * The `NotHigher` case of `ReleaseFinding` in its serialized form, with `version`, `highest`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotHigher"
      readonly version: string
      readonly highest: string
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"NoPatchBase"`. Read the decoded payload from `branch`.
   *
   * @category models
   */
  export type NoPatchBase = Extract<ReleaseFinding, { readonly _tag: "NoPatchBase" }>
  /**
   * The wire representation of the `NoPatchBase` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoPatchBase {
    /**
     * The `NoPatchBase` case of `ReleaseFinding` in its serialized form, with `branch`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoPatchBase"
      readonly branch: string
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"NothingNew"`. Read the decoded payload from `tag`.
   *
   * @category models
   */
  export type NothingNew = Extract<ReleaseFinding, { readonly _tag: "NothingNew" }>
  /**
   * The wire representation of the `NothingNew` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NothingNew {
    /**
     * The `NothingNew` case of `ReleaseFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NothingNew"
      readonly tag: string
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"NotOnMain"`. Read the decoded payload from `commits`.
   *
   * @category models
   */
  export type NotOnMain = Extract<ReleaseFinding, { readonly _tag: "NotOnMain" }>
  /**
   * The wire representation of the `NotOnMain` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotOnMain {
    /**
     * The `NotOnMain` case of `ReleaseFinding` in its serialized form, with `commits`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotOnMain"
      readonly commits: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"Merged"`. Read the decoded payload from `commits`.
   *
   * @category models
   */
  export type Merged = Extract<ReleaseFinding, { readonly _tag: "Merged" }>
  /**
   * The wire representation of the `Merged` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Merged {
    /**
     * The `Merged` case of `ReleaseFinding` in its serialized form, with `commits`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Merged"
      readonly commits: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"NotOriginMain"`.
   *
   * @category models
   */
  export type NotOriginMain = Extract<ReleaseFinding, { readonly _tag: "NotOriginMain" }>
  /**
   * The wire representation of the `NotOriginMain` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotOriginMain {
    /**
     * The `NotOriginMain` case of `ReleaseFinding` in its serialized form, with `here`, `there`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotOriginMain"
      readonly here: string
      readonly there: string
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"Behind"`.
   *
   * @category models
   */
  export type Behind = Extract<ReleaseFinding, { readonly _tag: "Behind" }>
  /**
   * The wire representation of the `Behind` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Behind {
    /**
     * The `Behind` case of `ReleaseFinding` in its serialized form, with `branch`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Behind"
      readonly branch: string
      readonly tag: string
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"CheckFailed"`. Read the decoded payload from `code`.
   *
   * @category models
   */
  export type CheckFailed = Extract<ReleaseFinding, { readonly _tag: "CheckFailed" }>
  /**
   * The wire representation of the `CheckFailed` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CheckFailed {
    /**
     * The `CheckFailed` case of `ReleaseFinding` in its serialized form, with `code`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CheckFailed"
      readonly code: number
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"BaseRefused"`.
   *
   * @category models
   */
  export type BaseRefused = Extract<ReleaseFinding, { readonly _tag: "BaseRefused" }>
  /**
   * The wire representation of the `BaseRefused` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BaseRefused {
    /**
     * The `BaseRefused` case of `ReleaseFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "BaseRefused"
      readonly tag: string
      readonly why: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `ReleaseFinding` to records whose `_tag` is `"GitFailed"`.
   *
   * @category models
   */
  export type GitFailed = Extract<ReleaseFinding, { readonly _tag: "GitFailed" }>
  /**
   * The wire representation of the `GitFailed` case of `ReleaseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace GitFailed {
    /**
     * The `GitFailed` case of `ReleaseFinding` in its serialized form, with `step`, `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "GitFailed"
      readonly step: string
      readonly said: string
    }
  }
  /**
   * The encoded form accepted by the `ReleaseFinding` schema.
   *
   * @see {@link ReleaseFinding} for the schema that distinguishes the cases including `Released.Encoded` and `Dirty.Encoded`
   * @category models
   */
  export type Encoded =
    | Released.Encoded
    | Dirty.Encoded
    | WrongBranch.Encoded
    | NotHigher.Encoded
    | NoPatchBase.Encoded
    | NothingNew.Encoded
    | NotOnMain.Encoded
    | Merged.Encoded
    | NotOriginMain.Encoded
    | Behind.Encoded
    | CheckFailed.Encoded
    | BaseRefused.Encoded
    | GitFailed.Encoded
}

const refused = (lines: ReadonlyArray<string>): Line =>
  err(
    A.join(
      A.map(lines, (one, n) => (n === 0 ? `release FAIL  ${one}` : `  ${one}`)),
      "\n"
    )
  )

/** The lines that name the commits picked with changes, none when there are none. */
const pickedLines = (changed: ReadonlyArray<string>) =>
  A.isReadonlyArrayNonEmpty(changed)
    ? [
        `  ${pickedTitle}: each differs from the commit on main its message names. Nothing compares the two, so read each commit before approving the deploy:`,
        ...A.map(changed, (one) => `    ${one}`)
      ]
    : []

/**
 * The full check at the pre-write release gate.
 *
 * @category services
 */
export interface ReleaseCheckShape {
  readonly run: Effect.Effect<number, RepoError>
}

/**
 * The check a release must pass on its source commit before anything is written.
 *
 * @category services
 */
export class ReleaseCheck extends Context.Service<ReleaseCheck, ReleaseCheckShape>()($I.id("ReleaseCheck")) {
  /** Runs the full check from the repository root with both streams attached to the terminal. */
  static readonly layer = Layer.effect(
    ReleaseCheck,
    Effect.gen(function* () {
      const repo = yield* Repo
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const run: ReleaseCheckShape["run"] = Effect.gen(function* () {
        const handle = yield* spawner.spawn(
          ChildProcess.make("bun", ["run", "check:full"], { cwd: repo.root, stdout: "inherit", stderr: "inherit" })
        )
        return yield* handle.exitCode
      }).pipe(
        Effect.scoped,
        Effect.mapError((cause) =>
          RepoError.make({ path: "bun", message: `bun could not be run: ${Formatter.format(cause)}` })
        )
      )
      return ReleaseCheck.of({ run })
    })
  )
}

/**
 * A release that a guard stopped
 *
 * **Details**
 *
 * A release that stopped, with the finding that says why. Each guard fails with one; `release` turns it into what it
 * prints, so nothing after a refused guard runs.
 *
 * @see {@link ReleaseStopped.Encoded} for the `_tag` and `finding` fields
 * @category errors
 */
export class ReleaseStopped extends S.TaggedError<ReleaseStopped, { readonly brand: unique symbol }>(
  $I.id("ReleaseStopped")
)(
  "ReleaseStopped",
  { finding: ReleaseFinding.pipe(S.annotateKey({ description: "Why the release stopped" })) },
  { description: "A release that a guard stopped" }
) {}
export declare namespace ReleaseStopped {
  /**
   * `ReleaseStopped` on the wire.
   *
   * @see {@link ReleaseStopped} for the schema that checks the `_tag` and `finding` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ReleaseStopped"
    readonly finding: ReleaseFinding.Encoded
  }
}

const stop = (finding: ReleaseFinding) => Effect.fail(ReleaseStopped.make({ finding }))

/** One git step: what it printed, or a stop that says what git said. */
const git: {
  (args: ReadonlyArray<string>): (step: string) => Effect.Effect<string, RepoError | ReleaseStopped, Repo>
  (step: string, args: ReadonlyArray<string>): Effect.Effect<string, RepoError | ReleaseStopped, Repo>
} = dual(
  2,
  Effect.fn("Release.git")(function* (
    step: string,
    args: ReadonlyArray<string>
  ): Effect.fn.Return<string, RepoError | ReleaseStopped, Repo> {
    const repo = yield* Repo
    const answer = yield* repo.run("git", args)
    if (answer.code !== 0) {
      const said = yield* readLine(answer.stderr)
      return yield* stop(ReleaseFinding.cases.GitFailed.make({ step, said }))
    }
    return yield* readLine(answer.stdout)
  })
)

/** Whether git answers yes (exit 0) to a question. */
const holds = Effect.fn("Release.holds")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<boolean, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", args)
  return answer.code === 0
})

/** One release tag git knows, with its version. */
interface Tagged {
  readonly tag: string
  readonly version: Version
}

/** The release tags git knows, each with its version. */
const releaseTags = Effect.gen(function* () {
  const listed = yield* git("list the tags", ["tag", "--list", "v*"])
  return A.flatMap(linesOf(listed), (tag): ReadonlyArray<Tagged> =>
    O.match(versionOf(tag), { onNone: () => [], onSome: (version) => [{ tag, version }] })
  )
})

/** The highest of some versions, if any. */
const highest = (versions: ReadonlyArray<Version>): O.Option<Version> =>
  A.reduce(versions, O.none<Version>(), (best, one) =>
    O.isSome(best) && Order.isGreaterThanOrEqualTo(byVersion)(best.value, one) ? best : O.some(one)
  )

/** What a release will make: its version, its branch, whether it cuts that branch, and what its notes list. */
interface Planned {
  readonly version: Version
  readonly branch: string
  readonly cut: boolean
  /** The subjects of the commits this release is the first to carry, newest first. */
  readonly subjects: ReadonlyArray<string>
  /** The notes of the releases before it, from the last release's own file when a new line is cut. */
  readonly older: O.Option<string>
  /** Each commit picked from main with changes, as the release names it. */
  readonly changed: ReadonlyArray<string>
}

/** `git cherry`, read whole; a line that names no commit stops the release. */
const cherryOf: {
  (
    args: ReadonlyArray<string>
  ): (step: string) => Effect.Effect<ReadonlyArray<Compared>, RepoError | ReleaseStopped, Repo>
  (step: string, args: ReadonlyArray<string>): Effect.Effect<ReadonlyArray<Compared>, RepoError | ReleaseStopped, Repo>
} = dual(
  2,
  Effect.fn("Release.cherryOf")(function* (
    step: string,
    args: ReadonlyArray<string>
  ): Effect.fn.Return<ReadonlyArray<Compared>, RepoError | ReleaseStopped, Repo> {
    const listed = yield* git(step, ["cherry", ...args])
    return yield* Result.match(comparedOf(listed), {
      onFailure: (one) =>
        stop(ReleaseFinding.cases.GitFailed.make({ step, said: `a line of git's answer names no commit: "${one}"` })),
      onSuccess: (compared) => Effect.succeed(compared)
    })
  })
)

/** A commit's subject, as a release prints it: a commit with no message is still named. */
const subjectOf = Effect.fn("Release.subjectOf")(function* (
  sha: string
): Effect.fn.Return<string, RepoError | ReleaseStopped, Repo> {
  const subject = yield* git("read a commit's subject", ["log", "-1", "--format=%s", sha])
  return Str.isNonEmpty(subject) ? subject : "(no message)"
})

/** What `beyondMain` finds in the commits after a base: merges, commits main does not hold, and picks with changes. */
interface Beyond {
  readonly merges: ReadonlyArray<string>
  readonly missing: ReadonlyArray<string>
  readonly changed: ReadonlyArray<string>
}

/**
 * What the commits after `base`, up to `head`, carry that `origin/main` does not hold.
 *
 * - `merges`: `git cherry` never lists a merge, so anything could ride in on one. Always refused.
 * - `missing`: a commit whose change main does not hold and that names no commit of main. Always refused.
 * - `changed`: a commit whose change differs from main's (`git cherry` compares each commit's change, so a pick that
 *   applied as it was is not here) and whose message carries `git cherry-pick -x`'s line naming a commit that is on
 *   `origin/main`. It counts, and is named wherever the release is, so a pick that needed a hand is accepted and
 *   still seen. What is checked is that line and nothing else: the commit it names is on main, and the
 *   line stands alone on a line of the message, as `-x` writes it. Nothing compares the two changes, so a release
 *   says that a commit differs and which commit of main it names, and the approver reads the commit itself.
 */
const beyondMain: {
  (head: string): (base: string) => Effect.Effect<Beyond, RepoError | ReleaseStopped, Repo>
  (base: string, head: string): Effect.Effect<Beyond, RepoError | ReleaseStopped, Repo>
} = dual(
  2,
  Effect.fn("Release.beyondMain")(function* (
    base: string,
    head: string
  ): Effect.fn.Return<Beyond, RepoError | ReleaseStopped, Repo> {
    const merges = yield* git("list the merges since the last release", [
      "log",
      "--merges",
      "--format=%h %s",
      `${base}..${head}`
    ])
    const cherry = yield* cherryOf("compare the commits with origin/main", [originMain, head, base])
    const judged = yield* Effect.forEach(
      A.filter(cherry, (one) => !one.held),
      Effect.fnUntraced(function* (compared): Effect.fn.Return<
        { readonly sha: string; readonly subject: string; readonly from: O.Option<string> },
        RepoError | ReleaseStopped,
        Repo
      > {
        const subject = yield* subjectOf(compared.sha)
        const one = { sha: compared.sha, subject }
        const message = yield* git("read a commit's message", ["log", "-1", "--format=%B", one.sha])
        // The last such line is the pick that made this commit; a commit that cannot be found is not on main.
        const named = yield* readCherryPickedFrom(message)
        if (O.isNone(named)) return { ...one, from: O.none<string>() }
        const onMain = yield* isAncestor({ ancestor: named.value, of: originMain })
        return { ...one, from: onMain ? named : O.none<string>() }
      }),
      { concurrency: 1 }
    )
    return {
      merges: linesOf(merges),
      missing: A.flatMap(judged, (one) => (O.isNone(one.from) ? [`${short(one.sha)} ${one.subject}`] : [])),
      changed: A.flatMap(judged, (one) =>
        O.isSome(one.from) ? [`${one.subject} (${short(one.sha)} here, ${short(one.from.value)} on main)`] : []
      )
    }
  })
)

/** A reviewed summary belongs to one version on main. Read the committed file, including on a sparse checkout. */
const releaseSubjects = Effect.fn("Release.subjects")(function* (input: {
  readonly last: O.Option<string>
  readonly version: Version
}): Effect.fn.Return<ReadonlyArray<string>, RepoError | ReleaseStopped, Repo> {
  const path = `releases/v${written(input.version)}.txt`
  const tracked = yield* git("look for reviewed release notes", ["ls-tree", "--name-only", "HEAD", "--", path])
  if (Str.isEmpty(tracked)) return yield* mainReleaseSubjects(input.last)
  const summary = yield* git("read the reviewed release notes", ["show", `HEAD:${path}`])
  if (Str.isEmpty(summary)) {
    return yield* stop(
      ReleaseFinding.cases.GitFailed.make({ step: "read the reviewed release notes", said: `${path} is empty` })
    )
  }
  return linesOf(summary)
})

const mainReleaseSubjects = Effect.fnUntraced(function* (
  last: O.Option<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError | ReleaseStopped, Repo> {
  const compared = O.isSome(last)
    ? yield* cherryOf("list what the last release does not carry", [last.value, "HEAD"])
    : []
  const fresh = A.reverse(A.filter(compared, (one) => !one.held))
  const listed = O.isNone(last)
    ? yield* git("read the commits", ["log", "--no-merges", "--format=%s", "HEAD"])
    : A.isReadonlyArrayNonEmpty(fresh)
      ? yield* git("read the commits", ["log", "--no-walk=unsorted", "--format=%s", ...A.map(fresh, (one) => one.sha)])
      : ""
  return linesOf(listed)
})

/**
 * Whether the release branch is already there. A branch left by a run that stopped is taken up again when it is still
 * exactly where main is, and refused otherwise.
 */
const leftBranch = Effect.fn("Release.leftBranch")(function* (planned: {
  readonly target: string
  readonly kind: ReleaseKind
}): Effect.fn.Return<boolean, RepoError | ReleaseStopped, Repo> {
  const { target, kind } = planned
  const exists = yield* holds(["rev-parse", "--verify", "--quiet", `refs/heads/${target}`])
  if (!exists) return false
  const behind = yield* isAncestor({ ancestor: target, of: "HEAD" })
  const ahead = yield* isAncestor({ ancestor: "HEAD", of: target })
  if (!behind || !ahead) return yield* stop(ReleaseFinding.cases.WrongBranch.make({ branch: target, kind }))
  return true
})

/** The notes file the last release's tag holds, when there is a last release and git can show its file. */
const olderNotes = Effect.fn("Release.olderNotes")(function* (
  last: O.Option<string>
): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  if (O.isNone(last)) return O.none()
  const repo = yield* Repo
  const kept = yield* repo.run("git", ["show", `${last.value}:${notesFile}`])
  return kept.code === 0 ? O.some(kept.stdout) : O.none()
})

/** A major or a minor release, from `main`: the next version after the highest anywhere, on a new branch. */
const fromMain: {
  (
    kind: ReleaseKind,
    everything: ReadonlyArray<Version>,
    tags: ReadonlyArray<Tagged>
  ): (branch: string) => Effect.Effect<Planned, RepoError | ReleaseStopped, Repo>
  (
    branch: string,
    kind: ReleaseKind,
    everything: ReadonlyArray<Version>,
    tags: ReadonlyArray<Tagged>
  ): Effect.Effect<Planned, RepoError | ReleaseStopped, Repo>
} = dual(
  4,
  Effect.fn("Release.fromMain")(function* (
    branch: string,
    kind: ReleaseKind,
    everything: ReadonlyArray<Version>,
    tags: ReadonlyArray<Tagged>
  ): Effect.fn.Return<Planned, RepoError | ReleaseStopped, Repo> {
    if (branch !== "main") return yield* stop(ReleaseFinding.cases.WrongBranch.make({ branch, kind }))
    // Main as the remote holds it, not as it happens to be here: nothing unpushed is released, and nothing is missed.
    const here = yield* git("read where main is", ["rev-parse", "HEAD"])
    const there = yield* git("read where origin/main is", ["rev-parse", "--verify", `${originMain}^{commit}`])
    if (here !== there) {
      return yield* stop(
        ReleaseFinding.cases.NotOriginMain.make({ here: Str.slice(0, 7)(here), there: Str.slice(0, 7)(there) })
      )
    }
    const version = next({
      kind,
      from: O.getOrElse(highest(everything), () => computedVersion({ major: 0, minor: 0, patch: 0 }))
    })
    const target = branchOf(version)
    const exists = yield* leftBranch({ target, kind })
    // The notes list what the highest release does not carry. Its tag is not on main, and a fix it shipped as a patch
    // is on main under another hash, so the commits are compared by their change: a fix that release carries as it
    // landed is not listed again. One it carries with changes, or one an older line released later, is.
    const last = O.map(highest(A.map(tags, (one) => one.version)), (one) => `v${written(one)}`)
    const subjects = yield* releaseSubjects({ last, version })
    const older = yield* olderNotes(last)
    const planned: Planned = {
      version,
      branch: target,
      cut: !exists,
      subjects,
      older,
      changed: []
    }
    return planned
  })
)

/**
 * What the commits since a patch's base tag carry beyond main, refused when there is none, when one is a merge or when
 * one's change main does not hold.
 */
const sinceBase = Effect.fn("Release.sinceBase")(function* (
  lastTag: string
): Effect.fn.Return<Beyond, RepoError | ReleaseStopped, Repo> {
  const since = yield* git("list the commits since the last tag", ["rev-list", `${lastTag}..HEAD`])
  if (A.isReadonlyArrayEmpty(linesOf(since))) {
    return yield* stop(ReleaseFinding.cases.NothingNew.make({ tag: lastTag }))
  }
  const beyond = yield* beyondMain(lastTag, "HEAD")
  if (A.isReadonlyArrayNonEmpty(beyond.merges)) {
    return yield* stop(ReleaseFinding.cases.Merged.make({ commits: beyond.merges }))
  }
  if (A.isReadonlyArrayNonEmpty(beyond.missing)) {
    return yield* stop(ReleaseFinding.cases.NotOnMain.make({ commits: beyond.missing }))
  }
  return beyond
})

/**
 * A patch, on the release branch it is run on: the next patch after that branch's last tag, which the branch here
 * must hold, made of no merge and only of commits whose change `origin/main` already holds, or that differ from the
 * commit of main their `cherry-pick -x` line names (those are named in the release).
 */
const onReleaseBranch: {
  (tags: ReadonlyArray<Tagged>): (branch: string) => Effect.Effect<Planned, RepoError | ReleaseStopped, Repo>
  (branch: string, tags: ReadonlyArray<Tagged>): Effect.Effect<Planned, RepoError | ReleaseStopped, Repo>
} = dual(
  2,
  Effect.fn("Release.onReleaseBranch")(function* (
    branch: string,
    tags: ReadonlyArray<Tagged>
  ): Effect.fn.Return<Planned, RepoError | ReleaseStopped, Repo> {
    const line = releaseLineOf(branch)
    if (O.isNone(line)) return yield* stop(ReleaseFinding.cases.WrongBranch.make({ branch, kind: "patch" }))
    const own = highest(
      A.flatMap(tags, (one) =>
        one.version.major === line.value.major && one.version.minor === line.value.minor ? [one.version] : []
      )
    )
    if (O.isNone(own)) return yield* stop(ReleaseFinding.cases.NoPatchBase.make({ branch }))
    const lastTag = `v${written(own.value)}`
    // The tag is the highest git knows, fetched or made here: a branch that was not pulled does not hold it, and a
    // patch tagged there would leave that release's fix out.
    const held = yield* isAncestor({ ancestor: `refs/tags/${lastTag}^{commit}`, of: "HEAD" })
    if (!held) return yield* stop(ReleaseFinding.cases.Behind.make({ branch, tag: lastTag }))
    // The release this patch stands on is judged as the deploy guard will judge it, down to the line's first: a tag
    // made by hand that the guard refuses would otherwise hide what is under it from every patch after it.
    const base = yield* verifyTag(lastTag)
    if (O.isNone(deployable(base))) {
      return yield* stop(
        ReleaseFinding.cases.BaseRefused.make({
          tag: lastTag,
          why: A.map(base, (one) => TagFinding.tagSentence(one).text)
        })
      )
    }
    const beyond = yield* sinceBase(lastTag)
    const subjects = yield* git("read the commits since the last release", ["log", "--format=%s", `${lastTag}..HEAD`])
    const planned: Planned = {
      version: next({ kind: "patch", from: own.value }),
      branch,
      cut: false,
      subjects: linesOf(subjects),
      older: O.none(),
      changed: beyond.changed
    }
    return planned
  })
)

/**
 * A version only goes up: above every release for a major or minor one, above its own line's for a patch. A major
 * or minor version is worked out as the next above all of them, so only a patch can be refused here: when the
 * app's file on the branch already says a version at or above the next patch.
 */
const refuseNotHigher = Effect.fn("Release.refuseNotHigher")(function* (input: {
  readonly kind: ReleaseKind
  readonly everything: ReadonlyArray<Version>
  readonly version: Version
}): Effect.fn.Return<void, ReleaseStopped> {
  const { kind, everything, version } = input
  const compared = ReleaseKind.is.patch(kind)
    ? A.filter(everything, (one) => one.major === version.major && one.minor === version.minor)
    : everything
  const top = highest(compared)
  if (O.isSome(top) && !Order.isGreaterThan(byVersion)(version, top.value)) {
    return yield* stop(ReleaseFinding.cases.NotHigher.make({ version: written(version), highest: written(top.value) }))
  }
})

/** Writes the release's version into the lockfile's copy of the app, when there is a lockfile; whether there is. */
const writeLockVersion = Effect.fn("Release.writeLockVersion")(function* (
  version: Version
): Effect.fn.Return<boolean, RepoError, Repo> {
  const repo = yield* Repo
  const lockPath = repo.join(repo.root, lockFile)
  const locked = yield* repo.exists(lockPath)
  if (locked) {
    const lockText = yield* repo.text(lockPath)
    yield* repo.write(lockPath, lockWithVersion(lockText, version))
  }
  return locked
})

/** Writes the release's notes under the heading, above the older notes: the last release's, or the branch's own. */
const writeNotes = Effect.fn("Release.writeNotes")(function* (input: {
  readonly kept: O.Option<string>
  readonly notes: string
}): Effect.fn.Return<void, RepoError, Repo> {
  const { kept, notes } = input
  const repo = yield* Repo
  const notesPath = repo.join(repo.root, notesFile)
  const onBranch = (yield* repo.exists(notesPath)) ? yield* repo.text(notesPath) : "# Releases\n"
  const before = O.getOrElse(kept, () => onBranch)
  const [heading, ...rest] = Str.split("\n")(before)
  const older = Str.trim(A.join(rest, "\n"))
  yield* repo.write(notesPath, `${heading}\n\n${notes}${Str.isNonEmpty(older) ? `\n${older}\n` : ""}`)
})

/**
 * Cuts a release: a major or minor one from `main` (on a new branch), a patch on the release branch it is run on. It
 * fetches from the remote first, holds the guards, runs the check on the commit the release is made from, and only
 * then writes: the app's version, the lockfile's copy of it and the notes, in one commit that changes nothing else
 * (`release verify` holds that), with an annotated tag on it. Nothing is pushed.
 *
 * @category programs
 */
export const release = Effect.fn("Release.release")(function* (
  kind: ReleaseKind
): Effect.fn.Return<A.NonEmptyArray<ReleaseFinding>, RepoError, Repo | ReleaseCheck> {
  const repo = yield* Repo
  const steps = Effect.gen(function* () {
    const status = yield* git("read the tree's state", ["status", "--porcelain"])
    const changed = yield* readStatusPaths(status)
    if (A.isReadonlyArrayNonEmpty(changed)) {
      return yield* stop(ReleaseFinding.cases.Dirty.make({ files: changed }))
    }
    // Main, the release branches and every release tag as the remote holds them now. A fetch that fails stops the
    // release: without it every guard below would judge against whatever was fetched last.
    yield* git("fetch main, the release branches and the tags from origin", ["fetch", "--quiet", "--tags", "origin"])
    const branch = yield* git("name the branch", ["rev-parse", "--abbrev-ref", "HEAD"])
    const tags = yield* releaseTags
    const appText = yield* repo.text(repo.join(repo.root, versionFile))
    const everything = A.appendAll(
      A.fromOption(versionInFile(appText)),
      A.map(tags, (one) => one.version)
    )
    const planned = yield* ReleaseKind.match(kind, {
      major: () => fromMain(branch, kind, everything, tags),
      minor: () => fromMain(branch, kind, everything, tags),
      patch: () => onReleaseBranch(branch, tags)
    })

    // The tag goes on a release branch whose major and minor are its own by how the plan is made: a major or minor's
    // branch is named from its version, and a patch's version is the next on the branch it is run on.
    yield* refuseNotHigher({ kind, everything, version: planned.version })

    // The check runs on the commit the release is made from, before anything is made.
    const check = yield* ReleaseCheck
    const code = yield* check.run
    if (code !== 0) return yield* stop(ReleaseFinding.cases.CheckFailed.make({ code }))

    const tag = `v${written(planned.version)}`
    yield* git(
      `switch to ${planned.branch}`,
      planned.cut ? ["switch", "-c", planned.branch] : ["switch", planned.branch]
    )
    const date = yield* Effect.map(DateTime.now, DateTime.startOf("day"))
    const notes = notesOf({ tag, date, subjects: planned.subjects, changed: planned.changed })
    yield* repo.write(repo.join(repo.root, versionFile), withVersion(appText, planned.version))
    const locked = yield* writeLockVersion(planned.version)
    yield* writeNotes({ kept: planned.older, notes })
    yield* git("stage the version and the notes", ["add", versionFile, notesFile, ...(locked ? [lockFile] : [])])
    yield* git("commit the release", ["commit", "-m", `chore: release ${tag}`])
    yield* git(`make the tag ${tag}`, ["tag", "-a", tag, "-m", `${tag}\n\n${notes}`])
    return A.of<ReleaseFinding>(
      ReleaseFinding.cases.Released.make({ tag, branch: planned.branch, cut: planned.cut, changed: planned.changed })
    )
  })
  return yield* steps.pipe(Effect.catchTag("ReleaseStopped", (stopped) => Effect.succeed(A.of(stopped.finding))))
})

/**
 * Whether a tag may deploy production
 *
 * **Details**
 *
 * What `release verify` finds about a release tag or the release branch commit CI passed on: that the tag may deploy production, that nothing deploys, or why it may not.
 *
 * @see {@link TagFinding.Encoded} for the input alternatives including `MayDeploy.Encoded` and `NoTag.Encoded`
 * @category models
 */
export const TagFinding = S.TaggedUnion({
  MayDeploy: {
    tag: S.String.pipe(S.annotateKey({ description: "The tag, v<major>.<minor>.<patch>" })),
    branch: S.String.pipe(S.annotateKey({ description: "The release branch its commit is on" })),
    changed: S.Array(S.String).pipe(
      S.annotateKey({ description: "Each commit under it picked from main with changes: the approver reads these" })
    )
  },
  NoTag: {
    branch: S.String.pipe(S.annotateKey({ description: "The release branch CI passed on" })),
    commit: S.String.pipe(S.annotateKey({ description: "The commit CI checked, short" }))
  },
  Moved: {
    branch: S.String.pipe(S.annotateKey({ description: "The release branch" })),
    commit: S.String.pipe(S.annotateKey({ description: "The commit CI checked, which is no longer its head, short" }))
  },
  NotAReleaseBranch: { branch: S.String.pipe(S.annotateKey({ description: "The branch CI passed on" })) },
  SeveralTags: {
    commit: S.String.pipe(S.annotateKey({ description: "The commit, short" })),
    tags: S.Array(S.String).pipe(S.annotateKey({ description: "The release tags on it" }))
  },
  NotAVersion: { tag: S.String.pipe(S.annotateKey({ description: "The ref the deploy was started from" })) },
  NotAnnotated: { tag: S.String.pipe(S.annotateKey({ description: "A tag that is not one `release` makes" })) },
  NotOnBranch: {
    tag: S.String.pipe(S.annotateKey({ description: "The tag" })),
    branch: S.String.pipe(S.annotateKey({ description: "The release branch its commit is not on, or that is missing" }))
  },
  OnMain: { tag: S.String.pipe(S.annotateKey({ description: "A tag whose commit is on main" })) },
  NotAReleaseCommit: {
    tag: S.String.pipe(S.annotateKey({ description: "The tag" })),
    why: S.String.pipe(S.annotateKey({ description: "What its commit is, that a release commit is not" }))
  },
  OtherLine: {
    tag: S.String.pipe(S.annotateKey({ description: "The one release tag on the commit" })),
    branch: S.String.pipe(S.annotateKey({ description: "The branch CI passed on, which is not the tag's line" }))
  },
  CarriesMore: {
    tag: S.String.pipe(S.annotateKey({ description: "The tag" })),
    commits: S.Array(S.String).pipe(
      S.annotateKey({ description: "Each commit under the tag that origin/main does not hold, short hash and subject" })
    )
  },
  UnderRefused: {
    tag: S.String.pipe(S.annotateKey({ description: "The tag" })),
    before: S.String.pipe(S.annotateKey({ description: "A release of its line under it that may not deploy" }))
  },
  CannotTell: {
    tag: S.String.pipe(S.annotateKey({ description: "The tag" })),
    said: S.String.pipe(S.annotateKey({ description: "What git was asked and what it said" }))
  }
}).pipe(
  $I.annotate("TagFinding", { description: "Whether a tag may deploy production" }),
  withStatics((schema) => ({
    /**
     * What each tag finding prints.
     *
     * @category rendering
     */
    tagSentence: schema.match({
      MayDeploy: ({ branch, changed, tag }) =>
        out(
          A.join([`release verify OK  ${tag} is an annotated release tag on ${branch}`, ...pickedLines(changed)], "\n")
        ),
      NoTag: ({ branch, commit }) =>
        out(
          `release verify NONE  ${branch} is at ${commit}, which carries no release tag: nothing deploys. A release is pushed as branch and tag together`
        ),
      Moved: ({ branch, commit }) =>
        out(`release verify NONE  ${commit} is no longer the head of ${branch}: nothing deploys for it`),
      NotAReleaseBranch: ({ branch }) =>
        refused([
          `"${branch}" is not a release branch (release/<major>.<minor>): only a release branch deploys production`
        ]),
      SeveralTags: ({ commit, tags }) =>
        refused([
          `${commit} carries more than one release tag, and a release commit carries one: ${A.join(tags, ", ")}`
        ]),
      NotAVersion: ({ tag }) =>
        refused([`"${tag}" is not a release tag (v<major>.<minor>.<patch>): only a release tag deploys production`]),
      NotAnnotated: ({ tag }) =>
        refused([
          `${tag} is a lightweight tag: \`bun run beep release cut\` makes an annotated one, and only that deploys`
        ]),
      NotOnBranch: ({ branch, tag }) =>
        refused([
          `${tag} is not on ${branch} as the remote holds it: a release tag deploys only from its own release branch, never from main`
        ]),
      OnMain: ({ tag }) =>
        refused([
          `${tag} is on a commit main holds: main never deploys production, and a release commit is on its release branch only`
        ]),
      NotAReleaseCommit: ({ tag, why }) =>
        refused([`${tag} is not on a release commit as \`bun run beep release cut\` makes one: ${why}`]),
      OtherLine: ({ branch, tag }) =>
        refused([
          `${tag} is not a release of ${branch}, the branch CI passed on: a release deploys only from the head of its own line's branch`
        ]),
      CarriesMore: ({ commits, tag }) =>
        refused([
          `${tag} carries what origin/main does not hold, and a release carries only what landed on main:`,
          ...commits
        ]),
      UnderRefused: ({ before, tag }) =>
        refused([
          `${tag} stands on ${before}, which is not a release that may deploy (the next line says why), so ${tag} may not either: an admin deletes or replaces ${before}`
        ]),
      CannotTell: ({ said, tag }) => refused([`whether ${tag} may deploy could not be told, so it may not: ${said}`])
    })
  }))
)

export type TagFinding = typeof TagFinding.Type
export declare namespace TagFinding {
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"MayDeploy"`.
   *
   * @category models
   */
  export type MayDeploy = Extract<TagFinding, { readonly _tag: "MayDeploy" }>
  /**
   * The wire representation of the `MayDeploy` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MayDeploy {
    /**
     * The `MayDeploy` case of `TagFinding` in its serialized form, with `branch`, `changed`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "MayDeploy"
      readonly tag: string
      readonly branch: string
      readonly changed: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"NoTag"`.
   *
   * @category models
   */
  export type NoTag = Extract<TagFinding, { readonly _tag: "NoTag" }>
  /**
   * The wire representation of the `NoTag` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoTag {
    /**
     * The `NoTag` case of `TagFinding` in its serialized form, with `branch`, `commit`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoTag"
      readonly branch: string
      readonly commit: string
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"Moved"`.
   *
   * @category models
   */
  export type Moved = Extract<TagFinding, { readonly _tag: "Moved" }>
  /**
   * The wire representation of the `Moved` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Moved {
    /**
     * The `Moved` case of `TagFinding` in its serialized form, with `branch`, `commit`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Moved"
      readonly branch: string
      readonly commit: string
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"NotAReleaseBranch"`. Read the decoded payload from `branch`.
   *
   * @category models
   */
  export type NotAReleaseBranch = Extract<TagFinding, { readonly _tag: "NotAReleaseBranch" }>
  /**
   * The wire representation of the `NotAReleaseBranch` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotAReleaseBranch {
    /**
     * The `NotAReleaseBranch` case of `TagFinding` in its serialized form, with `branch`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAReleaseBranch"
      readonly branch: string
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"SeveralTags"`.
   *
   * @category models
   */
  export type SeveralTags = Extract<TagFinding, { readonly _tag: "SeveralTags" }>
  /**
   * The wire representation of the `SeveralTags` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SeveralTags {
    /**
     * The `SeveralTags` case of `TagFinding` in its serialized form, with `commit`, `tags`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SeveralTags"
      readonly commit: string
      readonly tags: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"NotAVersion"`. Read the decoded payload from `tag`.
   *
   * @category models
   */
  export type NotAVersion = Extract<TagFinding, { readonly _tag: "NotAVersion" }>
  /**
   * The wire representation of the `NotAVersion` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotAVersion {
    /**
     * The `NotAVersion` case of `TagFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAVersion"
      readonly tag: string
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"NotAnnotated"`. Read the decoded payload from `tag`.
   *
   * @category models
   */
  export type NotAnnotated = Extract<TagFinding, { readonly _tag: "NotAnnotated" }>
  /**
   * The wire representation of the `NotAnnotated` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotAnnotated {
    /**
     * The `NotAnnotated` case of `TagFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAnnotated"
      readonly tag: string
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"NotOnBranch"`.
   *
   * @category models
   */
  export type NotOnBranch = Extract<TagFinding, { readonly _tag: "NotOnBranch" }>
  /**
   * The wire representation of the `NotOnBranch` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotOnBranch {
    /**
     * The `NotOnBranch` case of `TagFinding` in its serialized form, with `branch`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotOnBranch"
      readonly tag: string
      readonly branch: string
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"OnMain"`. Read the decoded payload from `tag`.
   *
   * @category models
   */
  export type OnMain = Extract<TagFinding, { readonly _tag: "OnMain" }>
  /**
   * The wire representation of the `OnMain` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace OnMain {
    /**
     * The `OnMain` case of `TagFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "OnMain"
      readonly tag: string
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"NotAReleaseCommit"`.
   *
   * @category models
   */
  export type NotAReleaseCommit = Extract<TagFinding, { readonly _tag: "NotAReleaseCommit" }>
  /**
   * The wire representation of the `NotAReleaseCommit` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotAReleaseCommit {
    /**
     * The `NotAReleaseCommit` case of `TagFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAReleaseCommit"
      readonly tag: string
      readonly why: string
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"OtherLine"`.
   *
   * @category models
   */
  export type OtherLine = Extract<TagFinding, { readonly _tag: "OtherLine" }>
  /**
   * The wire representation of the `OtherLine` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace OtherLine {
    /**
     * The `OtherLine` case of `TagFinding` in its serialized form, with `branch`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "OtherLine"
      readonly tag: string
      readonly branch: string
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"CarriesMore"`.
   *
   * @category models
   */
  export type CarriesMore = Extract<TagFinding, { readonly _tag: "CarriesMore" }>
  /**
   * The wire representation of the `CarriesMore` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CarriesMore {
    /**
     * The `CarriesMore` case of `TagFinding` in its serialized form, with `commits`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CarriesMore"
      readonly tag: string
      readonly commits: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"UnderRefused"`.
   *
   * @category models
   */
  export type UnderRefused = Extract<TagFinding, { readonly _tag: "UnderRefused" }>
  /**
   * The wire representation of the `UnderRefused` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UnderRefused {
    /**
     * The `UnderRefused` case of `TagFinding` in its serialized form, with `before`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnderRefused"
      readonly tag: string
      readonly before: string
    }
  }
  /**
   * Narrows `TagFinding` to records whose `_tag` is `"CannotTell"`.
   *
   * @category models
   */
  export type CannotTell = Extract<TagFinding, { readonly _tag: "CannotTell" }>
  /**
   * The wire representation of the `CannotTell` case of `TagFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CannotTell {
    /**
     * The `CannotTell` case of `TagFinding` in its serialized form, with `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CannotTell"
      readonly tag: string
      readonly said: string
    }
  }
  /**
   * The encoded form accepted by the `TagFinding` schema.
   *
   * @see {@link TagFinding} for the schema that distinguishes the cases including `MayDeploy.Encoded` and `NoTag.Encoded`
   * @category models
   */
  export type Encoded =
    | MayDeploy.Encoded
    | NoTag.Encoded
    | Moved.Encoded
    | NotAReleaseBranch.Encoded
    | SeveralTags.Encoded
    | NotAVersion.Encoded
    | NotAnnotated.Encoded
    | NotOnBranch.Encoded
    | OnMain.Encoded
    | NotAReleaseCommit.Encoded
    | OtherLine.Encoded
    | CarriesMore.Encoded
    | UnderRefused.Encoded
    | CannotTell.Encoded
}

/** One question to git in `release verify`: its exit code, what it printed and what it said. */
const asked = Effect.fn("Release.asked")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<
  { readonly code: number; readonly printed: string; readonly raw: string; readonly said: string },
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", args)
  const printed = yield* readLine(answer.stdout)
  const said = yield* readLine(answer.stderr)
  return { code: answer.code, printed, raw: answer.stdout, said }
})

/**
 * What `git merge-base --is-ancestor` answers: yes (exit 0), no (exit 1), or anything else, git failing to answer,
 * which is not a no; it carries what git said.
 */
type Ancestry = Data.TaggedEnum<{
  readonly Yes: {}
  readonly No: {}
  readonly CannotTell: { readonly said: string }
}>
const Ancestry = Data.taggedEnum<Ancestry>()

/** Whether `ancestor` is under `of`, as git answers it. */
const ancestry = Effect.fn("Release.ancestry")(function* ({
  ancestor,
  of
}: {
  readonly ancestor: string
  readonly of: string
}): Effect.fn.Return<Ancestry, RepoError, Repo> {
  const answer = yield* asked(["merge-base", "--is-ancestor", ancestor, of])
  if (answer.code === 0) return Ancestry.Yes()
  if (answer.code === 1) return Ancestry.No()
  return Ancestry.CannotTell({ said: answer.said })
})

/** Whether git answers yes to `ancestor` being under `of`: a no and no answer are both not yes. */
const isAncestor = (input: { readonly ancestor: string; readonly of: string }) =>
  Effect.map(ancestry(input), Ancestry.$is("Yes"))

/** Whether a file is in a commit's tree. `None` when git could not say. */
const inTreeOf: {
  (path: string): (commit: string) => Effect.Effect<O.Option<boolean>, RepoError, Repo>
  (commit: string, path: string): Effect.Effect<O.Option<boolean>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("Release.inTreeOf")(function* (
    commit: string,
    path: string
  ): Effect.fn.Return<O.Option<boolean>, RepoError, Repo> {
    const listed = yield* asked(["ls-tree", "--name-only", commit, "--", path])
    return listed.code === 0 ? O.some(listed.printed === path) : O.none<boolean>()
  })
)

const cannotReadTag =
  (tag: string) =>
  (step: string, said: string): TagFinding =>
    TagFinding.cases.CannotTell.make({ tag, said: `git could not ${step}: ${said}` })

const notReleaseCommit =
  (tag: string) =>
  (why: string): TagFinding =>
    TagFinding.cases.NotAReleaseCommit.make({ tag, why })

/** A change a release commit may make to a file: a plain file (mode 100644) edited, its status `M`. */
// literal-case: git's file mode and name-status letter
const isPlainEdit = S.is(S.Struct({ mode: S.Literal("100644"), status: S.Literal("M") }))

/** The other change a release commit may make: the notes file added as a plain file, its status `A`. */
// literal-case: git's file mode and name-status letter, and the notes file's own name
const isNotesAdded = S.is(S.Struct({ mode: S.Literal("100644"), status: S.Literal("A"), path: S.Literal(notesFile) }))

const tagPathProblem = Effect.fnUntraced(function* ({
  tag,
  under,
  commit
}: {
  readonly tag: string
  readonly under: string
  readonly commit: string
}): Effect.fn.Return<O.Option<TagFinding>, RepoError, Repo> {
  // Every path it changes, with renames told as what they are (a removal and an addition) and each record ended by
  // a NUL, so no file name can be read as another. Only the three files `release` writes, each still a plain file.
  const changes = yield* asked(["diff", "--no-renames", "--raw", "--no-abbrev", "-z", under, commit])
  if (changes.code !== 0) return O.some(cannotReadTag(tag)("read what the commit changes", changes.said))
  const read = yield* RawChanges.decodeEffect(changes.raw).pipe(Effect.option)
  if (O.isNone(read))
    return O.some(cannotReadTag(tag)("read what the commit changes", "a line of its answer is no change"))
  const changed = read.value
  const others = A.filter(changed, (one) => !A.contains([versionFile, notesFile, lockFile], one.path))
  if (A.isReadonlyArrayNonEmpty(others)) {
    return O.some(
      notReleaseCommit(tag)(
        `its commit changes more than the version and the notes: ${A.join(
          A.map(others, (one) => one.path),
          ", "
        )}`
      )
    )
  }
  const odd = A.filter(changed, (one) => !isPlainEdit(one) && !isNotesAdded(one))
  if (A.isReadonlyArrayNonEmpty(odd)) {
    return O.some(
      notReleaseCommit(tag)(
        `a release commit edits ${versionFile} and ${lockFile} and edits or adds ${notesFile}, each a plain file, and this one does otherwise to ${A.join(
          A.map(odd, (one) => one.path),
          ", "
        )}`
      )
    )
  }
  return O.none()
})

interface TaggedCommit {
  readonly tag: string
  readonly under: string
  readonly commit: string
  readonly version: Version
}

/** The lockfile at the tag, refused unless it is its parent's with only the app's version moved. */
const lockVersionProblem = Effect.fnUntraced(function* ({
  tag,
  under,
  commit,
  version
}: TaggedCommit): Effect.fn.Return<O.Option<TagFinding>, RepoError, Repo> {
  const before = yield* asked(["show", `${under}:${lockFile}`])
  const after = yield* asked(["show", `${commit}:${lockFile}`])
  if (before.code !== 0 || after.code !== 0)
    return O.some(cannotReadTag(tag)(`read ${lockFile}`, `${before.said}${after.said}`))
  if (lockWithVersion(before.raw, version) !== after.raw) {
    return O.some(notReleaseCommit(tag)(`${lockFile} there differs from its parent's in more than the app's version`))
  }
  return O.none()
})

const tagLockProblem = Effect.fnUntraced(function* ({
  tag,
  under,
  commit,
  version
}: TaggedCommit): Effect.fn.Return<O.Option<TagFinding>, RepoError, Repo> {
  const lockWas = yield* inTreeOf(under, lockFile)
  const lockIs = yield* inTreeOf(commit, lockFile)
  if (O.isNone(lockWas) || O.isNone(lockIs))
    return O.some(cannotReadTag(tag)(`look for ${lockFile}`, "git ls-tree failed"))
  if (lockWas.value !== lockIs.value)
    return O.some(notReleaseCommit(tag)(`${lockFile} is there on one side of the commit only`))
  return lockIs.value ? yield* lockVersionProblem({ tag, under, commit, version }) : O.none()
})

/** The tag's commit refused unless it has exactly one parent, as a release commit has. */
const tagParentProblem = Effect.fnUntraced(function* ({
  tag,
  commit
}: {
  readonly tag: string
  readonly commit: string
}): Effect.fn.Return<O.Option<TagFinding>, RepoError, Repo> {
  const parents = yield* asked(["rev-list", "--parents", "-n", "1", commit])
  if (parents.code !== 0) return O.some(cannotReadTag(tag)("read the commit's parents", parents.said))
  if (A.length(Str.split(" ")(parents.printed)) !== 2) {
    return O.some(notReleaseCommit(tag)("its commit is a merge or has no parent, and a release commit has exactly one"))
  }
  return O.none()
})

const tagCommitProblem = Effect.fnUntraced(function* ({
  tag,
  under,
  commit,
  version
}: TaggedCommit): Effect.fn.Return<O.Option<TagFinding>, RepoError, Repo> {
  // The commit itself: what `release` commits, and nothing more.
  const parentProblem = yield* tagParentProblem({ tag, commit })
  if (O.isSome(parentProblem)) return parentProblem
  const file = yield* asked(["show", `${commit}:${versionFile}`])
  if (file.code !== 0) return O.some(cannotReadTag(tag)(`read ${versionFile} at the tag`, file.said))
  const says = versionInFile(file.printed)
  if (!O.exists(says, (one) => written(one) === written(version))) {
    return O.some(
      notReleaseCommit(tag)(
        `${versionFile} there says ${O.match(says, { onNone: () => "no version", onSome: written })}, not ${written(version)}`
      )
    )
  }
  const changedPaths = yield* tagPathProblem({ tag, under, commit })
  if (O.isSome(changedPaths)) return changedPaths
  // The two files an install and a build read are, byte for byte, their parent's with the version moved: what
  // `release` writes. A dependency, a script or a resolution that rode in beside the version is refused here.
  const was = yield* asked(["show", `${under}:${versionFile}`])
  if (was.code !== 0) return O.some(cannotReadTag(tag)(`read ${versionFile} under the tag`, was.said))
  if (withVersion(was.raw, version) !== file.raw) {
    return O.some(notReleaseCommit(tag)(`${versionFile} there differs from its parent's in more than the version`))
  }
  return yield* tagLockProblem({ tag, under, commit, version })
})

/**
 * One tag judged against the release before it: what `verifyTag` finds, and, for a patch that may deploy, the tag it
 * stands on, which `verifyTag` judges next.
 */
const judgedTag = Effect.fn("Release.judgedTag")(function* (
  tag: string
): Effect.fn.Return<
  { readonly findings: A.NonEmptyArray<TagFinding>; readonly before: O.Option<string> },
  RepoError,
  Repo
> {
  const only = (finding: TagFinding) => ({ findings: A.of(finding), before: O.none<string>() })
  const version = tagVersionOf(tag)
  if (O.isNone(version)) return only(TagFinding.cases.NotAVersion.make({ tag }))
  const cannotTell: {
    (
      said: string
    ): (step: string) => { readonly findings: A.NonEmptyArray<TagFinding>; readonly before: O.Option<string> }
    (step: string, said: string): { readonly findings: A.NonEmptyArray<TagFinding>; readonly before: O.Option<string> }
  } = dual(2, (step: string, said: string) => only(cannotReadTag(tag)(step, said)))
  const notRelease = (why: string) => only(notReleaseCommit(tag)(why))
  const branch = branchOf(version.value)
  const commit = `refs/tags/${tag}^{commit}`
  const kind = yield* asked(["cat-file", "-t", `refs/tags/${tag}`])
  if (kind.code !== 0 || kind.printed !== "tag") return only(TagFinding.cases.NotAnnotated.make({ tag }))
  const onBranch = yield* isAncestor({ ancestor: commit, of: `refs/remotes/origin/${branch}` })
  if (!onBranch) return only(TagFinding.cases.NotOnBranch.make({ tag, branch }))
  const mainAnswer = yield* ancestry({ ancestor: commit, of: originMain })
  const onMain = Ancestry.$match(mainAnswer, {
    Yes: () => O.some(only(TagFinding.cases.OnMain.make({ tag }))),
    No: () => O.none(),
    CannotTell: ({ said }) => O.some(cannotTell("look for the commit on origin/main", said))
  })
  if (O.isSome(onMain)) return onMain.value

  const under = `${commit}~1`
  const commitProblem = yield* tagCommitProblem({ tag, under, commit, version: version.value })
  if (O.isSome(commitProblem)) return only(commitProblem.value)

  // What is under it: only what landed on main.
  const rest = Effect.gen(function* () {
    if (version.value.patch === 0) {
      const cutAnswer = yield* ancestry({ ancestor: under, of: originMain })
      const cut = Ancestry.$match(cutAnswer, {
        Yes: () => O.some(only(TagFinding.cases.MayDeploy.make({ tag, branch, changed: [] }))),
        No: () => O.none(),
        CannotTell: ({ said }) => O.some(cannotTell("look for the release's parent on origin/main", said))
      })
      if (O.isSome(cut)) return cut.value
      const extra = yield* git("list what main does not hold", ["log", "--format=%h %s", `${originMain}..${under}`])
      return only(TagFinding.cases.CarriesMore.make({ tag, commits: linesOf(extra) }))
    }
    const tags = yield* releaseTags
    const before = highest(
      A.flatMap(tags, (one) =>
        one.version.major === version.value.major &&
        one.version.minor === version.value.minor &&
        one.version.patch < version.value.patch
          ? [one.version]
          : []
      )
    )
    if (O.isNone(before)) return notRelease(`there is no release of ${branch} before it to patch`)
    const beforeTag = `v${written(before.value)}`
    const base = `refs/tags/${beforeTag}^{commit}`
    const heldAnswer = yield* ancestry({ ancestor: base, of: under })
    const held = Ancestry.$match(heldAnswer, {
      Yes: () => O.none(),
      No: () => O.some(notRelease(`it does not hold ${beforeTag}, the release before it`)),
      CannotTell: ({ said }) => O.some(cannotTell("look for the release before it", said))
    })
    if (O.isSome(held)) return held.value
    const beyond = yield* beyondMain(base, under)
    const more = A.appendAll(beyond.merges, beyond.missing)
    return A.isReadonlyArrayNonEmpty(more)
      ? only(TagFinding.cases.CarriesMore.make({ tag, commits: more }))
      : {
          findings: A.of<TagFinding>(TagFinding.cases.MayDeploy.make({ tag, branch, changed: beyond.changed })),
          before: O.some(beforeTag)
        }
  })
  return yield* rest.pipe(
    Effect.catchTag("ReleaseStopped", (stopped) =>
      Effect.succeed(
        ReleaseFinding.guards.GitFailed(stopped.finding)
          ? cannotTell(stopped.finding.step, stopped.finding.said)
          : cannotTell("answer", "the release rules stopped")
      )
    )
  )
})

/**
 * Whether a tag may deploy production. Every rule `release` holds when it makes a tag is held here again on the
 * tagged commit, against the remote's refs:
 *
 * **Details**
 *
 * - it is a version, and annotated;
 * - its commit is on the release branch of its major and minor (`origin/release/<major>.<minor>`) and is not one
 *   `origin/main` holds: a release branch is cut from main, so main's commits are on it too, and a release commit
 *   never is on main;
 * - its commit is a release commit: one parent; it changes only the app's version file, the lockfile and the notes
 *   (renames told as a removal and an addition); the version file and the lockfile are their parent's with the
 *   version moved and nothing else. The text of the notes is the one thing not compared;
 * - what is under it landed on main: for `<major>.<minor>.0` its parent is a commit of `origin/main`; for a patch the
 *   line's release before it is under it, the commits between are no merge and each a change `origin/main` holds,
 *   or a pick with changes whose own line names a commit on main (listed in what this prints), and that release
 *   before it passes these same rules, and the one before that, down to the line's first.
 *
 * A question git cannot answer (a ref that was not fetched) refuses the tag: it never counts as "no".
 *
 * The deploy job runs `main`'s copy of this, never the tagged commit's (`verifyHead` below is what it calls).
 *
 * @category programs
 */
export const verifyTag = Effect.fn("Release.verifyTag")(function* (
  tag: string
): Effect.fn.Return<A.NonEmptyArray<TagFinding>, RepoError, Repo> {
  const top = yield* judgedTag(tag)
  let before = top.before
  while (O.isSome(before)) {
    const lower = yield* judgedTag(before.value)
    if (O.isNone(deployable(lower.findings))) {
      return A.prepend(lower.findings, TagFinding.cases.UnderRefused.make({ tag, before: before.value }))
    }
    before = lower.before
  }
  return top.findings
})

/**
 * Whether the commit CI just passed on, on a release branch, may deploy production: production deploys only after
 * CI on the release branch. The deploy workflow runs this from `main`'s copy of the code, so a
 * release branch cannot bring its own guard:
 *
 * **Details**
 *
 * - the branch is `release/<major>.<minor>` and the commit is still its head as the remote holds it (an older
 *   commit's turn has passed: nothing deploys for it);
 * - the commit carries exactly one `v*` tag, a release of that branch's own line. None is not a refusal: fixes
 *   are pushed to a release branch before they are tagged, and nothing deploys until the tag is on the head;
 * - that tag passes `verifyTag`.
 *
 * @category programs
 */
export const verifyHead = Effect.fn("Release.verifyHead")(function* (input: {
  readonly branch: string
  readonly commit: string
}): Effect.fn.Return<A.NonEmptyArray<TagFinding>, RepoError, Repo> {
  const { branch } = input
  if (O.isNone(releaseLineOf(branch))) return A.of<TagFinding>(TagFinding.cases.NotAReleaseBranch.make({ branch }))
  const commit = short(input.commit)
  if (!CommitSha.is(input.commit)) {
    return headCannotTell({ commit, step: "read the commit", said: `"${input.commit}" is not a commit's full hash` })
  }
  const head = yield* asked(["rev-parse", "--verify", `refs/remotes/origin/${branch}^{commit}`])
  if (head.code !== 0) return headCannotTell({ commit, step: `read where origin/${branch} is`, said: head.said })
  if (head.printed !== input.commit) return A.of<TagFinding>(TagFinding.cases.Moved.make({ branch, commit }))
  return yield* headTagFindings({ branch, commit: input.commit })
})

/** A finding that git could not answer a step of `release verify-head` about a commit, shown by its short hash. */
const headCannotTell = (problem: {
  readonly commit: string
  readonly step: string
  readonly said: string
}): A.NonEmptyArray<TagFinding> =>
  A.of<TagFinding>(
    TagFinding.cases.CannotTell.make({ tag: problem.commit, said: `git could not ${problem.step}: ${problem.said}` })
  )

/** The one `v*` tag on a release branch's head, judged by `verifyTag` when it is a release of the branch's own line. */
const headTagFindings = Effect.fnUntraced(function* (input: {
  readonly branch: string
  readonly commit: string
}): Effect.fn.Return<A.NonEmptyArray<TagFinding>, RepoError, Repo> {
  const { branch } = input
  const commit = short(input.commit)
  const listed = yield* asked(["tag", "--points-at", input.commit, "--list", "v*"])
  if (listed.code !== 0) return headCannotTell({ commit, step: "list the tags on the commit", said: listed.said })
  const tags = linesOf(listed.printed)
  const [tag, ...more] = tags
  if (tag === undefined) return A.of<TagFinding>(TagFinding.cases.NoTag.make({ branch, commit }))
  if (A.isReadonlyArrayNonEmpty(more)) return A.of<TagFinding>(TagFinding.cases.SeveralTags.make({ commit, tags }))
  // The branch CI passed on is the tag's own line. `verifyTag` asks only whether the commit is on the tag's line's
  // branch, which an old release's commit still is when a new branch is pointed at it.
  if (O.exists(versionOf(tag), (version) => branchOf(version) !== branch)) {
    return A.of<TagFinding>(TagFinding.cases.OtherLine.make({ tag, branch }))
  }
  return yield* verifyTag(tag)
})

/**
 * The tag that may deploy, when the findings say one may.
 *
 * @category getters
 */
export const deployable = (findings: ReadonlyArray<TagFinding>): O.Option<string> =>
  O.map(A.findFirst(findings, TagFinding.guards.MayDeploy), (found) => found.tag)
