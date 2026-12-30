/**
 * A withdrawal as a member's browser sends it: `WithdrawAct` through the `Session` middleware and the member's Api, in
 * process on the memory host. What holds on Durable Objects is shown by the app's stack test, which races the two.
 *
 * The one thing not to break: once a withdrawal is accepted, the choice was recorded before it or never is, and an
 * open review does not become stale by it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import type { Scope } from "effect/Scope"
import * as Struct from "effect/Struct"

import { MatchedSince, WithdrawnSince } from "@inventory/catalog-domain/Import/Import.rejection"

import { skuInA } from "./columnTexts.ts"
import { importId, pressOn, staged } from "./stagedImport.ts"

const lost = "5b2f8a40-6c1d-4e7a-8f33-1a9c0d2e4b61"
const next = "5b2f8a40-6c1d-4e7a-8f33-1a9c0d2e4b62"

type Staged = Effect.Success<typeof staged>
type Member = Staged["asBen"]
/** What a call here can end with besides its answer; a copy that was taken where it must be refused is one of them. */
type CaseError =
  | Effect.Error<typeof staged>
  | Effect.Error<ReturnType<Staged["status"]>>
  | Effect.Error<ReturnType<Member["WithdrawAct"]>>
  | Effect.Error<ReturnType<Member["DecideRow"]>>
  | Effect.Error<ReturnType<Member["MatchColumn"]>>
  | Effect.Success<ReturnType<Member["DecideRow"]>>
  | Effect.Success<ReturnType<Member["MatchColumn"]>>

const choice = Struct.assign(pressOn(0), { step: lost })
const match = { importId, columns: skuInA, saw: 0, opening: 0, step: O.some(lost) }
const withdrawal = { importId, step: lost }

describe("A choice's withdrawal, through CatalogMemberApi", () => {
  for (const first of ["choice", "withdrawal"] as const) {
    it.effect(
      `a choice and its withdrawal sent together, the ${first} first: recorded once or never, and no late copy`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseError, Scope> {
        const { asBen, commits, status } = yield* staged
        const chosen = Effect.result(asBen.DecideRow(choice, { consistency: "strong" }))
        const withdrawn = asBen.WithdrawAct(withdrawal, { consistency: "strong" })
        const answers =
          first === "choice"
            ? yield* Effect.all({ chosen, withdrawn }, { concurrency: "unbounded" })
            : yield* Effect.all({ withdrawn, chosen }, { concurrency: "unbounded" })
        const recorded = commits()
        const late = yield* Effect.flip(asBen.DecideRow(choice))
        expect(late).toBeInstanceOf(WithdrawnSince)
        expect(commits()).toBe(recorded)
        const read = yield* status()
        expect(read).toMatchObject({
          changes: Result.match(answers.chosen, { onSuccess: () => 1, onFailure: () => 0 })
        })
      }, Effect.scoped)
    )
  }

  it.effect(
    "a choice and a match of the withdrawn step are refused, and the open review stays current",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseError, Scope> {
      const { asAna, asBen, commits, status } = yield* staged
      yield* asBen.WithdrawAct(withdrawal, { consistency: "strong" })
      const recorded = commits()
      const row = yield* Effect.flip(asBen.DecideRow(choice))
      const column = yield* Effect.flip(asBen.MatchColumn(match))
      expect(row).toBeInstanceOf(WithdrawnSince)
      expect(column).toBeInstanceOf(WithdrawnSince)
      expect(commits()).toBe(recorded)
      const untouched = yield* status()
      expect(untouched).toMatchObject({ changes: 0, matching: 0 })
      // The step is Ben's alone: Ana's press under the same one, from a screen opened before the withdrawal, is taken.
      const taken = yield* asAna.DecideRow(choice, { consistency: "strong" })
      expect(taken.reply).toEqual({ change: 1 })
    }, Effect.scoped)
  )

  it.effect(
    "the next choice of the same member is taken",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseError, Scope> {
      const { asBen } = yield* staged
      yield* asBen.WithdrawAct(withdrawal, { consistency: "strong" })
      const taken = yield* asBen.DecideRow(Struct.assign(choice, { step: next }), { consistency: "strong" })
      expect(taken.reply).toEqual({ change: 1 })
    }, Effect.scoped)
  )

  it.effect(
    "a late copy of a match recorded before its withdrawal says withdrawn, not that a colleague matched since",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseError, Scope> {
      const { asBen, status } = yield* staged
      yield* asBen.MatchColumn(match, { consistency: "strong" })
      yield* asBen.WithdrawAct(withdrawal, { consistency: "strong" })
      const late = yield* Effect.flip(asBen.MatchColumn(match))
      expect(late).toBeInstanceOf(WithdrawnSince)
      // The withdrawal took nothing back: the match stands, and another step's match is told of it.
      const read = yield* status()
      expect(read).toMatchObject({ matching: 1, columns: skuInA })
      const other = yield* Effect.flip(asBen.MatchColumn(Struct.assign(match, { step: O.some(next) })))
      expect(other).toBeInstanceOf(MatchedSince)
    }, Effect.scoped)
  )

  it.effect(
    "a withdrawal sent twice records one: resent under its commandId, or under a new one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseError, Scope> {
      const { asBen, commits } = yield* staged
      yield* asBen.WithdrawAct(withdrawal, { commandId: "withdraw-1", consistency: "strong" })
      const recorded = commits()
      yield* asBen.WithdrawAct(withdrawal, { commandId: "withdraw-1" })
      yield* asBen.WithdrawAct(withdrawal, { commandId: "withdraw-2" })
      expect(commits()).toBe(recorded)
    }, Effect.scoped)
  )

  it.effect(
    "a crafted step that spells another member's withdrawal is refused before anything is recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CaseError, Scope> {
      const { asAna, asBen, commits } = yield* staged
      const recorded = commits()
      const crafted = yield* Effect.exit(asBen.WithdrawAct({ importId, step: `x||act:ana/${lost}` }))
      expect(commits()).toBe(recorded)
      Exit.match(crafted, {
        onFailure: (cause) => expect(Cause.pretty(cause)).toContain("step"),
        onSuccess: () => expect.fail("The command accepted a step that is no UUID")
      })
      const taken = yield* asAna.DecideRow(choice, { consistency: "strong" })
      expect(taken.reply).toEqual({ change: 1 })
    }, Effect.scoped)
  )
})
