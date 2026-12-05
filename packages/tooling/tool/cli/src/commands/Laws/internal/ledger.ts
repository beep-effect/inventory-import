/**
 * What holds a ban's list of today's files: each file with the number of places in it that break the rule, kept in
 * parts, one JSON file a package (`<package>/ledgers/<law>.json`, the root's own `ledgers/<law>.json` for a file of no
 * package), so two lanes in different packages never edit the same ledger file (goals/merge-conflicts, step 4). A file
 * is listed in its own package's part, and nowhere else. The number may only fall, and that is held by the
 * code, not by a review: a file that gains a place is refused, so no new one goes in under a file already listed; a
 * file that loses one is refused until its number is lowered, so it cannot gain it back later; a file at none comes
 * off; an entry for a file that is not there is refused; and the ledger itself is compared with the same file at its
 * base, so a number that rose or a file added is refused, whatever the same commit wrote, unless the file added is
 * carried (below). The base's ledger is every part it held, wherever it kept them: a base from before the parts held
 * one file in the CLI's folder.
 *
 * The base is where this branch left `main` (the merge base of HEAD and `origin/main`, else `main`). In CI's run for a
 * push, a step of its own runs the laws again with the commit CI names in `LEDGER_BASE` (ci.yml): the last commit
 * pushed to that branch whose run passed, else on main the push's `before`, each taken only when it is fetched, holds
 * every ledger and HEAD holds it; failing that, where such a candidate and HEAD meet (their merge base, after a force
 * push), when that holds every ledger; with none, it names no base and the law takes its own. Only that step sees
 * `LEDGER_BASE`: the laws' tests build repositories that do not hold the commit (their vitest configs clear it). On
 * the branch `main` with no `LEDGER_BASE`, the base is `origin/main` when HEAD is ahead of it, the commit before HEAD
 * (HEAD^1) only when HEAD is `origin/main` itself, and otherwise their merge base. A `LEDGER_BASE` that is not fetched
 * or not in HEAD's history is refused: CI only names one it checked, so it is one set by hand, and is not taken in
 * silence. "" reads as unset. A shallow checkout is refused, since its base may be missing and the comparison would
 * pass in silence. A ledger its base does not hold (a ban that lands in this change) comes in whole: nothing is
 * compared for it.
 *
 * A file git sees renamed since the base is held at its old name's number: git sees a rename once both paths are
 * staged (`git mv`, or `git add` of both), so an unstaged one reads as a file removed and one added. A file deleted and
 * made again at the same path in one change is the same path to git, and keeps that path's number. A move lends its
 * number only while the law lists no file at the old name: a file there keeps what the old name held, so the two do
 * not hold it twice. The law names the move while git sees one: once the file at the old name is staged (or
 * committed), git sees no move but a new file, beside the old name changed or, when the file there is the base's own,
 * unchanged; and the moved file is refused as any new file is.
 *
 * A split, or a move git does not see, is carried by hand: the new path's line names where its places came from,
 * `{ "places": 5, "from": ["packages/x/src/Big.tsx"] }`, in the part of the package the new file is in. Benjamin's
 * decision allows it in the ui-grammar goal only (2026-11-29: a moved or split file's entries follow it, and the count
 * never grows; any other goal still asks him), and the pull request's body lists each line carried; the law does not
 * know a goal, so that reach is held by review. Each path in `from` must be one the base's ledger lists, and the places
 * of every line that names it, with what it still holds itself (at its path, or where git sees it moved), come to no
 * more than the base held it at (lines that name several share one total). A chain works the same way: a carried file
 * on main is a source like any other. A `from` has done its work once main lists its line (judged against where the
 * branch left main, on a push too): it may be taken off then, `laws lower` takes it off, and it must be off in the
 * change that next changes the line. A line left as it is on main keeps its `from` without a word, so a merge after
 * it turns nothing red. Only the ledgers of a number a file follow a split: the unsafe-asserts ledger (by reason) and
 * the defaults baseline follow a rename git sees, and nothing else.
 *
 * A ledger may rise once, in the change that adds a rule to its law (explorations/ideal-architecture, decision of
 * 2026-11-30, "a ledger may rise once"; the mechanism of `defaults-baseline.json`'s `reads`). A law of several rules
 * names them in its own code, in order (`laws block-files`: `internal`, then `state`), and hands them to
 * `ledgerAgainst`; the ledger says which rules it was written for in one file of the law's, at the root beside the
 * root's part, `ledgers/<law>.reads.json`, `{ "reads": ["internal", "state"] }` (`LedgerReads`). One place, not a line in
 * every part: the rules are the law's, not a package's, so a package that gains its first line on the branch needs no
 * marker of its own, and the parts keep their form byte for byte, which `writeLedger`, `laws lower` (it lowers the
 * swept ledgers through `writeLedger`, and never reads or writes this file) and every reader of a part never notice.
 * No file reads as the law's first rule alone, so a ledger written before its law had a second rule needs no change,
 * and a law whose ledger has no part in the tree needs none, since it lists nothing.
 * The file must say exactly the rules the law hands, in their order, or the ledger is refused with what to write: so a
 * rise always comes with a change to the law's own code, which review sees. The ledger may rise while the one base it
 * is compared with says fewer rules than the law reads, and only by the places of the rules that base lacks: the law
 * hands the places each rule finds in each file now, so a number may go up by the new rules' places in its file, a
 * file the base does not list may come in at no more than them, and carried lines may hold their sources and them. The
 * rules the base reads stay capped: their places were each in the base's number, and the law refuses a number that is
 * not its file's places. Without `LEDGER_BASE` (every check of a pull request: CI names one only for a push to main or
 * a release branch) the base is where the branch left main, so every check of the change rises against main, by the
 * new rule's places, and so does main's own check of its merge, against the commit before. With `LEDGER_BASE` it is
 * the commit CI names alone: main's push of the merge rises against main's last passing push, and a base that holds
 * the marker lets nothing rise, whatever main holds, so the push after it rises no further. Once main holds the file,
 * nothing rises. While it rises, the rest still holds: a line
 * for a file that is not there, a carried line whose `from` names a file the base does not list, a spent `from`, and,
 * in the law, a file that breaks the rule in more places than its number. A law that hands no rules is compared as
 * before, whatever file is there. What git cannot tell is held by review: a branch cut from the change before it
 * merges is, to git, that change and more commits, so its checks against main rise with it (by the new rule's places
 * only, as the change's own do) until the change is on main.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RepoError } from "../../../Cli.errors.ts"
import { readRenames } from "../../../GitAnswer.schema.ts"
import { Repo } from "../../../Repo.service.ts"
import { readEntries, readLine } from "../../../Text.schema.ts"
import { $I } from "../../../internal/identity.ts"

/** Each listed file, from the root, with the number of places in it that break the rule. */
export type Ledger = Readonly<Record<string, number>>

/** A number of places in a ledger: one at least, since a file at none comes off. */
const Places = S.Int.check(S.isGreaterThanOrEqualTo(1))

/** The paths a carried line came from: one at least, each a path main's ledger lists. */
const FromPaths = S.NonEmptyArray(S.NonEmptyString.pipe(S.annotateKey({ description: "One path main's ledger lists" })))

/** What a ledger line is: a file's number alone, or its places carried from files main lists. */
const LedgerLineKind = LiteralKit(["Plain", "Carried"])

/**
 * A ledger line that is the file's number of places
 *
 * **Details**
 *
 * The line of a file listed as its number of places alone.
 *
 * @category models
 */
export class Plain extends S.Opaque<Plain, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Plain").pipe(S.annotateKey({ description: "A line that is the file's number alone" })),
    places: Places.pipe(S.annotateKey({ description: "The places the file holds" }))
  }).pipe($I.annotate("Plain", { description: "A ledger line that is the file's number of places" }))
) {}
export declare namespace Plain {
  export interface Encoded {
    readonly kind: "Plain"
    readonly places: number
  }
}

/**
 * A ledger line carried from files main lists, held with them to what main held them at
 *
 * **Details**
 *
 * The line of a file main's ledger does not list, whose places were carried from files it does: a split, or a move git
 * does not see as one. `from` names those files, from the root, as main's ledger names them.
 *
 * @category models
 */
