/**
 * What git answers, read into records: a hit of `git grep -n`, a merge of a pull request on main's first-parent log, a
 * merge with its two parents, a commit with its subject, and a ref `git ls-remote` names. Each is a codec from the
 * tool's text to its records, the lines that hold no record dropped, with a reader that decodes it once
 * (`readerOf` in `Text.schema.ts`); encoded, each record is written back as the line git printed for it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import { readerOf } from "./Text.schema.ts"

const $I = $RepoCliId.create("GitAnswer.schema")

/** The lines of a text that hold something, as `ToolLines` reads them. */
const linesOf = (text: string): ReadonlyArray<string> => A.filter(Str.split("\n")(text), Str.isNonEmpty)

/** Records read from the lines of a text, a line that holds none dropped. */
const recordsOf =
  <R>(recordOf: (line: string) => O.Option<R>) =>
  (text: string): ReadonlyArray<R> =>
    A.getSomes(A.map(linesOf(text), recordOf))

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
 * A hit of `git grep -n`: the file and the line it is on. The text after them is not kept.
 *
 * @category schemas
 */
export class GrepHit extends S.Opaque<GrepHit, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root, as git grep names it" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line the hit is on, counted from 1" }))
  }).pipe($I.annoteSchema("GrepHit", { description: "A hit of git grep -n: its file and its line" }))
) {}

/** The encoded value of `GrepHit`, written out. */
export declare namespace GrepHit {
  export interface Encoded {
    readonly file: string
    readonly line: number
  }
}

const hitOf = (line: string): O.Option<GrepHit.Encoded> =>
  O.flatMap(captured(/^(.*?):(\d+):/)(line), (group) => O.all({ file: group(1), line: O.map(group(2), Number) }))

/**
 * The hits of `git grep -n`, a line that is no hit dropped; encoded, each hit's file and line as git begins its line.
 *
 * @category schemas
 */
export const GrepHits = S.String.pipe(
  S.decodeTo(S.Array(GrepHit), {
    decode: SchemaGetter.transform(recordsOf(hitOf)),
    encode: SchemaGetter.transform(linesWritten(({ file, line }: GrepHit.Encoded) => `${file}:${line}:`))
  }),
  $I.annoteSchema("GrepHits", { description: "The hits of git grep -n, each its file and its line" })
)

/** The decoded value of `GrepHits`. */
export type GrepHits = typeof GrepHits.Type

/** The encoded value of `GrepHits`, written out. */
export declare namespace GrepHits {
  export type Encoded = string
}

/**
 * Reads `git grep -n`'s answer through `GrepHits`.
 *
 * @category readers
 */
export const readGrepHits = readerOf({ codec: GrepHits, name: "GrepHits" })

/**
 * A merge of a pull request on main's first-parent log (`--format=%H %P %s`): the merge, the main it landed on, the
 * pull request's head and its number. The rest of the subject is not kept.
 *
 * @category schemas
 */
export class PullMerge extends S.Opaque<PullMerge, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.String.pipe(S.annotateKey({ description: "The merge commit" })),
    onto: S.String.pipe(S.annotateKey({ description: "Its first parent: the main the pull request landed on" })),
    head: S.String.pipe(S.annotateKey({ description: "Its second parent: the pull request's head" })),
    pull: S.Int.pipe(S.annotateKey({ description: "The pull request's number" }))
  }).pipe($I.annoteSchema("PullMerge", { description: "A merge of a pull request on main" }))
) {}

/** The encoded value of `PullMerge`, written out. */
export declare namespace PullMerge {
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
 * The merges of pull requests in a log written `--format=%H %P %s`, each other line dropped; encoded, each as the
 * start of its log line.
 *
 * @category schemas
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
  $I.annoteSchema("PullMerges", { description: "The merges of pull requests in a first-parent log" })
)

/** The decoded value of `PullMerges`. */
export type PullMerges = typeof PullMerges.Type

/** The encoded value of `PullMerges`, written out. */
export declare namespace PullMerges {
  export type Encoded = string
}

/**
 * Reads a `--format=%H %P %s` log through `PullMerges`.
 *
 * @category readers
 */
export const readPullMerges = readerOf({ codec: PullMerges, name: "PullMerges" })

/**
 * A merge in a log written `--format=%H%x09%cs%x09%P`: the commit, the day it was made and its first two parents.
 *
 * @category schemas
 */
export class MergeOfTwo extends S.Opaque<MergeOfTwo, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.NonEmptyString.pipe(S.annotateKey({ description: "The merge commit" })),
    day: S.String.pipe(S.annotateKey({ description: "The day it was committed, as %cs writes it" })),
    first: S.NonEmptyString.pipe(S.annotateKey({ description: "Its first parent" })),
    second: S.NonEmptyString.pipe(S.annotateKey({ description: "Its second parent" }))
  }).pipe($I.annoteSchema("MergeOfTwo", { description: "A merge, its day and its two parents" }))
) {}

