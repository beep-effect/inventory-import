/**
 * A column's match as a member's browser sends it: `MatchColumn` through the `Session` middleware and the member's Api,
 * in process on the memory host, each columns' text written by the one encoder (`columnTexts`). Said plainly: a test of
 * each served answer, not a proof; the prover holds `MatchedSince` on the aggregate, and this holds that a served call
 * meets it.
 *
 * The one thing not to break: a match made on a screen one match behind is refused `MatchedSince` with the import's
 * matching, not worked out again and applied; an act made on the older matching is refused the same way; and the same
 * match sent twice records nothing, whether resent under its `commandId` or pressed again on a screen that has it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type { Scope } from "effect/Scope"

import type { ConsistencyTimeout } from "@alchemy.run/domain"
import type { CommandIdReused } from "@alchemy.run/domain/Command"

import type { ConfirmedSince, WithdrawnSince } from "@inventory/catalog-domain/Import/Import.rejection"
import type { NotOpen } from "@inventory/catalog-domain/Import/Import.rejection"
import { MatchedSince } from "@inventory/catalog-domain/Import/Import.rejection"
import type { AlreadyStaged } from "@inventory/catalog-domain/Import/commands/StageImport.command"
import type { GroupedSince, UndoneSince } from "@inventory/catalog-domain/Review/Review.rejection"
import type {
  DecidedSince,
  NoLongerThere,
  PutBackSince
} from "@inventory/catalog-domain/Review/commands/DecideRow.command"

import { columnsByHand, columnsByHeading, skuInA, skuInB } from "./columnTexts.ts"
import { importId, pressOn, staged } from "./stagedImport.ts"

type StatusReadError = Effect.Error<ReturnType<Effect.Success<typeof staged>["status"]>>

describe("A column's match, through CatalogMemberApi", () => {
  it.effect(
    "a match sent from a screen one match behind is refused MatchedSince with the import's matching",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | ConsistencyTimeout
      | {
          readonly reply: void
          readonly stream: string
          readonly version: number
          readonly commits: readonly { readonly stream: string; readonly version: number }[]
        }
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | StatusReadError
      | CommandIdReused,
      Scope
    > {
      const { asAna, asBen, commits, status } = yield* staged
      yield* asAna.MatchColumn(
        { importId, columns: skuInA, saw: 0, opening: 0, step: O.none() },
        { consistency: "strong" }
      )
      const recorded = commits()
      // Ben's screen still has matching 0: his match of the SKU to column B is not applied over Ana's.
      const refused = yield* Effect.flip(
        asBen.MatchColumn({ importId, columns: skuInB, saw: 0, opening: 0, step: O.none() })
      )
      expect(refused).toBeInstanceOf(MatchedSince)
      expect(refused).toMatchObject({ matching: 1 })
      expect(commits()).toBe(recorded)
      const read = yield* status()
      expect(read).toMatchObject({ matching: 1, changes: 1, columns: skuInA })
      // Once his screen has Ana's match, the same match is taken.
      yield* asBen.MatchColumn(
        { importId, columns: skuInB, saw: 1, opening: 0, step: O.none() },
        { consistency: "strong" }
      )
      const after = yield* status()
      expect(after).toMatchObject({ matching: 2, changes: 2, columns: skuInB })
    }, Effect.scoped)
  )

  it.effect(
    "a DecideRow made on the matching before another person's match is refused MatchedSince",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | ConsistencyTimeout
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | GroupedSince
      | DecidedSince
      | PutBackSince
      | NoLongerThere
      | UndoneSince
      | {
          readonly reply: { readonly change: number }
          readonly stream: string
          readonly version: number
          readonly commits: readonly { readonly stream: string; readonly version: number }[]
        }
      | StatusReadError
      | CommandIdReused,
      Scope
    > {
      const { asAna, asBen, commits, status } = yield* staged
      yield* asAna.MatchColumn(
        { importId, columns: skuInA, saw: 0, opening: 0, step: O.none() },
        { consistency: "strong" }
      )
      const recorded = commits()
      const refused = yield* Effect.flip(asBen.DecideRow(pressOn(0)))
      expect(refused).toBeInstanceOf(MatchedSince)
      expect(refused).toMatchObject({ matching: 1 })
      expect(commits()).toBe(recorded)
      // The same press made on Ana's matching is taken.
      const taken = yield* asBen.DecideRow(pressOn(1), { consistency: "strong" })
      expect(taken.reply).toEqual({ change: 2 })
      const read = yield* status()
      expect(read).toMatchObject({ matching: 1, changes: 2 })
    }, Effect.scoped)
  )

  it.effect(
    "the same match sent twice records nothing: resent under its commandId, or pressed on a screen that has it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | ConsistencyTimeout
      | {
          readonly reply: void
          readonly stream: string
          readonly version: number
          readonly commits: readonly { readonly stream: string; readonly version: number }[]
        }
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | StatusReadError
      | CommandIdReused,
      Scope
    > {
      const { asAna, commits, status } = yield* staged
      yield* asAna.MatchColumn(
        { importId, columns: skuInA, saw: 0, opening: 0, step: O.none() },
        { commandId: "match-1", consistency: "strong" }
      )
      const recorded = commits()
      // Resent under the same id: answered from its receipt, nothing more committed.
      yield* asAna.MatchColumn(
        { importId, columns: skuInA, saw: 0, opening: 0, step: O.none() },
        { commandId: "match-1" }
      )
      expect(commits()).toBe(recorded)
      // Pressed again on a screen that has the match: the same columns are no match.
      yield* asAna.MatchColumn(
        { importId, columns: skuInA, saw: 1, opening: 0, step: O.none() },
        { commandId: "match-2" }
      )
      expect(commits()).toBe(recorded)
      // Pressed again under a new id from the screen that sent the first: one behind, so refused, not applied twice.
      const behind = yield* Effect.flip(
        asAna.MatchColumn({ importId, columns: skuInA, saw: 0, opening: 0, step: O.none() }, { commandId: "match-3" })
      )
      expect(behind).toBeInstanceOf(MatchedSince)
      expect(behind).toMatchObject({ matching: 1 })
      expect(commits()).toBe(recorded)
      const read = yield* status()
      expect(read).toMatchObject({ matching: 1, changes: 1, columns: skuInA })
    }, Effect.scoped)
  )

  it.effect(
    "a hand pick of every column its heading already gave records nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | ConsistencyTimeout
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | StatusReadError
      | CommandIdReused,
      Scope
    > {
      const { asAna, commits, status } = yield* staged
      const recorded = commits()
      expect(columnsByHand).toBe(columnsByHeading)
      yield* asAna.MatchColumn(
        { importId, columns: columnsByHand, saw: 0, opening: 0, step: O.none() },
        { consistency: "strong" }
      )
      expect(commits()).toBe(recorded)
      const read = yield* status()
      expect(read).toMatchObject({ matching: 0, changes: 0, columns: columnsByHeading })
    }, Effect.scoped)
  )
})