export class Carried extends S.Opaque<Carried, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Carried").pipe(S.annotateKey({ description: "A line carried from files main lists" })),
    places: Places.pipe(S.annotateKey({ description: "The places the file holds now, as a plain line's number" })),
    from: FromPaths.pipe(S.annotateKey({ description: "The files on main whose places this file holds now" }))
  }).pipe(
    $I.annotate("Carried", {
      description: "A ledger line carried from files main lists, held with them to what main held them at"
    })
  )
) {}
export declare namespace Carried {
  export interface Encoded {
    readonly kind: "Carried"
    readonly places: number
    readonly from: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * A carried ledger line as its part writes it
 *
 * **Details**
 *
 * A carried line as its part writes it: its places and where they came from, with no kind.
 *
 * @category models
 */
export class CarriedWritten extends S.Opaque<CarriedWritten, { readonly brand: unique symbol }>()(
  S.Struct({
    places: Places.pipe(S.annotateKey({ description: "The places the file holds now" })),
    from: FromPaths.pipe(S.annotateKey({ description: "The files on main whose places this file holds now" }))
  }).pipe($I.annotate("CarriedWritten", { description: "A carried ledger line as its part writes it" }))
) {}
export declare namespace CarriedWritten {
  export interface Encoded {
    readonly places: number
    readonly from: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * A file's number of places, or its places with the files they came from
 *
 * **Details**
 *
 * One line of a ledger: written as the file's number alone, or as `{ "places": n, "from": [paths] }`, so every part
 * written before a line could be carried reads as it did; decoded into its kind.
 *
 * @category models
 */
export const LedgerLine = LedgerLineKind.mapMembers(() =>
  Tuple.make(
    Places.pipe(
      S.decodeTo(
        Plain,
        SchemaTransformation.transform({
          decode: (places): Plain.Encoded => ({ kind: "Plain", places }),
          encode: (line) => line.places
        })
      ),
      S.annotateKey({ description: "A file's number of places, written as the number alone" })
    ),
    CarriedWritten.pipe(
      S.decodeTo(
        Carried,
        SchemaTransformation.transform({
          decode: (line): Carried.Encoded => ({ kind: "Carried", places: line.places, from: line.from }),
          encode: (line) => CarriedWritten.make({ places: line.places, from: line.from })
        })
      ),
      S.annotateKey({ description: "A file's places with the files on main they came from" })
    )
  )
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("LedgerLine", {
    description: "A file's number of places, or its places with the files they came from"
  })
)
export type LedgerLine = typeof LedgerLine.Type
export declare namespace LedgerLine {
  export type Encoded = number | CarriedWritten.Encoded
}

/** Each listed file, from the root, with its line as written: a number, or a carried line. */
type LedgerLines = Readonly<Record<string, LedgerLine>>

/** The number of places a line holds the file to. */
const placesOf = (line: LedgerLine): number => line.places

/**
 * Which rules of its law a ledger was written for
 *
 * **Details**
 *
 * Which rules of its law a ledger was written for, as `ledgers/<law>.reads.json` holds it: each rule by the name the
 * law's code gives it, in the law's order, one at least.
 *
 * @category models
 */
export class LedgerReads extends S.Opaque<LedgerReads, { readonly brand: unique symbol }>()(
  S.Struct({
    reads: S.NonEmptyArray(
      S.NonEmptyString.pipe(S.annotateKey({ description: "One rule of the law, by the name its code gives it" }))
    ).pipe(S.annotateKey({ description: "The rules the ledger counts, in the law's order" }))
  }).pipe($I.annotate("LedgerReads", { description: "Which rules of its law a ledger was written for" }))
) {}
export declare namespace LedgerReads {
  export interface Encoded {
    readonly reads: A.NonEmptyReadonlyArray<string>
  }
}

/** The marker as its file holds it: JSON, with no key but `reads`. */
const LedgerReadsJson = S.fromJsonString(LedgerReads)

/**
 * The file that says which rules the ledger `shard` (`ledgerShard`) was written for: one a law, at the root beside the
 * root's part.
 *
 * **Example** (Locating a ledger’s read dependencies)
 *
 * ```ts
 * import { ledgerReadsFile } from "./ledger.ts"
 *
 * ledgerReadsFile("ledgers/block-files.json") // => "ledgers/block-files.reads.json"
 * ```
 *
 * @category converting
 */
export const ledgerReadsFile = (shard: string): string =>
  `${Str.slice(0, shard.length - ".json".length)(shard)}.reads.json`

/**
 * Whether a ledger was written for the rules its law reads, may rise for a new one, or is refused
 *
 * **Details**
 *
 * How a ledger stands against the rules its law reads: written for them, rising once because a base was written for
 * fewer, or refused, each refusal one sentence.
 *
 * @category models
 */
export const ReadsStanding = S.TaggedUnion({
  Holds: {},
  Rises: {
    rules: S.NonEmptyArray(S.String).pipe(
      S.annotateKey({ description: "The rules the law reads that a base's ledger was not written for" })
    )
  },
  Refused: {
    said: S.NonEmptyArray(S.String).pipe(S.annotateKey({ description: "What the marker says against the law" }))
  }
}).pipe(
  $I.annotate("ReadsStanding", {
    description: "Whether a ledger was written for the rules its law reads, may rise for a new one, or is refused"
  })
)

/**
 * The decoded value of `ReadsStanding`.
 *
 * @category models
 */
export type ReadsStanding = typeof ReadsStanding.Type

/** The encoded value of `ReadsStanding`, written out, and each of its cases. */
export declare namespace ReadsStanding {
  export type Holds = Extract<ReadsStanding, { readonly _tag: "Holds" }>
  export namespace Holds {
    export interface Encoded {
      readonly _tag: "Holds"
    }
  }
  export type Rises = Extract<ReadsStanding, { readonly _tag: "Rises" }>
  export namespace Rises {
    export interface Encoded {
      readonly _tag: "Rises"
      readonly rules: A.NonEmptyReadonlyArray<string>
    }
  }
  export type Refused = Extract<ReadsStanding, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
      readonly said: A.NonEmptyReadonlyArray<string>
    }
  }
  export type Encoded = Holds.Encoded | Rises.Encoded | Refused.Encoded
}

/** Names as a sentence lists them: "internal", "internal and state", "a, b and c". */
const listed = (names: ReadonlyArray<string>): string =>
  A.matchRight(names, {
    onEmpty: () => "",
    onNonEmpty: (init, last) => (A.isReadonlyArrayEmpty(init) ? last : `${A.join(init, ", ")} and ${last}`)
  })

/** The law a ledger is kept for, by its shard's name: `block-files` of `ledgers/block-files.json`. */
const lawOf = (shard: string): string => O.getOrElse(S.decodeOption(LedgerShard)(shard), () => shard)

/**
 * What the marker of the ledger `path` says against the rules its law hands (`rules`, in the law's order): `now` is
 * the marker's text in the tree, and `bases` its text at each commit the ledger is compared with (none where it was
 * not there). No marker reads as the law's first rule alone. A marker that is not the law's list exactly is refused,
 * with the file to write; otherwise the ledger rises when a base was written for fewer rules, and holds when none was.
 * A base whose marker is no list of rules lets nothing rise.
 *
 * @example readsAgainst({ path: "ledgers/block-files.json", rules: ["internal", "state"], now: O.some('{ "reads": ["internal", "state"] }'), bases: [O.none()] }) // Rises: state
 * @category getters
 */
export const readsAgainst = (input: {
  readonly path: string
  readonly rules: A.NonEmptyReadonlyArray<string>
  readonly now: O.Option<string>
  readonly bases: ReadonlyArray<O.Option<string>>
}): ReadsStanding => {
  const file = ledgerReadsFile(input.path)
  const law = lawOf(input.path)
  const first = A.of(A.headNonEmpty(input.rules))
  const readOf = (text: O.Option<string>): O.Option<ReadonlyArray<string>> =>
    O.match(text, {
      onNone: () => O.some(first),
      onSome: (written) =>
        O.map(S.decodeOption(LedgerReadsJson, { onExcessProperty: "error" })(written), (marker) => marker.reads)
    })
  const wanted = `{ "reads": [${A.join(
    A.map(input.rules, (rule) => `"${rule}"`),
    ", "
  )}] }`
  const refused = (said: string): ReadsStanding => ReadsStanding.cases.Refused.make({ said: [said] })
  const now = readOf(input.now)
  if (O.isNone(now)) {
    return refused(
      `${file}  is not a list of the rules ${law} reads: write it as ${wanted}, the rules the law's code hands its ledger, in their order`
    )
  }
  const same =
    A.length(now.value) === A.length(input.rules) &&
    A.every(input.rules, (rule, at) => O.contains(A.get(now.value, at), rule))
  if (!same) {
    return refused(
      O.isNone(input.now)
        ? `${file}  is not there, so ${input.path} reads as written for ${listed(first)} alone, but ${law} reads ${listed(input.rules)}: write ${file} as ${wanted}, the rules the law's code hands its ledger`
        : `${file}  says ${input.path} was written for ${listed(now.value)}, but ${law} reads ${listed(input.rules)}: write it as ${wanted}. The rules are named in the law's own code, so a ledger rises only with a change to its law`
    )
  }
  const lacking = A.dedupe(
    A.flatMap(input.bases, (base) =>
      O.match(readOf(base), {
        onNone: () => A.empty<string>(),
        onSome: (was) => A.filter(input.rules, (rule) => !A.contains(was, rule))
      })
    )
  )
  return A.isReadonlyArrayNonEmpty(lacking)
    ? ReadsStanding.cases.Rises.make({ rules: lacking })
    : ReadsStanding.cases.Holds.make({})
}

/**
 * What the carried lines of a ledger say against the ledger at the base (`before`, by path there), each as one
 * sentence: a path in `from` the base does not list, and sources whose places come to more than the base held them
 * at. `carried` is each line the base does not list, with its `from`; `now` is every line's number, so what a source
 * still holds itself (by its path, or by the path git moved it to: `renamed`, new name to old) is counted too. Lines
 * that name a source in common share one total. `extraOf` is the places a file may gain beside its sources: while the
 * ledger rises for a rule its law newly reads (`readsAgainst`), that rule's places in it now, and none otherwise, so
 * a group may hold its sources' total and the new rule's places in its files, and no more.
 *
 * @example carriedAgainst({ path: "ledgers/waits.json", now: { "b.ts": 2, "c.ts": 2 }, carried: { "b.ts": ["a.ts"], "c.ts": ["a.ts"] }, before: { "a.ts": 3 }, renamed: {}, partOf: () => "ledgers/waits.json", extraOf: () => 0 }) // one sentence: 4 above 3
 * @category rules
 */
const carriedAgainst = (input: {
  readonly path: string
  readonly now: Ledger
  readonly carried: Readonly<Record<string, ReadonlyArray<string>>>
  readonly before: Ledger
  readonly renamed: Readonly<Record<string, string>>
  readonly partOf: (file: string) => string
  readonly extraOf: (file: string) => number
}): ReadonlyArray<string> => {
  const onMain = (source: string): boolean => R.has(input.before, source)
  const lines = A.sort(R.keys(input.carried), Order.String)
  const fromOf = (file: string): ReadonlyArray<string> => O.getOrElse(R.get(input.carried, file), A.empty<string>)
  const unknown = A.flatMap(lines, (file) =>
    A.map(
      A.filter(A.dedupe(fromOf(file)), (source) => !onMain(source)),
      (source) =>
        `${file}  is in ${input.partOf(file)} with ${source} in its from, but main's ${input.path} does not list ${source}: from names the files main lists that its places came from (the first file of a chain, if ${source} is new in this change too), or fix the file instead`
    )
  )
  // Lines that share a source share one total: each group is the sources reached from one another through a line.
  let groups: ReadonlyArray<{ readonly sources: ReadonlyArray<string>; readonly lines: ReadonlyArray<string> }> = []
  for (const file of lines) {
    const sources = A.filter(A.dedupe(fromOf(file)), onMain)
    if (A.isReadonlyArrayEmpty(sources)) continue
    const meets = (group: { readonly sources: ReadonlyArray<string> }) =>
      A.some(group.sources, (source) => A.contains(sources, source))
    const joined = A.filter(groups, meets)
    groups = A.append(
      A.filter(groups, (group) => !meets(group)),
      {
        sources: A.dedupe(
          A.appendAll(
            A.flatMap(joined, (group) => group.sources),
            sources
          )
        ),
        lines: A.append(
          A.flatMap(joined, (group) => group.lines),
          file
        )
      }
    )
  }
  const count = (file: string): number => O.getOrElse(R.get(input.now, file), () => 0)
  const over = A.flatMap(groups, (group) => {
    const held = A.reduce(group.sources, 0, (sum, source) => sum + O.getOrElse(R.get(input.before, source), () => 0))
    // What each source still holds itself: the line at its path, or at the path git moved it to.
    const own = A.filter(
      A.sort(R.keys(input.now), Order.String),
      (file) =>
        !R.has(input.carried, file) &&
        A.contains(
          group.sources,
          O.getOrElse(R.get(input.renamed, file), () => file)
        )
    )
    const carried = A.sort(group.lines, Order.String)
    const total = A.reduce(A.appendAll(carried, own), 0, (sum, file) => sum + count(file))
    const extra = A.reduce(A.appendAll(carried, own), 0, (sum, file) => sum + input.extraOf(file))
    if (total <= held + extra) return []
    const told = A.join(
      A.map(A.appendAll(carried, own), (file) => `${file} ${count(file)} in ${input.partOf(file)}`),
      ", "
    )
    const joining =
      extra === 0
        ? ""
        : `, and the rule its ledger rises once for finds ${extra} ${extra === 1 ? "place" : "places"} in them`
    return [
      `${O.getOrElse(A.head(carried), () => "")}  is carried from ${A.join(A.sort(group.sources, Order.String), " and ")}, which main's ${input.path} holds at ${held}${joining}, but the lines that hold them now come to ${total} (${told}): a split only moves places. Lower those lines to ${held + extra} in all, or fix the new places`
    ]
  })
  return A.appendAll(unknown, over)
}

/**
 * How a listed file stands against its number: as it is, gained a place, lost one, or clean
 *
 * **Details**
 *
 * How a listed file stands against its number: as it is, gained a place, lost one, or clean.
 *
 * @category models
 */
export const Standing = S.TaggedUnion({
  Holds: {},
  Grew: {
    now: S.Int.pipe(S.annotateKey({ description: "How many places the file breaks the rule in now" })),
    held: S.Int.pipe(S.annotateKey({ description: "The number the ledger holds the file to" }))
  },
  Fell: {
    now: S.Int.pipe(S.annotateKey({ description: "How many places the file breaks the rule in now" })),
    held: S.Int.pipe(S.annotateKey({ description: "The number the ledger holds the file to" }))
  },
  Clean: {}
}).pipe(
  $I.annotate("Standing", {
    description: "How a listed file stands against its number: as it is, gained a place, lost one, or clean"
  })
)

/**
 * The decoded value of `Standing`.
 *
 * @category models
 */
export type Standing = typeof Standing.Type

/** The encoded value of `Standing`, written out, and each of its cases. */
export declare namespace Standing {
  export type Holds = Extract<Standing, { readonly _tag: "Holds" }>
  export namespace Holds {
    export interface Encoded {
      readonly _tag: "Holds"
    }
  }
  export type Grew = Extract<Standing, { readonly _tag: "Grew" }>
  export namespace Grew {
    export interface Encoded {
      readonly _tag: "Grew"
      readonly now: number
      readonly held: number
    }
  }
  export type Fell = Extract<Standing, { readonly _tag: "Fell" }>
  export namespace Fell {
    export interface Encoded {
      readonly _tag: "Fell"
      readonly now: number
      readonly held: number
    }
  }
  export type Clean = Extract<Standing, { readonly _tag: "Clean" }>
  export namespace Clean {
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  export type Encoded = Holds.Encoded | Grew.Encoded | Fell.Encoded | Clean.Encoded
}

/**
 * How a file with `now` places stands against `ledger`; none when the ledger does not name it.
 *
 * **Example** (Recognizing a finding count that increased)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { Standing } from "./ledger.ts"
 * import { standingOf } from "./ledger.ts"
 *
 * standingOf({ "a.ts": 3 }, { file: "a.ts", now: 4 }) // => O.some(Standing.cases.Grew.make({ now: 4, held: 3 }))
 * ```
 */
export const standingOf: {
  (at: { readonly file: string; readonly now: number }): (ledger: Ledger) => O.Option<Standing>
  (ledger: Ledger, at: { readonly file: string; readonly now: number }): O.Option<Standing>
} = dual(2, (ledger: Ledger, at: { readonly file: string; readonly now: number }): O.Option<Standing> =>
  O.map(R.get(ledger, at.file), (held): Standing => {
    if (at.now === 0) return Standing.cases.Clean.make({})
    if (at.now > held) return Standing.cases.Grew.make({ now: at.now, held })
    if (at.now < held) return Standing.cases.Fell.make({ now: at.now, held })
    return Standing.cases.Holds.make({})
  })
)

/** The files a ledger names, in order. */
export const ledgerFiles = (ledger: Ledger): ReadonlyArray<string> => A.sort(R.keys(ledger), Order.String)

/**
 * What a standing says, as the words after the file's name, for the list named `listName`; none when it holds.
 *
 * **Example** (Explaining an allowance that can be removed)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { Standing } from "./ledger.ts"
 * import { standingWords } from "./ledger.ts"
 *
 * standingWords(Standing.cases.Clean.make({}), "dualListed") // => O.some("is listed in dualListed but breaks the rule no more: take its line off")
 * ```
 */
export const standingWords: {
  (listName: string): (standing: Standing) => O.Option<string>
  (standing: Standing, listName: string): O.Option<string>
} = dual(2, (standing: Standing, listName: string): O.Option<string> =>
  Standing.match(standing, {
    Holds: () => O.none(),
    Clean: () => O.some(`is listed in ${listName} but breaks the rule no more: take its line off`),
    Grew: ({ held, now }) =>
      O.some(
        `breaks the rule in ${now} places, more than the ${held} ${listName} holds it to: a listed file may only lose places. Fix the new ones`
      ),
    Fell: ({ held, now }) =>
      O.some(
        `breaks the rule in ${now} places, fewer than the ${held} ${listName} holds it to: lower its number to ${now}`
      )
  })
)

/**
 * A law's ledger, as each package keeps its part: `ledgers/<law>.json` in the folder of the package whose files it
 * counts, and at the root for a file of no package (goals/merge-conflicts, step 4; Benjamin, 2026-11-29: "Root
 * ledgers/<law>.json"). Two lanes in different packages never write the same ledger file. A law names its ledger by
 * this path, the one every package's part has under its own folder.
 *
 * **Example** (Locating the workspace ledger for a law)
 *
 * ```ts
 * import { ledgerShard } from "./ledger.ts"
 *
 * ledgerShard("waits") // => "ledgers/waits.json"
 * ```
 */
export const ledgerShard = (law: string): string => `ledgers/${law}.json`

/**
 * A root ledger's path, ledgers/<law>.json, read for its law
 *
 * **Details**
 *
 * A root ledger's path, read for its law: `block-files` of `ledgers/block-files.json`; encoded, `ledgerShard` of the law.
 *
 * @example S.decodeOption(LedgerShard)("ledgers/block-files.json") // Some("block-files")
 * @category models
 */
export const LedgerShard = S.String.check(
  S.isPattern(/^ledgers\/.+\.json$/, { expected: "a path of the form ledgers/<law>.json" })
).pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform((shard: string) =>
      Str.slice("ledgers/".length, shard.length - ".json".length)(shard)
    ),
    encode: SchemaGetter.transform(ledgerShard)
  }),
  $I.annotate("LedgerShard", { description: "A root ledger's path, ledgers/<law>.json, read for its law" })
)

