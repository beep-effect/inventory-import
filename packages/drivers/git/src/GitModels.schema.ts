/**
 * What the `Git` service reads out of a repository: tree, index, status, log, ref, stash, note, config and worktree
 * entries, the answer of a merge preview, and the limits a service instance runs git under. No process runs here.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/** The kind of object a tree entry points at, as `git ls-tree` prints it. */
// literal-case: git's object type names, as `git ls-tree` prints them
const TreeObjectType = LiteralKit(["blob", "tree", "commit"]).pipe(
  $I.annotate("TreeObjectType", { description: "The kind of object a tree entry points at." })
)

/**
 * One entry of a `git ls-tree` listing.
 *
 * **Example** (Read a tracked blob's path)
 *
 * ```ts
 * import { LsTreeEntry } from "@beep/git/GitModels"
 *
 * LsTreeEntry.make({ mode: "100644", type: "blob", oid: "abc", path: "src/index.ts" }).path
 * // => "src/index.ts"
 * ```
 *
 * @see {@link LsTreeEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class LsTreeEntry extends S.Opaque<LsTreeEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    mode: S.String.pipe(S.annotateKey({ description: "The entry's file mode, e.g. `100644`." })),
    type: TreeObjectType.pipe(S.annotateKey({ description: "The kind of object the entry points at." })),
    oid: S.String.pipe(S.annotateKey({ description: "The object id the entry points at." })),
    path: S.String.pipe(
      S.annotateKey({ description: "The entry's path, relative to the tree root. May contain spaces or newlines." })
    )
  }).pipe($I.annotate("LsTreeEntry", { description: "One entry of a `git ls-tree` listing." }))
) {}

export declare namespace LsTreeEntry {
  /**
   * {@link LsTreeEntry} as it is encoded.
   *
   * @see {@link LsTreeEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly mode: string
    readonly type: "blob" | "tree" | "commit"
    readonly oid: string
    readonly path: string
  }
}

/**
 * The change kinds a name-status listing decodes to, one for each of git's status letters.
 *
 * **Details**
 *
 * The spelling is this package's own: `T` decodes to `TypeChanged` and `B` to `Broken`, never porcelain's
 * `typechange`.
 *
 * **Example** (Tell a rename)
 *
 * ```ts
 * import { NameStatusCode } from "@beep/git/GitModels"
 *
 * NameStatusCode.is.Renamed("Renamed")
 * // => true
 * ```
 *
 * @see {@link NameStatusCode.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const NameStatusCode = LiteralKit([
  "Added",
  "Modified",
  "Deleted",
  "Renamed",
  "Copied",
  "TypeChanged",
  "Unmerged",
  "Unknown",
  "Broken"
]).pipe(
  $I.annotate("NameStatusCode", {
    description: "The change kinds a name-status listing decodes to, one for each of git's status letters."
  })
)

export type NameStatusCode = typeof NameStatusCode.Type

export declare namespace NameStatusCode {
  /**
   * {@link NameStatusCode} as it is encoded.
   *
   * @see {@link NameStatusCode} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "Added"
    | "Modified"
    | "Deleted"
    | "Renamed"
    | "Copied"
    | "TypeChanged"
    | "Unmerged"
    | "Unknown"
    | "Broken"
}

/**
 * One entry of a `git diff --name-status` listing.
 *
 * **Details**
 *
 * A rename or copy code carries a similarity score (`R100`, `C075`): the digits decode to `score` (100, 75), present
 * only on renamed and copied entries. `Git.nameStatus`'s `findRenames` option sets the threshold git detects at;
 * `score` is what git measured for each pair.
 *
 * **Example** (Read a renamed path)
 *
 * ```ts
 * import { NameStatusEntry } from "@beep/git/GitModels"
 *
 * const entry = NameStatusEntry.make({ status: "Renamed", oldPath: "old.ts", path: "new.ts", score: 100 })
 * entry.oldPath
 * // => "old.ts"
 * ```
 *
 * @see {@link NameStatusEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class NameStatusEntry extends S.Opaque<NameStatusEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    status: NameStatusCode.pipe(
      S.annotateKey({ description: "The change kind, decoded from git's one-letter status code." })
    ),
    path: S.String.pipe(S.annotateKey({ description: "The entry's path: for a rename or copy, the new path." })),
    oldPath: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The path before the rename or copy; present only for renamed and copied entries." })
    ),
    score: S.optionalKey(S.Natural).pipe(
      S.annotateKey({
        description:
          "git's similarity percent for the pair (`R100` is 100); present only for renamed and copied entries."
      })
    )
  }).pipe($I.annotate("NameStatusEntry", { description: "One entry of a `git diff --name-status` listing." }))
) {}

export declare namespace NameStatusEntry {
  /**
   * {@link NameStatusEntry} as it is encoded.
   *
   * @see {@link NameStatusEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly status: NameStatusCode.Encoded
    readonly path: string
    readonly oldPath?: string
    readonly score?: number
  }
}

/**
 * The metadata of a single commit, read via `git log -1` with NUL-separated `%H` / `%G?` / `%B` placeholders.
 *
 * **Details**
 *
 * `signatureStatus` is git's `%G?` verdict: Good, Bad, Unknown validity, eXpired, expired key (`Y`), Revoked,
 * cannot check (`E`), None.
 *
 * **Example** (Keep a raw commit message)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { CommitInfo } from "@beep/git/GitModels"
 *
 * const entry = CommitInfo.make({ sha: "abc", signatureStatus: "N", message: "Initial commit\n" })
 * Str.endsWith("\n")(entry.message)
 * // => true
 * ```
 *
 * @see {@link CommitInfo.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CommitInfo extends S.Opaque<CommitInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    sha: S.String.pipe(S.annotateKey({ description: "The commit's full object id (`%H`)." })),
    signatureStatus: S.Literals(["G", "B", "U", "X", "Y", "R", "E", "N"]).pipe(
      S.annotateKey({ description: "git's `%G?` signature verdict, one letter." })
    ),
    message: S.String.pipe(
      S.annotateKey({
        description: "The raw commit message (`%B`), untrimmed: git's trailing format newline included."
      })
    )
  }).pipe(
    $I.annotate("CommitInfo", {
      description:
        "The metadata of a single commit, read via `git log -1` with NUL-separated `%H` / `%G?` / `%B` placeholders."
    })
  )
) {}

export declare namespace CommitInfo {
  /**
   * {@link CommitInfo} as it is encoded.
   *
   * @see {@link CommitInfo} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly sha: string
    readonly signatureStatus: "G" | "B" | "U" | "X" | "Y" | "R" | "E" | "N"
    readonly message: string
  }
}

/**
 * One commit of a `git log` listing, with the paths that commit touched.
 *
 * **Details**
 *
 * `paths` is the commit's `--name-only` listing, relative to the repository root whatever `cwd` the log ran in, and
 * raw: `-z` turns off git's C-style quoting, so a path holding a space, a quote or a newline arrives as it is. It is
 * empty for a commit that touched nothing under the requested pathspec, most often a merge commit, whose diff git
 * leaves out by default (see `Git.log`'s `firstParentDiffMerges`).
 *
 * `changes` is present only when the listing was read with `nameStatus: true`: each path's `--name-status` record,
 * with the rename pair and score a `--name-only` listing cannot carry. In that mode `paths` is derived from `changes`,
 * the new path of every entry. `body` is present only when the listing was read with `includeBody: true`: git's raw
 * `%b`, the message after its subject paragraph, `""` for a subject-only commit.
 *
 * **Gotchas**
 *
 * Both dates are decoded from git's strict ISO `%aI` and `%cI` into `DateTime.Utc`: comparable across commits made
 * in different timezones, but the committer's own offset is not kept, so encoding an entry writes both dates in UTC.
 *
 * **Example** (Decode a commit's instant)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as Effect from "effect/Effect"
 *
 * import { CommitLogEntry } from "@beep/git/GitModels"
 *
 * const decoded = CommitLogEntry.decodeEffect({
 *   sha: "abc",
 *   authoredAt: "2026-01-01T01:00:00+01:00",
 *   committedAt: "2026-01-01T00:00:00Z",
 *   authorName: "Ada",
 *   authorEmail: "ada@example.com",
 *   subject: "feat: index",
 *   paths: ["src/index.ts"]
 * })
 * const entry = Effect.runSync(decoded)
 * DateTime.formatIso(entry.authoredAt)
 * // => "2026-01-01T00:00:00.000Z"
 * ```
 *
 * @see {@link CommitLogEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CommitLogEntry extends S.Opaque<CommitLogEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    sha: S.String.pipe(S.annotateKey({ description: "The commit's full object id (`%H`)." })),
    authoredAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When the change was authored (`%aI`), as a UTC instant." })
    ),
    committedAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When the commit object was written (`%cI`), as a UTC instant." })
    ),
    authorName: S.String.pipe(S.annotateKey({ description: "The author's name (`%an`)." })),
    authorEmail: S.String.pipe(S.annotateKey({ description: "The author's email address (`%ae`)." })),
    subject: S.String.pipe(
      S.annotateKey({ description: "The commit subject (`%s`): the message's first paragraph folded onto one line." })
    ),
    paths: S.Array(S.String).pipe(
      S.annotateKey({
        description: "The paths this commit touched, root-relative and raw; empty when it touched none."
      })
    ),
    changes: NameStatusEntry.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description: "The `--name-status` record of every touched path; present only when the listing asked for it."
      })
    ),
    body: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The raw message body (`%b`), untrimmed; present only when the listing asked for it."
      })
    )
  }).pipe(
    $I.annotate("CommitLogEntry", {
      description: "One commit of a `git log` listing, with the paths that commit touched."
    })
  )
) {
  /**
   * Decodes a log entry from its encoded fields, failing with the schema's error when one is wrong.
   *
   * **Example** (Refuse an entry whose date is not a date)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { CommitLogEntry } from "@beep/git/GitModels"
   *
   * const decoded = CommitLogEntry.decodeEffect({
   *   sha: "abc",
   *   authoredAt: "yesterday",
   *   committedAt: "2026-01-01T00:00:00Z",
   *   authorName: "Ada",
   *   authorEmail: "ada@example.com",
   *   subject: "feat: index",
   *   paths: []
   * })
   * decoded.pipe(Effect.isFailure, Effect.runSync)
   * // => true
   * ```
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace CommitLogEntry {
  /**
   * {@link CommitLogEntry} as it is encoded.
   *
   * @see {@link CommitLogEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly sha: string
    readonly authoredAt: string
    readonly committedAt: string
    readonly authorName: string
    readonly authorEmail: string
    readonly subject: string
    readonly paths: ReadonlyArray<string>
    readonly changes?: ReadonlyArray<NameStatusEntry.Encoded>
    readonly body?: string
  }
}

/** One porcelain v1 status column code, as git prints it. */
// literal-case: git's porcelain v1 status letters and marks, as `git status --porcelain` prints them
const PorcelainCode = LiteralKit([" ", "M", "T", "A", "D", "R", "C", "U", "?", "!"]).pipe(
  $I.annotate("PorcelainCode", { description: "One porcelain v1 status axis code." })
)

