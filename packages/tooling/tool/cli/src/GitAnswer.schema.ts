/**
 * What git answers, read into records: a hit of `git grep -n`, a merge of a pull request on main's first-parent log, a
 * merge with its two parents, a commit with its subject, and a ref `git ls-remote` names. Each is a codec from the
 * tool's text to its records, the lines that hold no record dropped, with a reader that decodes it once
 * (`readerOf` in `Text.schema.ts`); encoded, each record is written back as the line git printed for it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"

import { readerOf } from "./Text.schema.ts"
import { $I } from "./internal/identity.ts"
import { CivilDay } from "./internal/time.ts"

/** The lines of a text that hold something, as `ToolLines` reads them. */
const linesOf = (text: string): ReadonlyArray<string> => A.filter(Str.split("\n")(text), Str.isNonEmpty)

/** Records read from the lines of a text, a line that holds none dropped. */
const recordsOf =
  <R>(recordOf: (line: string) => O.Option<R>) =>
  (text: string): ReadonlyArray<R> =>
    A.filterMap(linesOf(text), Filter.fromPredicateOption(recordOf))

/** Records written back, one line each, each ended by a line break as git ends it. */
const linesWritten =
  <R>(lineOf: (record: R) => string) =>
  (records: ReadonlyArray<R>): string =>
    A.join(
      A.map(records, (record) => `${lineOf(record)}\n`),
      ""
    )

/** The groups a pattern captured in a line, none when it does not match. */
const captured = (pattern: RegExp) => (line: string) =>
  O.map(Str.match(pattern)(line), (found) => (at: number) => O.flatMap(A.get(found, at), O.fromNullishOr))

/**
 * A hit of git grep -n: its file and its line
 *
 * **Details**
 *
 * A hit of `git grep -n`: the file and the line it is on. The text after them is not kept.
 *
 * @category models
 */
export class GrepHit extends S.Opaque<GrepHit, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root, as git grep names it" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line the hit is on, counted from 1" }))
  }).pipe($I.annotate("GrepHit", { description: "A hit of git grep -n: its file and its line" }))
) {}

export declare namespace GrepHit {
  /**
   * The encoded value of `GrepHit`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly line: number
  }
}

const hitOf = (line: string): O.Option<GrepHit.Encoded> =>
  O.flatMap(captured(/^(.*?):(\d+):/)(line), (group) => O.all({ file: group(1), line: O.map(group(2), Number) }))

/**
 * The hits of git grep -n, each its file and its line
 *
 * **Details**
 *
 * The hits of `git grep -n`, a line that is no hit dropped; encoded, each hit's file and line as git begins its line.
 *
 * @category models
 */
export const GrepHits = S.String.pipe(
  S.decodeTo(S.Array(GrepHit), {
    decode: SchemaGetter.transform(recordsOf(hitOf)),
    encode: SchemaGetter.transform(linesWritten(({ file, line }: GrepHit.Encoded) => `${file}:${line}:`))
  }),
  $I.annotate("GrepHits", { description: "The hits of git grep -n, each its file and its line" })
)

/** The decoded value of `GrepHits`. */
export type GrepHits = typeof GrepHits.Type

export declare namespace GrepHits {
  /**
   * The encoded value of `GrepHits`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads `git grep -n`'s answer through `GrepHits`.
 *
 * @category readers
 */
export const readGrepHits = readerOf({ codec: GrepHits, name: "GrepHits" })

/**
 * A merge of a pull request on main
 *
 * **Details**
 *
 * A merge of a pull request on main's first-parent log (`--format=%H %P %s`): the merge, the main it landed on, the
 * pull request's head and its number. The rest of the subject is not kept.
 *
 * @category models
 */
export class PullMerge extends S.Opaque<PullMerge, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.String.pipe(S.annotateKey({ description: "The merge commit" })),
    onto: S.String.pipe(S.annotateKey({ description: "Its first parent: the main the pull request landed on" })),
    head: S.String.pipe(S.annotateKey({ description: "Its second parent: the pull request's head" })),
    pull: S.Int.pipe(S.annotateKey({ description: "The pull request's number" }))
  }).pipe($I.annotate("PullMerge", { description: "A merge of a pull request on main" }))
) {}