export type LedgerShard = typeof LedgerShard.Type

export declare namespace LedgerShard {
  /**
   * The encoded value of `LedgerShard`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * A committed ledger part, taken apart
 *
 * **Details**
 *
 * One committed ledger part, taken apart: the package folder it is kept under (none at the root) and its file's name.
 *
 * @category models
 */
export class LedgerPartParts extends S.Opaque<LedgerPartParts, { readonly brand: unique symbol }>()(
  S.Struct({
    folder: S.Option(S.String).pipe(
      S.annotateKey({ description: "The folder the ledgers folder is in, from the root; none for the root's" })
    ),
    name: S.String.pipe(S.annotateKey({ description: "The part's file name, such as block-files.json" }))
  }).pipe($I.annotate("LedgerPartParts", { description: "A committed ledger part, taken apart" }))
) {}

export declare namespace LedgerPartParts {
  /**
   * The encoded value of `LedgerPartParts`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly folder: O.Option<string>
    readonly name: string
  }
}

/** A ledger part's path taken apart, once its form is checked: the name last, the `ledgers` folder before it. */
const ledgerPartOf = (path: string): LedgerPartParts.Encoded => {
  const segments = Str.split("/")(path)
  return {
    folder: O.liftPredicate(A.join(A.dropRight(segments, 2), "/"), Str.isNonEmpty),
    name: A.lastNonEmpty(segments)
  }
}

/**
 * A committed ledger part's path, taken apart
 *
 * **Details**
 *
 * A path in a committed tree that is a ledger part, at the root (`ledgers/<name>.json`) or under a folder
 * (`<folder>/ledgers/<name>.json`), decoded into that folder and name; encoded, the path as written.
 *
 * @example S.decodeOption(LedgerPart)("packages/review/ledgers/words.json") // Some({ folder: Some("packages/review"), name: "words.json" })
 * @category models
 */
export const LedgerPart = S.String.check(
  S.isPattern(/^(?:.+\/)?ledgers\/[^/]+\.json$/, { expected: "a path of the form [<folder>/]ledgers/<name>.json" })
).pipe(
  S.decodeTo(LedgerPartParts, {
    decode: SchemaGetter.transform(ledgerPartOf),
    encode: SchemaGetter.transform(({ folder, name }: LedgerPartParts.Encoded) =>
      O.match(folder, { onNone: () => `ledgers/${name}`, onSome: (head) => `${head}/ledgers/${name}` })
    )
  }),
  $I.annotate("LedgerPart", { description: "A committed ledger part's path, taken apart" })
)

export type LedgerPart = typeof LedgerPart.Type

export declare namespace LedgerPart {
  /**
   * The encoded value of `LedgerPart`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * The folders of the packages a ledger is kept in, from the files git lists: each folder under `apps/` or `packages/`
 * that holds a `package.json`, so a vendored package's own `package.json` makes no ledger of its own.
 */
export const packageFolders = (files: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.sort(
    A.flatMap(files, (file) =>
      (Str.startsWith("apps/")(file) || Str.startsWith("packages/")(file)) && Str.endsWith("/package.json")(file)
        ? [Str.slice(0, file.length - "/package.json".length)(file)]
        : []
    ),
    Order.String
  )

/**
 * The part of the ledger `shard` that lists `file`: the one in the deepest package whose folder holds the file, or
 * the root's.
 *
 * **Example** (Routing a source file to its package ledger)
 *
 * ```ts
 * import { shardFor } from "./ledger.ts"
 *
 * shardFor({ shard: "ledgers/waits.json", packages: ["packages/x"] })("packages/x/src/a.ts") // => "packages/x/ledgers/waits.json"
 * ```
 */
export const shardFor =
  (at: { readonly shard: string; readonly packages: ReadonlyArray<string> }) =>
  (file: string): string =>
    O.match(A.last(A.filter(at.packages, (folder) => Str.startsWith(`${folder}/`)(file))), {
      onNone: () => at.shard,
      onSome: (folder) => `${folder}/${at.shard}`
    })

/** Whether `file` is a part of the ledger `shard`: the root's, or one at a package's folder. */
const isShardOf =
  (at: { readonly shard: string; readonly packages: ReadonlyArray<string> }) =>
  (file: string): boolean =>
    file === at.shard ||
    (Str.endsWith(`/${at.shard}`)(file) &&
      A.contains(at.packages, Str.slice(0, file.length - at.shard.length - 1)(file)))

/** The parts of one ledger found in a tree: each part's path and text, and the package folders of that tree. */
export interface LedgerParts {
  readonly packages: ReadonlyArray<string>
  readonly parts: ReadonlyArray<{ readonly path: string; readonly text: string }>
}

/**
 * The parts of the ledger `shard` under the checkout at `root`, as git would commit them (tracked or new, not
 * ignored); a sentence when git could not list the files.
 *
 * @category programs
 */
export const ledgerPartsIn = Effect.fn("ledger.ledgerPartsIn")(function* (at: {
  readonly root: string
  readonly shard: string
}): Effect.fn.Return<Result.Result<LedgerParts, string>, RepoError, Repo> {
  const repo = yield* Repo
  const listed = yield* repo.run(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--deduplicate"],
    { cwd: at.root }
  )
  // A tree git does not hold (a copy, a test's folder) is read from its workspaces: the root's part and each one's.
  const known = listed.code === 0 ? [] : yield* repo.workspaces
  const workspaces = A.map(known, (workspace) => `${repo.relative(workspace.dir, at.root)}/package.json`)
  const entries = yield* readEntries(listed.stdout)
  const files =
    listed.code === 0
      ? entries
      : [
          at.shard,
          ...workspaces,
          ...A.map(
            workspaces,
            (manifest) => `${Str.slice(0, manifest.length - "package.json".length)(manifest)}${at.shard}`
          )
        ]
  const packages = packageFolders(files)
  const paths = A.sort(A.filter(files, isShardOf({ shard: at.shard, packages })), Order.String)
  const parts = yield* Effect.forEach(
    paths,
    Effect.fnUntraced(function* (
      path: string
    ): Effect.fn.Return<ReadonlyArray<{ readonly path: string; readonly text: string }>, RepoError> {
      const full = repo.join(at.root, path)
      // A part git still lists but the working tree has deleted is no part.
      if (!(yield* repo.exists(full))) return []
      return [{ path, text: yield* repo.text(full) }]
    }),
    { concurrency: 1 }
  )
  return Result.succeed<LedgerParts>({ packages, parts: A.flatten(parts) })
})

const ledgerPathsAt = Effect.fn("ledger.ledgerPathsAt")(function* (at: {
  readonly commit: string
  readonly shard: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const tree = yield* repo.run("git", ["ls-tree", "-r", "-z", "--name-only", at.commit])
  if (tree.code !== 0) {
    return yield* RepoError.make({
      path: at.shard,
      message: `could not read the ledger tree at ${at.commit}: git ls-tree failed (${Str.trim(tree.stderr)})`
    })
  }
  const files = yield* readEntries(tree.stdout)
  return A.filter(files, isShardOf({ shard: at.shard, packages: packageFolders(files) }))
})

/**
 * The parts of the ledger `shard` at `commit`, each path with its text, including the former location of a
 * standalone ledger before it was split into package shards.
 */
const ledgerPartsAt = Effect.fn("ledger.ledgerPartsAt")(function* (at: {
  readonly commit: string
  readonly shard: string
}): Effect.fn.Return<ReadonlyArray<{ readonly path: string; readonly text: string }>, RepoError, Repo> {
  const repo = yield* Repo
  const paths = yield* ledgerPathsAt(at)
  return yield* Effect.forEach(
    paths,
    Effect.fnUntraced(function* (
      path: string
    ): Effect.fn.Return<{ readonly path: string; readonly text: string }, RepoError> {
      const shown = yield* repo.run("git", ["show", `${at.commit}:${path}`])
      if (shown.code !== 0) {
        return yield* RepoError.make({
          path,
          message: `could not read the ledger at ${at.commit}: git show failed (${Str.trim(shown.stderr)})`
        })
      }
      return { path, text: shown.stdout }
    }),
    { concurrency: 1 }
  )
})

/**
 * One ledger from its parts: each part decoded by `decode`, and each file listed in the part of its own package. A
 * sentence names the first part that is not a ledger (`what` says what one holds) or the first file listed in another
 * package's part.
 *
 * @category getters
 */
export const joinParts =
  <V>(read: { readonly decode: (text: string) => O.Option<Readonly<Record<string, V>>>; readonly what: string }) =>
  (at: { readonly shard: string } & LedgerParts): Result.Result<Readonly<Record<string, V>>, string> => {
    let joined: Readonly<Record<string, V>> = {}
    for (const part of at.parts) {
      const decoded = read.decode(part.text)
      if (O.isNone(decoded)) return Result.fail(`${part.path} is not a ledger: ${read.what}`)
      for (const [file, value] of R.toEntries(decoded.value)) {
        const own = shardFor(at)(file)
        if (own !== part.path)
          return Result.fail(`${file}  is in ${part.path} but is a file of another package: move its line to ${own}`)
        joined = { ...joined, [file]: value }
      }
    }
    return Result.succeed(joined)
  }

/** A ledger as its JSON file holds it: each file with its line, a number of places or a carried line. */
const LedgerJson = S.fromJsonString(S.Record(S.String, LedgerLine))

/** What one part of a ledger holds, in words. */
const ledgerWhat =
  'an object of files, each with a number of places, one at least, or { "places": n, "from": [the files on main they came from] }'

/** Decodes one part of a ledger, each line as written; a key a carried line does not have makes it no ledger. */
const decodeLines = (text: string): O.Option<LedgerLines> =>
  S.decodeOption(LedgerJson, { onExcessProperty: "error" })(text)

/** Decodes one part of a ledger: each file's number of places. */
const decodeLedger = (text: string): O.Option<Ledger> => O.map(decodeLines(text), R.map(placesOf))

/** The carried lines of a ledger: each file with the files its places came from. */
const carriedOf = (lines: LedgerLines): Readonly<Record<string, Carried["from"]>> =>
  R.filterMap(
    lines,
    LedgerLine.match({
      Plain: () => Result.failVoid,
      Carried: (line) => Result.succeed(line.from)
    })
  )

/** A string as JSON writes it, quoted. */
const JsonString = S.fromJsonString(S.String)

/** The width the formatter keeps a line to (`.oxfmtrc.json`, `printWidth`). */
const printWidth = 120

/**
 * One line of a part as the formatter (oxfmt) leaves it: `  "file": n`, or a carried line's object on lines of its
 * own with its `from` on one line while that fits the width, else a path a line.
 */
const lineText = Effect.fnUntraced(function* (at: {
  readonly file: string
  readonly line: LedgerLine
}): Effect.fn.Return<string, RepoError> {
  const { file, line } = at
  const quote = (text: string) =>
    S.encodeEffect(JsonString)(text).pipe(
      Effect.mapError((cause) => RepoError.make({ path: file, message: cause.message }))
    )
  const key = yield* quote(file)
  return yield* LedgerLine.match(line, {
    Plain: ({ places }) => Effect.succeed(`  ${key}: ${places}`),
    Carried: ({ places, from }) =>
      Effect.map(Effect.forEach(from, quote, { concurrency: 1 }), (paths) => {
        const flat = `    "from": [${A.join(paths, ", ")}]`
        const listed =
          flat.length <= printWidth
            ? flat
            : `    "from": [\n${A.join(
                A.map(paths, (path) => `      ${path}`),
                ",\n"
              )}\n    ]`
        return `  ${key}: {\n    "places": ${places},\n${listed}\n  }`
      })
  })
})

/**
 * Writes the ledger `shard` as each package's part: a file in the part of its own package, in name order, a file at
 * no place left out, and a part left with no file removed, each in the formatter's layout; a ledger with no file left
 * is its root part alone, `{}`, so main holds it at nothing. A carried line keeps its
 * `from` until main lists its file; then the `from` has done its work and the line is written as its number alone. What
 * it says is each part it wrote or removed.
 *
 * @category programs
 */
export const writeLedger = Effect.fn("ledger.writeLedger")(function* (at: {
  readonly shard: string
  readonly ledger: Ledger
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const found = yield* ledgerPartsIn({ root: repo.root, shard: at.shard })
  if (Result.isFailure(found)) return yield* RepoError.make({ path: at.shard, message: found.failure })
  const partOf = shardFor({ shard: at.shard, packages: found.success.packages })
  const onMain = yield* linesOnMain(at.shard)
  // A carried line keeps its from while main does not list its file: only its number is the writer's.
  const carried = R.filter(
    Result.match(joinParts({ decode: decodeLines, what: ledgerWhat })({ shard: at.shard, ...found.success }), {
      onFailure: (): Readonly<Record<string, Carried["from"]>> => ({}),
      onSuccess: carriedOf
    }),
    (_, file: string) => !O.exists(onMain, (lines) => R.has(lines, file))
  )
  const files = A.filter(ledgerFiles(at.ledger), (file) => O.exists(R.get(at.ledger, file), (n) => n > 0))
  // A ledger worked down to nothing keeps its root part, `{}`: main then holds it at nothing, where a ledger with no
  // part would let the next change's ledger come in whole.
  const wanted = A.isReadonlyArrayEmpty(files) ? [at.shard] : A.dedupe(A.map(files, partOf))
  const written = yield* Effect.forEach(
    wanted,
    Effect.fnUntraced(function* (part: string): Effect.fn.Return<string, RepoError> {
      const lines = yield* Effect.forEach(
        A.filter(files, (file) => partOf(file) === part),
        (file) => {
          const places = O.getOrElse(R.get(at.ledger, file), () => 0)
          return lineText({
            file,
            line: O.match(R.get(carried, file), {
              onNone: (): LedgerLine => Plain.make({ places }),
              onSome: (from): LedgerLine => Carried.make({ places, from })
            })
          })
        },
        { concurrency: 1 }
      )
      const text = A.isReadonlyArrayEmpty(lines) ? "{}\n" : `{\n${A.join(lines, ",\n")}\n}\n`
      const full = repo.join(repo.root, part)
      const now = yield* repo.exists(full)
      if (now && (yield* repo.text(full)) === text) return ""
      yield* repo.write(full, text)
      return part
    }),
    { concurrency: 1 }
  )
  const emptied = A.filter(found.success.parts, (part) => !A.contains(wanted, part.path))
  yield* Effect.forEach(emptied, (part) => repo.remove(repo.join(repo.root, part.path)), { concurrency: 1 })
  return A.appendAll(
    A.filter(written, Str.isNonEmpty),
    A.map(emptied, (part) => part.path)
  )
})

/**
 * Reads the ledger `path` (`ledgerShard`: every package's part of it) under another checkout's `root` (an edit hook
 * reads the ledger of the checkout the file is in, which need not be the one the command runs from): the ledger, or a
 * sentence that says why it could not be read. A ledger with no part lists no file.
 *
 * @category programs
 */
export const readLedgerIn = Effect.fn("ledger.readLedgerIn")(function* (at: {
  readonly root: string
  readonly path: string
}): Effect.fn.Return<Result.Result<Ledger, string>, RepoError, Repo> {
  const found = yield* ledgerPartsIn({ root: at.root, shard: at.path })
  return Result.flatMap(found, (parts) =>
    joinParts({ decode: decodeLedger, what: ledgerWhat })({ shard: at.path, ...parts })
  )
})

/**
 * Reads the ledger at `path` (from the root): the ledger, or a sentence that says why it could not be read.
 *
 * @category programs
 */
export const readLedger = Effect.fn("ledger.readLedger")(function* (
  path: string
): Effect.fn.Return<Result.Result<Ledger, string>, RepoError, Repo> {
  const repo = yield* Repo
  return yield* readLedgerIn({ root: repo.root, path })
})

/** The commit `main` is at: `origin/main`, else `main`; none when neither is there. */
const mainCommit = Effect.fn("ledger.mainCommit")(function* (): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const asked = yield* Effect.forEach(
    ["origin/main", "main"],
    (ref) => repo.run("git", ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]),
    { concurrency: 1 }
  )
  const found = A.findFirst(asked, (answer) => answer.code === 0)
  return yield* Effect.transposeOption(O.map(found, (answer) => readLine(answer.stdout)))
})

/** One commit, by what git answers for a revision; none when it names none. */
const commitOf = Effect.fn("ledger.commitOf")(function* (
  revision: string
): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["rev-parse", "--verify", "--quiet", `${revision}^{commit}`])
  if (answer.code !== 0) return O.none<string>()
  return yield* Effect.asSome(readLine(answer.stdout))
})

/**
 * The commit a ledger is compared with: where this branch left main (the merge base of HEAD and main), so a branch
 * cut before main lowered a number is not refused for main's later work; and on the branch `main` itself, the commit
 * before HEAD (its first parent), so a number raised in a push straight to main is seen.
 */
const baseCommit = Effect.fn("ledger.baseCommit")(function* (
  main: string
): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const mergeBase = Effect.fn("ledger.mergeBase")(function* (
    other: string
  ): Effect.fn.Return<O.Option<string>, RepoError> {
    const merged = yield* repo.run("git", ["merge-base", "HEAD", other])
    if (merged.code !== 0) return O.none<string>()
    return yield* Effect.asSome(readLine(merged.stdout))
  })
  const branch = yield* repo.run("git", ["symbolic-ref", "--quiet", "--short", "HEAD"])
  const branchName = yield* readLine(branch.stdout)
  const onMain = branch.code === 0 && branchName === "main"
  const before = yield* pushBase()
  const pushedFrom = yield* O.match(before, { onNone: () => Effect.succeedNone, onSome: commitOf })
  if (O.isSome(pushedFrom)) return yield* mergeBase(pushedFrom.value)
  if (!onMain) return yield* mergeBase(main)
  const head = yield* commitOf("HEAD")
  // Locally on main: what origin/main holds, when HEAD is ahead of it; else the commit before HEAD.
  return O.exists(head, (commit) => commit === main) ? yield* commitOf("HEAD^1") : yield* mergeBase(main)
})

/** A commit CI names for a push: some text, and not git's all-zeros name for a push that made the branch. */
const PushedCommit = S.String.check(
  S.isNonEmpty(),
  S.makeFilter((commit: string) => !/^0+$/.test(commit), { expected: "a commit, not all zeros" })
)

/**
 * The commit CI names for a push (`LEDGER_BASE`: the last passing push, else on main the push's `before`, or where
 * one of them and HEAD meet; see the head of this file); none in a pull request's run, locally, for a push that made
 * the branch (all zeros), or when it is "".
 */
const pushBase = Effect.fn("ledger.pushBase")(function* (): Effect.fn.Return<O.Option<string>, never> {
  return yield* Config.schema(PushedCommit, "LEDGER_BASE")
    .pipe(Config.option)
    .parse(ConfigProvider.fromEnv())
    .pipe(Effect.orElseSucceed(() => O.none<string>()))
})

/**
 * Why the commit CI names for a push cannot be the base, when it cannot: not fetched, or not in HEAD's history (a
 * force push). Then nothing is compared with it, and the law says so rather than taking another base in silence.
 */
const pushBaseProblem = Effect.fn("ledger.pushBaseProblem")(function* (
  path: string
): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const named = yield* pushBase()
  if (O.isNone(named)) return O.none<string>()
  const commit = yield* commitOf(named.value)
  if (O.isNone(commit)) {
    return O.some(
      `${path} could not be compared: LEDGER_BASE names ${named.value}, which is not in this checkout. Fetch it, so a number that rose since is seen`
    )
  }
  const ancestor = yield* repo.run("git", ["merge-base", "--is-ancestor", commit.value, "HEAD"])
  return ancestor.code === 0
    ? O.none<string>()
    : O.some(
        `${path} could not be compared: LEDGER_BASE names ${named.value}, which is not in HEAD's history (was the branch pushed with --force?). Compare it by hand against main, and run this again with LEDGER_BASE set to a commit HEAD holds`
      )
})

