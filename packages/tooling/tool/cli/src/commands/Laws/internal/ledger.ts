/**
 * A law’s ledger counts each file’s findings in its own package. Files outside a package belong to the root.
 * The comparison refuses an increase and requires a decrease to be recorded, including removal at zero.
 *
 * **Details**
 *
 * The comparison reads every part at the base commit, including the single ledger used before package parts.
 * CI supplies a fetched ancestor in `LEDGER_BASE`; an empty value selects the usual merge base. On main, the
 * comparison uses the remote tip when ahead of it, the first parent when equal, or their merge base otherwise.
 * An unfetched base, a non-ancestor override, or a shallow checkout cannot establish a baseline. A newly introduced
 * law has no previous counts to compare. A staged rename carries the old count only if the original file has
 * given it up. Manual transfers outside the approved UI grammar migration require owner approval. For an approved split, each destination names its source files in `from`. The destinations and
 * remaining sources share one allowance. Review establishes whether the transfer is authorized. The transfer
 * record can be removed once main contains it and must be removed when that entry next changes.
 *
 * **Gotchas**
 *
 * A law that adds a rule records its ordered rule names once at the root. Only findings attributable to the
 * additional rules can increase a file’s count. Once the base records those rules, their counts can only fall. Package ledgers share that record even when a package first
 * acquires a finding on the branch. Reason-based unsafe-assertion counts and the defaults baseline follow
 * Git renames but cannot transfer counts across a split.
 *
 * @packageDocumentation
 */

// decision: root-ledger-part
// decision: ledgers-per-package
// decision: a-moved-files-ledger-entries-follow-it-and-never-grow
// decision: a-ledger-may-rise-once-when-its-law-reads-a-new-rule

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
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
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../../Cli.errors.ts"
import { readRenames } from "../../../GitAnswer.schema.ts"
import { Repo } from "../../../Repo.service.ts"
import { readEntries, readLine } from "../../../Text.schema.ts"
import { $I } from "../../../internal/identity.ts"

/**
 * Each listed file, from the root, with the number of places in it that break the rule.
 *
 * @category models
 */
export type Ledger = R.ReadonlyRecord<string, number>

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
 * @see {@link Plain.Encoded} for the `kind` and `places` fields
 * @category models
 */
export class Plain extends S.Opaque<Plain, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Plain").pipe(S.annotateKey({ description: "A line that is the file's number alone" })),
    places: Places.pipe(S.annotateKey({ description: "The places the file holds" }))
  }).pipe($I.annotate("Plain", { description: "A ledger line that is the file's number of places" }))
) {}
export declare namespace Plain {
  /**
   * The encoded form accepted by the `Plain` schema, with `places`.
   *
   * @see {@link Plain} for the schema that checks the `kind` and `places` fields
   * @category models
   */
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
 * @see {@link Carried.Encoded} for fields such as `kind` and `places`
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
  /**
   * The encoded form accepted by the `Carried` schema, with `places`, `from`.
   *
   * @see {@link Carried} for the schema that checks fields such as `kind` and `places`
   * @category models
   */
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
 * @see {@link CarriedWritten.Encoded} for the `places` and `from` fields
 * @see {@link Carried} for the line after decoding adds its kind
 * @category models
 */
export class CarriedWritten extends S.Opaque<CarriedWritten, { readonly brand: unique symbol }>()(
  S.Struct({
    places: Places.pipe(S.annotateKey({ description: "The places the file holds now" })),
    from: FromPaths.pipe(S.annotateKey({ description: "The files on main whose places this file holds now" }))
  }).pipe($I.annotate("CarriedWritten", { description: "A carried ledger line as its part writes it" }))
) {}
export declare namespace CarriedWritten {
  /**
   * The encoded form accepted by the `CarriedWritten` schema, with `places`, `from`.
   *
   * @see {@link CarriedWritten} for the schema that checks the `places` and `from` fields
   * @category models
   */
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
 * @see {@link LedgerLine.Encoded} for the input alternatives `number` and `CarriedWritten.Encoded`
 * @see {@link Carried} for the carried line after decoding
 * @see {@link CarriedWritten} for the object form stored in the ledger
 * @see {@link Plain} for the line decoded from a number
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
  }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema),
    decodeUnknownResult: S.decodeUnknownResult(schema),
    encodeResult: S.encodeResult(schema)
  }))
)
export type LedgerLine = typeof LedgerLine.Type
export declare namespace LedgerLine {
  /**
   * The encoded form accepted by the `LedgerLine` schema.
   *
   * @see {@link LedgerLine} for the schema that distinguishes the cases `number` and `CarriedWritten.Encoded`
   * @category models
   */
  export type Encoded = number | CarriedWritten.Encoded
}