type PorcelainCode = typeof PorcelainCode.Type

/**
 * How a rename or copy status entry's path renders: its new path alone, or git's own `<origPath> -> <path>`.
 *
 * **Example** (Tell the arrow form)
 *
 * ```ts
 * import { RenameRendering } from "@beep/git/GitModels"
 *
 * RenameRendering.is.Arrow("Arrow")
 * // => true
 * ```
 *
 * @see {@link RenameRendering.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const RenameRendering = LiteralKit(["New", "Arrow"]).pipe(
  $I.annotate("RenameRendering", {
    description:
      "How a rename or copy status entry's path renders: its new path alone, or git's own `<origPath> -> <path>`."
  })
)

export type RenameRendering = typeof RenameRendering.Type

export declare namespace RenameRendering {
  /**
   * {@link RenameRendering} as it is encoded.
   *
   * @see {@link RenameRendering} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "New" | "Arrow"
}

/**
 * How a rename/copy status entry's path field renders.
 *
 * **Details**
 *
 * `New`, the default, renders only the new path: the entry's current path, the one that exists on disk. `Arrow`
 * renders git's own non-`-z` porcelain form, `<origPath> -> <path>`. An entry that is not a rename renders the same
 * either way. The renderers take the plain encoded shape, so a caller passes `{ renames: "Arrow" }`.
 *
 * **Example** (Decode render options)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { StatusRenderOptions } from "@beep/git/GitModels"
 *
 * Effect.runSync(StatusRenderOptions.decodeUnknownEffect({ renames: "Arrow" })).renames
 * // => "Arrow"
 * ```
 *
 * @see {@link StatusRenderOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class StatusRenderOptions extends S.Opaque<StatusRenderOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    renames: S.optionalKey(RenameRendering).pipe(
      S.annotateKey({ description: "How a renamed or copied entry's path renders; `New` when it is left out." })
    )
  }).pipe($I.annotate("StatusRenderOptions", { description: "How a rename/copy status entry's path field renders." }))
) {
  /**
   * Decodes render options from their plain shape, failing with the schema's error on an unknown rendering.
   *
   * **Example** (Refuse an unknown rendering)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { StatusRenderOptions } from "@beep/git/GitModels"
   *
   * StatusRenderOptions.decodeUnknownEffect({ renames: "Sideways" }).pipe(Effect.isFailure, Effect.runSync)
   * // => true
   * ```
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace StatusRenderOptions {
  /**
   * {@link StatusRenderOptions} as it is encoded: the plain options object the status renderers accept.
   *
   * @see {@link StatusRenderOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly renames?: RenameRendering.Encoded
  }
}

/** Whether render options ask for git's arrow form of a rename. */
const wantsArrow = (options: StatusRenderOptions.Encoded): boolean =>
  O.fromUndefinedOr(options.renames).pipe(O.exists(RenameRendering.is.Arrow))