/**
 * Each file renamed since `base`, by its name now, with the name it had there (git's own finding of a rename); what
 * git said when it could not answer.
 */
const renamedSince = Effect.fn("ledger.renamedSince")(function* (
  base: string
): Effect.fn.Return<Result.Result<Readonly<Record<string, string>>, string>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["diff", "--name-status", "-M", "-z", base])
  if (answer.code !== 0) return Result.fail(`git diff --name-status -M ${base} failed (${Str.trim(answer.stderr)})`)
  const renames = yield* readRenames(answer.stdout)
  return Result.succeed(R.fromEntries(A.map(renames, ({ from, to }) => [to, from] as const)))
})

/** What a file held where this branch's base is, or why that could not be read. */
const AtBase = S.TaggedUnion({
  Refused: { problem: S.String.pipe(S.annotateKey({ description: "Why the comparison was refused" })) },
  NoBase: {},
  Found: {
    text: S.OptionFromOptionalKey(
      S.String.pipe(S.annotateKey({ description: "Ledger text when present in the base commit" }))
    ),
    renamed: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Current paths mapped to their old names" })
    ),
    retaken: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Moved paths whose old names are in use again" })
    ),
    commit: S.String.pipe(S.annotateKey({ description: "The base commit used for comparison" }))
  }
}).pipe(
  $I.annotate("AtBase", {
    description: "The result of looking up a ledger and rename information at the comparison base"
  })
)
type AtBase = typeof AtBase.Type
export type { AtBase }

