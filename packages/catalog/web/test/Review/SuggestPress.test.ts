/**
 * The press of Suggest fixes, predicted on a real Catalog hosted in memory: a press the import's own `predict` refuses
 * ends on the page with the server's own refusal and is never sent, a press it takes shows its pass running before the
 * model answers and holds back no column match, and the same press sent again under its command id starts no second
 * pass.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Filter from "effect/Filter"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { Open } from "@inventory/catalog-domain/Import/Import.state"
import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import {
  askSuggestions,
  importMatching,
  matchPendingOf,
  sendSuggestionAskOf,
  suggestionPassOf
} from "@inventory/catalog-web/Import/Imports.atoms"
import { settle } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { registryOnTestClock, registryStart } from "../support/catalog.ts"
import { textFile } from "../support/files.ts"
import { modelWorld } from "../support/modelWorld.ts"
import { memberStart } from "../support/session.ts"
import { stage } from "../support/stage.ts"

type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>

const importId = ImportId.make("00000000-0000-4000-8000-000000000031")

/** A member of the import's organization with `role`, by id and name. */
const memberAs = (who: { readonly id: string; readonly name: string; readonly role: Member["role"] }): Member =>
  Member.make({
    id: MemberId.make(who.id),
    name: DisplayName.make(who.name),
    role: who.role,
    organizationId: OrganizationId.make(memberStart.organization),
    organizationName: DisplayName.make(memberStart.organization)
  })

/** Who staged the import: may ask for suggestions. */
const owner = memberAs({ id: "mem_dana", name: "Dana", role: "admin" })
/** A viewer of the import's organization: may read the import, may not ask for suggestions. */
const viewer = memberAs({ id: "mem_vic", name: "Vic", role: "viewer" })

/** The Review step's page in a test, and what it has sent and shown. */
interface ReviewPage {
  /** The model as the page's member, asked directly by the test, outside the page. */
  readonly client: MemberClient
  readonly registry: AtomRegistry.AtomRegistry
  /** How many asks for suggestions the page has sent. */
  readonly sent: MutableRef.MutableRef<number>
  /** Presses Suggest fixes. */
  readonly ask: () => void
  /** What the presses that ended were refused with, in order. */
  readonly refusals: () => ReadonlyArray<unknown>
  /** Whether the page shows a pass running; none while it shows no open import. */
  readonly running: () => O.Option<boolean>
  /** Delivers the events the model has recorded to its views: the host delivers none until asked. */
  readonly drain: Effect.Effect<void>
}

/** A command id of a request the test sends the model itself, outside the page. */
const byTheTest = (n: number) => ({ commandId: `suggest-press-test-${n}` })

/**
 * One import staged on the model, and the Review step's page of `who` on it: its status followed as the page follows
 * it, and every ask for suggestions the page sends counted, then held until `answer` lets it through.
 */
const reviewPage = Effect.fnUntraced(function* (input: {
  readonly who: Member
  readonly answer: Effect.Effect<void>
}): Effect.fn.Return<ReviewPage, never, Scope.Scope> {
  const table = yield* stage(textFile("SKU,Name\nA-1,Chair"))
  const world = yield* modelWorld({ importId, table, owner, members: [owner, viewer] })
  const client = yield* world.memberAs(input.who)
  const sent = MutableRef.make(0)
  const page = {
    ...client,
    RecordSuggestion: (...ask: Parameters<typeof client.RecordSuggestion>) =>
      Effect.sync(() => MutableRef.update(sent, Num.increment)).pipe(
        Effect.andThen(input.answer),
        Effect.andThen(client.RecordSuggestion(...ask))
      )
  }
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {},
    signedIn: O.some(Atom.make(O.some(input.who))),
    model: O.some(page),
    watchedOn: O.some(client)
  })
  // What the Suggest fixes button reads: the pass shown, and whether its press is still out.
  registry.mount(suggestionPassOf(importId))
  registry.mount(sendSuggestionAskOf(importId))
  yield* settle
  const ends = MutableRef.make<ReadonlyArray<Exit.Exit<unknown, unknown>>>([])
  const ask = () => askSuggestions({ registry, importId, ended: (exit) => MutableRef.update(ends, A.append(exit)) })
  const refusals = () => ends.pipe(MutableRef.get, A.filterMap(Filter.fromPredicateOption(Exit.findErrorOption)))
  const running = () => O.map(registry.get(suggestionPassOf(importId)), (pass) => pass.running)
  return { client, registry, sent, ask, refusals, running, drain: world.drain }
})