export declare namespace PullMerge {
  /**
   * The encoded value of `PullMerge`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly onto: string
    readonly head: string
    readonly pull: number
  }
}

const pullMergeOf = (line: string): O.Option<PullMerge.Encoded> =>
  O.flatMap(captured(/^(\S+) (\S+) (\S+) Merge pull request #(\d+) /)(line), (group) =>
    O.all({ commit: group(1), onto: group(2), head: group(3), pull: O.map(group(4), Number) })
  )

/**
 * The merges of pull requests in a first-parent log
 *
 * **Details**
 *
 * The merges of pull requests in a log written `--format=%H %P %s`, each other line dropped; encoded, each as the
 * start of its log line.
 *
 * @category models
 */
export const PullMerges = S.String.pipe(
  S.decodeTo(S.Array(PullMerge), {
    decode: SchemaGetter.transform(recordsOf(pullMergeOf)),
    encode: SchemaGetter.transform(
      linesWritten(
        ({ commit, onto, head, pull }: PullMerge.Encoded) => `${commit} ${onto} ${head} Merge pull request #${pull} `
      )
    )
  }),
  $I.annotate("PullMerges", { description: "The merges of pull requests in a first-parent log" })
)

/** The decoded value of `PullMerges`. */
export type PullMerges = typeof PullMerges.Type

export declare namespace PullMerges {
  /**
   * The encoded value of `PullMerges`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads a `--format=%H %P %s` log through `PullMerges`.
 *
 * @category readers
 */
export const readPullMerges = readerOf({ codec: PullMerges, name: "PullMerges" })

/**
 * A merge, its day and its two parents
 *
 * **Details**
 *
 * A merge in a log written `--format=%H%x09%cs%x09%P`: the commit, the day it was made and its first two parents.
 *
 * @category models
 */
export class MergeOfTwo extends S.Opaque<MergeOfTwo, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.NonEmptyString.pipe(S.annotateKey({ description: "The merge commit" })),
    day: CivilDay.pipe(S.annotateKey({ description: "The day it was committed, as %cs writes it" })),
    first: S.NonEmptyString.pipe(S.annotateKey({ description: "Its first parent" })),
    second: S.NonEmptyString.pipe(S.annotateKey({ description: "Its second parent" }))
  }).pipe($I.annotate("MergeOfTwo", { description: "A merge, its day and its two parents" }))
) {}

export declare namespace MergeOfTwo {
  /**
   * The encoded value of `MergeOfTwo`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly day: string
    readonly first: string
    readonly second: string
  }
}

const mergeOfTwoOf = (line: string): O.Option<MergeOfTwo.Encoded> => {
  const fields = Str.split("\t")(line)
  const parents = O.match(A.get(fields, 2), { onNone: A.empty<string>, onSome: Str.split(" ") })
  return pipe(
    O.all({
      commit: A.get(fields, 0),
      day: O.orElseSome(A.get(fields, 1), () => ""),
      first: A.get(parents, 0),
      second: A.get(parents, 1)
    }),
    O.filter(({ commit, first, second }) => Str.isNonEmpty(commit) && Str.isNonEmpty(first) && Str.isNonEmpty(second))
  )
}

/**
 * The merges of a log, each with its day and two parents
 *
 * **Details**
 *
 * The merges in a log written `--format=%H%x09%cs%x09%P`, a line without a commit and two parents dropped; encoded,
 * each as its log line.
 *
 * @category models
 */
export const MergeLines = S.String.pipe(
  S.decodeTo(S.Array(MergeOfTwo), {
    decode: SchemaGetter.transform(recordsOf(mergeOfTwoOf)),
    encode: SchemaGetter.transform(
      linesWritten(({ commit, day, first, second }: MergeOfTwo.Encoded) => `${commit}\t${day}\t${first} ${second}`)
    )
  }),
  $I.annotate("MergeLines", { description: "The merges of a log, each with its day and two parents" })
)

/** The decoded value of `MergeLines`. */
export type MergeLines = typeof MergeLines.Type

export declare namespace MergeLines {
  /**
   * The encoded value of `MergeLines`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads a `--format=%H%x09%cs%x09%P` log through `MergeLines`.
 *
 * @category readers
 */
export const readMergeLines = readerOf({ codec: MergeLines, name: "MergeLines" })

/**
 * A commit and its subject
 *
 * **Details**
 *
 * A commit in a log written `--format=%H%x09%s`: the commit and its subject.
 *
 * @category models
 */
export class CommitSubject extends S.Opaque<CommitSubject, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.String.pipe(S.annotateKey({ description: "The commit" })),
    subject: S.String.pipe(S.annotateKey({ description: "Its subject, the first line of its message" }))
  }).pipe($I.annotate("CommitSubject", { description: "A commit and its subject" }))
) {}