/** Identifies each comparison outcome. */
export const atBaseIs = AtBase.guards

/** A comparison with no base commit. */
export const noBase = AtBase.cases.NoBase.make({})

/**
 * The file at `path` as it stood at this branch's base (where it left main; on a push, the commit CI names), with
 * what was renamed since: the part of a ledger's comparison that does not depend on its shape, for a law that keeps a
 * list of its own kind (`Defaults.check.ts`). `listed` is the files the law reads now: a move whose old name is one of
 * them is no rename here.
 *
 * @category programs
 */
export const atBase: {
  (listed: ReadonlyArray<string>): (path: string) => Effect.Effect<AtBase, RepoError, Repo>
  (path: string, listed: ReadonlyArray<string>): Effect.Effect<AtBase, RepoError, Repo>
} = dual(
  2,
  Effect.fn("ledger.atBase")(function* (
    path: string,
    listed: ReadonlyArray<string>
  ): Effect.fn.Return<AtBase, RepoError, Repo> {
    const repo = yield* Repo
    const problem = (said: string) => AtBase.cases.Refused.make({ problem: said })
    const main = yield* mainCommit()
    if (O.isNone(main)) {
      return problem(
        `${path} could not be compared with main: neither origin/main nor main is here. Fetch it (git fetch origin main), so a number that rose is seen`
      )
    }
    const shallow = yield* repo.run("git", ["rev-parse", "--is-shallow-repository"])
    const shallowSaid = yield* readLine(shallow.stdout)
    if (shallowSaid === "true") {
      return problem(
        `${path} could not be compared with main: the checkout is shallow, so where this branch left main may be missing. Fetch main's history (git fetch --unshallow origin main), so a number that rose is seen`
      )
    }
    const unfit = yield* pushBaseProblem(path)
    if (O.isSome(unfit)) return problem(unfit.value)
    const base = yield* baseCommit(main.value)
    // HEAD with no main in its history and no parent of its own: there is nothing to compare with.
    if (O.isNone(base)) {
      return noBase
    }
    // Whether the ledger was there is git's answer about the base's tree; a read that fails is said, never taken for a
    // ledger that was not there, which would let a number rise unchecked.
    const unread = Effect.fnUntraced(function* (failed: {
      readonly step: string
      readonly said: string
    }): Effect.fn.Return<AtBase> {
      const said = yield* readLine(failed.said)
      return problem(
        `${path} could not be compared with main: ${failed.step} failed (${said}). Repair the checkout (git fsck names what is missing), so a number that rose is seen`
      )
    })
    const there = yield* repo.run("git", ["ls-tree", "-z", "--name-only", base.value, "--", path])
    if (there.code !== 0) return yield* unread({ step: `git ls-tree ${base.value} -- ${path}`, said: there.stderr })
    let text = O.none<string>()
    if (Str.isNonEmpty(there.stdout)) {
      const shown = yield* repo.run("git", ["show", `${base.value}:${path}`])
      if (shown.code !== 0) return yield* unread({ step: `git show ${base.value}:${path}`, said: shown.stderr })
      text = O.some(shown.stdout)
    }
    // A move lends its old name's number only while nothing is at the old name: a file there (new, or the old one kept)
    // keeps that number, so the moved file does not borrow it too. git's answer differs by tree (a move with a new file
    // at the old name is a rename while the new file is untracked, and a change of the old file once both are
    // committed), so the rename is checked against the files the law lists, and both trees hold the moved file to
    // nothing. The law's list, not the disk: a stray file git ignores, or the old name of a move that only changed case
    // on a disk that ignores case, is no file of the law's and takes nothing.
    const renames = yield* renamedSince(base.value)
    if (Result.isFailure(renames)) {
      return problem(
        `${path} could not be compared with main: ${renames.failure}, so a file renamed since is not known. Repair the checkout (git fsck names what is missing), so a number that rose is seen`
      )
    }
    const found = renames.success
    const isRetaken = (was: string) => A.contains(listed, was)
    return AtBase.cases.Found.make({
      text,
      renamed: R.filter(found, (was) => !isRetaken(was)),
      retaken: R.filter(found, isRetaken),
      commit: base.value
    })
  })
)