describe("a press of Suggest fixes", () => {
  it.effect(
    "by a viewer is refused on the page with the server's own refusal, and no request is sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const page = yield* reviewPage({ who: viewer, answer: Effect.void })
      expect(page.running()).toEqual(O.some(false))

      page.ask()
      yield* settle
      const server = yield* Effect.flip(
        page.client.RecordSuggestion(RecordSuggestion.Command.make({ importId }), byTheTest(1))
      )
      expect(server).toEqual(NotPermitted.make({ required: "editor" }))
      expect(page.refusals()).toEqual([server])
      expect(MutableRef.get(page.sent)).toBe(0)
      expect(page.running()).toEqual(O.some(false))
    })
  )

  it.effect(
    "while the page shows a pass running is refused on the page as the server refuses it, and no second request is sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const page = yield* reviewPage({ who: owner, answer: Effect.void })
      page.ask()
      yield* AtomRegistry.getResult(page.registry, sendSuggestionAskOf(importId), { suspendOnWaiting: true })
      expect(MutableRef.get(page.sent)).toBe(1)
      expect(page.running()).toEqual(O.some(true))

      page.ask()
      yield* settle
      const server = yield* Effect.flip(
        page.client.RecordSuggestion(RecordSuggestion.Command.make({ importId }), byTheTest(2))
      )
      expect(RecordSuggestion.SuggestionsStillRunning.is(server)).toBe(true)
      expect(page.refusals()).toEqual([server])
      expect(MutableRef.get(page.sent)).toBe(1)
    })
  )

  it.effect(
    "that the model takes shows its pass running from the press, before the model answers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const gate = yield* Deferred.make<void>()
      const page = yield* reviewPage({ who: owner, answer: Deferred.await(gate) })
      expect(page.running()).toEqual(O.some(false))

      page.ask()
      yield* settle
      // Sent and not yet answered: the pass already reads as running.
      expect(MutableRef.get(page.sent)).toBe(1)
      expect(page.registry.get(sendSuggestionAskOf(importId)).waiting).toBe(true)
      expect(page.running()).toEqual(O.some(true))

      yield* Deferred.succeed(gate, undefined)
      yield* AtomRegistry.getResult(page.registry, sendSuggestionAskOf(importId), { suspendOnWaiting: true })
      expect(page.refusals()).toEqual([])
      expect(page.running()).toEqual(O.some(true))
    })
  )

  it.effect(
    "on its way is not a column match on its way, so the columns can still be matched",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const gate = yield* Deferred.make<void>()
      const page = yield* reviewPage({ who: owner, answer: Deferred.await(gate) })
      page.registry.mount(matchPendingOf(importId))

      page.ask()
      yield* settle
      // The ask's change is shown on the import's status, and no match is counted as on its way.
      expect(page.registry.get(importMatching.pending(importId))).toHaveLength(1)
      expect(page.registry.get(matchPendingOf(importId))).toEqual([])
      yield* Deferred.succeed(gate, undefined)
      yield* AtomRegistry.getResult(page.registry, sendSuggestionAskOf(importId), { suspendOnWaiting: true })
    })
  )

  it.effect(
    "sent again under its first command id is answered from its first receipt and records no second pass",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const page = yield* reviewPage({ who: owner, answer: Effect.void })
      const command = RecordSuggestion.Command.make({ importId })
      const once = byTheTest(3)
      const first = yield* page.client.RecordSuggestion(command, once)
      const again = yield* page.client.RecordSuggestion(command, once)
      expect([again.stream, again.version, again.commits]).toEqual([first.stream, first.version, first.commits])

      // Read after the second receipt, once the views have the recorded events, the import counts one ask for
      // suggestions: one pass.
      yield* page.drain
      const status = yield* page.client.ImportStatus.get(importId, { atLeast: again.commits })
      expect(O.map(O.filter(O.fromNullishOr(status), Open.is), (open) => open.suggestions)).toEqual(O.some(1))
    })
  )
})
