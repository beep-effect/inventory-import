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
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

import { ArrowUp, ChevronRight, MessageSquarePlus, Sparkles, Undo2, X } from "lucide-react"
import * as React from "react"

import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { maxPrompt } from "@inventory/catalog-contract/Assistant/View.read"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import { rulesRead } from "@inventory/catalog-domain/Assistant/TableView.rules"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow, press } from "@inventory/client/Api.runtime"
import { member } from "@inventory/client/Member.atoms"
import { sayCause } from "@inventory/client/SayError.rules"
import { Button } from "@inventory/ui/components/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@inventory/ui/components/collapsible"
import { Input } from "@inventory/ui/components/input"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Spinner } from "@inventory/ui/components/spinner"

import { answererName, conversationKey, lastAnsweredByRules } from "./Conversation.rules.ts"
import type { LastLine } from "./TableAssistant.atoms.ts"
import {
  askAssistant,
  assistantOf,
  assistantPendingOf,
  assistantPresentOf,
  conversationOf,
  lastLineOf,
  noConversation,
  noLine,
  noPending
} from "./TableAssistant.atoms.ts"
import { askingFrom, stillAsked } from "./TableAssistant.runtime.ts"
import type { AssistedTable } from "./TableView.rules.ts"
import { suggestionsFor, tableView, whoAnswered } from "./TableView.rules.ts"
import { applyAll, describe, overtaken, takeBack } from "./ViewPatch.rules.ts"
import { Applied } from "./values/Applied.value.ts"
import { Conversation } from "./values/Conversation.value.ts"
import { Entry } from "./values/Entry.value.ts"
import { NewEntry, savedEntry } from "./values/NewEntry.value.ts"
import type { ViewState } from "./values/ViewState.value.ts"

/** For `lastLineOf`: brings the newest line of that table's conversation into view, a frame later, when it is drawn. */
const bringNewest = (now: LastLine): void => {
  requestAnimationFrame(() =>
    document.querySelector(`[data-assistant-end="${CSS.escape(now.table)}"]`)?.scrollIntoView({ block: "nearest" })
  )
}

/** The words that invite a request: a table the person can search also offers finding items. */
const hintsOf = (searchable: boolean): { readonly empty: string; readonly placeholder: string } =>
  searchable
    ? {
        empty: "Ask for a view: find items, sort, filter, hide or show columns.",
        placeholder: "Find brackets, sort by name, only Box"
      }
    : { empty: "Ask for a view: sort, filter, hide or show columns.", placeholder: "Sort by name, only Box, hide Note" }

/** What one request of the conversation is drawn from, with the presses that take its changes back. */
type AssistantEntryItemProps = {
  readonly entry: Entry
  /** The request before it, whose note is not said twice. */
  readonly previous: O.Option<Entry>
  /** Takes back every change of this request. */
  readonly onUndo: () => void
  /** Removes the change at this place in the request's list. */
  readonly onRemove: (index: number) => void
}

/** One request of the conversation: what was asked, who answered, why it failed, and the changes it made. */
function AssistantEntryItem({ entry, previous, onUndo, onRemove }: AssistantEntryItemProps) {
  return (
    <li className="flex flex-col gap-1">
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
          O.exists(previous, (previous) => O.contains(previous.note, note)) ? null : (
            <p className="text-xs text-muted-foreground">{note}</p>
          )
      })}
      {A.isReadonlyArrayEmpty(entry.applied) ? null : (
        <AssistantAppliedChanges entry={entry} onUndo={onUndo} onRemove={onRemove} />
      )}
    </li>
  )
}

/** A request whose changes are listed, with the presses that take them back. */
type AssistantAppliedChangesProps = {
  readonly entry: Entry
  /** Takes back every change of this request. */
  readonly onUndo: () => void
  /** Removes the change at this place in the request's list. */
  readonly onRemove: (index: number) => void
}

