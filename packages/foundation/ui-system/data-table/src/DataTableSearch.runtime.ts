/**
 * The factory of the table's search box: the box takes only the search's text and its change, as one writable atom.
 * It keeps the typed text visible and asks for the trimmed text after a pause; when another control or a link changes
 * the text, it drops what is waiting and shows the new text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { closest } from "@beep/browser/Dom"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const readSearch = S.decodeOption(S.Trim)

class SearchText extends S.Class<SearchText, { readonly brand: unique symbol }>($I.id("SearchText"))(
  { text: S.String.annotateKey({ description: "The field's spelling, unchanged" }) },
  { description: "The spelling in the field and the search it stands for." }
) {
  get search(): O.Option<string> {
    return readSearch(this.text)
  }
}
const SearchTextFromString = S.String.pipe(
  S.decodeTo(
    SearchText,
    SchemaTransformation.transform({
      decode: (text) => ({ text }),
      encode: ({ text }) => text
    })
  )
)
const CommandKey = S.String.pipe(S.decode(SchemaTransformation.toLowerCase()))
  .annotate({
    description: "The search's shortcut key, in any case."
  })
  .pipe(
    withStatics((schema) => ({
      decodeOption: S.decodeOption(schema)
    }))
  )
const commandK = CommandKey.decodeOption("k")

/** How long a typed search waits for the next keystroke before it is asked for, as the column filters wait. */
const typingPause = Duration.millis(300)

// Whether a key pressed here belongs to a field the person is typing in, where "/" is a character.
const typingIn = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || A.contains(["INPUT", "TEXTAREA", "SELECT"], target.tagName))

// "/" with no Ctrl, Cmd or Alt, pressed outside a field the person is typing in.
const isSlashKey = (event: KeyboardEvent): boolean =>
  event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !typingIn(event.target)

// Ctrl+K or Cmd+K, with no Alt.
const isCommandKey = (event: KeyboardEvent): boolean =>
  Eq.equals(CommandKey.decodeOption(event.key), commandK) && (event.ctrlKey || event.metaKey) && !event.altKey

// A dialog open over the table keeps its keys.
const inDialog = (event: KeyboardEvent): boolean =>
  event.target instanceof Element && O.isSome(closest<Element>("[role=dialog]")(event.target))

// A press that takes the person to the search box: "/" or Ctrl+K (Cmd+K), from anywhere but a dialog.
const asksForSearch = (event: KeyboardEvent): boolean => (isSlashKey(event) || isCommandKey(event)) && !inDialog(event)

/** What the person typed, and the text the table held when they typed it. */
class Typed extends S.Opaque<Typed, { readonly brand: unique symbol }>()(
  S.Struct({
    entry: SearchTextFromString.annotateKey({ description: "The spelling and the search it stands for" }),
    over: S.String.annotateKey({ description: "The text the table held when this was typed" })
  }).pipe($I.annotate("Typed", { description: "A draft search and the text it was typed over." }))
) {}

const readTyped = S.decodeOption(Typed)

const lastAsk = S.Option(S.String).pipe(
  S.annotateKey({ description: "The last text this box asked the table for" }),
  S.withConstructorDefault(Effect.succeedNone)
)

/** One box's draft and last ask, a draft held while an ask waits out the pause. */
const Box = S.TaggedUnion({
  Idle: {
    typed: S.Option(Typed).pipe(
      S.annotateKey({ description: "The draft kept" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    asked: lastAsk
  },
  Pending: {
    typed: S.toType(Typed).annotateKey({ description: "The draft waiting to be asked for" }),
    asked: lastAsk
  }
}).annotate({ description: "One search box's own state." })
type Box = typeof Box.Type
const draftOf = Box.match({ Idle: (box) => box.typed, Pending: (box) => O.some(box.typed) })
const isWaiting = Box.match({ Idle: () => false, Pending: () => true })

/** What the box shows: the text in the field, the search it stands for, and whether an ask is on its way. */
class Shown extends S.Opaque<Shown, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: S.String.annotateKey({ description: "The text in the search field" }),
    asked: S.String.annotateKey({ description: "The text the table holds now" }),
    search: S.Option(S.String).annotateKey({ description: "The search the text in the field stands for" }),
    askedSearch: S.Option(S.String).annotateKey({ description: "The search the table's text stands for" }),
    waiting: S.Boolean.annotateKey({ description: "Whether the next search waits out the pause" })
  }).pipe($I.annotate("Shown", { description: "What the search box shows, and whether an ask waits." }))
) {}

/**
 * One drawn box's atoms and what its field can ask of them.
 *
 * @category models
 */
export interface SearchBox {
  readonly shown: Atom.Atom<Shown>
  /** Mounted while the box is drawn: asks for the typed text once the typing has paused. */
  readonly asks: Atom.Atom<void>
  /** Mounted while the box is drawn: "/" or Ctrl+K (⌘K) anywhere puts the caret in the field. */
  readonly keys: Atom.Atom<void>
  readonly type: (text: string) => void
  /** Enter: asks now, without the pause. */
  readonly askNow: () => void
  /** Escape or the cross: empties the field and the search, and puts the caret back. */
  readonly clear: () => void
}

/**
 * What a box is made from: its field's id, and the search's text with its change, as one writable atom.
 *
 * @category models
 */
export interface SearchBoxInput {
  readonly fieldId: string
  readonly text: Atom.Writable<string>
}

