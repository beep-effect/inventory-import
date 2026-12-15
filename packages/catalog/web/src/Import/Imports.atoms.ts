/**
 * The imports as atoms: the open and past imports, removing one, its column match and the review the model projects,
 * and the requests that change an import (reopen, take back, the ask for suggestions). The rule this file protects:
 * what one screen learned (a card's view, a request's answer) is put in place for the next screen, which then does
 * not wait on a request; and nothing of a removed import is kept in the tab.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"

import type { ImportView, OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { RemoveRequest, TakeBackRequest, pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { Open } from "@inventory/catalog-domain/Import/Import.state"
import { ImportStatus } from "@inventory/catalog-domain/Import/ImportStatus.view"
import type * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import type * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import type * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import type { PassOutcome } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import { PassOutcomeText } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import { apiRuntime, invalidate, outlivesThePage } from "@inventory/client/Api.runtime"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import type { Prediction } from "@inventory/client/Model.runtime"
import type { PredictAt } from "@inventory/client/Model.schema"
import { optimisticWrite, shown } from "@inventory/client/Optimistic.atoms"
import { optimisticChange } from "@inventory/client/Optimistic.rules"
import { Commit } from "@inventory/client/Receipt.schema"
import { navigate } from "@inventory/ui/Route.browser"
import { toast } from "@inventory/ui/components/toast"

import { catalogKeys } from "../Catalog.data.ts"
import type { CatalogClient, Client } from "../Catalog.runtime.ts"
import { catalogApi, catalogModel } from "../Catalog.runtime.ts"
import { forgetDraft } from "../Draft/Draft.runtime.ts"
import { followItemsLeaving } from "../Items/ItemsArrival.atoms.ts"
import { importTableOf, importViewOf, openWorkbookOf } from "./ImportView.atoms.ts"
import { afterImportChange } from "./Imports.data.ts"
import { putView } from "./Imports.runtime.ts"
import { askedWhenRefused } from "./ReaderRefused.runtime.ts"

/** What an import's request can fail with: the endpoint's refusals, and a write not sent after a switch of organization. */
type ImportEndpointError<K extends keyof Client["imports"]> =
  | Effect.Error<ReturnType<Client["imports"][K]>>
  | NotSentElsewhere

/**
 * The imports nobody has confirmed yet, newest first, each a file of its own: the first screen offers to continue or
 * remove each. The server sends the newest few in full and counts the rest (`older`). Shown through removals.
 *
 * @category constants
 */
export const openImports = shown(
  catalogApi.query((api) => api.imports.open(), { keep: "Unwatched", reactivityKeys: O.some(catalogKeys.openImports) })
)

/**
 * The imports confirmed at least once, last confirmed first, each with how many of its items are stored now: the way
 * back to a past import's result from the first screen. The catalog's model answers it (`PastImports`), counts the
 * older ones, and is asked with the receipts this read owes.
 *
 * @category constants
 */
export const pastImports = catalogModel.queried((client, _get, atLeast) => client.PastImports({}, { atLeast }), {
  keep: "Unwatched",
  reactivityKeys: catalogKeys.pastImports
})

/** Goes to the first screen when the address names this import, and stays where it is otherwise. */
const leaveIfNamed = (id: ImportId): void => {
  if (new URLSearchParams(window.location.search).get("import") === id) navigate("/", { replace: false })
}

/**
 * Removes an import nobody has confirmed: its staged rows and the decisions made on it. The server refuses one that
 * has created records. Optimistic: the card goes the moment the person confirms, and comes back in its place, with
 * the reason, if the server refuses. Either way the list is asked for again, which also brings in an older file, and
 * takes away one somebody else removed meanwhile. One write per import, so removing one file leaves the others'
 * Remove buttons alone. An import that is already gone (someone else removed it, or the first answer was lost and the
 * request went again) is what the person asked for: it counts as removed. Afterwards the tab keeps nothing of it: its
 * view and its staged rows are let go, its draft is emptied and the workbook it was read from is forgotten.
 *
 * @category constructors
 */