/**
 * One entry of a `git status --porcelain -z` listing.
 *
 * **Example** (Render a renamed entry)
 *
 * ```ts
 * import { StatusEntry } from "@beep/git/GitModels"
 *
 * StatusEntry.make({ x: "R", y: " ", origPath: "old.ts", path: "new.ts" }).toLine({})
 * // => "R  new.ts"
 * ```
 *
 * @see {@link StatusEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class StatusEntry extends S.Class<StatusEntry, { readonly brand: unique symbol }>($I.id("StatusEntry"))(
  {
    x: PorcelainCode.pipe(S.annotateKey({ description: "The index-side status code (first porcelain column)." })),
    y: PorcelainCode.pipe(
      S.annotateKey({ description: "The working-tree-side status code (second porcelain column)." })
    ),
    path: S.String.pipe(S.annotateKey({ description: "The entry's path: for a rename or copy, the new path." })),
    origPath: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The original path; present only on rename and copy entries." })
    )
  },
  { description: "One entry of a `git status --porcelain -z` listing." }
) {
  /**
   * Renders this entry back to one porcelain-shaped line: `XY <path>`.
   *
   * **Details**
   *
   * The rename convention is decided here, once, for every consumer. By default a rename or copy renders its new path
   * only, the one a line-oriented reader can open, which differs on purpose from git's own non-`-z` rendering
   * (`orig -> new`): the arrow is ambiguous to a splitter on whitespace, since paths may hold spaces or a literal
   * `" -> "`. `{ renames: "Arrow" }` asks for git's form.
   *
   * **Gotchas**
   *
   * git's non-`-z` porcelain C-quotes paths holding special characters; this renderer writes them raw. It is for
   * readers of text that do not care about whitespace: a machine parser reads the decoded entries, never this line.
   *
   * **Example** (Choose the arrow rendering of a rename)
   *
   * ```ts
   * import { StatusEntry } from "@beep/git/GitModels"
   *
   * const entry = StatusEntry.make({ x: "R", y: " ", origPath: "old.ts", path: "new.ts" })
   * entry.toLine({ renames: "Arrow" })
   * // => "R  old.ts -> new.ts"
   * ```
   *
   * @category formatting
   */
  toLine(options: StatusRenderOptions.Encoded): string {
    const arrowed = O.fromUndefinedOr(this.origPath).pipe(
      O.filter(() => wantsArrow(options)),
      O.map((origPath) => `${origPath} -> ${this.path}`)
    )
    const rendered = O.match(arrowed, { onNone: () => this.path, onSome: String })
    return `${this.x}${this.y} ${rendered}`
  }

  /**
   * Renders entries back to porcelain-shaped text: one {@link StatusEntry.toLine} line per entry, joined by newlines,
   * with no trailing newline.
   *
   * **Details**
   *
   * The way back from `Git.status`'s parsed entries to line-oriented text, so a consumer whose downstream reads
   * porcelain text does not write its own renderer and decide the rename convention again. No entries render as the
   * empty string.
   *
   * @category formatting
   */
  static readonly format: {
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Format entries in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { StatusEntry } from "@beep/git/GitModels"
     *
     * pipe([StatusEntry.make({ x: "M", y: " ", path: "file.ts" })], StatusEntry.format({}))
     * // => "M  file.ts"
     * ```
     */
    (options: StatusRenderOptions.Encoded): (entries: ReadonlyArray<StatusEntry>) => string
    /**
     * Data-first: the entries, then the options.
     *
     * **Example** (Join entries without a trailing newline)
     *
     * ```ts
     * import { StatusEntry } from "@beep/git/GitModels"
     *
     * const entries = [StatusEntry.make({ x: "M", y: " ", path: "a.ts" }), StatusEntry.make({ x: "?", y: "?", path: "b.ts" })]
     * StatusEntry.format(entries, {})
     * // => "M  a.ts\n?? b.ts"
     * ```
     */
    (entries: ReadonlyArray<StatusEntry>, options: StatusRenderOptions.Encoded): string
  } = dual(2, (entries: ReadonlyArray<StatusEntry>, options: StatusRenderOptions.Encoded): string => {
    const lines = A.map(entries, (entry) => entry.toLine(options))
    return A.join(lines, "\n")
  })

  /**
   * A listing of status entries, as `Git.status` returns it, with the equivalence two listings compare by.
   *
   * **Example** (Compare two listings)
   *
   * ```ts
   * import { StatusEntry } from "@beep/git/GitModels"
   *
   * const listing = [StatusEntry.make({ x: "M", y: " ", path: "a.ts" })]
   * StatusEntry.Collection.equivalence(listing, [StatusEntry.make({ x: "M", y: " ", path: "a.ts" })])
   * // => true
   * ```
   *
   * @category models
   */
  static readonly Collection = this.pipe(
    S.Array,
    withStatics((schema) => ({ equivalence: S.toEquivalence(schema) }))
  )
}

export declare namespace StatusEntry {
  /**
   * {@link StatusEntry} as it is encoded.
   *
   * @see {@link StatusEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly x: PorcelainCode
    readonly y: PorcelainCode
    readonly path: string
    readonly origPath?: string
  }
}

/**
 * The state of a submodule, decoded from the one-character prefix of its `git submodule status` line.
 *
 * **Details**
 *
 * `" "` is `Current` (the checked-out commit matches the index gitlink), `"-"` is `Uninitialized`, `"+"` is
 * `OutOfSync` (the checked-out commit differs from the gitlink) and `"U"` is `Conflict` (merge conflicts).
 *
 * **Example** (Tell an uninitialized submodule)
 *
 * ```ts
 * import { SubmoduleState } from "@beep/git/GitModels"
 *
 * SubmoduleState.is.Uninitialized("Uninitialized")
 * // => true
 * ```
 *
 * @see {@link SubmoduleState.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const SubmoduleState = LiteralKit(["Current", "Uninitialized", "OutOfSync", "Conflict"]).pipe(
  $I.annotate("SubmoduleState", {
    description: "The state of a submodule, decoded from the one-character prefix of its `git submodule status` line."
  })
)

export type SubmoduleState = typeof SubmoduleState.Type

export declare namespace SubmoduleState {
  /**
   * {@link SubmoduleState} as it is encoded.
   *
   * @see {@link SubmoduleState} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Current" | "Uninitialized" | "OutOfSync" | "Conflict"
}

/**
 * One line of a `git submodule status` listing.
 *
 * **Details**
 *
 * `describe` carries the parenthesized `git describe` suffix git appends for an initialized submodule.
 *
 * **Example** (Read an uninitialized submodule)
 *
 * ```ts
 * import { SubmoduleStatusEntry } from "@beep/git/GitModels"
 *
 * SubmoduleStatusEntry.make({ state: "Uninitialized", sha: "abc", path: "vendor/lib" }).state
 * // => "Uninitialized"
 * ```
 *
 * @see {@link SubmoduleStatusEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SubmoduleStatusEntry extends S.Opaque<SubmoduleStatusEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    state: SubmoduleState.pipe(S.annotateKey({ description: "The decoded state prefix." })),
    sha: S.String.pipe(
      S.annotateKey({ description: "The submodule's checked-out (or, uninitialized, gitlink) commit sha." })
    ),
    path: S.String.pipe(S.annotateKey({ description: "The submodule's path relative to the superproject root." })),
    describe: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The `git describe` suffix, present only for initialized submodules." })
    )
  }).pipe($I.annotate("SubmoduleStatusEntry", { description: "One line of a `git submodule status` listing." }))
) {}

export declare namespace SubmoduleStatusEntry {
  /**
   * {@link SubmoduleStatusEntry} as it is encoded.
   *
   * @see {@link SubmoduleStatusEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly state: SubmoduleState.Encoded
    readonly sha: string
    readonly path: string
    readonly describe?: string
  }
}

/** The prefixes a short ref name leaves out. */
const REF_PREFIXES: ReadonlyArray<string> = ["refs/heads/", "refs/tags/", "refs/remotes/"]

/** The characters a near-miss tag has right before the asked-for name. */
const NEAR_MATCH_SEPARATORS: ReadonlyArray<string> = ["@", "/", "-", "_"]

/** A refname without its `^{}` peel suffix. */
const unpeeled = (ref: string): string => (Str.endsWith("^{}")(ref) ? Str.slice(0, -3)(ref) : ref)

/** The human-facing short name of an advertised refname. */
const shortNameOf = (ref: string): string => {
  const base = unpeeled(ref)
  const prefix = A.findFirst(REF_PREFIXES, (candidate) => Str.startsWith(candidate)(base))
  return O.match(prefix, { onNone: () => base, onSome: (found) => Str.slice(found.length)(base) })
}

/** Whether a short name ends in the asked-for name right behind a separator, without being it. */
const isNearMiss: {
  (ref: string): (short: string) => boolean
  (short: string, ref: string): boolean
} = dual(2, (short: string, ref: string): boolean => {
  const behind = short.length - ref.length
  return (
    short !== ref && Str.endsWith(ref)(short) && A.contains(NEAR_MATCH_SEPARATORS, Str.slice(behind - 1, behind)(short))
  )
})

/**
 * One ref a remote advertises, from `git ls-remote`.
 *
 * **Details**
 *
 * `ref` is the full refname as advertised (`refs/heads/main`, `refs/tags/v1`), the `^{}` suffix of an annotated
 * tag's peeled entry included: an annotated tag appears twice, once as the tag object and once peeled to its commit.
 *
 * **Example** (Read an advertised tag's short name)
 *
 * ```ts
 * import { LsRemoteEntry } from "@beep/git/GitModels"
 *
 * const entry = LsRemoteEntry.make({ sha: "abc", ref: "refs/tags/v1^{}" })
 * LsRemoteEntry.shortName(entry.ref)
 * // => "v1"
 * ```
 *
 * @see {@link LsRemoteEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class LsRemoteEntry extends S.Opaque<LsRemoteEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    sha: S.String.pipe(S.annotateKey({ description: "The sha the advertised ref points at." })),
    ref: S.String.pipe(S.annotateKey({ description: "The full advertised refname, `^{}` peel suffix included." }))
  }).pipe($I.annotate("LsRemoteEntry", { description: "One ref a remote advertises, from `git ls-remote`." }))
) {
  /**
   * The human-facing short name of an advertised refname: the `refs/heads/`, `refs/tags/` or `refs/remotes/` prefix
   * and any `^{}` peel suffix taken off (`refs/tags/v1^{}` is `v1`).
   *
   * **Example** (Shorten a branch ref)
   *
   * ```ts
   * import { LsRemoteEntry } from "@beep/git/GitModels"
   *
   * LsRemoteEntry.shortName("refs/heads/main")
   * // => "main"
   * ```
   *
   * @category getters
   */
  static readonly shortName = shortNameOf

  /**
   * The entries whose short name is a near miss for `ref`: not the same name, but ending in `ref` right behind a
   * separator (`@`, `/`, `-`, `_`), as a remote advertises `effect@4.0.0` to a caller asking for `4.0.0`.
   *
   * **When to use**
   *
   * To suggest a tag when a validate-before-mutate flow does not find the one it was asked for: run `lsRemote`, look
   * for the ref, and when it is absent hand the listing here. The service returns the whole listing; the caller owns
   * the matching policy.
   *
   * **Gotchas**
   *
   * An annotated tag's peeled `^{}` entry shares its base short name, so a near miss on such a tag can bring back
   * both of its entries.
   *
   * @category filtering
   */
  static readonly nearMatches: {
    /**
     * Data-last: the asked-for name first, for a pipe.
     *
     * **Example** (Suggest a package-prefixed tag in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { LsRemoteEntry } from "@beep/git/GitModels"
     *
     * const entries = [LsRemoteEntry.make({ sha: "abc", ref: "refs/tags/effect@4.0.0" })]
     * pipe(entries, LsRemoteEntry.nearMatches("4.0.0")).length
     * // => 1
     * ```
     */
    (ref: string): (entries: ReadonlyArray<LsRemoteEntry>) => ReadonlyArray<LsRemoteEntry>
    /**
     * Data-first: the listing, then the asked-for name.
     *
     * **Example** (Suggest a package-prefixed tag)
     *
     * ```ts
     * import { LsRemoteEntry } from "@beep/git/GitModels"
     *
     * const entries = [LsRemoteEntry.make({ sha: "abc", ref: "refs/tags/effect@4.0.0" })]
     * LsRemoteEntry.nearMatches(entries, "4.0.0").length
     * // => 1
     * ```
     */
    (entries: ReadonlyArray<LsRemoteEntry>, ref: string): ReadonlyArray<LsRemoteEntry>
  } = dual(2, (entries: ReadonlyArray<LsRemoteEntry>, ref: string): ReadonlyArray<LsRemoteEntry> =>
    A.filter(entries, (entry) => isNearMiss(shortNameOf(entry.ref), ref))
  )
}

