/**
 * Where a thread is kept, and by which rule. What its files show is gathered as signs, the signs of one thread are added
 * up, what the thread that started it was is added too, and one rule decides from the sum.
 *
 * **Details**
 *
 * The one thing not to break: a sign is never taken away by another. One line in a client's folder outweighs any number
 * of lines elsewhere, so a thread that showed a client or a doubt never becomes the person's own as it grows. It can
 * still move between the private store and a client's. One line that ran in a folder listed private, or one file opened
 * there, keeps a thread out of the person's store in the same way.
 *
 * @see {@link OwnerSigns} for what the files show
 * @see {@link Placement} for the decision
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ClientName, ClientOwner, MineOwner, Owner, PrivateOwner } from "./Owner.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Why a thread's owner is not certain when no client's file was opened
 *
 * **Details**
 *
 * The thread was started by another one that was not found. It is a copy or the second half of one that was not found. A
 * shared server read mail or files whose owner no folder tells. A tool was given what may be a client's folder, written so
 * that it could not be resolved. A person typed a client's name or folder. It opened a file in a place that is listed
 * private and that shows a client by another sign, such as a remote. A file or a line of it, another copy of it, a place
 * that may hold one, or the repository it ran in was not read, so what it showed is not known. It ran in or opened a
 * folder that is gone, that is on no list and that no earlier run looked at.
 *
 * @see {@link Doubt.Encoded} for the accepted values
 * @category models
 */
export const Doubt = LiteralKit([
  "StarterUnknown",
  "HalfMissing",
  "SharedServer",
  "FolderUnclear",
  "ClientNamed",
  "ClientHidden",
  "PartUnread",
  "FolderGone"
]).pipe($I.annotate("Doubt", { description: "Why a thread's owner is not certain when no client's file was opened" }))
export type Doubt = typeof Doubt.Type
export declare namespace Doubt {
  /**
   * The encoded form accepted by the `Doubt` schema.
   *
   * @see {@link Doubt} for the schema that checks it
   * @category models
   */
  export type Encoded = Doubt
}

const Home = LiteralKit(["ListedPrivate", "Mine", "Nowhere"]).pipe(
  $I.annotate("Home", { description: "Whose the folders are that a thread ran in" })
)

const Lines = S.Natural.pipe(S.withConstructorDefault(Effect.succeed(0)))

/** How many lines of a thread ran in folders of the person, in folders listed private, and in any other. */
class LinesRan extends S.Opaque<LinesRan, { readonly brand: unique symbol }>()(
  S.Struct({
    mine: Lines.pipe(S.annotateKey({ description: "Lines that ran in a folder of the person's" })),
    listedPrivate: Lines.pipe(S.annotateKey({ description: "Lines that ran in a folder listed private" })),
    elsewhere: Lines.pipe(S.annotateKey({ description: "Lines that ran in a folder nobody is listed for" }))
  }).pipe($I.annotate("LinesRan", { description: "How many lines of a thread ran in whose folders" }))
) {
  /** All the lines, wherever they ran. */
  static readonly total = (ran: Omit<LinesRan, "brand">): number => ran.mine + ran.listedPrivate + ran.elsewhere

  /** Where they ran. One line in a folder listed private is enough to be private. Of the others the person has them only
   * when more ran in their folders than in nobody's, so a tie is private. */
  static readonly home = (ran: Omit<LinesRan, "brand">) => {
    if (ran.listedPrivate > 0) return Home.Enum.ListedPrivate
    return ran.mine > ran.elsewhere ? Home.Enum.Mine : Home.Enum.Nowhere
  }
}

/**
 * What a thread's files show about its owner
 *
 * @see {@link OwnerSigns.Encoded} for fields such as `clients` and `ran`
 * @see {@link Placement.decide} for the decision made from them
 * @category models
 */
