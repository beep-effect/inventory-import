/**
 * What an import saved before a choice could be withdrawn still answers. The one thing not to break: its state, its
 * events and a match sent by a page loaded before this all decode, and nothing of them reads as withdrawn.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Actor, actingAs } from "@inventory/catalog-domain/Actor/Actor.context"
import { ConfirmedSince, WithdrawnSince } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"

import { skuInA } from "./columnTexts.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
const step = "5b2f8a40-6c1d-4e7a-8f33-1a9c0d2e4b61"
const ana = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })

/** A reopened import as it was saved, with no key for the withdrawn choices. */
const saved = {
  status: "Open",
  organizationId: "org-1",
  rows: 3,
  confirms: 1,
  matching: 0,
  columns: "{}",
  changes: 2,
  confirmedAt: 1,
  inForce: 0,
  replaced: 0,
  standing: 1,
  lastGroup: 0,
  topGroup: 0,
  suggestions: 0
}
/** A match as a page loaded before this sends it: it names no step. */
const oldMatch = (columns: string) =>
  `{"_tag":"MatchColumn","importId":"${importId}","columns":${columns},"saw":0,"opening":1}`
/** A match as it was recorded before this. */
const oldMatched = (columns: string) =>
  `{"_tag":"ColumnMatched","change":3,"matching":1,"columns":${columns},"by":"ana"}`

/** A match and its record, read from the texts that were sent and stored. */
const OldTexts = S.Tuple([S.fromJsonString(MatchColumn.Command), S.fromJsonString(ColumnMatched.Event)])
  .annotate({ description: "A match and its record as they were before a choice could be withdrawn" })
  .pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))

describe("an import saved before a choice could be withdrawn", () => {
  it.effect(
    "decodes with nothing withdrawn, folds its recorded match, and takes a match without a step",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | MatchColumn.Refusal> {
      const before = yield* ImportState.State.decodeUnknownEffect(saved)
      expect(before).toMatchObject({ withdrawn: "" })
      // The columns as they stand inside a JSON text: quoted.
      const columns = yield* S.encodeEffect(S.fromJsonString(S.String))(skuInA)
      const [match, recorded] = yield* OldTexts.decodeEffect([oldMatch(columns), oldMatched(columns)])
      expect(match.step).toEqual(O.none())
      const matched = yield* MatchColumn.decide(before, match).pipe(actingAs(ana))
      expect(A.map(matched, (event) => event.change)).toEqual([3])
      expect(ColumnMatched.evolve(before, recorded)).toMatchObject({ changes: 3, matching: 1, withdrawn: "" })
    })
  )

  it.effect(
    "a withdrawn step answers before the count of confirms its match was made on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | MatchColumn.Decided, CurrentActor> {
      const before = yield* ImportState.State.decodeUnknownEffect({ ...saved, withdrawn: `|act:ana/${step}|` })
      const stale = { importId, columns: skuInA, saw: 0, opening: 0 }
      const withdrawn = yield* Effect.flip(
        MatchColumn.decide(before, MatchColumn.Command.make({ ...stale, step: O.some(step) }))
      )
      const other = yield* Effect.flip(MatchColumn.decide(before, MatchColumn.Command.make(stale)))
      expect(withdrawn).toBeInstanceOf(WithdrawnSince)
      expect(other).toBeInstanceOf(ConfirmedSince)
    }, actingAs(ana))
  )
})