export declare namespace LsRemoteEntry {
  /**
   * {@link LsRemoteEntry} as it is encoded.
   *
   * @see {@link LsRemoteEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly sha: string
    readonly ref: string
  }
}

/**
 * One stash entry, from `git stash list`.
 *
 * **Example** (Read a stash selector)
 *
 * ```ts
 * import { StashEntry } from "@beep/git/GitModels"
 *
 * StashEntry.make({ ref: "stash@{0}", sha: "abc", message: "On main: save work" }).ref
 * // => "stash@{0}"
 * ```
 *
 * @see {@link StashEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class StashEntry extends S.Opaque<StashEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    ref: S.String.pipe(
      S.annotateKey({ description: "The reflog selector (`stash@{0}`): the index other stash members take." })
    ),
    sha: S.String.pipe(S.annotateKey({ description: "The stash commit's sha." })),
    message: S.String.pipe(
      S.annotateKey({ description: "The reflog subject: `WIP on <branch>: ...` or `On <branch>: <message>`." })
    )
  }).pipe($I.annotate("StashEntry", { description: "One stash entry, from `git stash list`." }))
) {}

export declare namespace StashEntry {
  /**
   * {@link StashEntry} as it is encoded.
   *
   * @see {@link StashEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly ref: string
    readonly sha: string
    readonly message: string
  }
}

/**
 * One local (or remote-tracking) branch, from `git branch --list`.
 *
 * **Example** (Read the current branch)
 *
 * ```ts
 * import { BranchEntry } from "@beep/git/GitModels"
 *
 * BranchEntry.make({ name: "main", sha: "abc", current: true }).current
 * // => true
 * ```
 *
 * @see {@link BranchEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BranchEntry extends S.Opaque<BranchEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(
      S.annotateKey({ description: "The short branch name (`main`, or `origin/main` for a remote branch)." })
    ),
    sha: S.String.pipe(S.annotateKey({ description: "The branch tip's sha." })),
    current: S.Boolean.pipe(
      S.annotateKey({ description: "Whether this branch is checked out in the current working tree." })
    )
  }).pipe(
    $I.annotate("BranchEntry", { description: "One local (or remote-tracking) branch, from `git branch --list`." })
  )
) {}

export declare namespace BranchEntry {
  /**
   * {@link BranchEntry} as it is encoded.
   *
   * @see {@link BranchEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly sha: string
    readonly current: boolean
  }
}

/** The type of the object a ref points at, as `git for-each-ref` prints it. */
// literal-case: git's object type names, as `git for-each-ref` prints them
const RefObjectType = LiteralKit(["commit", "tag", "tree", "blob"]).pipe(
  $I.annotate("RefObjectType", { description: "The type of the object a ref points at." })
)

/**
 * One ref, from `git for-each-ref`.
 *
 * **Details**
 *
 * `objectType` is the pointed-at object's type: an annotated tag is `tag`, the tag object itself, not its target
 * commit.
 *
 * **Example** (Read an annotated tag object)
 *
 * ```ts
 * import { RefEntry } from "@beep/git/GitModels"
 *
 * RefEntry.make({ ref: "refs/tags/v1", sha: "abc", objectType: "tag" }).objectType
 * // => "tag"
 * ```
 *
 * @see {@link RefEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RefEntry extends S.Opaque<RefEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    ref: S.String.pipe(S.annotateKey({ description: "The full refname (`refs/tags/v1`)." })),
    sha: S.String.pipe(S.annotateKey({ description: "The sha of the object the ref points at." })),
    objectType: RefObjectType.pipe(S.annotateKey({ description: "The pointed-at object's type." }))
  }).pipe($I.annotate("RefEntry", { description: "One ref, from `git for-each-ref`." }))
) {}

export declare namespace RefEntry {
  /**
   * {@link RefEntry} as it is encoded.
   *
   * @see {@link RefEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly ref: string
    readonly sha: string
    readonly objectType: "commit" | "tag" | "tree" | "blob"
  }
}

/**
 * One note on a notes ref, from `git notes list`.
 *
 * **Details**
 *
 * `note` is the id of the blob holding the note text and `object` the id of the object (usually a commit) the note
 * annotates. Comparing `note` with the blob id of an expected body tells whether a note drifted, without reading it.
 *
 * **Example** (Read the annotated object)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { NoteEntry } from "@beep/git/GitModels"
 *
 * NoteEntry.make({ note: Str.repeat("a", 40), object: Str.repeat("b", 40) }).object.length
 * // => 40
 * ```
 *
 * @see {@link NoteEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class NoteEntry extends S.Opaque<NoteEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    note: S.String.pipe(S.annotateKey({ description: "The id of the blob that holds the note text." })),
    object: S.String.pipe(S.annotateKey({ description: "The id of the object the note annotates." }))
  }).pipe($I.annotate("NoteEntry", { description: "One note on a notes ref, from `git notes list`." }))
) {}

export declare namespace NoteEntry {
  /**
   * {@link NoteEntry} as it is encoded.
   *
   * @see {@link NoteEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly note: string
    readonly object: string
  }
}

/**
 * One note to write onto a notes ref.
 *
 * **Details**
 *
 * `body` is stored byte for byte: nothing trims it or appends a newline, so a caller that wants `git notes add -m`'s
 * result ends it with one `\n`.
 *
 * **Example** (Describe a note to write)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { NoteWrite } from "@beep/git/GitModels"
 *
 * const note = NoteWrite.make({ object: Str.repeat("b", 40), body: "fix: subject\n" })
 * Str.endsWith("\n")(note.body)
 * // => true
 * ```
 *
 * @see {@link NoteWrite.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class NoteWrite extends S.Opaque<NoteWrite, { readonly brand: unique symbol }>()(
  S.Struct({
    object: S.String.pipe(S.annotateKey({ description: "The full id of the object the note annotates." })),
    body: S.String.pipe(S.annotateKey({ description: "The exact note text, stored byte for byte." }))
  }).pipe($I.annotate("NoteWrite", { description: "One note to write onto a notes ref." }))
) {}

export declare namespace NoteWrite {
  /**
   * {@link NoteWrite} as it is encoded.
   *
   * @see {@link NoteWrite} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly object: string
    readonly body: string
  }
}

/**
 * The email half of a git identity, as git's ident line accepts it.
 *
 * **Details**
 *
 * A protocol field, on purpose not `@beep/schema`'s `Email`: git stores whatever sits between `<` and `>` as it is,
 * so the only hard rules are that it is not empty and holds no `<`, `>` or line break. It stays text because the value
 * is written straight into a fast-import stream.
 *
 * **Example** (Refuse an angle bracket)
 *
 * ```ts
 * import { GitIdentEmail } from "@beep/git/GitModels"
 *
 * GitIdentEmail.is("a<b")
 * // => false
 * ```
 *
 * @see {@link GitIdentEmail.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const GitIdentEmail = S.String.check(
  S.isPattern(/^[^<>\r\n]+$/u, {
    title: "Git Ident Email Pattern",
    description: "A non-empty git ident email with no angle brackets or line breaks.",
    expected: "a non-empty git ident email without '<', '>' or line breaks"
  })
).pipe(
  $I.annotate("GitIdentEmail", { description: "The email half of a git identity, as git's ident line accepts it." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type GitIdentEmail = typeof GitIdentEmail.Type

export declare namespace GitIdentEmail {
  /**
   * {@link GitIdentEmail} as it is encoded.
   *
   * @see {@link GitIdentEmail} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

/**
 * The fixed metadata of a reproducible notes commit.
 *
 * **Details**
 *
 * A message, one identity used as both author and committer, and a timestamp in whole seconds since the epoch (UTC).
 * Fixing all three makes the commit id a pure function of the notes, which lets a projection rewrite its ref
 * idempotently.
 *
 * **Example** (Describe a reproducible notes commit)
 *
 * ```ts
 * import { NotesCommit } from "@beep/git/GitModels"
 *
 * NotesCommit.make({ message: "notes", name: "bot", email: "bot@example.com", timestamp: 0 }).timestamp
 * // => 0
 * ```
 *
 * @see {@link NotesCommit.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class NotesCommit extends S.Opaque<NotesCommit, { readonly brand: unique symbol }>()(
  S.Struct({
    message: S.String.pipe(S.annotateKey({ description: "The commit message." })),
    name: S.String.pipe(S.annotateKey({ description: "The author and committer name." })),
    email: GitIdentEmail.pipe(S.annotateKey({ description: "The author and committer email." })),
    timestamp: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Author and committer time, in whole seconds since the epoch, UTC." })
    )
  }).pipe($I.annotate("NotesCommit", { description: "The fixed metadata of a reproducible notes commit." }))
) {}

export declare namespace NotesCommit {
  /**
   * {@link NotesCommit} as it is encoded.
   *
   * @see {@link NotesCommit} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly message: string
    readonly name: string
    readonly email: string
    readonly timestamp: number
  }
}

/**
 * One configuration entry, from `git config --list`.
 *
 * **Details**
 *
 * A valueless key (git's boolean-true shorthand, `[section]` and a bare `key`) has the empty string as its value: tell
 * it apart with `configGetAll` when the difference matters.
 *
 * **Example** (Read a valueless key)
 *
 * ```ts
 * import { ConfigListEntry } from "@beep/git/GitModels"
 *
 * ConfigListEntry.make({ key: "core.bare", value: "" }).value
 * // => ""
 * ```
 *
 * @see {@link ConfigListEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ConfigListEntry extends S.Opaque<ConfigListEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    key: S.String.pipe(S.annotateKey({ description: "The canonical dotted key (`section.subsection.key`)." })),
    value: S.String.pipe(S.annotateKey({ description: "The raw value; the empty string for a valueless key." }))
  }).pipe($I.annotate("ConfigListEntry", { description: "One configuration entry, from `git config --list`." }))
) {}

export declare namespace ConfigListEntry {
  /**
   * {@link ConfigListEntry} as it is encoded.
   *
   * @see {@link ConfigListEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly value: string
  }
}

/**
 * One working tree, from `git worktree list --porcelain`.
 *
 * **Details**
 *
 * `prunable` says whether `git worktree prune` would remove the entry (porcelain's `prunable [<reason>]` line). The
 * reason git gives is not kept: it is prose for people, and the fact is what a caller branches on.
 *
 * **Example** (Read a detached worktree)
 *
 * ```ts
 * import { WorktreeEntry } from "@beep/git/GitModels"
 *
 * WorktreeEntry.make({ path: "/repo", head: "abc", detached: true, bare: false, prunable: false }).detached
 * // => true
 * ```
 *
 * @see {@link WorktreeEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class WorktreeEntry extends S.Opaque<WorktreeEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The working tree's absolute path." })),
    head: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The checked-out commit sha; absent for a bare repository entry." })
    ),
    branch: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The checked-out branch's full refname; absent when detached or bare." })
    ),
    detached: S.Boolean.pipe(S.annotateKey({ description: "Whether the working tree is in detached-HEAD state." })),
    bare: S.Boolean.pipe(S.annotateKey({ description: "Whether the entry is the bare repository itself." })),
    locked: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Present when the worktree is locked; holds the lock reason (possibly empty)." })
    ),
    prunable: S.Boolean.pipe(
      S.annotateKey({ description: "Whether `git worktree prune` would remove this entry; git's reason is not kept." })
    )
  }).pipe($I.annotate("WorktreeEntry", { description: "One working tree, from `git worktree list --porcelain`." }))
) {}

export declare namespace WorktreeEntry {
  /**
   * {@link WorktreeEntry} as it is encoded.
   *
   * @see {@link WorktreeEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly head?: string
    readonly branch?: string
    readonly detached: boolean
    readonly bare: boolean
    readonly locked?: string
    readonly prunable: boolean
  }
}

/**
 * One index (staging area) entry, from `git ls-files --stage`.
 *
 * **Details**
 *
 * The index-side sibling of {@link LsTreeEntry}, and the only place a staged but uncommitted gitlink (mode `160000`)
 * is seen: `lsTree` reads the committed tree and misses that window.
 *
 * **Example** (Read an unresolved index stage)
 *
 * ```ts
 * import { LsFilesEntry } from "@beep/git/GitModels"
 *
 * LsFilesEntry.make({ mode: "100644", oid: "abc", stage: 2, path: "file.ts" }).stage
 * // => 2
 * ```
 *
 * @see {@link LsFilesEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class LsFilesEntry extends S.Opaque<LsFilesEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    mode: S.String.pipe(
      S.annotateKey({ description: "The entry's file mode, e.g. `100644`; `160000` for a gitlink." })
    ),
    oid: S.String.pipe(S.annotateKey({ description: "The staged object id." })),
    stage: S.Finite.pipe(
      S.annotateKey({ description: "The merge stage: `0` normally; `1`, `2` or `3` during an unresolved merge." })
    ),
    path: S.String.pipe(
      S.annotateKey({ description: "The entry's path, relative to `cwd`. May contain spaces or newlines." })
    )
  }).pipe($I.annotate("LsFilesEntry", { description: "One index (staging area) entry, from `git ls-files --stage`." }))
) {}

export declare namespace LsFilesEntry {
  /**
   * {@link LsFilesEntry} as it is encoded.
   *
   * @see {@link LsFilesEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly mode: string
    readonly oid: string
    readonly stage: number
    readonly path: string
  }
}

/**
 * The clean or conflicted answer of `git merge-tree --write-tree` for two commits.
 *
 * **Details**
 *
 * Both cases carry `tree`, the id of the merged top-level tree git wrote into the object store, without touching the
 * index, the working tree or any ref. `Clean` means the merge has no conflicts, so `tree` is the result.
 * `Conflicted` means the tree holds conflict markers: `paths` lists each conflicted path once, root-relative and raw,
 * and `messages` carries git's informational messages in order (`Auto-merging <path>`, `CONFLICT (content): Merge
 * conflict in <path>`), each without its trailing newline. A conflict is data, not a failure: the caller decides
 * whether a conflicted preview is a refusal.
 *
 * **Example** (Branch on a merge preview)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Str from "effect/String"
 *
 * import { MergeTreeResult } from "@beep/git/GitModels"
 *
 * const result = MergeTreeResult.cases.Conflicted.make({
 *   tree: Str.repeat("f", 40),
 *   paths: ["goals/INDEX.md"],
 *   messages: ["CONFLICT (content): Merge conflict in goals/INDEX.md"]
 * })
 * MergeTreeResult.match(result, { Clean: () => "merged", Conflicted: (conflicted) => A.join(conflicted.paths, ",") })
 * // => "goals/INDEX.md"
 * ```
 *
 * @see {@link MergeTreeResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const MergeTreeResult = S.TaggedUnion({
  Clean: {
    tree: S.String.pipe(S.annotateKey({ description: "The object id of the merged top-level tree." }))
  },
  Conflicted: {
    tree: S.String.pipe(
      S.annotateKey({ description: "The object id of the top-level tree git wrote, conflict markers included." })
    ),
    paths: S.Array(S.String).pipe(S.annotateKey({ description: "Each conflicted path once, root-relative and raw." })),
    messages: S.Array(S.String).pipe(
      S.annotateKey({ description: "git's informational messages in order, each without its trailing newline." })
    )
  }
}).pipe(
  $I.annotate("MergeTreeResult", {
    description: "The clean or conflicted answer of `git merge-tree --write-tree` for two commits."
  })
)

export type MergeTreeResult = typeof MergeTreeResult.Type

export declare namespace MergeTreeResult {
  /**
   * A merge-tree run with no conflict: the tree it wrote.
   *
   * @category models
   */
  export type Clean = Extract<MergeTreeResult, { readonly _tag: "Clean" }>
  /**
   * The wire form of the `Clean` case of `MergeTreeResult`, as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * {@link MergeTreeResult.Clean} as it is encoded.
     *
     * @see {@link MergeTreeResult} for the schema that decodes and checks this encoded input.
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
      readonly tree: string
    }
  }
  /**
   * A merge-tree run with conflicts: the tree it wrote, the conflicted paths and git's messages.
   *
   * @category models
   */
  export type Conflicted = Extract<MergeTreeResult, { readonly _tag: "Conflicted" }>
  /**
   * The wire form of the `Conflicted` case of `MergeTreeResult`, as `Encoded`.
   *
   * @category models
   */
  export namespace Conflicted {
    /**
     * {@link MergeTreeResult.Conflicted} as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Conflicted"
      readonly tree: string
      readonly paths: ReadonlyArray<string>
      readonly messages: ReadonlyArray<string>
    }
  }
  /**
   * {@link MergeTreeResult} as it is encoded.
   *
   * @category models
   */
  export type Encoded = Clean.Encoded | Conflicted.Encoded
}

/** The per-stream output ceiling a service instance starts with: 16 MiB, the figure `@beep/commands` uses. */
const DEFAULT_MAX_OUTPUT_BYTES = 16 * 1024 * 1024

/** The per-run timeout a service instance starts with. */
const DEFAULT_TIMEOUT = Duration.seconds(30)

/**
 * The per-run output ceiling and timeout a Git service instance applies to every spawn.
 *
 * **Details**
 *
 * Both fields start with a value, so `GitOptions.make({})` is what `Git.make` and `Git.layer` run with: 16 MiB per
 * stream and a 30 s timeout. A stream that outgrows `maxOutputBytes` kills the child and fails the member as a
 * `GitCommandError` of kind `Truncated`; a run that outlives `timeout` fails as kind `Failed` with a `timed out after
 * …` detail. The ceiling is a positive whole number of bytes, counted on raw bytes before decoding.
 *
 * **Gotchas**
 *
 * The timeout is per spawn, not per member call: a member that reaches a remote first probes up to two config keys,
 * each under its own ceiling, and `fetchAny` runs `fetch` twice.
 *
 * **Example** (Tighten the ceilings for a scanner)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 *
 * import { GitOptions } from "@beep/git/GitModels"
 *
 * const options = GitOptions.make({ maxOutputBytes: 64 * 1024, timeout: Duration.seconds(5) })
 * Duration.toSeconds(options.timeout)
 * // => 5
 * ```
 *
 * @see {@link GitOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GitOptions extends S.Opaque<GitOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    maxOutputBytes: S.Int.check(S.isGreaterThan(0)).pipe(
      S.annotateKey({ description: "Per-stream ceiling, in bytes, on collected stdout and stderr. Default 16 MiB." }),
      S.withConstructorDefault(Effect.succeed(DEFAULT_MAX_OUTPUT_BYTES))
    ),
    timeout: S.Duration.pipe(
      S.annotateKey({ description: "Wall-clock ceiling for one spawned run. Default 30 seconds." }),
      S.withConstructorDefault(Effect.succeed(DEFAULT_TIMEOUT))
    )
  }).pipe(
    $I.annotate("GitOptions", {
      description: "The per-run output ceiling and timeout a Git service instance applies to every spawn."
    })
  )
) {}

export declare namespace GitOptions {
  /**
   * {@link GitOptions} as it is encoded.
   *
   * @see {@link GitOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly maxOutputBytes: number
    readonly timeout: Duration.Duration
  }
}