/**
 * The ledger `shard` as it stood at `commit`, every part joined and decoded by `decode`, wherever each part was then
 * (before step 4 a law's whole ledger was one part, in the CLI's folder): none when no part was there, a sentence
 * when a part was not a ledger.
 *
 * @category programs
 */
export const joinedAt = <V>(decode: (text: string) => O.Option<Readonly<Record<string, V>>>) =>
  Effect.fn("ledger.joinedAt")(function* (at: {
    readonly commit: string
    readonly shard: string
  }): Effect.fn.Return<Result.Result<O.Option<Readonly<Record<string, V>>>, string>, RepoError, Repo> {
    const parts = yield* ledgerPartsAt(at)
    if (A.isReadonlyArrayEmpty(parts)) return Result.succeed(O.none())
    let joined: Readonly<Record<string, V>> = {}
    for (const part of parts) {
      const decoded = decode(part.text)
      if (O.isNone(decoded)) return Result.fail(`${part.path} on main is not a ledger, so nothing could be compared`)
      joined = { ...joined, ...decoded.value }
    }
    return Result.succeed(O.some(joined))
  })

/**
 * The lines of the ledger `shard` where HEAD left main (their merge base; HEAD itself on main once it is there): what
 * tells a carried line that has merged from one still on its way. It is not the comparison's base, which on a push is
 * the branch's last passing push, where a line carried earlier on the branch is listed already. None when main or the
 * ledger is not there.
 */
