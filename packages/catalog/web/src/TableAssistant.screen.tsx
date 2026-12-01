/**
 * The table assistant reads requests and applies the answers to the table's view. Apply an answer only while
 * it still belongs to the person, organization and drawing of the table that asked for it.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomMount, useAtomSubscribe } from "@effect/atom-react"
import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Eq from "effect/Equal"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { ArrowUp, ChevronRight, MessageSquarePlus, Sparkles, Undo2, X } from "lucide-react"
import * as React from "react"

import { perKey } from "@beep/browser/PerKey.runtime"

import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { maxPrompt } from "@inventory/catalog-contract/Assistant/View.read"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { rulesRead } from "@inventory/catalog-domain/Assistant/TableView.rules"
import { apiNow, apiRuntime, press, registryOf } from "@inventory/client/Api"
import { member, memberKey, ofMember } from "@inventory/client/Member.atoms"
import { sayCause } from "@inventory/client/SayError"
import type { ProgressScope } from "@inventory/review/SavedProgress"
import { Button } from "@inventory/ui/components/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@inventory/ui/components/collapsible"
import { Input } from "@inventory/ui/components/input"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Spinner } from "@inventory/ui/components/spinner"

import { catalogApi } from "./Catalog.runtime.ts"
import {
  answererName,
  conversationKey,
  emptyConversation,
  lastAnsweredByRules,
  readConversation,
  writeConversation
} from "./Conversation.state.ts"
import { Applied, Conversation, Entry } from "./Conversation.state.ts"
import { Sort, ViewState } from "./internal/view.ts"
import { ViewFilter, applyAll, describe, overtaken, takeBack } from "./internal/view.ts"

/** Two column visibilities that show and hide the same columns, whatever order they were written in. */
const sameVisibility = S.toEquivalence(ViewState.fields.visibility)
/** Two sort orders that sort by the same columns the same way. */
const sameSorting = S.toEquivalence(ViewState.fields.sorting)
/** Two filter lists that filter the same columns the same way. */
const sameFilters = S.toEquivalence(ViewState.fields.filters)

/** What a submitted table request says after its surrounding spaces are removed. */
const TablePrompt = S.Trim.check(S.isMinLength(1)).annotate({
  description: "Words asking for a table view, with no surrounding spaces"
})
const readPrompt = S.decodeOption(TablePrompt)

/**
 * Who answered and the line under it, as the conversation keeps them: who answered as its case, with the reason no
 * model answered, or with what the model said it could not do.
 */
const whoAnswered = (answer: {
  readonly answeredBy: AnsweredBy
  readonly note: O.Option<string>
}): { readonly answeredBy: O.Option<AnsweredBy>; readonly note: O.Option<string> } => ({
  answeredBy: O.some(answer.answeredBy),
  note: AnsweredBy.match(answer.answeredBy, {
    Rules: (by) => O.some(by.reason),
    Model: () => answer.note
  })
})

/** The parts of a TanStack table the assistant reads and writes: the table's own state, never a copy of it. */
export type AssistedTable = {
  readonly atoms: {
    readonly sorting: { get(): ReadonlyArray<{ readonly id: string; readonly desc: boolean }> }
    readonly columnFilters: { get(): ReadonlyArray<unknown> }
    readonly columnVisibility: { get(): Readonly<Record<string, boolean>> }
    readonly globalFilter?: { get(): unknown }
  }
  setSorting(next: ReadonlyArray<{ readonly id: string; readonly desc: boolean }>): void
  setColumnFilters(next: ReadonlyArray<ViewFilter>): void
  setColumnVisibility(next: Record<string, boolean>): void
  setGlobalFilter(next: string): void
}

type TableView = {
  read(): ViewState
  readonly write: {
    (next: ViewState): (before: ViewState) => void
    (before: ViewState, next: ViewState): void
  }
}