/** Each listed file, from the root, with its line as written: a number, or a carried line. */
type LedgerLines = R.ReadonlyRecord<string, LedgerLine>

/** The number of places a line holds the file to. */
const placesOf = (line: LedgerLine): number => line.places

/**
 * Which rules of its law a ledger was written for
 *
 * **Details**
 *
 * Which rules a ledger covers: each rule by the name the
 * law's code gives it, in the law's order, one at least.
 *
 * @see {@link LedgerReads.Encoded} for the `reads` field
 * @category models
 */
export class LedgerReads extends S.Opaque<LedgerReads, { readonly brand: unique symbol }>()(
  S.Struct({
    reads: S.NonEmptyArray(
      S.NonEmptyString.pipe(S.annotateKey({ description: "One rule of the law, by the name its code gives it" }))
    ).pipe(S.annotateKey({ description: "The rules the ledger counts, in the law's order" }))
  }).pipe($I.annotate("LedgerReads", { description: "Which rules of its law a ledger was written for" }))
) {
  static readonly FromJson = S.fromJsonString(LedgerReads).pipe(
    withStatics((codec) => ({
      decodeUnknownResult: S.decodeUnknownResult(codec)
    }))
  )
}
export declare namespace LedgerReads {
  /**
   * The encoded form accepted by the `LedgerReads` schema, with `reads`.
   *
   * @see {@link LedgerReads} for the schema that checks the `reads` field
   * @category models
   */
  export interface Encoded {
    readonly reads: A.NonEmptyReadonlyArray<string>
  }
}

/** The marker as its file holds it: JSON, with no key but `reads`. */
const LedgerReadsJson = S.fromJsonString(LedgerReads).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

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
 * @see {@link ReadsStanding.Encoded} for the input alternatives including `Holds.Encoded` and `Rises.Encoded`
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

export type ReadsStanding = typeof ReadsStanding.Type

export declare namespace ReadsStanding {
  /**
   * Narrows `ReadsStanding` to records whose `_tag` is `"Holds"`.
   *
   * @category models
   */
  export type Holds = Extract<ReadsStanding, { readonly _tag: "Holds" }>
  /**
   * The wire representation of the `Holds` case of `ReadsStanding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Holds {
    /**
     * The `Holds` case of `ReadsStanding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Holds"
    }
  }
  /**
   * Narrows `ReadsStanding` to records whose `_tag` is `"Rises"`. Read the decoded payload from `rules`.
   *
   * @category models
   */
  export type Rises = Extract<ReadsStanding, { readonly _tag: "Rises" }>
  /**
   * The wire representation of the `Rises` case of `ReadsStanding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Rises {
    /**
     * The `Rises` case of `ReadsStanding` in its serialized form, with `rules`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Rises"
      readonly rules: A.NonEmptyReadonlyArray<string>
    }
  }
  /**
   * Narrows `ReadsStanding` to records whose `_tag` is `"Refused"`. Read the decoded payload from `said`.
   *
   * @category models
   */
  export type Refused = Extract<ReadsStanding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `ReadsStanding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `ReadsStanding` in its serialized form, with `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly said: A.NonEmptyReadonlyArray<string>
    }
  }
  /**
   * The encoded form accepted by the `ReadsStanding` schema.
   *
   * @see {@link ReadsStanding} for the schema that distinguishes the cases including `Holds.Encoded` and `Rises.Encoded`
   * @category models
   */
  export type Encoded = Holds.Encoded | Rises.Encoded | Refused.Encoded
}

/** Names as a sentence lists them: "internal", "internal and state", "a, b and c". */
const listed = (names: ReadonlyArray<string>): string =>
  A.matchRight(names, {
    onEmpty: () => "",
    onNonEmpty: (init, last) => (A.isReadonlyArrayEmpty(init) ? last : `${A.join(init, ", ")} and ${last}`)
  })

