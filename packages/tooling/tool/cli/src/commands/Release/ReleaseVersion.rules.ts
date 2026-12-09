/**
 * What a release reads and writes, as functions that ask for no service: a version, the branch of a version and
 * the line of a branch, the notes, the version file and the lockfile, and `git cherry`'s answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { CivilDay } from "../../internal/time.ts"

/**
 * The file that holds the app's version.
 *
 * @category constants
 */
export const versionFile = "apps/inventory/package.json"

/**
 * The file the release notes are written to, newest first. It lives on release branches only (a release commit is
 * never on main): a new line's file starts from the file of the highest release there is, so it holds that release's
 * history. A patch made on an older line after the highest line was cut is in that older line's file only.
 *
 * @category constants
 */
export const notesFile = "CHANGELOG.md"

/**
 * The lockfile, which repeats the app's version: a release commit moves both, so an install leaves the tree clean.
 *
 * @category constants
 */
export const lockFile = "bun.lock"

/**
 * A version, `<major>.<minor>.<patch>`.
 *
 * @category models
 */
class Version extends S.Opaque<Version, { readonly brand: unique symbol }>()(
  S.Struct({
    major: S.Natural.pipe(S.annotateKey({ description: "The major version component" })),
    minor: S.Natural.pipe(S.annotateKey({ description: "The minor version component" })),
    patch: S.Natural.pipe(S.annotateKey({ description: "The patch version component" }))
  }).pipe($I.annotate("ReleaseVersion", { description: "The numeric components of a release version" }))
) {}

/**
 * The numeric components of a release version
 *
 * @category models
 */
export type { Version }

/**
 * Constructs a computed version without applying the release tag's six-digit wire limit.
 *
 * @category constructors
 */
export const computedVersion = (input: { readonly major: number; readonly minor: number; readonly patch: number }) =>
  Version.make(input)

/**
 * A version as it is written, without the `v`.
 *
 * @category formatting
 */
export const written = (version: Pick<Version, "major" | "minor" | "patch">) =>
  `${version.major}.${version.minor}.${version.patch}`

const releaseNumber = "(0|[1-9]\\d{0,5})"
const releaseTagPattern = new RegExp(`^v?${releaseNumber}\\.${releaseNumber}\\.${releaseNumber}$`)
const releaseBranchPattern = new RegExp(`^release/${releaseNumber}\\.${releaseNumber}$`)