export declare namespace CommitSubject {
  /**
   * The encoded value of `CommitSubject`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly subject: string
  }
}

const commitSubjectOf = (line: string): O.Option<CommitSubject.Encoded> => {
  const tab = O.getOrElse(Str.indexOf("\t")(line), () => Str.length(line))
  return O.some({ commit: Str.slice(0, tab)(line), subject: Str.slice(tab + 1)(line) })
}

/**
 * The commits of a log, each with its subject
 *
 * **Details**
 *
 * The commits of a log written `--format=%H%x09%s`, each split at its first tab; encoded, each as its log line.
 *
 * @category models
 */
export const CommitSubjects = S.String.pipe(
  S.decodeTo(S.Array(CommitSubject), {
    decode: SchemaGetter.transform(recordsOf(commitSubjectOf)),
    encode: SchemaGetter.transform(
      linesWritten(({ commit, subject }: CommitSubject.Encoded) => `${commit}\t${subject}`)
    )
  }),
  $I.annotate("CommitSubjects", { description: "The commits of a log, each with its subject" })
)

/** The decoded value of `CommitSubjects`. */
export type CommitSubjects = typeof CommitSubjects.Type

export declare namespace CommitSubjects {
  /**
   * The encoded value of `CommitSubjects`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads a `--format=%H%x09%s` log through `CommitSubjects`.
 *
 * @category readers
 */
export const readCommitSubjects = readerOf({ codec: CommitSubjects, name: "CommitSubjects" })

/**
 * A ref of a remote and the commit it points at
 *
 * **Details**
 *
 * A ref `git ls-remote` names: the commit it points at and its name.
 *
 * @category models
 */
export class RemoteRef extends S.Opaque<RemoteRef, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.String.pipe(S.annotateKey({ description: "The commit the ref points at" })),
    ref: S.String.pipe(S.annotateKey({ description: "The ref's full name, refs/heads/… or refs/tags/…" }))
  }).pipe($I.annotate("RemoteRef", { description: "A ref of a remote and the commit it points at" }))
) {}

