/**
 * The imports as atoms: one import's view and its staged rows, the open and past imports, and removing one. The rule
 * this file protects: what one screen learned (a staged file's view and rows, a draft's new revision) is put in place
 * for the next screen, which then does not wait on a request; and a staged file's rows, which never change, are asked
 * for once and kept for the page.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { toast } from "sonner"

import { perKey } from "@beep/browser/PerKey.runtime"

import type { ImportView, OpenImports, SuggestOutcome } from "@inventory/catalog-contract/Import/Import.read"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { RemoveRequest, TakeBackRequest, pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { Open } from "@inventory/catalog-domain/Import/Import.state"
import { ImportStatus } from "@inventory/catalog-domain/Import/ImportStatus.view"
import type * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import type * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import { apiRuntime, invalidate, outlivesThePage } from "@inventory/client/Api.runtime"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import type { Prediction } from "@inventory/client/Model.runtime"
import type { PredictAt } from "@inventory/client/Model.schema"
import { optimisticWrite, shown } from "@inventory/client/Optimistic.atoms"
import { optimisticChange } from "@inventory/client/Optimistic.rules"
import { Commit } from "@inventory/client/Receipt.schema"
import { navigate } from "@inventory/ui/Route.browser"

import { catalogKeys } from "./Catalog.data.ts"
import type { CatalogClient, Client } from "./Catalog.runtime.ts"
import { catalogApi, catalogModel } from "./Catalog.runtime.ts"
import { forgetDraft, removedHere } from "./Draft.atoms.ts"
import { BrowserFile } from "./Reading/values/BrowserFile.value.ts"
import { WorkbookDetails } from "./Reading/values/WorkbookDetails.value.ts"

/** What an import's request can fail with: the endpoint's refusals, and a write not sent after a switch of organization. */
type ImportEndpointError<K extends keyof Client["imports"]> =
  | Effect.Error<ReturnType<Client["imports"][K]>>
  | NotSentElsewhere

/**
 * One import as the server has it now: status, decisions, what is already stored, the result once confirmed. Asked
 * again whenever the person comes back to the tab, however fresh, so decisions made on another screen show up.
 */
export const importView = perKey((id: ImportId) =>
  catalogApi.query((api) => api.imports.get({ params: { id } }), {
    keep: "unwatched",
    reactivityKeys: O.some(catalogKeys.import(id))
  })
)

/** `importView`, asked again when the tab regains focus: what the import's screens read. */
export const importViewShown = perKey((id: ImportId) => Atom.refreshOnWindowFocus(importView(id)))

/**
 * Mounted by the import page, whatever it draws: an import opened by its address and found removed has no step to
 * follow its draft, and what the person's closed tabs kept for it is let go and named here all the same.
 */
export const followRemoval = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      const registry = get.registry
      get.subscribe(
        importViewShown(id),
        (result) => {
          if (!AsyncResult.isFailure(result) || result.waiting) return
          const gone = result.cause.pipe(Cause.findErrorOption, O.filter(S.is(ImportNotFound)))
          if (O.isSome(gone)) removedHere({ registry, id, error: gone.value })
        },
        { immediate: true }
      )
    }),
    0
  )
)

/** One staged file's rows. They never change once staged: asked for once and kept for the page. */
export const importTable = perKey((id: ImportId) =>
  catalogApi.query((api) => api.imports.table({ params: { id } }), { keep: "page", reactivityKeys: O.none() })
)

/**
 * A view with some of its parts replaced: a copy of the same class, not decoded again. The view was decoded when it
 * arrived and the parts come typed from another answer; a view can hold thousands of stored items.
 */
export const viewWith: {
  (parts: Partial<ImportView>): (held: ImportView) => ImportView
  (held: ImportView, parts: Partial<ImportView>): ImportView
} = dual(2, (held: ImportView, parts: Partial<ImportView>): ImportView => {
  const copy: ImportView = Object.create(Object.getPrototypeOf(held))
  return Object.assign(copy, held, parts)
})

/**
 * Changes the view held for an import, worked out from the view as it is held at this moment: an answer that took
 * its time (suggestions, a saved decision) changes only its own part, and never takes back what landed meanwhile.
 * With no view held there is nothing to change: the next screen asks the server.
 */