/** Reads and writes the parts of a table's view the assistant may change. */
export const useTableView: {
  (searchable: boolean): (table: AssistedTable) => TableView
  (table: AssistedTable, searchable: boolean): TableView
} = dual(2, (table: AssistedTable, searchable: boolean): TableView => ({
  read: (): ViewState => {
    const search = table.atoms.globalFilter?.get()
    const filters = A.filter(table.atoms.columnFilters.get(), (filter): filter is ViewFilter =>
      S.is(ViewFilter)(filter)
    )
    return ViewState.make({
      sorting: A.map(table.atoms.sorting.get(), (sort) => Sort.make(sort)),
      filters,
      visibility: table.atoms.columnVisibility.get(),
      search: P.isString(search) ? search : ""
    })
  },
  write: dual(2, (before: ViewState, next: ViewState): void => {
    if (!sameSorting(before.sorting, next.sorting)) table.setSorting([...next.sorting])
    if (!sameFilters(before.filters, next.filters)) {
      table.setColumnFilters(A.map(next.filters, (filter) => ({ ...filter })))
    }
    if (!sameVisibility(before.visibility, next.visibility)) {
      table.setColumnVisibility({ ...next.visibility })
    }
    if (searchable && before.search !== next.search) table.setGlobalFilter(next.search)
  })
}))

/** The columns the assistant has hidden or shown, kept from before a refresh, for the table's first state. */
export const keptVisibility: {
  (scope: O.Option<Omit<ProgressScope, "screen">>): (table: string) => O.Option<Readonly<Record<string, boolean>>>
  (table: string, scope: O.Option<Omit<ProgressScope, "screen">>): O.Option<Readonly<Record<string, boolean>>>
} = dual(
  2,
  (table: string, scope: O.Option<Omit<ProgressScope, "screen">>): O.Option<Readonly<Record<string, boolean>>> =>
    O.map(scope, (scope) => readConversation(conversationKey(scope, table)).visibility)
)

const suggestionsFor = (columns: ColumnCatalog): ReadonlyArray<string> => [
  ...O.match(
    A.findFirst(columns, (column) => column.sortable && column.type === "text"),
    { onNone: A.empty, onSome: (column) => [`Sort by ${column.label}`] }
  ),
  ...O.match(
    A.findFirst(columns, (column) => column.type === "select" && A.isReadonlyArrayNonEmpty(column.values)),
    { onNone: A.empty, onSome: (column) => [`Only ${column.values[0]}`] }
  ),
  ...O.match(
    A.findFirst(columns, (column) => column.hideable && column.type === "text"),
    { onNone: A.empty, onSome: (column) => [`Hide ${column.label}`] }
  ),
  "Clear"
]

/** One person's conversation with the assistant about one table, kept in this browser (`writeConversation`). */
const conversationOf = perKey((key: string) =>
  Atom.writable(
    () => readConversation(key),
    (ctx, next: Conversation) => {
      writeConversation(key, next)
      ctx.setSelf(next)
    }
  )
)

/** The conversation while nobody is known yet: nothing to keep. */
const noConversation = Atom.make<Conversation>(emptyConversation)

/** One table's assistant on screen: open or not, and what the person signed in has typed. */
interface AssistantUi {
  readonly open: boolean
  readonly prompt: string
}
export const assistantOf = perKey((_table: string) => ofMember((): AssistantUi => ({ open: false, prompt: "" })))

/**
 * The request on its way for one person's conversation about one table: what they asked. Kept while it is out, since
 * the request outlives the screen: a person who leaves the table and comes back before the answer still reads
 * "Working", and cannot ask a second time.
 */
const assistantPending = perKey((_conversation: string) => Atom.make<O.Option<string>>(O.none()).pipe(Atom.keepAlive))
const noPending = Atom.make<O.Option<string>>(O.none())

/** A drawing of one table's assistant: another number each time the assistant comes on screen. */
class AssistantScreen extends S.Opaque<AssistantScreen, { readonly brand: unique symbol }>()(
  S.Struct({ table: S.String, drawing: S.Int }).annotate({
    identifier: "AssistantScreen",
    description: "One drawing of a table's assistant"
  })
) {}
declare namespace AssistantScreen {
  export interface Encoded {
    readonly table: string
    readonly drawing: number
  }
}

/** Counts the drawings of every assistant, so no two are the same. */
const drawings = Atom.make(0).pipe(Atom.keepAlive)

/** Which drawing of a table's assistant is on screen now; none while it is not drawn. */
export const assistantScreen = perKey((_table: string) =>
  Atom.make<O.Option<AssistantScreen>>(O.none()).pipe(Atom.keepAlive)
)

/**
 * Mounted while a table's assistant is drawn: names this drawing as the one on screen, and takes that back the moment
 * it leaves (no idle time: an answer that lands just after must not find the screen it left).
 */
export const assistantPresent = perKey((table: string) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      const registry = get.registry
      registry.update(drawings, (n) => n + 1)
      const drawing = registry.get(drawings)
      registry.set(assistantScreen(table), AssistantScreen.makeOption({ table, drawing }))
      get.addFinalizer(() =>
        registry.update(assistantScreen(table), (now) =>
          O.exists(now, (drawn) => drawn.drawing === drawing) ? O.none() : now
        )
      )
    }),
    0
  )
)

