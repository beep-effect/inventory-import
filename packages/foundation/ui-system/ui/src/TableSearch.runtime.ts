/**
 * The factory of a table search box's atoms: the box keeps the typed text visible and sends trimmed text after a pause.
 * When another control or a link changes the table search, it discards the pending ask and shows the new search.
 *
 * @packageDocumentation
 */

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

import type { RowData, Table } from "@tanstack/react-table"

import { closest } from "@beep/browser/Dom"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { DataTableFeatures } from "./components/data-table/data-table-features.ts"
import { getIsEditableTarget } from "./components/data-table/data-table-utils.ts"
import { $I } from "./internal/identity.ts"
import { SearchText } from "./values/SearchText.value.ts"

const readSearch = S.decodeOption(S.Trim)

class TableSearchText extends S.Class<TableSearchText, { readonly brand: unique symbol }>($I.id("TableSearchText"))(
  { text: S.String.annotateKey({ description: "The unchanged field spelling" }) },
  { description: "The displayed spelling and its derived table search." }
) {
  get search(): O.Option<string> {
    return readSearch(this.text)
  }
}
const SearchTextFromString = S.String.pipe(
  S.decodeTo(
    TableSearchText,
    SchemaTransformation.transform({
      decode: (text) => ({ text }),
      encode: ({ text }) => text
    })
  )
)
const CommandKey = S.String.pipe(S.decode(SchemaTransformation.toLowerCase()))
  .annotate({
    description: "Case-insensitive search shortcut key."
  })
  .pipe(
    withStatics((schema) => ({
      decodeOption: S.decodeOption(schema)
    }))
  )
const commandK = CommandKey.decodeOption("k")

/** A plain "/" outside a field the person is typing in, where "/" is a character, not the shortcut. */
const isSlashShortcut = (event: KeyboardEvent): boolean =>
  event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !getIsEditableTarget(event.target)

/** Ctrl+K or ⌘K, without Alt. */
const isCommandShortcut = (event: KeyboardEvent): boolean =>
  Eq.equals(CommandKey.decodeOption(event.key), commandK) && (event.ctrlKey || event.metaKey) && !event.altKey

/** Whether the key was pressed inside a dialog open over the table. */
const isInDialog = (event: KeyboardEvent): boolean =>
  event.target instanceof Element && O.isSome(closest<Element>("[role=dialog]")(event.target))

/** How long a typed search waits for the next keystroke before it is asked for, as the column filters wait. */
const typingPause = Duration.millis(300)

/** What the person typed, and the search the table held when they typed it. */
class Typed extends S.Opaque<Typed, { readonly brand: unique symbol }>()(
  S.Struct({
    entry: SearchTextFromString.annotateKey({ description: "The spelling and normalized search at entry" }),
    over: S.String.annotateKey({ description: "The table search held when the entry was typed" })
  }).pipe($I.annotate("Typed", { description: "A draft search and its reference value." }))
) {
  static readonly decodeOption = S.decodeOption(Typed)
}

const lastAsk = S.Option(S.String).pipe(
  S.annotateKey({ description: "The last search sent to the table" }),
  S.withConstructorDefault(Effect.succeedNone)
)

/** One box's draft and last ask, with a draft required while a write is queued. */
const Box = S.TaggedUnion({
  Idle: {
    typed: S.Option(Typed).pipe(
      S.annotateKey({ description: "The retained draft" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    asked: lastAsk
  },
  Pending: {
    typed: S.toType(Typed).annotateKey({ description: "The draft waiting to be sent" }),
    asked: lastAsk
  }
})
  .annotate({ description: "One search box's local state." })
  .pipe(
    withStatics((schema) => ({
      draftOf: schema.match({ Idle: (box) => box.typed, Pending: (box) => O.some(box.typed) }),
      isWaiting: schema.match({ Idle: () => false, Pending: () => true })
    }))
  )
type Box = typeof Box.Type

/** What the box shows: the text in the field, the search it stands for, and whether an ask is on its way. */
class Shown extends S.Opaque<Shown, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: S.String.annotateKey({ description: "The text displayed in the search field" }),
    asked: S.String.annotateKey({ description: "The search currently held by the table" }),
    search: S.Option(S.String).annotateKey({ description: "The search represented by the displayed text" }),
    askedSearch: S.Option(S.String).annotateKey({ description: "The normalized search held by the table" }),
    waiting: S.Boolean.annotateKey({ description: "Whether the next search is waiting to be sent" })
  }).pipe($I.annotate("Shown", { description: "The current display and pending search state of the search box." }))
) {}

/**
 * The part of a data table the box works with: the search it holds, and the way to ask it for another.
 *
 * @category models
 */
export type Searched = {
  readonly atoms: Pick<Table<DataTableFeatures, RowData>["atoms"], "globalFilter">
  readonly setGlobalFilter: Table<DataTableFeatures, RowData>["setGlobalFilter"]
}