export declare namespace RemoteRef {
  /**
   * The encoded value of `RemoteRef`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly ref: string
  }
}

const remoteRefOf = (line: string): O.Option<RemoteRef.Encoded> => {
  const fields = A.filter(Str.split(/\s+/)(line), Str.isNonEmpty)
  return O.all({ commit: A.get(fields, 0), ref: A.get(fields, 1) })
}

/**
 * The refs git ls-remote names
 *
 * **Details**
 *
 * The refs `git ls-remote` names, a line without a commit and a name dropped; encoded, each as its tab-separated line.
 *
 * @category models
 */
export const RemoteRefs = S.String.pipe(
  S.decodeTo(S.Array(RemoteRef), {
    decode: SchemaGetter.transform(recordsOf(remoteRefOf)),
    encode: SchemaGetter.transform(linesWritten(({ commit, ref }: RemoteRef.Encoded) => `${commit}\t${ref}`))
  }),
  $I.annotate("RemoteRefs", { description: "The refs git ls-remote names" })
)

/** The decoded value of `RemoteRefs`. */
export type RemoteRefs = typeof RemoteRefs.Type

export declare namespace RemoteRefs {
  /**
   * The encoded value of `RemoteRefs`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads `git ls-remote`'s answer through `RemoteRefs`.
 *
 * @category readers
 */
export const readRemoteRefs = readerOf({ codec: RemoteRefs, name: "RemoteRefs" })

/** The entries of a NUL-separated answer (`-z`), an empty one dropped. */
const nulEntriesOf = (text: string): ReadonlyArray<string> => A.filter(Str.split("\0")(text), Str.isNonEmpty)

/** Records written back, each ended by a NUL as git ends them under `-z`. */
const nulWritten =
  <R>(entriesOf: (record: R) => ReadonlyArray<string>) =>
  (records: ReadonlyArray<R>): string =>
    A.join(
      A.flatMap(records, (record) => A.map(entriesOf(record), (entry) => `${entry}\0`)),
      ""
    )

/** Whether a status names a rename or a copy, which git follows with a second path. */
const movesPath = (status: string): boolean => Str.startsWith("R")(status) || Str.startsWith("C")(status)

/**
 * An entry of git status --porcelain -z
 *
 * **Details**
 *
 * An entry of `git status --porcelain -z`: its two status letters and the path. A rename's or a copy's first name,
 * which git writes as the next entry, is not kept.
 *
 * @category models
 */
export class StatusEntry extends S.Opaque<StatusEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.String.pipe(S.annotateKey({ description: "The two status letters, as git writes them" })),
    path: S.String.pipe(S.annotateKey({ description: "The path, from the root" }))
  }).pipe($I.annotate("StatusEntry", { description: "An entry of git status --porcelain -z" }))
) {}