/**
 * Makes one drawn box's atoms over the search's text: the typed spelling is kept until the pause, Enter, Escape or a
 * change from elsewhere, and the text asked for is trimmed.
 *
 * @category constructors
 */
export const searchBox: {
  /**
   * Data-last: the registry first, for a pipe from what the box is made from.
   *
   * **Example** (Typing waits out the pause)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { searchBox } from "@inventory/data-table/DataTableSearch.runtime"
   *
   * const registry = AtomRegistry.make()
   * const box = pipe({ fieldId: "search", text: Atom.make("") }, searchBox(registry))
   * registry.mount(box.shown)
   * box.type("brass")
   * registry.get(box.shown).waiting // => true
   * ```
   */
  (registry: AtomRegistry.AtomRegistry): (input: SearchBoxInput) => SearchBox
  /**
   * Data-first: what the box is made from and the registry.
   *
   * **Example** (Enter asks for the typed text, trimmed)
   *
   * ```ts
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { searchBox } from "@inventory/data-table/DataTableSearch.runtime"
   *
   * const registry = AtomRegistry.make()
   * const text = Atom.make("")
   * const box = searchBox({ fieldId: "search", text }, registry)
   * registry.mount(box.shown)
   * box.type("  brass  ")
   * box.askNow()
   * registry.get(text) // => "brass"
   * ```
   */
  (input: SearchBoxInput, registry: AtomRegistry.AtomRegistry): SearchBox
} = dual(2, (input: SearchBoxInput, registry: AtomRegistry.AtomRegistry): SearchBox => {
  const { fieldId, text } = input
  const heldNow = (): string => registry.get(text)
  const box = Atom.make<Box>(Box.cases.Idle.make({}))
  // The text the table holds now, heard as it changes: another control, Clear filters and search or a link changes it.
  const held = Atom.readable((get) => {
    let heard = heldNow()
    const unsubscribe = registry.subscribe(text, (value) => {
      if (value === heard) return
      heard = value
      // A text changed from elsewhere (not the echo of this box's own last ask) drops the draft and its pause, so a
      // later return to the text it was typed over never brings it back or asks for it.
      if (!O.contains(registry.get(box).asked, value)) registry.set(box, Box.cases.Idle.make({}))
      get.setSelf(value)
    })
    get.addFinalizer(unsubscribe)
    return heard
  })
  // What was typed counts while the table's text is still the last one this box asked for (its own echo) or, before it
  // asked anything, the one it was typed over. A text changed from elsewhere shows instead, even one back to where the
  // typing started, and a pause still running asks nothing.
  const shown = Atom.readable((get): Shown => {
    const now = get(box)
    const value = get(held)
    const askedSearch = readSearch(value)
    const draft = O.filter(draftOf(now), (typed) =>
      O.match(now.asked, { onNone: () => typed.over === value, onSome: (asked) => asked === value })
    )
    return O.match(draft, {
      onNone: () => Shown.make({ draft: value, asked: value, search: askedSearch, askedSearch, waiting: false }),
      onSome: ({ entry }) =>
        Shown.make({ draft: entry.text, asked: value, search: entry.search, askedSearch, waiting: isWaiting(now) })
    })
  })
  const ask = (search: string) => {
    registry.update(box, (now) => Box.cases.Idle.make({ typed: draftOf(now), asked: O.some(search) }))
    registry.set(text, search)
  }
  // The typed text, published once the typing has stopped for the pause.
  const paused = Atom.debounce(Atom.map(box, draftOf), typingPause)
  const field = () => document.getElementById(fieldId)
  return {
    shown,
    // Let go the moment nothing mounts it: a box that has gone asks nothing and hears no key.
    asks: Atom.setIdleTTL(
      Atom.readable((get) => {
        get.subscribe(paused, (after) => {
          // Asked after the pause, unless it was asked already (Enter, the cross), the person typed on, or the text was
          // changed from elsewhere meanwhile.
          Box.match(registry.get(box), {
            Idle: () => undefined,
            Pending: ({ typed }) => {
              if (O.exists(after, (draft) => draft === typed) && typed.over === heldNow()) {
                O.map(typed.entry.search, ask)
              }
            }
          })
        })
      }),
      0
    ),
    keys: Atom.setIdleTTL(
      Atom.readable((get) => {
        const onKey = (event: KeyboardEvent) => {
          const node = field()
          if (!asksForSearch(event) || !(node instanceof HTMLInputElement)) return
          event.preventDefault()
          node.focus()
          node.select()
        }
        document.addEventListener("keydown", onKey)
        get.addFinalizer(() => document.removeEventListener("keydown", onKey))
      }),
      0
    ),
    type: (typedText) => {
      const read = readTyped({ entry: typedText, over: heldNow() })
      if (O.isNone(read)) return
      const same = Eq.equals(registry.get(shown).askedSearch, read.value.entry.search)
      // Typing starts again from the text the table holds now: the last ask is behind it.
      registry.set(box, same ? Box.cases.Idle.make({ typed: read }) : Box.cases.Pending.make({ typed: read.value }))
    },
    askNow: () => {
      const now = registry.get(shown)
      O.map(now.search, (search) => {
        if (search !== now.asked) ask(search)
        else registry.update(box, (before) => Box.cases.Idle.make({ typed: draftOf(before), asked: before.asked }))
      })
    },
    clear: () => {
      const { asked } = registry.get(shown)
      registry.set(box, Box.cases.Idle.make({ typed: readTyped({ entry: "", over: heldNow() }) }))
      if (Str.isNonEmpty(asked)) ask("")
      field()?.focus()
    }
  }
})