const ReleaseTag = S.Trim.pipe(
  S.check(S.isPattern(releaseTagPattern)),
  S.decodeTo(
    Version,
    SchemaTransformation.transform({
      decode: (tag) => {
        const [major, minor, patch] = Str.split(".")(Str.replace(/^v/, "")(tag))
        return { major: Number(major), minor: Number(minor), patch: Number(patch) }
      },
      encode: written
    })
  ),
  $I.annotate("ReleaseTag", { description: "The version written in a release tag" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * A version from its text, with or without the tag's `v`.
 *
 * **Example** (A version from its text, with or without the tag's v)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { versionOf } from "./ReleaseVersion.rules.ts"
 *
 * versionOf("v0.7.1") // => O.some({ major: 0, minor: 7, patch: 1 })
 * versionOf("0.7") // => O.none()
 * ```
 *
 * @category converting
 */
export const versionOf = (text: string): O.Option<Version> => ReleaseTag.decodeOption(text)

/** A release tag: its `v`, then the version. */
const TagVersion = S.String.check(S.isPattern(/^v/, { expected: "a tag that starts with v" })).pipe(
  S.decodeTo(ReleaseTag),
  $I.annotate("TagVersion", { description: "The version a release tag names, its v required" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * The version a release tag names: the tag starts with its `v`.
 *
 * **Example** (The version a release tag names: the tag starts with its v)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { tagVersionOf } from "./ReleaseVersion.rules.ts"
 *
 * tagVersionOf("v0.7.1") // => O.some({ major: 0, minor: 7, patch: 1 })
 * tagVersionOf("0.7.1") // => O.none()
 * ```
 *
 * @category getters
 */
export const tagVersionOf = (tag: string): O.Option<Version> => TagVersion.decodeOption(tag)

class ReleaseLine extends S.Opaque<ReleaseLine, { readonly brand: unique symbol }>()(
  S.Struct({
    major: Version.fields.major,
    minor: Version.fields.minor
  }).pipe($I.annotate("ReleaseLine", { description: "The numeric components shared by a release line" }))
) {}

/**
 * The branch a version is released from.
 *
 * @category formatting
 */
export const branchOf = (version: Pick<Version, "major" | "minor">) => `release/${version.major}.${version.minor}`

const ReleaseBranch = S.String.pipe(
  S.check(S.isPattern(releaseBranchPattern)),
  S.decodeTo(
    ReleaseLine,
    SchemaTransformation.transform({
      decode: (branch) => {
        const [major, minor] = Str.split(".")(Str.slice("release/".length)(branch))
        return { major: Number(major), minor: Number(minor) }
      },
      encode: branchOf
    })
  ),
  $I.annotate("ReleaseBranch", { description: "The Git branch name for a release line" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * The major and minor a release branch is for, when the branch is one.
 *
 * **Example** (The major and minor a release branch is for, when the branch is one)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { releaseLineOf } from "./ReleaseVersion.rules.ts"
 *
 * releaseLineOf("release/0.7") // => O.some({ major: 0, minor: 7 })
 * releaseLineOf("main") // => O.none()
 * ```
 *
 * @category getters
 */
export const releaseLineOf = (branch: string): O.Option<ReleaseLine> => ReleaseBranch.decodeOption(branch)

/**
 * The heading over the commits a patch carries that differ from main's (Benjamin's decision of 2026-11-22, "Accept,
 * and name it"): in the notes, the tag's message and what the command and the deploy guard print.
 *
 * @category constants
 */
export const pickedTitle = "Picked with changes"

/** The commit kinds the notes name, in the order they are listed. */
// literal-case: the Conventional Commits types, as commit subjects write them
const CommitType = LiteralKit(["feat", "fix", "perf", "refactor", "docs", "test", "chore"]).pipe(
  $I.annotate("CommitType", { description: "A conventional commit kind the release notes name" }),
  withStatics((schema) => ({
    /** The heading each commit kind is listed under. */
    sectionTitle: schema.match({
      feat: () => "Added",
      fix: () => "Fixed",
      perf: () => "Faster",
      refactor: () => "Changed underneath",
      docs: () => "Documents",
      test: () => "Tests",
      chore: () => "Upkeep"
    })
  }))
)
type CommitType = typeof CommitType.Type

/** A commit's subject as the notes read it: of a kind they name, or anything else, listed under "Other". */
type Subject = Data.TaggedEnum<{
  readonly Typed: { readonly type: CommitType; readonly text: string }
  readonly Other: { readonly text: string }
}>
const Subject = Data.taggedEnum<Subject>()

/** A subject read once: its conventional kind and text, when the kind is one the notes name. */
const subjectOf = (subject: string): Subject =>
  O.match(Str.match(/^([a-z]+)(?:\([^)]*\))?!?: (.+)$/)(subject), {
    onNone: () => Subject.Other({ text: subject }),
    onSome: (found) => {
      const text = `${found[2]}`
      const type = `${found[1]}`
      return CommitType.is(type) ? Subject.Typed({ type, text }) : Subject.Other({ text })
    }
  })

class NotesRequest extends S.Opaque<NotesRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    tag: S.String.pipe(S.annotateKey({ description: "The release tag" })),
    date: CivilDay.pipe(S.annotateKey({ description: "The date printed beside the release tag" })),
    subjects: S.Array(S.String).pipe(S.annotateKey({ description: "Commit subjects included in the release" })),
    changed: S.Array(S.String).pipe(
      S.annotateKey({ description: "Commits picked from main with changes" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultKey(Effect.succeed([]))
    )
  }).pipe($I.annotate("NotesRequest", { description: "The commits and heading for release notes" }))
) {}

/**
 * The release notes from the subjects of the commits since the last release, grouped by their conventional type. A
 * subject that has none is listed under "Other"; a merge's subject is left out (its commits are listed).
 *
 * **Example** (Grouping features and fixes under their release date)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import { notesOf } from "./ReleaseVersion.rules.ts"
 *
 * const notes = notesOf({
 *   tag: "v0.7.0", date: DateTime.makeUnsafe("2026-11-22"),
 *   subjects: ["feat: a staging stage", "fix(ui): the key"]
 * })
 * notes // => "## v0.7.0 — 2026-11-22\n\nAdded\n\n- a staging stage\n\nFixed\n\n- the key\n"
 * ```
 *
 * @category formatting
 */
export const notesOf = (request: (typeof NotesRequest)["~type.make.in"]): string => {
  const input = NotesRequest.make(request)
  const kept = A.filter(input.subjects, (subject) => !Str.startsWith("Merge ")(subject))
  const typed = A.map(kept, subjectOf)
  const groups = A.append(
    A.map(
      CommitType.literals,
      (type) =>
        [
          CommitType.sectionTitle(type),
          A.filter(typed, (one) => Subject.$is("Typed")(one) && one.type === type)
        ] as const
    ),
    ["Other", A.filter(typed, Subject.$is("Other"))] as const
  )
  const listed = A.filter(groups, ([, commits]) => A.isReadonlyArrayNonEmpty(commits))
  const body = A.isReadonlyArrayNonEmpty(listed)
    ? A.join(
        A.map(
          listed,
          ([title, commits]) =>
            `${title}\n\n${A.join(
              A.map(commits, (one) => `- ${one.text}`),
              "\n"
            )}\n`
        ),
        "\n"
      )
    : "Nothing but the version.\n"
  const changed = input.changed
  const picked = A.isReadonlyArrayNonEmpty(changed)
    ? `\n${pickedTitle}\n\n${A.join(
        A.map(changed, (one) => `- ${one}`),
        "\n"
      )}\n`
    : ""
  return `## ${input.tag} — ${DateTime.formatIsoDateUtc(input.date)}\n\n${body}${picked}`
}

/**
 * The lines of git's answer, none for an empty one.
 *
 * @category getters
 */
export const linesOf = (text: string) => A.filter(Str.split("\n")(text), Str.isNonEmpty)

/**
 * The app's version file with another version, every other byte as it was.
 *
 * @category combinators
 */
export const withVersion: {
  /**
   * Data-last. Preserving spacing in a formatted manifest.
   *
   * **Example** (Preserving spacing in a formatted manifest)
   *
   * ```ts
   * import { withVersion } from "./ReleaseVersion.rules.ts"
   * import { computedVersion } from "./ReleaseVersion.rules.ts"
   *
   * const version = computedVersion({ major: 2, minor: 1, patch: 3 })
   *
   * withVersion(version)('  "version": "0.1.0"') // => '  "version": "2.1.3"'
   * ```
   */
  (version: Version): (text: string) => string
  /**
   * Data-first. Updating the manifest version.
   *
   * **Example** (Updating the manifest version)
   *
   * ```ts
   * import { withVersion } from "./ReleaseVersion.rules.ts"
   * import { computedVersion } from "./ReleaseVersion.rules.ts"
   *
   * const version = computedVersion({ major: 2, minor: 1, patch: 3 })
   *
   * withVersion('{"version":"1.0.0"}', version) // => '{"version":"2.1.3"}'
   * ```
   */
  (text: string, version: Version): string
} = dual(2, (text: string, version: Version) =>
  Str.replace(/("version"\s*:\s*")[^"]*(")/, `$1${written(version)}$2`)(text)
)

/**
 * The version the app's file says, if it says one.
 *
 * @category getters
 */
export const versionInFile = (text: string): O.Option<Version> =>
  O.flatMap(Str.match(/"version"\s*:\s*"([^"]*)"/)(text), (found) => versionOf(`${found[1]}`))

/**
 * The lockfile with the app's version moved, every other byte as it was.
 *
 * @category combinators
 */
export const lockWithVersion: {
  /**
   * Data-last. Leaving another workspace version intact.
   *
   * **Example** (Leaving another workspace version intact)
   *
   * ```ts
   * import { lockWithVersion } from "./ReleaseVersion.rules.ts"
   * import { computedVersion } from "./ReleaseVersion.rules.ts"
   *
   * const version = computedVersion({ major: 2, minor: 1, patch: 3 })
   *
   * lockWithVersion(version)('"apps/model": {"version": "1.0.0"}') // => '"apps/model": {"version": "1.0.0"}'
   * ```
   */
  (version: Version): (text: string) => string
  /**
   * Data-first. Updating the inventory workspace in the lockfile.
   *
   * **Example** (Updating the inventory workspace in the lockfile)
   *
   * ```ts
   * import { lockWithVersion } from "./ReleaseVersion.rules.ts"
   * import { computedVersion } from "./ReleaseVersion.rules.ts"
   *
   * const version = computedVersion({ major: 2, minor: 1, patch: 3 })
   *
   * lockWithVersion('"apps/inventory": {"version": "1.0.0"}', version) // => '"apps/inventory": {"version": "2.1.3"}'
   * ```
   */
  (text: string, version: Version): string
} = dual(2, (text: string, version: Version) =>
  Str.replace(/("apps\/inventory":\s*\{[^{}]*?"version":\s*")[^"]*(")/, `$1${written(version)}$2`)(text)
)

/** One commit as `git cherry` lists it: its hash, and whether the upstream holds a commit with the same change. */
class Compared extends S.Opaque<Compared, { readonly brand: unique symbol }>()(
  S.Struct({
    sha: S.String.pipe(S.annotateKey({ description: "The full commit hash as git wrote it" })),
    held: S.Boolean.pipe(S.annotateKey({ description: "Whether the same change is upstream" }))
  }).pipe($I.annotate("Compared", { description: "A commit in git cherry's output" }))
) {}

/**
 * A commit in git cherry's output
 *
 * @category models
 */
export type { Compared }

const CherryLine = S.String.pipe(
  S.check(S.isPattern(/^[+-] [0-9a-f]{40,64}$/)),
  S.decodeTo(
    Compared,
    SchemaTransformation.transform({
      decode: (line) => ({ sha: Str.slice(2)(line), held: Str.startsWith("-")(line) }),
      encode: ({ sha, held }) => `${held ? "-" : "+"} ${sha}`
    })
  ),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)

/**
 * `git cherry`'s answer, read whole, or the first line that names no commit. Without `-v` a line is a sign and a full
 * hash and nothing a commit's author wrote, so no message (an empty one least of all) can change how a line reads.
 * A line that is anything else is never skipped: a commit dropped here would be a commit nobody compared with main.
 *
 * **Example** (Distinguishing new commits from changes already held)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Result from "effect/Result"
 * import { comparedOf } from "./ReleaseVersion.rules.ts"
 *
 * const sha = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
 * const commits = Result.getOrThrow(comparedOf(`+ ${sha}\n- ${sha}`))
 * A.map(commits, (commit) => [commit.sha, commit.held]) // => [[sha, false], [sha, true]]
 * ```
 *
 * **Example** (Reporting the malformed cherry line)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { comparedOf } from "./ReleaseVersion.rules.ts"
 *
 * const line = "+ 4b825dc fix: a subject"
 * comparedOf(line) // => Result.fail(line)
 * ```
 *
 * @category converting
 */
export const comparedOf = (cherry: string): Result.Result<ReadonlyArray<Compared>, string> =>
  Result.all(A.map(linesOf(cherry), (one) => CherryLine.decodeResult(one).pipe(Result.mapError(() => one))))

/**
 * A commit's hash as it is printed: its first seven characters.
 *
 * @category formatting
 */
export const short = (sha: string) => Str.slice(0, 7)(sha)
