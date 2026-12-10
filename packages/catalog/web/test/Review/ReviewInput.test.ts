/**
 * What the Review step works its review out from: the staged rows, and the choices, stored items, created rows and
 * suggestions of the model's read of the import (`ImportReview`), never the import's view (`GET /imports/:id`, which
 * every page here leaves unanswered: asked, it dies). A read that comes back with the same values keeps the input
 * worked out before, and the suggestions a person asks for are put into the read the review is worked out from.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { SuggestOutcome } from "@inventory/catalog-contract/Import/Import.read"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { importTableOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { importReviewOf, suggestFixes } from "@inventory/catalog-web/Import/Imports.atoms"
import { reviewInputOf } from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { recheckOf } from "@inventory/catalog-web/Review/ReviewStep.atoms"
import { settle } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { importId, registryOnTestClock, registryStart } from "../support/catalog.ts"
import { modelWorld } from "../support/modelWorld.ts"

type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>
type ReviewCall = MemberClient["ImportReview"]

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
  rows: [
    { rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] },
    { rowNumber: 3, cells: [StagedCell.make({ text: "NUT", shown: O.none() })] }
  ],
  notes: []
})

const nameSuggestion = (id: string) =>
  Suggestion.cases.Name.make({
    id: SuggestionId.make(id),
    rowId: RowId.make("row-3"),
    rowNumber: 3,
    from: "",
    to: "Hex nut",
    by: suggestedByRule,
    confidence: "Low",
    basis: ProposalEvidence.cases.Legacy.make({ text: "Description names a nut" })
  })

/** A suggestion the model stores for the import before the page opens. */
const stored = nameSuggestion("00000000-0000-4000-8000-000000000003")
/** A suggestion the person asks for on the page. */
const asked = nameSuggestion("00000000-0000-4000-8000-000000000004")

/** The model's read as these tests make it: the read the model answers, with one created row and one suggestion. */
const modelParts = { createdIds: ["row-2"], suggestions: [stored] }

/**
 * A page whose model answers `ImportReview` with `modelParts` laid on the read it would give, and counts each time it
 * is asked; its HTTP client answers the staged rows and `suggest`, and nothing else.
 */
const reviewPage = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly registry: AtomRegistry.AtomRegistry; readonly reads: MutableRef.MutableRef<number> },
  never,
  Scope.Scope
> {
  const world = yield* modelWorld({ importId, table, owner, members: [owner] })
  const member = yield* world.memberAs(owner)
  const reads = MutableRef.make(0)
  const review: ReviewCall = (...args: Parameters<ReviewCall>) =>
    Effect.suspend(() => {
      MutableRef.update(reads, Num.increment)
      return Effect.map(member.ImportReview(...args), (read) => Struct.assign(read, modelParts))
    })
  const registry = yield* registryOnTestClock({
    ...registryStart,
    model: O.some({ ...member, ImportReview: review }),
    endpoints: {
      imports: {
        table: () => Effect.succeed(table),
        suggest: () =>
          Effect.succeed(
            SuggestOutcome.make({
              suggestions: [stored, asked],
              made: [asked],
              answeredBy: SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.AllowanceUsed.make({}) }),
              lines: [SuggestionLine.cases.NamesFromDescription.make({ count: 1 })]
            })
          )
      }
    }
  })
  return { registry, reads }
})

/** Mounts what the review is worked out from and waits for the model's read and the staged rows. */
const opened = Effect.fnUntraced(function* (registry: AtomRegistry.AtomRegistry): Effect.fn.Return<void> {
  registry.mount(reviewInputOf(importId))
  registry.mount(recheckOf(importId))
  yield* AtomRegistry.getResult(registry, importReviewOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
  yield* AtomRegistry.getResult(registry, importTableOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
  yield* settle
})

describe("what the review is worked out from", () => {
  it.effect(
    "is the model's read of the import and the staged rows, with the import's view never asked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry } = yield* reviewPage()
      yield* opened(registry)
      const read = importReviewOf(importId).peek(registry)
      const input = registry.get(reviewInputOf(importId))
      assertSome(
        O.map(input, (worked) => ({
          table: worked.table,
          createdIds: worked.createdIds,
          suggestions: worked.suggestions
        })),
        { table, createdIds: ["row-2"], suggestions: [stored] }
      )
      // The choices and stored items are the read's own, as the model answered them.
      assertSome(
        O.map(
          O.all({ read, input }),
          ({ read, input }) => [input.choices === read.choices, input.storedItems === read.storedItems] as const
        ),
        [true, true]
      )
      // The row check a cell editor runs is built from the same input.
      assertSome(registry.get(recheckOf(importId)).pipe(O.map(() => true)), true)
    })
  )

  it.effect(
    "stays the same object when the model's read comes back with the same values",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry, reads } = yield* reviewPage()
      yield* opened(registry)
      const first = registry.get(reviewInputOf(importId))
      registry.refresh(importReviewOf(importId))
      yield* AtomRegistry.getResult(registry, importReviewOf(importId), { suspendOnWaiting: true }).pipe(Effect.orDie)
      yield* settle
      const second = registry.get(reviewInputOf(importId))
      // Read twice, decoded anew each time: the 50,000 rows are not worked out again.
      expect(MutableRef.get(reads)).toBe(2)
      assertSome(
        O.map(O.all({ first, second }), ({ first, second }) => first === second),
        true
      )
    })
  )

  it.effect(
    "takes the suggestions a person asks for into the model's read it is worked out from",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry, reads } = yield* reviewPage()
      yield* opened(registry)
      registry.mount(suggestFixes)
      registry.set(suggestFixes, importId)
      yield* settle
      assertSome(
        O.map(registry.get(reviewInputOf(importId)), (input) => input.suggestions),
        [stored, asked]
      )
      assertSome(
        O.map(importReviewOf(importId).peek(registry), (read) => read.suggestions),
        [stored, asked]
      )
      // Put in place from the answer: the model is not asked again for it.
      expect(MutableRef.get(reads)).toBe(1)
    })
  )
})
