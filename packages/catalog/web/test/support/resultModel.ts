/**
 * The catalog model's member client in process, with the Result step's two reads stood in: each test says what
 * `ImportResultCounts` answers and which pages `ImportOutcomes` hands out, and reads back the cursors it was asked
 * with. Every other read and command is the model's own.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import type { QueryOptions } from "@alchemy.run/domain/Api"

import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { notThere } from "@inventory/catalog-domain/Import/ImportReader.rules"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { importId } from "./catalog.ts"
import { modelWorld } from "./modelWorld.ts"

type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>
type CountsCall = MemberClient["ImportResultCounts"]
type OutcomesCall = MemberClient["ImportOutcomes"]

/** The member client, and the cursor of each page `ImportOutcomes` was asked for, none for the first. */
export type ResultModel = {
  readonly client: MemberClient
  readonly asked: MutableRef.MutableRef<ReadonlyArray<O.Option<string>>>
}

const owner = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Prairie"
})

const table = StagedTable.make({
  fileName: "items.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: [{ index: 0, letter: "A", label: "SKU" }],
  rows: [{ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] }],
  notes: []
})

/**
 * A member client whose `ImportResultCounts` answers `counts` and whose `ImportOutcomes` hands out `pages` in order,
 * each but the last with the next one's cursor (its index, as text).
 */
export const resultModelWith = Effect.fnUntraced(function* (stand: {
  readonly counts: ReturnType<CountsCall>
  readonly pages: ReadonlyArray<ReadonlyArray<RowOutcome>>
}): Effect.fn.Return<ResultModel, never, Scope.Scope> {
  const world = yield* modelWorld({ importId, table, owner, members: [owner] })
  const member = yield* world.memberAs(owner)
  const asked = MutableRef.make<ReadonlyArray<O.Option<string>>>([])
  // The step reads the pages one call at a time; the client's streams of pages stay the model's own.
  const outcomes: OutcomesCall = Object.assign(
    (_input: Parameters<OutcomesCall>[0], options?: QueryOptions) =>
      Effect.suspend(() => {
        const after = O.fromUndefinedOr(options).pipe(O.flatMap((given) => O.fromUndefinedOr(given.after)))
        MutableRef.update(asked, A.append(after))
        const index = O.match(after, { onNone: () => 0, onSome: Number })
        const next = index + 1
        // A cursor this stand-in never handed out is the test's own mistake: it dies.
        return A.get(stand.pages, index).pipe(
          Effect.fromOption,
          Effect.orDie,
          Effect.map((entries) => ({ entries, cursor: next < stand.pages.length ? String(next) : null }))
        )
      }),
    { pages: member.ImportOutcomes.pages, entries: member.ImportOutcomes.entries }
  )
  const client: MemberClient = { ...member, ImportResultCounts: () => stand.counts, ImportOutcomes: outcomes }
  return { client, asked }
})

/**
 * A member client for an import the model has no record of: `ImportResultCounts` answers `ImportNotFound`, as for an
 * import confirmed before Confirm went through the model.
 */
export const noModelRecord = resultModelWith({ counts: Effect.fail(notThere), pages: [] })