const linesOnMain = Effect.fn("ledger.linesOnMain")(function* (
  shard: string
): Effect.fn.Return<O.Option<LedgerLines>, RepoError, Repo> {
  const left = yield* leftMain()
  if (O.isNone(left)) return O.none<LedgerLines>()
  const joined = yield* joinedAt(decodeLines)({ commit: left.value, shard })
  return Result.getOrElse(joined, () => O.none<LedgerLines>())
})

/**
 * Whether the current tip of main holds any part of the ledger, including an empty shard.
 * An initial write requires a readable main tip and tree.
 *
 * @category programs
 */
export const ledgerOnMain = Effect.fn("ledger.ledgerOnMain")(function* (
  shard: string
): Effect.fn.Return<boolean, RepoError, Repo> {
  const repo = yield* Repo
  for (const ref of ["refs/remotes/origin/main", "refs/heads/main"]) {
    const there = yield* repo.run("git", ["show-ref", "--exists", ref])
    if (there.code === 2) continue
    const commit = there.code === 0 ? yield* commitOf(ref) : O.none<string>()
    if (O.isNone(commit) || Str.isEmpty(commit.value)) {
      return yield* RepoError.make({ path: shard, message: `could not read the current main tip at ${ref}` })
    }
    const paths = yield* ledgerPathsAt({ commit: commit.value, shard })
    return A.isReadonlyArrayNonEmpty(paths)
  }
  return yield* RepoError.make({
    path: shard,
    message: "could not read main: fetch origin/main before writing its first ledger"
  })
})

/** Where HEAD left main: their merge base, HEAD itself on main once it is there; none when main is not here. */
const leftMain = Effect.fn("ledger.leftMain")(function* (): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const main = yield* mainCommit()
  if (O.isNone(main)) return O.none<string>()
  const merged = yield* repo.run("git", ["merge-base", "HEAD", main.value])
  if (merged.code !== 0) return O.none<string>()
  return yield* Effect.asSome(readLine(merged.stdout))
})

/**
 * How the ledger `path` stands against the rules its law hands (`readsAgainst`): its marker in the tree, against the
 * marker at the one commit the ledger is compared with. Without `LEDGER_BASE` that is where the branch left main, so
 * every check of the change that adds a rule may rise against main, and so may main's own check of its merge, against
 * the commit before; with one (a push to main or a release branch), it is the commit CI names alone, so a base that
 * holds the marker lets nothing rise, whatever main holds, and the push after the one that rose rises no further. A
 * base that could not be read has nothing to rise against. A law whose ledger has no part in the tree and no marker
 * holds: it lists nothing, so nothing can rise.
 */
const readsStandingOf = Effect.fn("ledger.readsStandingOf")(function* (at: {
  readonly path: string
  readonly rules: A.NonEmptyReadonlyArray<string>
  readonly base: AtBase
  readonly listing: boolean
}): Effect.fn.Return<ReadsStanding, RepoError, Repo> {
  const repo = yield* Repo
  const file = ledgerReadsFile(at.path)
  const full = repo.join(repo.root, file)
  const there = yield* repo.exists(full)
  if (!there && !at.listing) return ReadsStanding.cases.Holds.make({})
  const now = there ? yield* Effect.asSome(repo.text(full)) : O.none<string>()
  const commits = atBaseIs.Found(at.base) ? A.of(at.base.commit) : []
  const bases = yield* Effect.forEach(
    commits,
    Effect.fnUntraced(function* (commit: string): Effect.fn.Return<O.Option<string>, RepoError> {
      const shown = yield* repo.run("git", ["show", `${commit}:${file}`])
      return shown.code === 0 ? O.some(shown.stdout) : O.none<string>()
    }),
    { concurrency: 1 }
  )
  return readsAgainst({ path: at.path, rules: at.rules, now, bases })
})

/**
 * What the ledger `path` (`ledgerShard`), as it is now (`now`), says against the files there are and against the
 * same ledger at the branch's base, each as one sentence naming the part a file is listed in: an entry for a file
 * that is not there, a file the base does not list, a number above the base's, a carried line whose sources the base
 * does not list or that holds more than they held there (`carriedAgainst`), a `from` kept on a line main lists that
 * this change has changed, and why the base could not be read. A law of several rules hands them as `rules`: their
 * names in the order they joined it, and the places each finds in each file now (`places`, rule to file to places).
 * Its marker is held to the names (`readsAgainst`), and while the ledger rises for the rules a base was not written
 * for, those rules' places in a file may join it and nothing else: a file at no more than the base's number and the
 * new rules' places now, a file the base does not list at no more than the new rules' places, and carried lines at no
 * more than their sources and the new rules' places in them. The rules the base reads stay capped, since the ledger
 * held every place they found there and the law refuses a number that is not its file's places.
 * With `keySeparator: "#@"`, Git renames the file part of each key and carries preserve the tag suffix.
 *
 * @category programs
 */