/** The law name extracted from a ledger shard. */
const lawOf = (shard: string): string => O.getOrElse(LedgerShard.decodeOption(shard), () => shard)

/**
 * What the marker of the ledger `path` says against the rules its law hands (`rules`, in the law's order): `now` is
 * the marker's text in the tree, and `bases` its text at each commit the ledger is compared with (none where it was
 * not there). No marker reads as the law's first rule alone. A marker that is not the law's list exactly is refused,
 * with the file to write; otherwise the ledger rises when a base was written for fewer rules, and holds when none was.
 * A base whose marker is no list of rules lets nothing rise.
 *
 * **Example** (Allowing only a newly introduced rule to increase the baseline)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ReadsStanding, readsAgainst } from "./ledger.ts"
 *
 * const result = readsAgainst({
 *   path: "ledgers/block-files.json", rules: ["internal", "state"],
 *   now: O.some('{ "reads": ["internal", "state"] }'), bases: [O.none()]
 * })
 * result // => ReadsStanding.cases.Rises.make({ rules: ["state"] })
 * ```
 *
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
        O.map(LedgerReadsJson.decodeOption(written, { onExcessProperty: "error" }), (marker) => marker.reads)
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
      base.pipe(
        readOf,
        O.match({
          onNone: () => A.empty<string>(),
          onSome: (was) => A.filter(input.rules, (rule) => !A.contains(was, rule))
        })
      )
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
 * **Details**
 *
 * Splitting a file with three findings into two files that each claim two exceeds the shared allowance by one.
 */
