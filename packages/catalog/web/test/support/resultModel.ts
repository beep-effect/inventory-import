/**
 * A stand-in for the catalog model's member client with the Result step's two reads: each test says what
 * `ImportResultCounts` answers and which pages `ImportOutcomes` hands out, and reads back the cursors it was asked
 * with. Every other read or command of the client is never called by the Result step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"

import { unsafeAssert } from "@beep/unsafe-assert"

import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { notThere } from "@inventory/catalog-domain/Import/ImportReader.rules"

type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>
type CountsCall = MemberClient["ImportResultCounts"]
type OutcomesCall = MemberClient["ImportOutcomes"]

/** The member client, and the cursor of each page `ImportOutcomes` was asked for, none for the first. */
export type ResultModel = {
  readonly client: MemberClient
  readonly asked: MutableRef.MutableRef<ReadonlyArray<O.Option<string>>>
}

/**
 * A member client whose `ImportResultCounts` answers `counts` and whose `ImportOutcomes` hands out `pages` in order,
 * each but the last with the next one's cursor (its index, as text).
 */
export const resultModelWith = (stand: {
  readonly counts: ReturnType<CountsCall>
  readonly pages: ReadonlyArray<ReadonlyArray<RowOutcome>>
}): ResultModel => {
  const asked = MutableRef.make<ReadonlyArray<O.Option<string>>>([])
  const outcomes = (...call: Parameters<OutcomesCall>) =>
    Effect.suspend(() => {
      const after = A.get(call, 1).pipe(
        O.flatMap(O.fromUndefinedOr),
        O.flatMap((options) => O.fromUndefinedOr(options.after))
      )
      MutableRef.update(asked, A.append(after))
      const index = O.match(after, { onNone: () => 0, onSome: Number })
      const next = index + 1
      // A cursor this stand-in never handed out is the test's own mistake: it dies.
      return A.get(stand.pages, index).pipe(
        Effect.fromOption,
        Effect.orDie,
        Effect.map((entries) => ({ entries, cursor: next < stand.pages.length ? String(next) : null }))
      )
    })
  const client = unsafeAssert<MemberClient>(
    { ImportResultCounts: () => stand.counts, ImportOutcomes: outcomes },
    "The member client is a record of every command, query and view of the catalog; the Result step asks only ImportResultCounts and ImportOutcomes, which this stand-in answers, and a test that calls anything else fails on the missing method."
  )
  return { client, asked }
}

/**
 * A member client for an import the model has no record of: `ImportResultCounts` answers `ImportNotFound`, as for an
 * import confirmed before Confirm went through the model.
 */
export const noModelRecord: ResultModel = resultModelWith({ counts: Effect.fail(notThere), pages: [] })
