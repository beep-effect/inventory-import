/**
 * The import and item clients of a saga under test, answering as a platform in trouble does. Only the saga's own clients
 * are in trouble: the test keeps the model's, to press, to nudge and to look.
 *
 * @packageDocumentation
 */

import * as Bool from "effect/Boolean"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { StorageUnavailable } from "@inventory/kernel/Storage"

/**
 * What the saga's clients answer: everything, a bare error from each item or from the import, as an object that cannot
 * be reached gives, or what a departed organization leaves: an import that is not there and a closed write gate.
 */
const Trouble = LiteralKit(["None", "ItemsDown", "ImportDown", "Departed"])

type Trouble = typeof Trouble.Type

type Clients = Context.Service.Identifier<typeof Import> | Context.Service.Identifier<typeof Item>

/**
 * A client's `send` that first meets the trouble. A proxy, because `send` is generic in its command and keeps its own
 * type only when it is handed on whole.
 */
const meeting =
  (reached: Effect.Effect<void>) =>
  <Send extends (...args: never) => object>(send: Send): Send =>
    new Proxy(send, {
      apply: (target, self, args) => {
        // Handed on as it is, whatever it answers: `Send` is what the caller sees.
        const sent: Effect.Effect<never> = Reflect.apply(target, self, args)
        return Effect.andThen(reached, sent)
      }
    })

/** The saga's clients, and the trouble they are in. */
export type SagaTrouble = {
  readonly clients: Layer.Layer<Clients, never, Clients>
  readonly set: (trouble: Trouble) => Effect.Effect<void>
}

/** Clients in no trouble yet, for a saga's layer: `CreateItemsLive.pipe(Layer.provide(trouble.clients))`. */
export const sagaTrouble = Effect.fnUntraced(function* (): Effect.fn.Return<SagaTrouble> {
  const now = yield* Ref.make<Trouble>("None")
  const lost = Effect.die(new Error("Network connection lost."))
  const closed = Effect.die(StorageUnavailable.make({ during: "Write" }))
  const itemReached = Effect.flatMap(
    Ref.get(now),
    Trouble.match({
      None: () => Effect.void,
      ImportDown: () => Effect.void,
      ItemsDown: () => lost,
      Departed: () => closed
    })
  )
  const importReached = Effect.flatMap(
    Ref.get(now),
    Trouble.match({
      None: () => Effect.void,
      ItemsDown: () => Effect.void,
      ImportDown: () => lost,
      Departed: () => closed
    })
  )
  const clients = Layer.effectContext(
    Effect.gen(function* () {
      const imports = yield* Import
      const items = yield* Item
      const readImport: typeof imports.get = (ref) =>
        Ref.get(now).pipe(
          Effect.map(Trouble.is.Departed),
          Effect.flatMap(
            Bool.match({
              onTrue: () => Effect.succeed(ImportState.Unstaged.make({})),
              onFalse: () => Effect.andThen(importReached, imports.get(ref))
            })
          )
        )
      const sendImport = meeting(importReached)(imports.send)
      const sendItem = meeting(itemReached)(items.send)
      return Context.make(Import, { ...imports, get: readImport, send: sendImport }).pipe(
        Context.add(Item, { ...items, send: sendItem })
      )
    })
  )
  return { clients, set: (trouble) => Ref.set(now, trouble) }
})