export declare namespace StatusEntry {
  /**
   * The encoded value of `StatusEntry`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly status: string
    readonly path: string
  }
}

const statusEntriesOf = (text: string): ReadonlyArray<StatusEntry.Encoded> => {
  const entries = nulEntriesOf(text)
  const read = A.unfold(0, (at) =>
    O.map(A.get(entries, at), (entry) => {
      const status = Str.slice(0, 2)(entry)
      const next = movesPath(status) ? at + 2 : at + 1
      return [{ status, path: Str.slice(3)(entry) }, next] as const
    })
  )
  return A.filter(read, (entry) => Str.isNonEmpty(entry.path))
}

/**
 * The entries of git status --porcelain -z
 *
 * **Details**
 *
 * The entries of `git status --porcelain -z`, each its status and its path; a rename's first name is read as part of
 * its entry, never as a path of its own. Encoded, each entry as git writes it.
 *
 * @category models
 */
export const StatusEntries = S.String.pipe(
  S.decodeTo(S.Array(StatusEntry), {
    decode: SchemaGetter.transform(statusEntriesOf),
    encode: SchemaGetter.transform(nulWritten(({ status, path }: StatusEntry.Encoded) => [`${status} ${path}`]))
  }),
  $I.annotate("StatusEntries", { description: "The entries of git status --porcelain -z" })
)

/** The decoded value of `StatusEntries`. */
export type StatusEntries = typeof StatusEntries.Type

export declare namespace StatusEntries {
  /**
   * The encoded value of `StatusEntries`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads `git status --porcelain -z`'s answer through `StatusEntries`.
 *
 * @category readers
 */
export const readStatusEntries = readerOf({ codec: StatusEntries, name: "StatusEntries" })

/**
 * The paths git status --porcelain lists
 *
 * **Details**
 *
 * The paths `git status --porcelain` lists, one a line with its status letters taken off (a rename reads
 * `old -> new`, as git prints it). Encoded, each as an untracked path.
 *
 * @category models
 */
export const StatusPaths = S.String.pipe(
  S.decodeTo(S.Array(S.String), {
    decode: SchemaGetter.transform((text: string) => A.map(linesOf(text), Str.replace(/^\s*\S+\s+/, ""))),
    encode: SchemaGetter.transform(linesWritten((path: string) => `?? ${path}`))
  }),
  $I.annotate("StatusPaths", { description: "The paths git status --porcelain lists" })
)

/** The decoded value of `StatusPaths`. */
export type StatusPaths = typeof StatusPaths.Type

export declare namespace StatusPaths {
  /**
   * The encoded value of `StatusPaths`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads `git status --porcelain`'s answer through `StatusPaths`.
 *
 * @category readers
 */
export const readStatusPaths = readerOf({ codec: StatusPaths, name: "StatusPaths" })

/**
 * A rename git diff found
 *
 * **Details**
 *
 * A rename `git diff --name-status -M -z` found: the name a file had and the name it has now.
 *
 * @category models
 */
export class Rename extends S.Opaque<Rename, { readonly brand: unique symbol }>()(
  S.Struct({
    from: S.String.pipe(S.annotateKey({ description: "The name it had at the base" })),
    to: S.String.pipe(S.annotateKey({ description: "The name it has now" }))
  }).pipe($I.annotate("Rename", { description: "A rename git diff found" }))
) {}

export declare namespace Rename {
  /**
   * The encoded value of `Rename`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly from: string
    readonly to: string
  }
}

const renamesOf = (text: string): ReadonlyArray<Rename.Encoded> => {
  const entries = nulEntriesOf(text)
  // A status, then one path, or two for a rename (R) or a copy (C), the name it had first.
  const records = A.unfold(0, (at) =>
    O.map(A.get(entries, at), (status) =>
      movesPath(status)
        ? ([
            Str.startsWith("R")(status)
              ? O.all({ from: A.get(entries, at + 1), to: A.get(entries, at + 2) })
              : O.none(),
            at + 3
          ] as const)
        : ([O.none<Rename.Encoded>(), at + 2] as const)
    )
  )
  return A.getSomes(records)
}

/**
 * The renames git diff --name-status -M -z found
 *
 * **Details**
 *
 * The renames in `git diff --name-status -M -z`, every other record walked over. Encoded, each as git writes a rename.
 *
 * @category models
 */
export const Renames = S.String.pipe(
  S.decodeTo(S.Array(Rename), {
    decode: SchemaGetter.transform(renamesOf),
    encode: SchemaGetter.transform(nulWritten(({ from, to }: Rename.Encoded) => ["R100", from, to]))
  }),
  $I.annotate("Renames", { description: "The renames git diff --name-status -M -z found" })
)

/** The decoded value of `Renames`. */
export type Renames = typeof Renames.Type

export declare namespace Renames {
  /**
   * The encoded value of `Renames`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads `git diff --name-status -M -z`'s answer through `Renames`.
 *
 * @category readers
 */
export const readRenames = readerOf({ codec: Renames, name: "Renames" })

/**
 * A change git diff --raw lists
 *
 * **Details**
 *
 * A change `git diff --raw --no-abbrev -z` lists: the file's mode after it, its status letter and its path.
 *
 * @category models
 */
export class RawChange extends S.Opaque<RawChange, { readonly brand: unique symbol }>()(
  S.Struct({
    mode: S.String.pipe(S.annotateKey({ description: "The file's mode after the change, six digits" })),
    status: S.String.pipe(S.annotateKey({ description: "The change's status letter" })),
    path: S.String.pipe(S.annotateKey({ description: "The path, from the root" }))
  }).pipe($I.annotate("RawChange", { description: "A change git diff --raw lists" }))
) {}

export declare namespace RawChange {
  /**
   * The encoded value of `RawChange`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly mode: string
    readonly status: string
    readonly path: string
  }
}

/** An object name of forty zeros: what an encoded raw change names, since nothing reads it. */
const noObject = Str.repeat(40)("0")

const rawChangeOf = ([meta, path]: ReadonlyArray<string>): O.Option<RawChange.Encoded> =>
  O.flatMap(O.fromNullishOr(meta), (line) =>
    O.flatMap(captured(/^:\d{6} (\d{6}) [0-9a-f]+ [0-9a-f]+ ([A-Z])$/)(line), (group) =>
      O.all({ mode: group(1), status: group(2), path: O.fromNullishOr(path) })
    )
  )

/**
 * The changes git diff --raw -z lists
 *
 * **Details**
 *
 * The changes in `git diff --no-renames --raw --no-abbrev -z`, each a meta entry and a path. An entry that is no
 * change refuses the whole answer: a release reads every path it changes, or none. Encoded, each as git writes it
 * (with the object names zeroed, which nothing reads).
 *
 * @category models
 */
export const RawChanges = S.String.pipe(
  S.decodeTo(S.Array(RawChange), {
    decode: SchemaGetter.transformEffect((text: string) => {
      const read = A.map(A.chunksOf(nulEntriesOf(text), 2), rawChangeOf)
      return A.every(read, O.isSome)
        ? Effect.succeed(A.getSomes(read))
        : Effect.fail(new SchemaIssue.InvalidValue({ message: "an entry of the answer is no change" }, O.some(text)))
    }),
    encode: SchemaGetter.transform(
      nulWritten(({ mode, status, path }: RawChange.Encoded) => [
        `:000000 ${mode} ${noObject} ${noObject} ${status}`,
        path
      ])
    )
  }),
  $I.annotate("RawChanges", { description: "The changes git diff --raw -z lists" })
)

/** The decoded value of `RawChanges`. */
export type RawChanges = typeof RawChanges.Type

export declare namespace RawChanges {
  /**
   * The encoded value of `RawChanges`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * The commit a cherry-picked commit's message names
 *
 * **Details**
 *
 * The commit a message names in its last `(cherry picked from commit <sha>)` line, the pick that made it; none when no
 * such line is there. Encoded, that line, or an empty message.
 *
 * @category models
 */
export const CherryPickedFrom = S.String.pipe(
  S.decodeTo(S.Option(S.String), {
    decode: SchemaGetter.transform((message: string) =>
      O.flatMap(
        A.last(A.fromIterable(Str.matchAll(/^\(cherry picked from commit ([0-9a-f]{40})\)$/gm)(message))),
        (found) => O.fromNullishOr(found[1])
      )
    ),
    encode: SchemaGetter.transform(
      O.match({ onNone: () => "", onSome: (sha: string) => `(cherry picked from commit ${sha})` })
    )
  }),
  $I.annotate("CherryPickedFrom", { description: "The commit a cherry-picked commit's message names" })
)

/** The decoded value of `CherryPickedFrom`. */
export type CherryPickedFrom = typeof CherryPickedFrom.Type

export declare namespace CherryPickedFrom {
  /**
   * The encoded value of `CherryPickedFrom`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads a commit's message through `CherryPickedFrom`.
 *
 * @category readers
 */
export const readCherryPickedFrom = readerOf({ codec: CherryPickedFrom, name: "CherryPickedFrom" })

/**
 * The blobs git cat-file --batch-check names, one a spec
 *
 * **Details**
 *
 * The answer of `git cat-file --batch-check=%(objectname)`: one line a spec, in order, each a blob or none where the
 * file was not there (`<spec> missing`). Encoded, each blob's line, `- missing` for none.
 *
 * @category models
 */
export const BlobLines = S.String.pipe(
  S.decodeTo(S.String.pipe(S.Option, S.Array), {
    decode: SchemaGetter.transform((text: string) =>
      Str.isEmpty(text)
        ? []
        : A.map(Str.split("\n")(Str.endsWith("\n")(text) ? Str.slice(0, -1)(text) : text), (line) =>
            O.liftPredicate(line, (blob: string) => Str.isNonEmpty(blob) && !Str.endsWith(" missing")(blob))
          )
    ),
    encode: SchemaGetter.transform(linesWritten(O.getOrElse(() => "- missing")))
  }),
  $I.annotate("BlobLines", { description: "The blobs git cat-file --batch-check names, one a spec" })
)

/** The decoded value of `BlobLines`. */
export type BlobLines = typeof BlobLines.Type

export declare namespace BlobLines {
  /**
   * The encoded value of `BlobLines`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads `git cat-file --batch-check`'s answer through `BlobLines`.
 *
 * @category readers
 */
export const readBlobLines = readerOf({ codec: BlobLines, name: "BlobLines" })