export const changeView = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly change: (held: ImportView) => ImportView
}): void => {
  const read = importView(input.id)
  // Looked at without asking: with no view held there is nothing to change.
  O.map(read.peek(input.registry), (now) => {
    const next = input.change(now)
    if (next !== now) input.registry.set(read, next)
  })
}

/**
 * Puts a view the server answered with in place, unless the one held is of a later revision: two requests can answer
 * in the other order, and the earlier answer must not replace the later one.
 */
export const putView = (input: { readonly registry: AtomRegistry.AtomRegistry; readonly view: ImportView }): void => {
  const read = importView(input.view.id)
  // Looked at without asking: a card's Continue must not start a request for the view it is about to give.
  if (O.exists(read.peek(input.registry), (now) => now.revision > input.view.revision)) return
  input.registry.set(read, input.view)
}

/** A workbook chosen in this tab, kept so the person can read another of its sheets without choosing it again. */
export class OpenWorkbook extends S.Opaque<OpenWorkbook, { readonly brand: unique symbol }>()(
  S.Struct({
    file: BrowserFile.annotateKey({ description: "The original browser file" }),
    ...WorkbookDetails.fields
  }).annotate({ description: "A chosen workbook and its sheets, held in this tab" })
) {}
export declare namespace OpenWorkbook {
  export interface Encoded extends WorkbookDetails.Encoded {
    readonly file: File
  }
}

/**
 * The workbook behind an import, when it was chosen in this tab: kept for the page so the person can read another of
 * its sheets without choosing it again. Gone after a reload: a browser cannot keep the file.
 */
export const openWorkbook = perKey((_importId: string) =>
  Atom.make<O.Option<OpenWorkbook>>(O.none()).pipe(Atom.keepAlive)
)

/**
 * The imports nobody has confirmed yet, newest first, each a file of its own: the first screen offers to continue or
 * remove each. The server sends the newest few in full and counts the rest (`older`). Shown through removals.
 */
export const openImports = shown(
  catalogApi.query((api) => api.imports.open(), { keep: "unwatched", reactivityKeys: O.some(catalogKeys.openImports) })
)

/**
 * The imports confirmed at least once, last confirmed first, each with how many of its items are stored now: the way
 * back to a past import's result from the first screen and from Activity. The server counts the older ones.
 */