/** Where a request was asked from: who was signed in to which organization, and which drawing of the assistant. */
class AskedFrom extends S.Opaque<AskedFrom, { readonly brand: unique symbol }>()(
  S.Struct({ member: S.String, screen: S.Option(AssistantScreen) }).annotate({
    identifier: "AskedFrom",
    description: "The member and drawing in effect when the assistant was asked"
  })
) {}
declare namespace AskedFrom {
  export interface Encoded {
    readonly member: string
    readonly screen: O.Option<AssistantScreen.Encoded>
  }
}

export type { AskedFrom, AssistantScreen }

/** Where a request asked now would be asked from. */
export const askingFrom: {
  (table: string): (registry: AtomRegistry.AtomRegistry) => AskedFrom
  (registry: AtomRegistry.AtomRegistry, table: string): AskedFrom
} = dual(2, (registry: AtomRegistry.AtomRegistry, table: string): AskedFrom =>
  AskedFrom.make({
    member: registry.get(memberKey),
    screen: registry.get(assistantScreen(table))
  })
)

/**
 * True when an answer may still change the table: the same person is signed in to the same organization, and the
 * drawing of the assistant that asked is still the one on screen. The path alone does not say so: the person may have
 * left the table and come back to a fresh view of it, or switched organization without leaving the address.
 */
export const stillAsked = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly table: string
  readonly asked: AskedFrom
}): boolean => {
  const now = askingFrom(input.registry, input.table)
  return (
    now.member === input.asked.member &&
    O.exists(now.screen, (here) => O.exists(input.asked.screen, (asked) => asked.drawing === here.drawing))
  )
}

/** What the assistant is asked: the words, the table, its columns, and whether it can be searched. */
interface Asked {
  readonly prompt: string
  readonly table: string
  readonly columns: ColumnCatalog
  readonly searchable: boolean
}

/** One request to the assistant, sent once: a model's answer is not asked for twice. */
const askAssistant = apiRuntime.fn<Asked>()((asked: Asked) =>
  // The person's words, as typed: their bounds are checked as the request is encoded, as before.
  catalogApi.ask((api) => api.assistant.view({ payload: ViewRequest.make(asked, { disableChecks: true }) }))
)

/** Where one table's conversation ends now: a new value when it has a new last line. */
type LastLine = {
  readonly table: string
  readonly entries: number
  readonly pending: O.Option<string>
  readonly open: boolean
}

/**
 * What says the conversation about one table has a new last line: a line was added, a request started or ended, or
 * the panel opened. One atom per table and conversation.
 */
const lastLine = perKey((table: string) =>
  perKey((conversation: string) =>
    Atom.withEquality(
      Atom.readable((get): LastLine => ({
        table,
        entries: get(conversationOf(conversation)).entries.length,
        pending: get(assistantPending(conversation)),
        open: get(assistantOf(table)).open
      })),
      (before, next) =>
        before.entries === next.entries && before.open === next.open && Eq.equals(before.pending, next.pending)
    )
  )
)
const noLine: Atom.Atom<LastLine> = Atom.make<LastLine>({ table: "", entries: 0, pending: O.none(), open: false })

/** For `lastLine`: brings the newest line of that table's conversation into view, a frame later, when it is drawn. */
const bringNewest = (now: LastLine): void => {
  requestAnimationFrame(() =>
    document.querySelector(`[data-assistant-end="${CSS.escape(now.table)}"]`)?.scrollIntoView({ block: "nearest" })
  )
}

/**
 * The person types what they want to see in a table; the assistant changes the table's sort, filters and columns, and
 * lists what it changed so each change can be taken back.
 */