export const ledgerAgainst = Effect.fn("ledger.ledgerAgainst")(function* (input: {
  readonly path: string
  readonly now: Ledger
  readonly files: ReadonlyArray<string>
  readonly keySeparator?: "#@"
  readonly rules?: {
    readonly names: A.NonEmptyReadonlyArray<string>
    readonly places: Readonly<Record<string, Readonly<Record<string, number>>>>
  }
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const keys = ledgerFiles(input.now)
  const here = yield* ledgerPartsIn({ root: repo.root, shard: input.path })
  const partOf = shardFor({
    shard: input.path,
    packages: Result.match(here, { onFailure: () => [], onSuccess: (parts) => parts.packages })
  })
  // The carried lines, by the files the caller holds to the ledger: a part that is not a ledger was said by its reader.
  const carried: Readonly<Record<string, Carried["from"]>> = R.filter(
    Result.match(
      Result.flatMap(here, (parts) =>
        joinParts({ decode: decodeLines, what: ledgerWhat })({ shard: input.path, ...parts })
      ),
      { onFailure: (): Readonly<Record<string, Carried["from"]>> => ({}), onSuccess: carriedOf }
    ),
    (_, file: string) => R.has(input.now, file)
  )
  const base = yield* atBase(input.path, input.files)
  const keyParts = (key: string): readonly [file: string, suffix: string] =>
    input.keySeparator === undefined
      ? [key, ""]
      : O.match(Str.lastIndexOf(input.keySeparator)(key), {
          onNone: (): readonly [string, string] => [key, ""],
          onSome: (at): readonly [string, string] => [Str.slice(0, at)(key), Str.slice(at)(key)]
        })
  const isListed = (key: string): boolean => A.contains(input.files, keyParts(key)[0])
  const wrongTag =
    input.keySeparator === undefined
      ? []
      : A.flatMap(R.toEntries(carried), ([key, from]) =>
          A.flatMap(from, (source) =>
            keyParts(key)[1] === keyParts(source)[1]
              ? []
              : [`${key}  carries from ${source}: a carried place must keep the same tag`]
          )
        )
  // A law that hands its rules is held to its marker, and may rise once for a rule a base was not written for.
  const reads = yield* O.match(O.fromUndefinedOr(input.rules), {
    onNone: () => Effect.succeed<ReadsStanding>(ReadsStanding.cases.Holds.make({})),
    onSome: (rules) =>
      readsStandingOf({
        path: input.path,
        rules: rules.names,
        base,
        listing: Result.match(here, {
          onFailure: () => true,
          onSuccess: (parts) => A.isReadonlyArrayNonEmpty(parts.parts)
        })
      })
  })
  const readsSaid: ReadonlyArray<string> = ReadsStanding.guards.Refused(reads) ? reads.said : []
  // The rules the ledger rises for, and the places they find in a file now: all that may join it while it rises.
  const rising: ReadonlyArray<string> = ReadsStanding.guards.Rises(reads) ? reads.rules : []
  const placesOf = O.match(O.fromUndefinedOr(input.rules), {
    onNone: (): Readonly<Record<string, Readonly<Record<string, number>>>> => ({}),
    onSome: (rules) => rules.places
  })
  const extraOf = (file: string): number =>
    A.reduce(
      rising,
      0,
      (sum, rule) =>
        O.getOrElse(
          O.flatMap(R.get(placesOf, rule), (byFile) => R.get(byFile, file)),
          () => 0
        ) + sum
    )
  const risingFor = listed(rising)
  const law = lawOf(input.path)
  // A line whose file git sees moved to one the law reads goes with it: the moved file is held to it by its old name.
  const movedTo = R.fromEntries(
    A.filterMap(atBaseIs.Found(base) ? R.toEntries(base.renamed) : [], ([to, from]) =>
      A.contains(input.files, to) ? Result.succeed([from, to] as const) : Result.failVoid
    )
  )
  const missing = A.appendAll(
    wrongTag,
    A.map(
      A.filter(keys, (file) => !isListed(file)),
      (file) => {
        const [path, suffix] = keyParts(file)
        return O.match(
          O.map(R.get(movedTo, path), (to) => `${to}${suffix}`),
          {
            onNone: () =>
              `${file}  is in ${partOf(file)} but the law reads no file at that path (deleted, ignored or out of its reach): take its line off, so a new file at its path inherits nothing`,
            // A line already written at the new name keeps the number: the old one only goes.
            onSome: (to) =>
              R.has(input.now, to)
                ? `${file}  is in ${partOf(file)} but was moved to ${to}, which has a line of its own: take this one off`
                : `${file}  is in ${partOf(file)} but was moved to ${to}: move its line to ${to}, or take it off if ${to} breaks the rule no more`
          }
        )
      }
    )
  )
  if (atBaseIs.Refused(base)) return A.flatten([missing, [base.problem], readsSaid])
  // A base with no such ledger yet: the first one comes in whole, and nothing is compared.
  if (atBaseIs.NoBase(base)) return A.appendAll(missing, readsSaid)
  const joined = yield* joinedAt(decodeLedger)({ commit: base.commit, shard: input.path })
  if (Result.isFailure(joined)) return A.flatten([missing, [joined.failure], readsSaid])
  if (O.isNone(joined.success)) return A.appendAll(missing, readsSaid)
  const before = joined.success.value
  const oldKey =
    (key: string) =>
    (renames: Readonly<Record<string, string>>): O.Option<string> => {
      const [file, suffix] = keyParts(key)
      return O.map(R.get(renames, file), (was) => `${was}${suffix}`)
    }
  const wasOf = (file: string): string => O.getOrElse(oldKey(file)(base.renamed), () => file)
  // While the ledger rises for a rule its law newly reads, that rule's places in a file may join it, and no others.
  const moved = A.flatMap(keys, (file) => {
    const now = O.getOrElse(R.get(input.now, file), () => 0)
    const extra = extraOf(file)
    // A file renamed since then is held at what main held it under its old name.
    const was = wasOf(file)
    return O.match(R.get(before, was), {
      // A carried line the base does not list is held with its sources, below; while it rises, a line for a file the
      // law reads not at all is refused once, as missing, above.
      onNone: () =>
        R.has(carried, file) || (A.isReadonlyArrayNonEmpty(rising) && (now <= extra || !isListed(file)))
          ? []
          : [
              O.match(oldKey(file)(base.retaken), {
                onNone: () =>
                  A.isReadonlyArrayNonEmpty(rising)
                    ? `${file}  is in ${partOf(file)} but not on main, at ${now}, and the rule ${risingFor} of ${law}, which its ledger rises once for, finds ${extra} of those places: only that rule's places join the ledger. Fix the file's other places instead, or, if they came from files main lists (a split, or a move git does not see), write its line as { "places": ${now}, "from": [those files] }`
                    : `${file}  is in ${partOf(file)} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": ${now}, "from": [those files] }`,
                onSome: (old) =>
                  `${file}  is in ${partOf(file)} but not on main: it was moved from ${old}, and a file is at ${old} again, which keeps what main held there, so this one starts from nothing. Fix the file instead`
              })
            ],
      onSome: (held) =>
        now <= held + extra
          ? []
          : [
              A.isReadonlyArrayNonEmpty(rising)
                ? `${file}  is held at ${now} in ${partOf(file)}, above the ${held} main holds it to and the ${extra} ${extra === 1 ? "place" : "places"} the rule ${risingFor} of ${law}, which its ledger rises once for, finds in it: only that rule's places join the ledger, and the rest only fall`
                : `${file}  is held at ${now} in ${partOf(file)}, above the ${held} main holds it to: a number only falls`
            ]
    })
  })
  const carriedHere: Readonly<Record<string, Carried["from"]>> = R.filter(
    carried,
    (_, file: string) => !R.has(before, wasOf(file))
  )
  const sources = carriedAgainst({
    path: input.path,
    now: input.now,
    carried: carriedHere,
    before,
    renamed: R.fromEntries(A.map(keys, (key) => [key, wasOf(key)] as const)),
    partOf,
    extraOf
  })
  // A from main holds already is spent: it stays while its line is as main has it, and goes when the line changes.
  const carriedFiles = A.sort(R.keys(carried), Order.String)
  const onMain = A.isReadonlyArrayEmpty(carriedFiles) ? O.none<LedgerLines>() : yield* linesOnMain(input.path)
  const spent = A.flatMap(carriedFiles, (file) =>
    O.match(
      O.flatMap(onMain, (lines) => R.get(lines, file)),
      {
        onNone: () => [],
        onSome: (there) => {
          const now = O.getOrElse(R.get(input.now, file), () => 0)
          const from = O.getOrElse(R.get(carried, file), A.empty<string>)
          const same =
            LedgerLine.guards.Carried(there) &&
            there.places === now &&
            A.length(there.from) === A.length(from) &&
            A.every(from, (source) => A.contains(there.from, source))
          return same
            ? []
            : [
                `${file}  has a from in ${partOf(file)}, but main's ${input.path} lists ${file} already, so its from has done its work: write its number alone ("${file}": ${now})`
              ]
        }
      }
    )
  )
  return A.flatten([missing, moved, sources, spent, readsSaid])
})