export class OwnerSigns extends S.Opaque<OwnerSigns, { readonly brand: unique symbol }>()(
  S.Struct({
    clients: S.Array(ClientName).pipe(
      S.annotateKey({ description: "The clients in whose folder it ran or whose files it opened" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    doubts: S.Array(Doubt).pipe(
      S.annotateKey({ description: "What makes its owner uncertain" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    hasOpenedPrivate: S.Boolean.pipe(
      S.annotateKey({ description: "Whether it opened a file in a place listed private" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    ran: LinesRan.pipe(
      S.annotateKey({ description: "Where its lines ran" }),
      S.withConstructorDefault(Effect.sync(() => LinesRan.make({})))
    )
  }).pipe($I.annotate("OwnerSigns", { description: "What a thread's files show about its owner" }))
) {
  /** The signs of several files of one thread as the signs of the thread. */
  static readonly sum = (signs: ReadonlyArray<OwnerSigns>): OwnerSigns =>
    OwnerSigns.make({
      clients: A.sort(A.dedupe(A.flatMap(signs, ({ clients }) => clients)), Str.Order),
      doubts: A.dedupe(A.flatMap(signs, ({ doubts }) => doubts)),
      hasOpenedPrivate: A.some(signs, (one) => one.hasOpenedPrivate),
      ran: LinesRan.make({
        mine: Num.sumAll(A.map(signs, ({ ran }) => ran.mine)),
        listedPrivate: Num.sumAll(A.map(signs, ({ ran }) => ran.listedPrivate)),
        elsewhere: Num.sumAll(A.map(signs, ({ ran }) => ran.elsewhere))
      })
    })

  /**
   * The signs of a thread's sessions as the signs of the thread.
   *
   * **Details**
   *
   * A copy holds its source's lines again, so lines are not added up: the longest session says where the thread ran,
   * unless a line of one of them ran in a folder listed private. Of several that are as long, the one with the fewest
   * lines in the person's own folders does, whatever order they come in.
   */
  static readonly ofThread = (sessions: A.NonEmptyReadonlyArray<OwnerSigns>): OwnerSigns => {
    const privateThenLongest = Order.combineAll([
      Order.mapInput(Order.Boolean, (ran: Omit<LinesRan, "brand">) => LinesRan.home(ran) === Home.Enum.ListedPrivate),
      Order.mapInput(Num.Order, LinesRan.total),
      Order.mapInput(Order.flip(Num.Order), (ran: Omit<LinesRan, "brand">) => ran.mine)
    ])
    const ran = A.max(
      A.map(sessions, (one) => one.ran),
      privateThenLongest
    )
    return Struct.assign(OwnerSigns.sum(sessions), { ran })
  }
}

export declare namespace OwnerSigns {
  /**
   * `OwnerSigns` as plain data.
   *
   * @see {@link OwnerSigns} for the schema that checks fields such as `clients` and `ran`
   * @category models
   */
  export interface Encoded {
    readonly clients: ReadonlyArray<ClientName.Encoded>
    readonly doubts: ReadonlyArray<Doubt.Encoded>
    readonly hasOpenedPrivate: boolean
    readonly ran: { readonly mine: number; readonly listedPrivate: number; readonly elsewhere: number }
  }
}

/**
 * The rule that placed a thread
 *
 * @see {@link PlacementRule.Encoded} for the accepted values
 * @category models
 */
export const PlacementRule = LiteralKit([
  "TwoClients",
  "ClientFiles",
  ...Doubt.literals,
  "ListedPrivate",
  "OpenedPrivate",
  "OwnFolder",
  "NoOwner"
]).pipe($I.annotate("PlacementRule", { description: "The rule that placed a thread" }))
export type PlacementRule = typeof PlacementRule.Type
export declare namespace PlacementRule {
  /**
   * The encoded form accepted by the `PlacementRule` schema.
   *
   * @see {@link PlacementRule} for the schema that checks it
   * @category models
   */
  export type Encoded = PlacementRule
}

/**
 * Where a thread is kept, and the rule that put it there
 *
 * @see {@link Placement.Encoded} for the `owner` and `rule` fields
 * @category models
 */
export class Placement extends S.Opaque<Placement, { readonly brand: unique symbol }>()(
  S.Struct({
    owner: Owner.pipe(S.annotateKey({ description: "In whose store it is kept" })),
    rule: PlacementRule.pipe(S.annotateKey({ description: "The rule that decided" }))
  }).pipe($I.annotate("Placement", { description: "Where a thread is kept, and the rule that put it there" }))
) {
  /**
   * Decide from a thread's own signs first, then those of every thread it descends from.
   *
   * **Details**
   *
   * A thread's client and its doubts come from the whole line, because a started thread carries its starter's words. Its
   * home is its own when it has one: the starter's counts only when nobody is listed for the folder it ran in, or when
   * the starter's is listed private. A thread that would be the person's own is private all the same where one of the
   * line opened a file in a place listed private, and has a rule of its own for that.
   */
  static readonly decide = (line: A.NonEmptyReadonlyArray<OwnerSigns>): Placement => {
    const { clients, doubts, hasOpenedPrivate } = OwnerSigns.sum(line)
    const homes = A.map(line, ({ ran }) => LinesRan.home(ran))
    const toPrivate = (rule: PlacementRule) => Placement.make({ owner: PrivateOwner.make({}), rule })
    const withoutClient = () =>
      pipe(
        A.findFirst(Doubt.literals, (doubt) => A.contains(doubts, doubt)),
        O.match({
          onNone: () => {
            if (A.contains(homes, Home.Enum.ListedPrivate)) return toPrivate(PlacementRule.Enum.ListedPrivate)
            if (!A.contains(homes, Home.Enum.Mine)) return toPrivate(PlacementRule.Enum.NoOwner)
            return hasOpenedPrivate
              ? toPrivate(PlacementRule.Enum.OpenedPrivate)
              : Placement.make({ owner: MineOwner.make({}), rule: PlacementRule.Enum.OwnFolder })
          },
          onSome: toPrivate
        })
      )
    return A.match(clients, {
      onEmpty: withoutClient,
      onNonEmpty: ([name, ...others]) =>
        A.isArrayNonEmpty(others)
          ? toPrivate(PlacementRule.Enum.TwoClients)
          : Placement.make({ owner: ClientOwner.make({ name }), rule: PlacementRule.Enum.ClientFiles })
    })
  }

  /** Whether the thread is in the private store because its owner is not certain. */
  static readonly isToSort = ({ rule }: Placement): boolean => rule === PlacementRule.Enum.TwoClients || Doubt.is(rule)
}

export declare namespace Placement {
  /**
   * `Placement` as written out.
   *
   * @see {@link Placement} for the schema that checks the `owner` and `rule` fields
   * @category models
   */
  export interface Encoded {
    readonly owner: Owner.Encoded
    readonly rule: PlacementRule.Encoded
  }
}
