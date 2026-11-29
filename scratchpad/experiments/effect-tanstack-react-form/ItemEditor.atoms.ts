/**
 * What the experiment's screen holds: one stored item, a server that refuses three ways, and the item editor's form
 * defined from its schemas. The save is shown at once, as the app's is: the form closes, the row changes, and a
 * refusal puts the row back and keeps what was typed for "Edit again".
 */
import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { Problems, noProblems } from "./Form.ts"
import { makeForms } from "./Form.screen.tsx"
import { ItemEditForm, itemAcross } from "./ItemEdit.form.ts"
import type { ItemValues } from "./ItemEdit.form.ts"

export class NameTaken extends S.TaggedError<NameTaken, { readonly brand: unique symbol }>()("NameTaken", {
  taken: S.String
}) {}
export class BadRequest extends S.TaggedError<BadRequest, { readonly brand: unique symbol }>()("BadRequest", {
  issues: S.Array(S.Struct({ path: S.Array(S.String), message: S.String }))
}) {}
export class Busy extends S.TaggedError<Busy, { readonly brand: unique symbol }>()("Busy", {}) {}
export type SaveRefused = NameTaken | BadRequest | Busy

/**
 * The server's part, played here. It refuses a name another item has ("Taken"), a description with an angle
 * bracket, by the request's own path, and a quantity over 100,000, as a server that cannot answer.
 */
const saveItem = Effect.fn("saveItem")(function* (edit: ItemEdit) {
  yield* Effect.sleep("900 millis")
  if (Str.toLowerCase(edit.name) === "taken") return yield* NameTaken.make({ taken: edit.name })
  if (O.exists(edit.description, Str.includes("<"))) {
    return yield* BadRequest.make({
      issues: [{ path: ["description"], message: "Description holds an angle bracket. Take it out." }]
    })
  }
  if (edit.quantityOnHand > 100_000) return yield* Busy.make({})
  return edit
})

const forms = makeForms({
  say: (error) =>
    S.is(Busy)(error)
      ? "It may not have gone through. Reload the page to see what is stored before trying again."
      : "Something went wrong. Nothing was changed.",
  issues: (error) => (S.is(BadRequest)(error) ? O.some(error.issues) : O.none())
})

/** The editor: closed, or open on boxes with the problems it opens with. */
export const Editor = S.TaggedUnion({
  Closed: {},
  Open: {
    initial: S.toEncoded(ItemEditForm).annotateKey({ description: "What the boxes open with" }),
    problems: Problems.annotateKey({ description: "What a refused save said, put on the boxes when the form opens" })
  }
}).annotate({ description: "The item editor is closed, or open on typed values" })
export type Editor = typeof Editor.Type

/** The stored item, as its boxes would show it. */
export const stored = Atom.make<ItemValues>({
  revision: 3,
  name: "Oak Foam Insert",
  category: "packaging",
  uom: "EA",
  unitCost: "12.5",
  quantityOnHand: "120",
  isActive: true,
  lotTracked: false,
  description: "",
  reorderPoint: "40",
  firstReceivedOn: "2019-03-18",
  discontinuedOn: ""
})

export const editor = Atom.make<Editor>(Editor.cases.Closed.make({}))

/** Whether a save is on its way. */
export const saving = Atom.make(false)

/** A save the server refused: what was typed, and why. */
export const refused = Atom.make<O.Option<{ readonly typed: ItemValues; readonly cause: Cause.Cause<SaveRefused> }>>(
  O.none()
)

const shown = (edit: ItemEdit) => Effect.orDie(S.encodeEffect(ItemEditForm)(edit))

/** The item editor's form: its boxes, the codec that reads them, and the save, shown at once. */
export const itemForm = forms.make({
  schema: ItemEditForm,
  across: itemAcross,
  submit: (edit, { values }): Effect.Effect<void, SaveRefused, AtomRegistry.AtomRegistry> =>
    Effect.gen(function* () {
      const registry = yield* AtomRegistry.AtomRegistry
      const before = registry.get(stored)
      const now = yield* shown(edit)
      registry.set(stored, now)
      registry.set(editor, Editor.cases.Closed.make({}))
      registry.set(refused, O.none())
      registry.set(saving, true)
      yield* Effect.forkDetach(
        saveItem(edit).pipe(
          Effect.flatMap(shown),
          Effect.matchCause({
            onFailure: (cause) => {
              registry.set(stored, before)
              registry.set(refused, O.some({ typed: values, cause }))
            },
            onSuccess: (saved) => registry.set(stored, { ...saved, revision: saved.revision + 1 })
          }),
          Effect.ensuring(Effect.sync(() => registry.set(saving, false)))
        )
      )
    }),
  refused: {
    NameTaken: (error) => [{ path: "name", message: `${error.taken} is another item's name. Give this one its own.` }]
  }
})

/** Opens the editor on the stored item. */
export const openOn = (item: ItemValues): Editor => Editor.cases.Open.make({ initial: item, problems: noProblems })