/** The changes one request made, with Undo for all of them while any is still in force. */
function AssistantAppliedChanges({ entry, onUndo, onRemove }: AssistantAppliedChangesProps) {
  return (
    <Collapsible defaultOpen>
      <div className="flex items-center gap-1">
        <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="group -ml-2" />}>
          <ChevronRight className="transition-transform group-data-open:rotate-90" />
          Applied changes
        </CollapsibleTrigger>
        {entry.undone || A.every(entry.applied, (applied) => applied.removed) ? (
          <span className="ml-auto text-xs text-muted-foreground">{entry.undone ? "Undone" : "All removed"}</span>
        ) : (
          <Button variant="ghost" size="sm" className="ml-auto" onClick={onUndo}>
            <Undo2 />
            Undo
          </Button>
        )}
      </div>
      <CollapsiblePanel>
        <ul className="flex flex-col">
          {A.map(entry.applied, (applied, index) => (
            <AssistantAppliedChange key={`${entry.id}-${index}`} applied={applied} onRemove={() => onRemove(index)} />
          ))}
        </ul>
      </CollapsiblePanel>
    </Collapsible>
  )
}

/** One change a request made, and the press that removes it. */
type AssistantAppliedChangeProps = {
  readonly applied: Applied
  /** Removes this change. */
  readonly onRemove: () => void
}