export function TableAssistant(props: {
  readonly table: AssistedTable
  /** The table's name as the person reads it, which also keeps its conversation apart from another table's. */
  readonly name: string
  readonly columns: ColumnCatalog
  readonly searchable: boolean
  /** The view as the table opens, which "clear" returns to. */
  readonly opened: ViewState
}) {
  const signedIn = useAtomValue(member)
  const key = O.map(signedIn, (actor) =>
    conversationKey({ organizationId: actor.organizationId, memberId: actor.id }, props.name)
  )
  const conversationAtom = O.match(key, { onNone: () => noConversation, onSome: conversationOf })
  const [conversation, save] = useAtom(conversationAtom)
  const [ui, setUi] = useAtom(assistantOf(props.name))
  const { open, prompt } = ui
  const [out, setOut] = useAtom(O.match(key, { onNone: () => noPending, onSome: assistantPending }))
  const pending = out
  const registry = useAtomValue(registryOf)
  // This drawing of the assistant is the one on screen for as long as it is mounted.
  useAtomMount(assistantPresent(props.name))
  // The newest line is brought into view when it arrives.
  useAtomSubscribe(O.match(key, { onNone: () => noLine, onSome: lastLine(props.name) }), bringNewest)
  const setOpen = (next: boolean) => setUi((now) => ({ ...now, open: next }))
  const setPrompt = (next: string) => setUi((now) => ({ ...now, prompt: next }))
  const view = useTableView(props.table, props.searchable)
  const promptField = React.useRef<HTMLInputElement>(null)
  // The request is kept while the assistant is drawn, and outlives it until it answers (`press`).
  useAtomMount(askAssistant)

  // Added to the conversation as it stands when the answer lands, not as it stood when the question was asked.
  const record: {
    (visibility: O.Option<Readonly<Record<string, boolean>>>): (entry: Entry) => void
    (entry: Entry, visibility: O.Option<Readonly<Record<string, boolean>>>): void
  } = dual(2, (entry: Entry, visibility: O.Option<Readonly<Record<string, boolean>>>): void => {
    const now = registry.get(conversationAtom)
    registry.set(
      conversationAtom,
      Conversation.make({
        ...now,
        entries: [...now.entries, entry],
        visibility: { ...O.match(visibility, { onNone: () => now.visibility, onSome: (visibility) => visibility }) }
      })
    )
  })

  const send = (words: string) =>
    O.map(readPrompt(words), (typed) => {
      if (O.isSome(pending)) return
      setUi((now) => ({ ...now, prompt: "" }))
      setOut(O.some(typed))
      // The entry's id is the time it was asked, on the clock of the API's runtime (the wall clock on the page).
      const id = `${DateTime.toEpochMillis(apiNow(registry))}`
      // Who asked, and from which drawing of this table's assistant: an answer that arrives after the person has left
      // it (another screen, the same table opened again, another organization) changes nothing.
      const asked = askingFrom(registry, props.name)
      press({
        registry,
        write: askAssistant,
        value: { prompt: typed, table: props.name, columns: props.columns, searchable: props.searchable },
        ended: (exit) => {
          setOut(O.none())
          if (!stillAsked({ registry, table: props.name, asked })) {
            // The request outlives the screen. Applied now, the view would be written through the table the person
            // left into the address of whatever they are on, and the conversation would list changes the table never
            // showed.
            record(
              Entry.make(
                {
                  id,
                  prompt: typed,
                  outcome: "failed",
                  answeredBy: O.none(),
                  note: O.none(),
                  reason: O.some(`The answer came after you left ${props.name}, so nothing was changed. Ask again.`)
                },
                { disableChecks: true }
              ),
              O.none()
            )
            return
          }
          if (Exit.isFailure(exit)) {
            const words = sayCause(exit.cause, { fields: {} })
            // An ask that was interrupted is not a failure: nothing is said of it.
            if (O.isNone(words)) return
            record(
              Entry.make(
                {
                  id,
                  prompt: typed,
                  outcome: "failed",
                  answeredBy: O.none(),
                  note: O.none(),
                  reason: O.some(words.value.sentence)
                },
                { disableChecks: true }
              ),
              O.some(view.read().visibility)
            )
            return
          }
          const outcome = exit.value
          {
            if (Result.isFailure(outcome)) {
              const failure = outcome.failure
              record(
                Entry.make(
                  {
                    id,
                    prompt: typed,
                    outcome: "refused",
                    ...whoAnswered(failure),
                    reason: O.some(failure.reason)
                  },
                  { disableChecks: true }
                ),
                O.some(view.read().visibility)
              )
              return
            }
            const answer = outcome.success
            const before = view.read()
            const after = applyAll({
              state: before,
              changes: answer.changes,
              columns: props.columns,
              opened: props.opened
            })
            view.write(before, after.state)
            record(
              Entry.make(
                {
                  id,
                  prompt: typed,
                  outcome: "applied",
                  ...whoAnswered(answer),
                  reason: O.none(),
                  applied: A.map(after.applied, ({ change, patch }) =>
                    Applied.make({
                      change,
                      label: describe(props.columns, change),
                      patch
                    })
                  )
                },
                { disableChecks: true }
              ),
              O.some(after.state.visibility)
            )
          }
        }
      })
    })

  const update: {
    (
      change: (entry: Entry, now: ViewState) => { readonly entry: Entry; readonly next: ViewState }
    ): (id: string) => void
    (id: string, change: (entry: Entry, now: ViewState) => { readonly entry: Entry; readonly next: ViewState }): void
  } = dual(
    2,
    (
      id: string,
      change: (entry: Entry, now: ViewState) => { readonly entry: Entry; readonly next: ViewState }
    ): void => {
      const now = view.read()
      // The changed entry's next view is carried out of the walk; every other entry stays as it is.
      const [next, entries] = A.mapAccum(conversation.entries, now, (next, entry): readonly [ViewState, Entry] => {
        if (entry.id !== id) return [next, entry]
        const done = change(entry, now)
        return [done.next, done.entry]
      })
      view.write(now, next)
      save(Conversation.make({ ...conversation, entries, visibility: { ...next.visibility } }))
    }
  )

  // The changes still in force after a given one, across every later request, in order.
  const laterThan: {
    (index: number): (id: string) => ReadonlyArray<Applied["change"]>
    (id: string, index: number): ReadonlyArray<Applied["change"]>
  } = dual(2, (id: string, index: number): ReadonlyArray<Applied["change"]> => {
    const at = A.findFirstIndex(conversation.entries, (entry) => entry.id === id)
    return A.flatMap(conversation.entries, (entry, e) =>
      A.flatMap(entry.applied, (applied, i) =>
        !applied.removed && (O.isNone(at) || e > at.value || (e === at.value && i > index)) ? [applied.change] : []
      )
    )
  })

  // Every change before a given one, removed or not, in order.
  const earlierThan: {
    (index: number): (id: string) => ReadonlyArray<Applied>
    (id: string, index: number): ReadonlyArray<Applied>
  } = dual(2, (id: string, index: number): ReadonlyArray<Applied> => {
    const at = A.findFirstIndex(conversation.entries, (entry) => entry.id === id)
    if (O.isNone(at)) return []
    return A.flatMap(conversation.entries, (entry, e) =>
      A.filter(entry.applied, (_, i) => e < at.value || (e === at.value && i < index))
    )
  })

  // A change a later one has overtaken is only marked removed: taking it back would undo the later change too.
  const removeChange: {
    (index: number): (id: string) => void
    (id: string, index: number): void
  } = dual(2, (id: string, index: number): void =>
    update(id, (entry, now) =>
      O.match(A.get(entry.applied, index), {
        onNone: () => ({ entry, next: now }),
        onSome: (applied) =>
          applied.removed
            ? { entry, next: now }
            : {
                entry: Entry.make({
                  ...entry,
                  applied: A.map(entry.applied, (a, i) => (i === index ? Applied.make({ ...a, removed: true }) : a))
                }),
                next: overtaken(applied.change, laterThan(id, index))
                  ? now
                  : takeBack(now, applied, earlierThan(id, index))
              }
      })
    )
  )

  // The request's changes are taken back last first, each as if the person removed it.
  const undo = (id: string) =>
    update(id, (entry, now) =>
      Entry.undo({ entry, now, before: earlierThan(id, 0), after: laterThan(id, entry.applied.length) })
    )

  const suggestions = suggestionsFor(props.columns)
  const latest = O.orElse(pending, () => O.map(A.last(conversation.entries), (entry) => entry.prompt))

  const submit = (event: React.SubmitEvent) => {
    event.preventDefault()
    send(prompt)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" aria-label="Ask the table assistant" title="Ask the table assistant">
          <Sparkles />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        // Opening puts the caret in the prompt, not on Close: the person opened it to type.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          promptField.current?.focus()
        }}
        className="flex max-h-(--radix-popover-content-available-height) w-80 flex-col sm:w-96"
      >
        <div className="flex items-start gap-2 border-b pb-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold">Table assistant</h2>
            <p className="truncate text-xs text-muted-foreground" {...R.getSomes({ title: latest })}>
              {O.match(latest, {
                onNone: () => `Say what you want to see in ${props.name}`,
                onSome: (latest) => latest
              })}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="New conversation"
            title="New conversation"
            disabled={A.isReadonlyArrayEmpty(conversation.entries) || O.isSome(pending)}
            onClick={() => save({ ...conversation, entries: [] })}
          >
            <MessageSquarePlus />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Close" title="Close" onClick={() => setOpen(false)}>
            <X />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto py-2" aria-live="polite">
          {A.isReadonlyArrayEmpty(conversation.entries) && O.isNone(pending) ? (
            <p className="py-4 text-sm text-muted-foreground">
              {props.searchable
                ? "Ask for a view: find items, sort, filter, hide or show columns."
                : "Ask for a view: sort, filter, hide or show columns."}{" "}
              It changes only what you see, never the items.
            </p>
          ) : null}
          <ol className="flex flex-col gap-3">
            {A.map(conversation.entries, (entry, index) => (
              <li key={entry.id} className="flex flex-col gap-1">
                <p className="text-sm font-medium">{entry.prompt}</p>
                {O.match(entry.answeredBy, {
                  onNone: () => null,
                  onSome: (by) => <p className="text-xs text-muted-foreground">Answered by {answererName(by)}</p>
                })}
                {O.match(entry.reason, {
                  onNone: () => null,
                  onSome: (reason) => <p className="text-sm text-destructive">{reason}</p>
                })}
                {O.match(entry.note, {
                  onNone: () => null,
                  onSome: (note) =>
                    O.exists(A.get(conversation.entries, index - 1), (previous) =>
                      O.contains(previous.note, note)
                    ) ? null : (
                      <p className="text-xs text-muted-foreground">{note}</p>
                    )
                })}
                {A.isReadonlyArrayEmpty(entry.applied) ? null : (
                  <Collapsible defaultOpen>
                    <div className="flex items-center gap-1">
                      <CollapsibleTrigger asChild>
                        <Button variant="ghost" size="sm" className="group -ml-2">
                          <ChevronRight className="transition-transform group-data-[state=open]:rotate-90" />
                          Applied changes
                        </Button>
                      </CollapsibleTrigger>
                      {entry.undone || A.every(entry.applied, (applied) => applied.removed) ? (
                        <span className="ml-auto text-xs text-muted-foreground">
                          {entry.undone ? "Undone" : "All removed"}
                        </span>
                      ) : (
                        <Button variant="ghost" size="sm" className="ml-auto" onClick={() => undo(entry.id)}>
                          <Undo2 />
                          Undo
                        </Button>
                      )}
                    </div>
                    <CollapsibleContent>
                      <ul className="flex flex-col">
                        {A.map(entry.applied, (applied, index) => (
                          <li key={`${entry.id}-${index}`} className="flex items-center gap-2 py-0.5 text-sm">
                            <span className={applied.removed ? "flex-1 text-muted-foreground line-through" : "flex-1"}>
                              {applied.label}
                            </span>
                            {applied.removed ? (
                              <span className="text-xs text-muted-foreground">Removed</span>
                            ) : (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Remove: ${applied.label}`}
                                title="Remove this change"
                                onClick={() => removeChange(entry.id, index)}
                              >
                                <X />
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </CollapsibleContent>
                  </Collapsible>
                )}
              </li>
            ))}
            {O.match(pending, {
              onNone: () => null,
              onSome: (pending) => (
                <li className="flex flex-col gap-1">
                  <p className="text-sm font-medium">{pending}</p>
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Spinner />
                    Working…
                  </p>
                </li>
              )
            })}
          </ol>
          {/* Where the conversation ends: brought into view when a line arrives (`lastLine`). */}
          <div data-assistant-end={props.name} />
        </div>
        <div className="flex flex-col gap-2 border-t pt-2">
          <form className="flex gap-2" onSubmit={submit}>
            <Input
              ref={promptField}
              aria-label="What do you want to see?"
              placeholder={
                props.searchable ? "Find brackets, sort by name, only Box" : "Sort by name, only Box, hide Note"
              }
              value={prompt}
              maxLength={maxPrompt}
              onChange={(event) => setPrompt(event.target.value)}
            />
            <Button
              type="submit"
              size="icon"
              aria-label="Send"
              disabled={O.isSome(pending) || O.isNone(readPrompt(prompt))}
            >
              <ArrowUp />
            </Button>
          </form>
          {lastAnsweredByRules(conversation.entries) ? (
            <p className="text-xs text-muted-foreground">{rulesRead}</p>
          ) : null}
          <div className="flex flex-wrap gap-1.5">
            {A.map(suggestions, (words) => (
              <Button key={words} variant="outline" size="xs" disabled={O.isSome(pending)} onClick={() => send(words)}>
                {words}
              </Button>
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