export const removeImportOf = perKey((id: ImportId) =>
  optimisticWrite({
    // The address may still name it (its own Upload step): the page leaves it first, or it would go on asking for
    // an import that is gone.
    // The press's own id, made once and sent again with any retry, and the import's last change as the card's view
    // named it.
    send: (view: ImportView) =>
      Effect.sync(() => leaveIfNamed(id)).pipe(
        Effect.andThen(
          Effect.sync(() =>
            RemoveRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), seen: pressOf(view.press).seen })
          )
        ),
        Effect.flatMap((payload) =>
          catalogApi.send((api) => outlivesThePage(api.imports.remove({ params: { id }, payload })))
        ),
        Effect.catchTag("ImportNotFound", () => Effect.void)
      ),
    changes: [
      optimisticChange(openImports, (list: OpenImports, _view: ImportView) =>
        Struct.assign(list, {
          views: A.filter(list.views, (entry) => entry.id !== id)
        })
      )
    ],
    failed: (view) => `${view.fileName} was not removed.`,
    onAnswer: dual(3, (_answer: void, view: ImportView, registry: AtomRegistry.AtomRegistry): void => {
      // Said when the server answers, not after the list has been read again: that read can take seconds.
      toast(`Removed ${view.fileName}`)
      importViewOf(id).letGo(registry)
      importTableOf(id).letGo(registry)
      // The draft goes too, with the rows kept for it by this tab, by tabs that are gone and by an older page; a tab
      // still open erases its own when it finds the import gone.
      forgetDraft({ registry, id })
      registry.set(openWorkbookOf(id), O.none())
    }),
    readAgainAfterRefusal: true,
    settled: O.some(catalogKeys.activity)
  })
)

/**
 * Puts a view the screen already has in place for the next screen (the card's Continue): one write for every card,
 * so a card mounts no read of its own and the first screen asks for no import it only lists. Never over a later
 * revision the tab already holds, like every other answer put in place: the list the card comes from can be behind
 * what the import's own screens have since been told.
 *
 * @category programs
 */
export const giveView = Atom.fnSync((view: ImportView, get) => {
  putView({ registry: get.registry, view })
})

type StatusEntry = Parameters<typeof ImportStatus.evolve>[1]
type StatusState = Parameters<typeof ImportStatus.evolve>[0]
type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>
type MatchPrediction = Prediction<ColumnMatched.Event, StatusEntry["envelope"]>
const MatchPrediction = Data.taggedEnum<MatchPrediction>()

/**
 * The live import status with this tab's outstanding column match shown.
 *
 * @category constants
 */
export const importMatching = catalogModel.predicted({
  watch: dual(2, (client: MemberClient, id: ImportId) => client.ImportStatus.watch(id).pipe(askedWhenRefused)),
  events: dual(2, (client: MemberClient, id: ImportId) => client.ImportStatus.events(id).pipe(askedWhenRefused)),
  fold: dual(4, (id: ImportId, state: StatusState, event: ColumnMatched.Event, envelope: StatusEntry["envelope"]) =>
    ImportStatus.evolve(state, { name: "Import", event, source: Import.ref(id), envelope })
  )
})

/**
 * What a model read of one import waits for: the receipts it owes, and the place the import's status watch has shown
 * on this page, when the page follows it. A read asked with it answers no older than what the page already shows.
 *
 * @category getters
 */
export const atLeastShown = (input: {
  readonly id: ImportId
  readonly get: Atom.AtomContext
  readonly atLeast: ReadonlyArray<Commit>
}): ReadonlyArray<Commit> => {
  const { id, get, atLeast } = input
  const shown = importMatching.shown(id)
  const position = get.registry.getNodes().has(shown)
    ? get.registry.get(shown).pipe(
        AsyncResult.value,
        O.flatMap((snapshot) => O.fromNullOr(snapshot.position))
      )
    : O.none()
  return O.match(position, {
    onNone: () => atLeast,
    onSome: ({ stream, seq }) => [...atLeast, Commit.make({ stream, version: seq })]
  })
}

/**
 * The review projected from the model, waiting for any match receipt from this page.
 *
 * @category constructors
 */
export const importReviewOf = perKey((id: ImportId) =>
  catalogModel.queried(
    (client, get, atLeast) => client.ImportReview({ importId: id }, { atLeast: atLeastShown({ id, get, atLeast }) }),
    {
      reactivityKeys: catalogKeys.import(id),
      keep: "Page"
    }
  )
)

/**
 * Refresh projected match details for a match confirmed in this or another tab.
 *
 * @category constructors
 */
export const followMatchReviewOf = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      let last = O.none<number>()
      get.subscribe(
        importMatching.shown(id),
        (reported) => {
          if (A.isReadonlyArrayNonEmpty(get.registry.get(importMatching.pending(id)))) return
          const matching = reported.pipe(
            AsyncResult.value,
            O.flatMap(({ state }) => O.map(O.liftPredicate(state, Open.is), (open) => open.matching))
          )
          O.map(matching, (next) => {
            if (O.exists(last, (previous) => previous === next)) return
            last = matching
            get.registry.refresh(importReviewOf(id))
          })
        },
        { immediate: true }
      )
    }),
    0
  )
)