/** One change a request made: struck through once removed, else with a press that removes it. */
function AssistantAppliedChange({ applied, onRemove }: AssistantAppliedChangeProps) {
  return (
    <li className="flex items-center gap-2 py-0.5 text-sm">
      <span className={applied.removed ? "flex-1 text-muted-foreground line-through" : "flex-1"}>{applied.label}</span>
      {applied.removed ? (
        <span className="text-xs text-muted-foreground">Removed</span>
      ) : (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove: ${applied.label}`}
          title="Remove this change"
          onClick={onRemove}
        >
          <X />
        </Button>
      )}
    </li>
  )
}

/**
 * What the table assistant is given: the table, its name, what its columns allow, and the view it opens on.
 *
 * @category models
 */
export type TableAssistantProps = {
  readonly table: AssistedTable
  /** The table's name as the person reads it, which also keeps its conversation apart from another table's. */
  readonly name: string
  readonly columns: ColumnCatalog
  readonly searchable: boolean
  /** The view as the table opens, which "clear" returns to. */
  readonly opened: ViewState
}

/**
 * The atoms one table's assistant reads and writes: the signed-in person's conversation about it, the panel's own
 * state, the request on its way, and the registry; mounting it marks this drawing as the one on screen.
 */
function useAssistantAtoms(name: string) {
  const signedIn = useAtomValue(member)
  const key = O.map(signedIn, (actor) =>
    conversationKey({ organizationId: actor.organizationId, memberId: actor.id }, name)
  )
  const conversationAtom = O.match(key, { onNone: () => noConversation, onSome: conversationOf })
  const [conversation, save] = useAtom(conversationAtom)
  const [ui, setUi] = useAtom(assistantOf(name))
  const [pending, setOut] = useAtom(O.match(key, { onNone: () => noPending, onSome: assistantPendingOf }))
  const registry = useAtomValue(registryOf)
  // This drawing of the assistant is the one on screen for as long as it is mounted.
  useAtomMount(assistantPresentOf(name))
  // The newest line is brought into view when it arrives.
  useAtomSubscribe(O.match(key, { onNone: () => noLine, onSome: lastLineOf(name) }), bringNewest)
  return { conversationAtom, conversation, save, ui, setUi, pending, setOut, registry }
}

/**
 * The person types what they want to see in a table; the assistant changes the table's sort, filters and columns, and
 * lists what it changed so each change can be taken back.
 *
 * @category constructors
 */
export function TableAssistant(props: TableAssistantProps) {
  const { conversationAtom, conversation, save, ui, setUi, pending, setOut, registry } = useAssistantAtoms(props.name)
  const { open, prompt } = ui
  const setOpen = (next: boolean) => setUi((now) => ({ ...now, open: next }))
  const setPrompt = (next: string) => setUi((now) => ({ ...now, prompt: next }))
  const view = tableView(props.table, props.searchable)
  const promptField = React.useRef<HTMLInputElement>(null)
  // The request is kept while the assistant is drawn, and outlives it until it answers (`press`).
  useAtomMount(askAssistant)

  // Added to the conversation as it stands when the answer lands, not as it stood when the question was asked.
  const record: {
    (visibility: O.Option<Readonly<Record<string, boolean>>>): (entry: NewEntry) => void
    (entry: NewEntry, visibility: O.Option<Readonly<Record<string, boolean>>>): void
  } = dual(2, (entry: NewEntry, visibility: O.Option<Readonly<Record<string, boolean>>>): void => {
    const now = registry.get(conversationAtom)
    registry.set(
      conversationAtom,
      Conversation.make(
        Struct.assign(now, {
          entries: [...now.entries, savedEntry(entry)],
          visibility: { ...O.match(visibility, { onNone: () => now.visibility, onSome: (visibility) => visibility }) }
        })
      )
    )
  })

  const send = (words: string) =>
    O.map(ViewRequest.Prompt.decodeOption(words), (typed) => {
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
        value: ViewRequest.make({
          prompt: typed,
          table: props.name,
          columns: props.columns,
          searchable: props.searchable
        }),
        ended: (exit) => {
          setOut(O.none())
          if (!stillAsked({ registry, table: props.name, asked })) {
            // The request outlives the screen. Applied now, the view would be written through the table the person
            // left into the address of whatever they are on, and the conversation would list changes the table never
            // showed.
            record(
              NewEntry.cases.Failed.make({
                id,
                prompt: typed,
                reason: `The answer came after you left ${props.name}, so nothing was changed. Ask again.`
              }),
              O.none()
            )
            return
          }
          if (Exit.isFailure(exit)) {
            const words = sayCause(exit.cause, { fields: {} })
            // An ask that was interrupted is not a failure: nothing is said of it.
            if (O.isNone(words)) return
            record(
              NewEntry.cases.Failed.make({
                id,
                prompt: typed,
                reason: words.value.sentence
              }),
              O.some(view.read().visibility)
            )
            return
          }
          const outcome = exit.value
          {
            if (Result.isFailure(outcome)) {
              const failure = outcome.failure
              record(
                NewEntry.cases.Refused.make({
                  id,
                  prompt: typed,
                  ...whoAnswered(failure),
                  reason: failure.reason
                }),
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
              NewEntry.cases.Applied.make({
                id,
                prompt: typed,
                ...whoAnswered(answer),
                applied: A.map(after.applied, ({ change, patch }) =>
                  Applied.make({
                    change,
                    label: describe(props.columns, change),
                    patch
                  })
                )
              }),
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
      save(Conversation.make(Struct.assign(conversation, { entries, visibility: { ...next.visibility } })))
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
                entry: Entry.make(
                  Struct.assign(entry, {
                    applied: A.map(entry.applied, (a, i) =>
                      i === index ? Applied.make(Struct.assign(a, { removed: true })) : a
                    )
                  })
                ),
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
  const hints = hintsOf(props.searchable)
  const latest = O.orElse(pending, () => O.map(A.last(conversation.entries), (entry) => entry.prompt))

  const submit = (event: React.SubmitEvent) => {
    event.preventDefault()
    send(prompt)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button variant="outline" size="icon" aria-label="Ask the table assistant" title="Ask the table assistant" />
        }
      >
        <Sparkles />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        // Opening puts the caret in the prompt, not on Close: the person opened it to type.
        initialFocus={() => promptField.current}
        className="flex max-h-(--available-height) w-80 flex-col sm:w-96"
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
            onClick={() => save(Struct.assign(conversation, { entries: [] }))}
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
              {hints.empty} It changes only what you see, never the items.
            </p>
          ) : null}
          <ol className="flex flex-col gap-3">
            {A.map(conversation.entries, (entry, index) => (
              <AssistantEntryItem
                key={entry.id}
                entry={entry}
                previous={A.get(conversation.entries, index - 1)}
                onUndo={() => undo(entry.id)}
                onRemove={(at) => removeChange(entry.id, at)}
              />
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
          {/* Where the conversation ends: brought into view when a line arrives (`lastLineOf`). */}
          <div data-assistant-end={props.name} />
        </div>
        <div className="flex flex-col gap-2 border-t pt-2">
          <form className="flex gap-2" onSubmit={submit}>
            <Input
              ref={promptField}
              aria-label="What do you want to see?"
              placeholder={hints.placeholder}
              value={prompt}
              maxLength={maxPrompt}
              onChange={(event) => setPrompt(event.target.value)}
            />
            <Button
              type="submit"
              size="icon"
              aria-label="Send"
              disabled={O.isSome(pending) || O.isNone(ViewRequest.Prompt.decodeOption(prompt))}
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