/** One box's atoms and what its field can ask of them. */
interface BoxScoped {
  readonly shown: Atom.Atom<Shown>
  /** Mounted while the box is drawn: asks the table for the typed text once the typing has paused. */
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
 * Builds the search controller used by the mounted table search field.
 *
 * @category constructors
 */
export const makeBox: {
  /**
   * Data-last. Keeping the typed spelling until Enter submits a trimmed search.
   *
   * **Example** (Keeping the typed spelling until Enter submits a trimmed search)
   *
   * ```ts
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
   * import { makeBox } from "./TableSearch.runtime.ts"
   * import { makeTable } from "../test/support/Table.twin.ts"
   *
   * const table = makeTable({ features: dataTableFeatures, data: [], columns: [] })
   * const registry = AtomRegistry.make()
   * const box = makeBox(registry)({ table, fieldId: "search" })
   * registry.mount(box.shown)
   * box.type("  brass  ")
   * registry.get(box.shown).draft // => "  brass  "
   * box.askNow()
   * registry.get(box.shown).asked // => "brass"
   * registry.dispose()
   * ```
   */
  (registry: AtomRegistry.AtomRegistry): (input: { readonly fieldId: string; readonly table: Searched }) => BoxScoped
  /**
   * Data-first. Replacing a pending search when the table changes externally.
   *
   * **Example** (Replacing a pending search when the table changes externally)
   *
   * ```ts
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
   * import { makeBox } from "./TableSearch.runtime.ts"
   * import { makeTable } from "../test/support/Table.twin.ts"
   *
   * const table = makeTable({ features: dataTableFeatures, data: [], columns: [] })
   * const registry = AtomRegistry.make()
   * const box = makeBox({ table, fieldId: "search" }, registry)
   * registry.mount(box.shown)
   * box.type("brass")
   * registry.get(box.shown).waiting // => true
   * table.setGlobalFilter("steel")
   * registry.get(box.shown).draft // => "steel"
   * registry.get(box.shown).waiting // => false
   * registry.dispose()
   * ```
   */
  (input: { readonly fieldId: string; readonly table: Searched }, registry: AtomRegistry.AtomRegistry): BoxScoped
} = dual(
  2,
  (input: { readonly fieldId: string; readonly table: Searched }, registry: AtomRegistry.AtomRegistry): BoxScoped => {
    const { fieldId, table } = input
    const heldNow = (): string => SearchText.fromUnknown(table.atoms.globalFilter.get())
    // The search the table holds now (the page address, where the table keeps it there): the table's own state, which
    // the box listens to as an atom listens to anything outside. The assistant, Reset or a link changes what it says.
    const box = Atom.make<Box>(Box.cases.Idle.make({}))
    const held = Atom.readable((get) => {
      let heard = heldNow()
      const subscription = table.atoms.globalFilter.subscribe(() => {
        const value = heldNow()
        if (value === heard) return
        heard = value
        // Local change: a search changed from elsewhere (not the echo of this box's own last ask) discards the draft
        // and its pause, so a later return to the search it was typed over never brings it back or sends it.
        if (!O.contains(registry.get(box).asked, value)) registry.set(box, Box.cases.Idle.make({}))
        get.setSelf(value)
      })
      get.addFinalizer(() => subscription.unsubscribe())
      return heard
    })
    // What was typed counts while the table's search is still the last one this box asked for (its own echo) or, before
    // it asked anything, the one it was typed over. A search changed from elsewhere (the assistant, Reset, a link) shows
    // instead, even one back to where the typing started, and a pause that was still running asks nothing.
    const shown = Atom.readable((get): Shown => {
      const now = get(box)
      const value = get(held)
      const askedSearch = readSearch(value)
      const draft = O.filter(
        Box.draftOf(now),
        (typed) => O.match(now.asked, { onNone: () => typed.over, onSome: (asked) => asked }) === value
      )
      return O.match(draft, {
        onNone: () => Shown.make({ draft: value, asked: value, search: askedSearch, askedSearch, waiting: false }),
        onSome: ({ entry }) =>
          Shown.make({
            draft: entry.text,
            asked: value,
            search: entry.search,
            askedSearch,
            waiting: Box.isWaiting(now)
          })
      })
    })
    const ask = (text: string) => {
      registry.update(box, (now) => Box.cases.Idle.make({ typed: Box.draftOf(now), asked: O.some(text) }))
      table.setGlobalFilter(text)
    }
    // The typed text, published once the typing has stopped for the pause.
    const typed = Atom.map(box, Box.draftOf)
    const paused = Atom.debounce(typed, typingPause)
    const field = () => document.getElementById(fieldId)
    return {
      shown,
      // Let go the moment nothing mounts it: a box that has gone asks nothing and hears no key.
      asks: Atom.setIdleTTL(
        Atom.readable((get) => {
          get.subscribe(paused, (after) => {
            // Asked after the pause, unless it was asked already (Enter, the cross), the person typed on, or the search
            // was changed from elsewhere meanwhile.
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
            const shortcut = isSlashShortcut(event) || isCommandShortcut(event)
            // A dialog open over the table keeps its keys.
            const inDialog = isInDialog(event)
            const node = field()
            if (!shortcut || inDialog || !(node instanceof HTMLInputElement)) return
            event.preventDefault()
            node.focus()
            node.select()
          }
          document.addEventListener("keydown", onKey)
          get.addFinalizer(() => document.removeEventListener("keydown", onKey))
        }),
        0
      ),
      type: (text) => {
        const read = Typed.decodeOption({ entry: text, over: heldNow() })
        if (O.isNone(read)) return
        const same = Eq.equals(registry.get(shown).askedSearch, read.value.entry.search)
        // Typing starts again from the search the table holds now: the last ask is behind it.
        registry.set(box, same ? Box.cases.Idle.make({ typed: read }) : Box.cases.Pending.make({ typed: read.value }))
      },
      askNow: () => {
        const now = registry.get(shown)
        O.map(now.search, (search) => {
          if (search !== now.asked) ask(search)
          else
            registry.update(box, (before) => Box.cases.Idle.make({ typed: Box.draftOf(before), asked: before.asked }))
        })
      },
      clear: () => {
        const { asked } = registry.get(shown)
        registry.set(box, Box.cases.Idle.make({ typed: Typed.decodeOption({ entry: "", over: heldNow() }) }))
        if (Str.isNonEmpty(asked)) ask("")
        field()?.focus()
      }
    }
  }
)