const carriedAgainst = (input: {
  readonly path: string
  readonly now: Ledger
  readonly carried: R.ReadonlyRecord<string, ReadonlyArray<string>>
  readonly before: Ledger
  readonly renamed: R.ReadonlyRecord<string, string>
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
  type Group = { readonly sources: ReadonlyArray<string>; readonly lines: ReadonlyArray<string> }
  const groups = A.reduce(lines, A.empty<Group>(), (groups, file) => {
    const sources = A.filter(A.dedupe(fromOf(file)), onMain)
    if (A.isReadonlyArrayEmpty(sources)) return groups
    const meets = (group: Group) => A.some(group.sources, (source) => A.contains(sources, source))
    const joined = A.filter(groups, meets)
    return A.append(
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
  })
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
 * @see {@link Standing.Encoded} for the input alternatives including `Holds.Encoded` and `Grew.Encoded`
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

export type Standing = typeof Standing.Type

export declare namespace Standing {
  /**
   * Narrows `Standing` to records whose `_tag` is `"Holds"`.
   *
   * @category models
   */
  export type Holds = Extract<Standing, { readonly _tag: "Holds" }>
  /**
   * The wire representation of the `Holds` case of `Standing` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Holds {
    /**
     * The `Holds` case of `Standing` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Holds"
    }
  }
  /**
   * Narrows `Standing` to records whose `_tag` is `"Grew"`.
   *
   * @category models
   */
  export type Grew = Extract<Standing, { readonly _tag: "Grew" }>
  /**
   * The wire representation of the `Grew` case of `Standing` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Grew {
    /**
     * The `Grew` case of `Standing` in its serialized form, with `now`, `held`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Grew"
      readonly now: number
      readonly held: number
    }
  }
  /**
   * Narrows `Standing` to records whose `_tag` is `"Fell"`.
   *
   * @category models
   */
  export type Fell = Extract<Standing, { readonly _tag: "Fell" }>
  /**
   * The wire representation of the `Fell` case of `Standing` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Fell {
    /**
     * The `Fell` case of `Standing` in its serialized form, with `now`, `held`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Fell"
      readonly now: number
      readonly held: number
    }
  }
  /**
   * Narrows `Standing` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<Standing, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `Standing` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `Standing` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * The encoded form accepted by the `Standing` schema.
   *
   * @see {@link Standing} for the schema that distinguishes the cases including `Holds.Encoded` and `Grew.Encoded`
   * @category models
   */
  export type Encoded = Holds.Encoded | Grew.Encoded | Fell.Encoded | Clean.Encoded
}

/**
 * How a file with `now` places stands against `ledger`; none when the ledger does not name it.
 *
 * @category getters
 */
export const standingOf: {
  /**
   * Data-last. Recognizing a finding count that increased.
   *
   * **Example** (Recognizing a finding count that increased)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Standing } from "./ledger.ts"
   * import { standingOf } from "./ledger.ts"
   *
   * standingOf({ file: "a.ts", now: 4 })({ "a.ts": 3 }) // => O.some(Standing.cases.Grew.make({ now: 4, held: 3 }))
   * ```
   */
  (at: { readonly file: string; readonly now: number }): (ledger: Ledger) => O.Option<Standing>
  /**
   * Data-first. Recognizing a finding count that increased.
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
  (ledger: Ledger, at: { readonly file: string; readonly now: number }): O.Option<Standing>
} = dual(2, (ledger: Ledger, at: { readonly file: string; readonly now: number }): O.Option<Standing> =>
  O.map(R.get(ledger, at.file), (held): Standing => {
    if (at.now === 0) return Standing.cases.Clean.make({})
    if (at.now > held) return Standing.cases.Grew.make({ now: at.now, held })
    if (at.now < held) return Standing.cases.Fell.make({ now: at.now, held })
    return Standing.cases.Holds.make({})
  })
)

/**
 * The files a ledger names, in order.
 *
 * @category getters
 */
export const ledgerFiles = (ledger: Ledger): ReadonlyArray<string> => A.sort(R.keys(ledger), Order.String)

/**
 * What a standing says, as the words after the file's name, for the list named `listName`; none when it holds.
 *
 * @category formatting
 */
export const standingWords: {
  /**
   * Data-last. Explaining an allowance that can be removed.
   *
   * **Example** (Explaining an allowance that can be removed)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Standing } from "./ledger.ts"
   * import { standingWords } from "./ledger.ts"
   *
   * standingWords("dualListed")(Standing.cases.Clean.make({})) // => O.some("is listed in dualListed but breaks the rule no more: take its line off")
   * ```
   */
  (listName: string): (standing: Standing) => O.Option<string>
  /**
   * Data-first. Explaining an allowance that can be removed.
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
 * The relative ledger filename shared by the root and each package.
 *
 * **Example** (Locating the workspace ledger for a law)
 *
 * ```ts
 * import { ledgerShard } from "./ledger.ts"
 *
 * ledgerShard("waits") // => "ledgers/waits.json"
 * ```
 *
 * @category formatting
 */
export const ledgerShard = (law: string): string => `ledgers/${law}.json`

/**
 * The name of a law decoded from its root ledger path
 *
 * **Details**
 *
 * Decode the root path into its law name, or encode the name with {@link ledgerShard}.
 *
 * **Example** (Recovering a law name from its root ledger filename)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { LedgerShard } from "./ledger.ts"
 *
 * S.decodeOption(LedgerShard)("ledgers/block-files.json") // => O.some("block-files")
 * ```
 *
 * @see {@link LedgerShard.Encoded} for the ledger shard supplied as a string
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
  $I.annotate("LedgerShard", { description: "The name of a law decoded from its root ledger path" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type LedgerShard = typeof LedgerShard.Type

export declare namespace LedgerShard {
  /**
   * The encoded value of `LedgerShard`, written out.
   *
   * @see {@link LedgerShard} for the schema that checks the ledger shard supplied as a string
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
 * @see {@link LedgerPartParts.Encoded} for the `folder` and `name` fields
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
   * @see {@link LedgerPartParts} for the schema that checks the `folder` and `name` fields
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
 * Decode a committed ledger path into its optional package folder and filename. Encoding restores the path.
 *
 * **Example** (Locating the package that owns a committed ledger)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { LedgerPart } from "./ledger.ts"
 *
 * const decode = S.decodeOption(LedgerPart)
 * const part = O.getOrThrow(decode("packages/review/ledgers/words.json"))
 * part.folder // => O.some("packages/review")
 * part.name // => "words.json"
 * ```
 *
 * @see {@link LedgerPart.Encoded} for the path before decoding
 * @see {@link LedgerPartParts} for the folder and filename decoded from the path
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
  $I.annotate("LedgerPart", { description: "A committed ledger part's path, taken apart" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type LedgerPart = typeof LedgerPart.Type

export declare namespace LedgerPart {
  /**
   * The encoded value of `LedgerPart`, written out.
   *
   * @see {@link LedgerPart} for the schema that checks the ledger part supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The folders of the packages a ledger is kept in, from the files git lists: each folder under `apps/` or `packages/`
 * that holds a `package.json`, so a vendored package's own `package.json` makes no ledger of its own.
 *
 * @category getters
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
 *
 * @category getters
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

/**
 * The parts of one ledger found in a tree: each part's path and text, and the package folders of that tree.
 *
 * @category models
 */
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
  <V>(read: { readonly decode: (text: string) => O.Option<R.ReadonlyRecord<string, V>>; readonly what: string }) =>
  (at: { readonly shard: string } & LedgerParts): Result.Result<R.ReadonlyRecord<string, V>, string> => {
    const partOf = shardFor(at)
    const entries = Result.all(
      Iterable.map(at.parts, (part) => {
        const decoded = read.decode(part.text)
        if (O.isNone(decoded)) return Result.fail(`${part.path} is not a ledger: ${read.what}`)
        return Result.all(
          Iterable.map(R.toEntries(decoded.value), ([file, value]) => {
            const own = partOf(file)
            return own === part.path
              ? Result.succeed(Tuple.make(file, value))
              : Result.fail(`${file}  is in ${part.path} but is a file of another package: move its line to ${own}`)
          })
        )
      })
    )
    return Result.map(entries, (parts) => R.fromEntries(A.flatten(parts)))
  }

/** A ledger as its JSON file holds it: each file with its line, a number of places or a carried line. */
const LedgerJson = S.fromJsonString(S.Record(S.String, LedgerLine)).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/** What one part of a ledger holds, in words. */
const ledgerWhat =
  'an object of files, each with a number of places, one at least, or { "places": n, "from": [the files on main they came from] }'

/** Decodes one part of a ledger, each line as written; a key a carried line does not have makes it no ledger. */
const decodeLines = (text: string): O.Option<LedgerLines> =>
  LedgerJson.decodeOption(text, { onExcessProperty: "error" })

/** Decodes one part of a ledger: each file's number of places. */
const decodeLedger = (text: string): O.Option<Ledger> => O.map(decodeLines(text), R.map(placesOf))

/** The carried lines of a ledger: each file with the files its places came from. */
const carriedOf = (lines: LedgerLines): R.ReadonlyRecord<string, Carried["from"]> =>
  R.filterMap(
    lines,
    LedgerLine.match({
      Plain: () => Result.failVoid,
      Carried: (line) => Result.succeed(line.from)
    })
  )

/** A string as JSON writes it, quoted. */
const JsonString = S.fromJsonString(S.String).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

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
    JsonString.encodeEffect(text).pipe(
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
  const carried = joinParts({ decode: decodeLines, what: ledgerWhat })({ shard: at.shard, ...found.success }).pipe(
    Result.match({
      onFailure: (): R.ReadonlyRecord<string, Carried["from"]> => R.empty(),
      onSuccess: carriedOf
    }),
    R.filter((_, file: string) => !O.exists(onMain, (lines) => R.has(lines, file)))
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
  return yield* found.pipe(
    O.map((answer) => readLine(answer.stdout)),
    Effect.transposeOption
  )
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
): Effect.fn.Return<Result.Result<R.ReadonlyRecord<string, string>, string>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["diff", "--name-status", "-M", "-z", base])
  if (answer.code !== 0) return Result.fail(`git diff --name-status -M ${base} failed (${Str.trim(answer.stderr)})`)
  const renames = yield* readRenames(answer.stdout)
  return Result.succeed(R.fromIterableWith(renames, ({ from, to }) => [to, from] as const))
})

/**
 * The commit the ledger `path` is compared with (where this branch left main; on a push, the commit CI names), none
 * when HEAD has no main in its history and no parent of its own, or why no commit can be: main is not here, the
 * checkout is shallow, or the commit CI names is not fit.
 *
 * @category programs
 */
export const comparedBase = Effect.fn("ledger.comparedBase")(function* (
  path: string
): Effect.fn.Return<Result.Result<O.Option<string>, string>, RepoError, Repo> {
  const repo = yield* Repo
  const main = yield* mainCommit()
  if (O.isNone(main)) {
    return Result.fail(
      `${path} could not be compared with main: neither origin/main nor main is here. Fetch it (git fetch origin main), so a number that rose is seen`
    )
  }
  const shallow = yield* repo.run("git", ["rev-parse", "--is-shallow-repository"])
  const shallowSaid = yield* readLine(shallow.stdout)
  if (shallowSaid === "true") {
    return Result.fail(
      `${path} could not be compared with main: the checkout is shallow, so where this branch left main may be missing. Fetch main's history (git fetch --unshallow origin main), so a number that rose is seen`
    )
  }
  const unfit = yield* pushBaseProblem(path)
  if (O.isSome(unfit)) return Result.fail(unfit.value)
  const base = yield* baseCommit(main.value)
  return Result.succeed(base)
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
/**
 * The result of looking up a ledger and rename information at the comparison base
 *
 * @category models
 */
export type { AtBase }

/** The ledger's text in a commit's tree: none when it was not there, and the step that failed when git could not say. */
const ledgerTextAt = Effect.fnUntraced(function* ({
  path,
  commit
}: {
  readonly path: string
  readonly commit: string
}): Effect.fn.Return<
  Result.Result<O.Option<string>, { readonly step: string; readonly said: string }>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const there = yield* repo.run("git", ["ls-tree", "-z", "--name-only", commit, "--", path])
  if (there.code !== 0) return Result.fail({ step: `git ls-tree ${commit} -- ${path}`, said: there.stderr })
  if (Str.isEmpty(there.stdout)) return Result.succeed(O.none<string>())
  const shown = yield* repo.run("git", ["show", `${commit}:${path}`])
  if (shown.code !== 0) return Result.fail({ step: `git show ${commit}:${path}`, said: shown.stderr })
  return Result.succeed(O.some(shown.stdout))
})

/**
 * Identifies each comparison outcome.
 *
 * @category predicates
 */
export const atBaseIs = AtBase.guards

/**
 * A comparison with no base commit.
 *
 * @category constants
 */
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
  /**
   * Data-last. Reading the committed allowance before a branch edit.
   *
   * **Example** (Reading the committed allowance before a branch edit)
   *
   * ```ts
   * import { atBase } from "./ledger.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree, onMain } from "../../../../test/support/tree.ts"
   *
   * const task = Effect.gen(function* () {
   *   yield* onMain()
   *   return yield* atBase(["parts.ts"])("ledgers/calls.json")
   * })
   * const base = await Effect.runPromise(inTree({"ledgers/calls.json": '{"parts.ts":1}'}, task))
   * base._tag // => "Found"
   * ```
   */
  (listed: ReadonlyArray<string>): (path: string) => Effect.Effect<AtBase, RepoError, Repo>
  /**
   * Data-first. Refusing a checkout without a main reference.
   *
   * **Example** (Refusing a checkout without a main reference)
   *
   * ```ts
   * import { atBase } from "./ledger.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../../test/support/tree.ts"
   *
   * const base = await Effect.runPromise(inTree({}, atBase("ledgers/calls.json", [])))
   * base._tag // => "Refused"
   * ```
   */
  (path: string, listed: ReadonlyArray<string>): Effect.Effect<AtBase, RepoError, Repo>
} = dual(
  2,
  Effect.fn("ledger.atBase")(function* (
    path: string,
    listed: ReadonlyArray<string>
  ): Effect.fn.Return<AtBase, RepoError, Repo> {
    const problem = (said: string) => AtBase.cases.Refused.make({ problem: said })
    const compared = yield* comparedBase(path)
    if (Result.isFailure(compared)) return problem(compared.failure)
    const base = compared.success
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
    const read = yield* ledgerTextAt({ path, commit: base.value })
    if (Result.isFailure(read)) return yield* unread(read.failure)
    const text = read.success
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
    const [retaken, renamed] = R.partition(found, (was) =>
      A.contains(listed, was) ? Result.succeed(was) : Result.fail(was)
    )
    return AtBase.cases.Found.make({ text, renamed, retaken, commit: base.value })
  })
)

/**
 * The ledger `shard` as it stood at `commit`, every part joined and decoded by `decode`, wherever each part was then
 * (older revisions kept the whole ledger in the CLI's folder): none when no part was there, a sentence
 * when a part was not a ledger.
 *
 * @category programs
 */
export const joinedAt = <V>(decode: (text: string) => O.Option<R.ReadonlyRecord<string, V>>) =>
  Effect.fn("ledger.joinedAt")(function* (at: {
    readonly commit: string
    readonly shard: string
  }): Effect.fn.Return<Result.Result<O.Option<R.ReadonlyRecord<string, V>>, string>, RepoError, Repo> {
    const parts = yield* ledgerPartsAt(at)
    if (A.isReadonlyArrayEmpty(parts)) return Result.succeed(O.none())
    const entries = Result.all(
      Iterable.map(parts, (part) => {
        const decoded = decode(part.text)
        if (O.isNone(decoded)) {
          return Result.fail(`${part.path} on main is not a ledger, so nothing could be compared`)
        }
        const record: Readonly<Record<PropertyKey, V>> = decoded.value
        return Result.succeed(
          A.filterMap(
            Reflect.ownKeys(record),
            Filter.fromPredicateOption((key) =>
              Object.prototype.propertyIsEnumerable.call(record, key)
                ? O.some(Tuple.make(key, Reflect.get(record, key)))
                : O.none()
            )
          )
        )
      })
    )
    return Result.map(entries, (parts) => O.some(R.fromEntries(A.flatten(parts))))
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
 * The allowance for one edited file, read from the package that owned it on main.
 *
 * @category models
 */
export type EditLedger = (at: {
  readonly file: string
  readonly shard: string
}) => Effect.Effect<Ledger, RepoError, Repo>

// Only an ancestor package can own this file. Include the root ledger even for a new folder.
const editTreePaths = (folder: string) => {
  const parents = A.scan(Str.split(folder, "/"), "", (prefix, name) => `${prefix}${name}/`)
  return A.flatMap(parents, (prefix) => [`${prefix}package.json`, `${prefix}ledgers/`])
}

interface EditTree {
  readonly commit: string
  readonly files: HashSet.HashSet<string>
  readonly packages: ReadonlyArray<string>
}

/**
 * Share main's tree and each requested ledger part across a sequential batch of edits. A batch can span
 * linked checkouts with different merge bases. Only the paths in the tree and the requested parts are read.
 *
 * @category constructors
 */
export const editLedger = (): EditLedger => {
  let bases = HashMap.empty<string, string>()
  let trees = HashMap.empty<string, EditTree>()
  let parts = HashMap.empty<string, Ledger>()
  return Effect.fn("ledger.editLedger")(function* (
    at: Parameters<EditLedger>[0]
  ): Effect.fn.Return<Ledger, RepoError, Repo> {
    const { file, shard } = at
    const repo = yield* Repo
    const folder = repo.dirname(file)
    const directory = A.join([repo.root, folder], "\0")
    const known = HashMap.get(trees, directory)
    const tree = yield* O.match(known, {
      onSome: Effect.succeed,
      onNone: Effect.fnUntraced(function* (): Effect.fn.Return<EditTree, RepoError, Repo> {
        const base = yield* bases.pipe(
          HashMap.get(repo.root),
          O.match({ onSome: Effect.succeedSome, onNone: leftMain })
        )
        if (O.isNone(base)) return yield* RepoError.make({ path: shard, message: "No merge base with main" })
        bases = HashMap.set(bases, repo.root, base.value)
        const listed = yield* repo.run("git", [
          "--literal-pathspecs",
          "ls-tree",
          "-r",
          "-z",
          "--name-only",
          base.value,
          "--",
          ...editTreePaths(folder)
        ])
        if (listed.code !== 0) return yield* RepoError.make({ path: shard, message: listed.stderr })
        const files = yield* readEntries(listed.stdout)
        const found = {
          commit: base.value,
          files: HashSet.fromIterable(A.filter(files, Str.includes("ledgers/"))),
          packages: packageFolders(files)
        }
        trees = HashMap.set(trees, directory, found)
        return found
      })
    })
    const path = shardFor({ shard, packages: tree.packages })(file)
    if (!HashSet.has(tree.files, path)) return R.empty()
    const key = `${tree.commit}:${path}`
    const held = HashMap.get(parts, key)
    if (O.isSome(held)) return held.value
    const shown = yield* repo.run("git", ["show", key])
    if (shown.code !== 0) return yield* RepoError.make({ path, message: shown.stderr })
    const decoded = decodeLedger(shown.stdout)
    if (O.isNone(decoded)) return yield* RepoError.make({ path, message: "Unreadable ledger on main" })
    parts = HashMap.set(parts, key, decoded.value)
    return decoded.value
  })
}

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

/** What a law's standing against its marker says, and the rules its ledger rises for. */
const readsParts = (
  reads: ReadsStanding
): { readonly said: ReadonlyArray<string>; readonly rising: ReadonlyArray<string> } => ({
  said: ReadsStanding.guards.Refused(reads) ? reads.said : [],
  rising: ReadsStanding.guards.Rises(reads) ? reads.rules : []
})

/** The files git saw move since the base, new name to old: none when no base was found. */
const renamesOf = (base: AtBase): ReadonlyArray<[string, string]> =>
  atBaseIs.Found(base) ? R.toEntries(base.renamed) : []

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
    readonly places: R.ReadonlyRecord<string, R.ReadonlyRecord<string, number>>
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
  const carried: R.ReadonlyRecord<string, Carried["from"]> = here.pipe(
    Result.flatMap((parts) => joinParts({ decode: decodeLines, what: ledgerWhat })({ shard: input.path, ...parts })),
    Result.match({
      onFailure: (): R.ReadonlyRecord<string, Carried["from"]> => R.empty(),
      onSuccess: carriedOf
    }),
    R.intersection(input.now, (from: Carried["from"]) => from)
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
  // The rules the ledger rises for, and the places they find in a file now: all that may join it while it rises.
  const { said: readsSaid, rising } = readsParts(reads)
  const placesOf = O.match(O.fromUndefinedOr(input.rules), {
    onNone: (): R.ReadonlyRecord<string, R.ReadonlyRecord<string, number>> => R.empty(),
    onSome: (rules) => rules.places
  })
  const extraOf = (file: string): number =>
    A.reduce(
      rising,
      0,
      (sum, rule) =>
        R.get(placesOf, rule).pipe(
          O.flatMap((byFile) => R.get(byFile, file)),
          O.getOrElse(() => 0)
        ) + sum
    )
  const risingFor = listed(rising)
  const law = lawOf(input.path)
  // A line whose file git sees moved to one the law reads goes with it: the moved file is held to it by its old name.
  const movedTo = R.fromEntries(
    A.filterMap(renamesOf(base), ([to, from]) =>
      A.contains(input.files, to) ? Result.succeed([from, to] as const) : Result.failVoid
    )
  )
  const missing = A.appendAll(
    wrongTag,
    A.map(
      A.filter(keys, (file) => !isListed(file)),
      (file) => {
        const [path, suffix] = keyParts(file)
        return R.get(movedTo, path).pipe(
          O.map((to) => `${to}${suffix}`),
          O.match({
            onNone: () =>
              `${file}  is in ${partOf(file)} but the law reads no file at that path (deleted, ignored or out of its reach): take its line off, so a new file at its path inherits nothing`,
            // A line already written at the new name keeps the number: the old one only goes.
            onSome: (to) =>
              R.has(input.now, to)
                ? `${file}  is in ${partOf(file)} but was moved to ${to}, which has a line of its own: take this one off`
                : `${file}  is in ${partOf(file)} but was moved to ${to}: move its line to ${to}, or take it off if ${to} breaks the rule no more`
          })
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
    (renames: R.ReadonlyRecord<string, string>): O.Option<string> => {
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
  const carriedHere: R.ReadonlyRecord<string, Carried["from"]> = R.filter(
    carried,
    (_, file: string) => !R.has(before, wasOf(file))
  )
  const sources = carriedAgainst({
    path: input.path,
    now: input.now,
    carried: carriedHere,
    before,
    renamed: R.fromIterableWith(keys, (key) => [key, wasOf(key)] as const),
    partOf,
    extraOf
  })
  // A from main holds already is spent: it stays while its line is as main has it, and goes when the line changes.
  const carriedFiles = A.sort(R.keys(carried), Order.String)
  const onMain = A.isReadonlyArrayEmpty(carriedFiles) ? O.none<LedgerLines>() : yield* linesOnMain(input.path)
  const spent = A.flatMap(carriedFiles, (file) =>
    onMain.pipe(
      O.flatMap((lines) => R.get(lines, file)),
      O.match({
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
      })
    )
  )
  return A.flatten([missing, moved, sources, spent, readsSaid])
})