export const pastImports = catalogApi.query((api) => api.imports.past(), {
  keep: "unwatched",
  reactivityKeys: O.some(catalogKeys.pastImports)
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
 */
export const removeImport = Atom.family((id: ImportId) =>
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
      optimisticChange(openImports, (list: OpenImports, _view: ImportView) => ({
        ...list,
        views: A.filter(list.views, (entry) => entry.id !== id)
      }))
    ],
    failed: (view) => `${view.fileName} was not removed.`,
    onAnswer: dual(3, (_answer: void, view: ImportView, registry: AtomRegistry.AtomRegistry): void => {
      // Said when the server answers, not after the list has been read again: that read can take seconds.
      toast(`Removed ${view.fileName}`)
      importView(id).letGo(registry)
      importTable(id).letGo(registry)
      // The draft goes too, with the rows kept for it by this tab, by tabs that are gone and by an older page; a tab
      // still open erases its own when it finds the import gone.
      forgetDraft({ registry, id })
      registry.set(openWorkbook(id), O.none())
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
 */
export const giveView = Atom.fnSync((view: ImportView, get) => {
  putView({ registry: get.registry, view })
})

type StatusEntry = Parameters<typeof ImportStatus.evolve>[1]
type StatusState = Parameters<typeof ImportStatus.evolve>[0]
type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>
type MatchPrediction = Prediction<ColumnMatched.Event, StatusEntry["envelope"]>
const MatchPrediction = Data.taggedEnum<MatchPrediction>()

/** The live import status with this tab's outstanding column match shown. */
export const importMatching = catalogModel.predicted({
  watch: dual(2, (client: MemberClient, id: ImportId) => client.ImportStatus.watch(id)),
  events: dual(2, (client: MemberClient, id: ImportId) => client.ImportStatus.events(id)),
  fold: dual(4, (id: ImportId, state: StatusState, event: ColumnMatched.Event, envelope: StatusEntry["envelope"]) =>
    ImportStatus.evolve(state, { name: "Import", event, source: Import.ref(id), envelope })
  )
})

/** The review projected from the model, waiting for any match receipt from this page. */
export const importReviewOf = perKey((id: ImportId) =>
  catalogModel.queried(
    (client, get, atLeast) => {
      const shown = importMatching.shown(id)
      const position = get.registry.getNodes().has(shown)
        ? O.flatMap(AsyncResult.value(get.registry.get(shown)), (snapshot) => O.fromNullOr(snapshot.position))
        : O.none()
      const visible = O.match(position, {
        onNone: () => atLeast,
        onSome: ({ stream, seq }) => [...atLeast, Commit.make({ stream, version: seq })]
      })
      return client.ImportReview({ importId: id }, { atLeast: visible })
    },
    {
      reactivityKeys: catalogKeys.import(id),
      keep: "page"
    }
  )
)

/** Refresh projected match details for a match confirmed in this or another tab. */
export const followMatchReviewOf = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      let last = O.none<number>()
      get.subscribe(
        importMatching.shown(id),
        (reported) => {
          if (A.isReadonlyArrayNonEmpty(get.registry.get(importMatching.pending(id)))) return
          const matching = O.flatMap(AsyncResult.value(reported), ({ state }) =>
            O.map(O.liftPredicate(state, S.is(Open)), (open) => open.matching)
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

/** Send the columns and matching captured when the person pressed, using one command id for every attempt. */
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

/** What a confirm, a reopen or a take-back changes besides the import itself: what lists it and what it wrote. */
const afterImportChange = [...catalogKeys.openImports, ...catalogKeys.pastImports, ...catalogKeys.activity] as const

/**
 * Opens a confirmed import's review again (to fix what was not imported): its new view is put in place at once, and
 * the lists of open and past imports and the audit trail are asked again.
 */
export const reopenImport = apiRuntime.fn<ImportId>()(
  Effect.fnUntraced(function* (
    id: ImportId
  ): Effect.fn.Return<ImportView, ImportEndpointError<"reopen">, AtomRegistry.AtomRegistry | CatalogClient> {
    const opened = yield* catalogApi.ask((api) => outlivesThePage(api.imports.reopen({ params: { id } })))
    const registry = yield* AtomRegistry.AtomRegistry
    registry.set(importView(id), opened)
    invalidate(afterImportChange)
    return opened
  }),
  { concurrent: true }
)

/** Takes a confirmed import back: one atomic write on the server; its new view is put in place at once. */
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
    registry.set(importView(view.id), done)
    invalidate([...afterImportChange, ...catalogKeys.items, ...catalogKeys.itemFacets, ...catalogKeys.changes])
    return done
  }),
  { concurrent: true }
)

/**
 * Asks for suggestions where the rules have none. Nothing it returns changes a row: each waits for the person. The
 * suggestions are put into the import's view as it is held when they arrive, where the review reads them: decisions
 * saved and a column matched while the model worked stay.
 */
export const suggestFixes = apiRuntime.fn<ImportId>()(
  Effect.fnUntraced(function* (
    id: ImportId
  ): Effect.fn.Return<SuggestOutcome, ImportEndpointError<"suggest">, AtomRegistry.AtomRegistry | CatalogClient> {
    const outcome = yield* catalogApi.ask((api) => api.imports.suggest({ params: { id } }))
    const registry = yield* AtomRegistry.AtomRegistry
    changeView({ registry, id, change: viewWith({ suggestions: outcome.suggestions }) })
    return outcome
  }),
  { concurrent: true }
)

/**
 * A confirm the server made (the review's draft sends it: `ReviewDraft.atoms.ts`): the import's new view, with the
 * result, is put in place at once, and what the confirm wrote is asked for again.
 */
export const putConfirmed = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly view: ImportView
}): void => {
  input.registry.set(importView(input.view.id), input.view)
  invalidate([...afterImportChange, ...catalogKeys.items, ...catalogKeys.itemFacets, ...catalogKeys.changes])
}

/**
 * The browser asks before the page is left while any import has rows still to be sent, wherever the person is in the
 * app. The workspace keeps it mounted for the page.
 */
export { askBeforeLeaving } from "./Draft.atoms.ts"