/**
 * Send the columns and matching captured when the person pressed, using one command id for every attempt.
 *
 * @category constructors
 */
export const sendColumnMatchOf = perKey((id: ImportId) =>
  catalogModel.command<MatchColumn.Command>()(
    (client, command, sent) => outlivesThePage(client.MatchColumn(command, sent)),
    {
      reactivityKeys: O.some([...catalogKeys.import(id), ...catalogKeys.activity]),
      shows: O.some(
        importMatching.predicted({
          key: (command: MatchColumn.Command) => command.importId,
          predict: dual(
            3,
            (state: StatusState, command: MatchColumn.Command, { member, ...at }: PredictAt): MatchPrediction =>
              O.match(member, {
                onNone: () => MatchPrediction.Unpredictable(),
                onSome: (who) =>
                  Import.predict(
                    O.match(O.fromNullOr(state), { onNone: () => Import.definition.initial, onSome: identity }),
                    command,
                    {
                      ...at,
                      context: Context.make(
                        CurrentActor,
                        Actor.make({
                          organizationId: who.organizationId,
                          memberId: who.id,
                          name: who.name,
                          role: who.role,
                          agent: O.none()
                        })
                      )
                    }
                  )
              })
          )
        })
      )
    }
  )
)

/**
 * Opens a confirmed import's review again (to fix what was not imported): its new view is put in place at once, and
 * the lists of open and past imports and the audit trail are asked again.
 *
 * @category programs
 */
export const reopenImport = apiRuntime.fn<ImportId>()(
  Effect.fnUntraced(function* (
    id: ImportId
  ): Effect.fn.Return<ImportView, ImportEndpointError<"reopen">, AtomRegistry.AtomRegistry | CatalogClient> {
    const opened = yield* catalogApi.ask((api) => outlivesThePage(api.imports.reopen({ params: { id } })))
    const registry = yield* AtomRegistry.AtomRegistry
    registry.set(importViewOf(id), opened)
    invalidate(afterImportChange)
    return opened
  }),
  { concurrent: true }
)

/**
 * Takes a confirmed import back: its new view is put in place at once, and the Items page is asked again when the
 * take-back's items have left.
 *
 * @category programs
 */
export const takeBackImport = apiRuntime.fn<ImportView>()(
  Effect.fnUntraced(function* (
    view: ImportView
  ): Effect.fn.Return<ImportView, ImportEndpointError<"takeBack">, AtomRegistry.AtomRegistry | CatalogClient> {
    // The press's own id, made once and sent again with any retry, and the import's last change as the Result step
    // read it. It reaches the server even when the person leaves the page right after pressing.
    const payload = TakeBackRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), seen: pressOf(view.press).seen })
    const done = yield* outlivesThePage(
      catalogApi.ask((api) => api.imports.takeBack({ params: { id: view.id }, payload }))
    )
    const registry = yield* AtomRegistry.AtomRegistry
    registry.set(importViewOf(view.id), done)
    invalidate([...afterImportChange, ...catalogKeys.items, ...catalogKeys.itemFacets, ...catalogKeys.changes])
    // The items leave one by one after the take-back is recorded: the Items page is asked again once they are gone.
    followItemsLeaving({ registry, view: done })
    return done
  }),
  { concurrent: true }
)

/**
 * Sends the press of Suggest fixes: the model records it and starts one pass for the import, or refuses it while a
 * pass on that import still runs. Nothing the pass makes changes a row: each suggestion waits for the person. The
 * press names no read: what a pass made arrives when the pass ends, which the import's status says.
 *
 * @category programs
 */
export const sendSuggestionAskOf = perKey((_id: ImportId) =>
  catalogModel.command<RecordSuggestion.Command>()(
    (client, command, sent) => outlivesThePage(client.RecordSuggestion(command, sent)),
    { reactivityKeys: O.none(), shows: O.none() }
  )
)

/**
 * What the page's watch of one import shows of its suggestion passes: whether one runs now, how many were asked for,
 * and what the last one that ended did. None until the watch has shown an open import.
 *
 * @category constructors
 */
export const suggestionPassOf = perKey((id: ImportId) =>
  Atom.readable(
    (get): O.Option<{ readonly running: boolean; readonly asked: number; readonly last: O.Option<PassOutcome> }> =>
      get(importMatching.shown(id)).pipe(
        AsyncResult.value,
        O.flatMap(({ state }) => O.liftPredicate(state, Open.is)),
        O.map((open) => ({
          running: open.passAt !== 0,
          asked: open.suggestions,
          last: PassOutcomeText.decodeOption(open.lastPass)
        }))
      )
  )
)