/** The encoded value of `MergeOfTwo`, written out. */
export declare namespace MergeOfTwo {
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
 * The merges in a log written `--format=%H%x09%cs%x09%P`, a line without a commit and two parents dropped; encoded,
 * each as its log line.
 *
 * @category schemas
 */
export const MergeLines = S.String.pipe(
  S.decodeTo(S.Array(MergeOfTwo), {
    decode: SchemaGetter.transform(recordsOf(mergeOfTwoOf)),
    encode: SchemaGetter.transform(
      linesWritten(({ commit, day, first, second }: MergeOfTwo.Encoded) => `${commit}\t${day}\t${first} ${second}`)
    )
  }),
  $I.annoteSchema("MergeLines", { description: "The merges of a log, each with its day and two parents" })
)

/** The decoded value of `MergeLines`. */
export type MergeLines = typeof MergeLines.Type

/** The encoded value of `MergeLines`, written out. */
export declare namespace MergeLines {
  export type Encoded = string
}

/**
 * Reads a `--format=%H%x09%cs%x09%P` log through `MergeLines`.
 *
 * @category readers
 */
export const readMergeLines = readerOf({ codec: MergeLines, name: "MergeLines" })

/**
 * A commit in a log written `--format=%H%x09%s`: the commit and its subject.
 *
 * @category schemas
 */
export class CommitSubject extends S.Opaque<CommitSubject, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.String.pipe(S.annotateKey({ description: "The commit" })),
    subject: S.String.pipe(S.annotateKey({ description: "Its subject, the first line of its message" }))
  }).pipe($I.annoteSchema("CommitSubject", { description: "A commit and its subject" }))
) {}

/** The encoded value of `CommitSubject`, written out. */
export declare namespace CommitSubject {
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
 * The commits of a log written `--format=%H%x09%s`, each split at its first tab; encoded, each as its log line.
 *
 * @category schemas
 */
export const CommitSubjects = S.String.pipe(
  S.decodeTo(S.Array(CommitSubject), {
    decode: SchemaGetter.transform(recordsOf(commitSubjectOf)),
    encode: SchemaGetter.transform(
      linesWritten(({ commit, subject }: CommitSubject.Encoded) => `${commit}\t${subject}`)
    )
  }),
  $I.annoteSchema("CommitSubjects", { description: "The commits of a log, each with its subject" })
)

/** The decoded value of `CommitSubjects`. */
export type CommitSubjects = typeof CommitSubjects.Type

/** The encoded value of `CommitSubjects`, written out. */
export declare namespace CommitSubjects {
  export type Encoded = string
}

/**
 * Reads a `--format=%H%x09%s` log through `CommitSubjects`.
 *
 * @category readers
 */
export const readCommitSubjects = readerOf({ codec: CommitSubjects, name: "CommitSubjects" })

/**
 * A ref `git ls-remote` names: the commit it points at and its name.
 *
 * @category schemas
 */
export class RemoteRef extends S.Opaque<RemoteRef, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.String.pipe(S.annotateKey({ description: "The commit the ref points at" })),
    ref: S.String.pipe(S.annotateKey({ description: "The ref's full name, refs/heads/… or refs/tags/…" }))
  }).pipe($I.annoteSchema("RemoteRef", { description: "A ref of a remote and the commit it points at" }))
) {}

/** The encoded value of `RemoteRef`, written out. */
export declare namespace RemoteRef {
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
 * The refs `git ls-remote` names, a line without a commit and a name dropped; encoded, each as its tab-separated line.
 *
 * @category schemas
 */
export const RemoteRefs = S.String.pipe(
  S.decodeTo(S.Array(RemoteRef), {
    decode: SchemaGetter.transform(recordsOf(remoteRefOf)),
    encode: SchemaGetter.transform(linesWritten(({ commit, ref }: RemoteRef.Encoded) => `${commit}\t${ref}`))
  }),
  $I.annoteSchema("RemoteRefs", { description: "The refs git ls-remote names" })
)

/** The decoded value of `RemoteRefs`. */
export type RemoteRefs = typeof RemoteRefs.Type

/** The encoded value of `RemoteRefs`, written out. */
export declare namespace RemoteRefs {
  export type Encoded = string
}

/**
 * Reads `git ls-remote`'s answer through `RemoteRefs`.
 *
 * @category readers
 */
export const readRemoteRefs = readerOf({ codec: RemoteRefs, name: "RemoteRefs" })
