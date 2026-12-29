/**
 * `ChangeLog` in memory, with the inventory it is the log of. One state holds the stored items and the entries, and
 * each write is one step from a state to the next, as the item and its entry are one batch on D1.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import { ComparisonSourceId } from "@inventory/catalog-contract/Comparison/values/ComparisonSourceId.id"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import type { SourceCut } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { OrganizationId } from "@inventory/kernel/Ids"

import { cutOf } from "../internal/cutOf.ts"
import { idPage } from "../internal/idPage.ts"
import { $I } from "../internal/identity.ts"
import type { ChangeLogShape } from "./ChangeLog.port.ts"
import { ChangeLog } from "./ChangeLog.port.ts"
import type { UnreadableItem } from "./UnreadableItem.rejection.ts"
import { LogEntry, LogPage } from "./values/LogPage.value.ts"

/** One organization's items by SKU, and its part of the log. */
interface Scope {
  readonly head: ScopeHead
  readonly acknowledged: LogPosition
  readonly entries: ReadonlyArray<LogEntry>
  readonly items: HashMap.HashMap<string, ItemFields>
}

/**
 * Every organization's scope, the last position any of them was given, and the organizations that left. Every other
 * organization exists, whether it stored an item or not.
 */
interface Inventory {
  readonly last: number
  readonly departed: HashSet.HashSet<OrganizationId>
  readonly scopes: HashMap.HashMap<OrganizationId, Scope>
}

/** An organization's scope and the inventory it is part of. */
interface Held {
  readonly inventory: Inventory
  readonly scope: Scope
}

/** Where a new entry stands. */
type Place = Pick<ComparisonChange, "organizationId" | "position" | "previousPosition">

const start = LogPosition.make(0)
const empty: Inventory = { last: 0, departed: HashSet.empty(), scopes: HashMap.empty() }

const positionOf = LogEntry.match({
  Readable: ({ change }) => change.position,
  Unreadable: ({ position }) => position
})

const bySku = Order.mapInput(Order.String, (item: ItemFields) => item.sku)

const itemsOf = (scope: Scope): ReadonlyArray<ItemFields> => scope.items.pipe(HashMap.values, A.sort(bySku))

const newScope = (head: ScopeHead): Scope => ({
  head,
  acknowledged: start,
  entries: [],
  items: HashMap.empty()
})

const withScope: {
  (scope: Scope): (inventory: Inventory) => Inventory
  (inventory: Inventory, scope: Scope): Inventory
} = dual(2, (inventory: Inventory, scope: Scope): Inventory =>
  Struct.assign(inventory, { scopes: HashMap.set(inventory.scopes, scope.head.organizationId, scope) })
)

/** The scope with one more entry, and the items as the change leaves them. */
const recorded = (input: {
  readonly inventory: Inventory
  readonly scope: Scope
  readonly entry: (place: Place) => LogEntry
  readonly items: Scope["items"]
}): Inventory => {
  const { organizationId, position: previousPosition } = input.scope.head
  const last = input.inventory.last + 1
  const position = LogPosition.make(last)
  const scope: Scope = {
    head: ScopeHead.make(Struct.assign(input.scope.head, { position })),
    acknowledged: input.scope.acknowledged,
    entries: A.append(input.scope.entries, input.entry({ organizationId, position, previousPosition })),
    items: input.items
  }
  return withScope(Struct.assign(input.inventory, { last }), scope)
}

/**
 * What a test does to the inventory behind the log.
 *
 * @category services
 */
export interface InventoryMemoryShape {
  /** Stores the item, new or changed, with its entry. */
  readonly put: (input: { readonly organizationId: OrganizationId; readonly fields: ItemFields }) => Effect.Effect<void>
  /** Removes the item, with its entry. Removing one that is not stored writes nothing. */
  readonly remove: (input: { readonly organizationId: OrganizationId; readonly sku: string }) => Effect.Effect<void>
  /** Adds an entry that cannot be decoded to a log that is open. */
  readonly spoil: (organizationId: OrganizationId) => Effect.Effect<void>
  /** Loses the organization's oldest entry, acknowledged or not. */
  readonly lose: (organizationId: OrganizationId) => Effect.Effect<void>
  /** Removes the organization itself, its items and its log. It does not exist afterwards. */
  readonly depart: (organizationId: OrganizationId) => Effect.Effect<void>
  /**
   * Replaces the whole database by one with every organization and no item: positions begin at 1 again, under new
   * source ids.
   */
  readonly startAgain: Effect.Effect<void>
}

/**
 * The inventory behind the in-memory log.
 *
 * @category services
 */
export class InventoryMemory extends Context.Service<InventoryMemory, InventoryMemoryShape>()(
  $I.id("InventoryMemory")
) {}

/**
 * `ChangeLog` in memory, and the inventory a test changes behind it.
 *
 * @category layers
 */
export const changeLogMemory: Layer.Layer<
  ChangeLog | InventoryMemory,
  never,
  Digest.Digest | SecureRandom.SecureRandom
> = Layer.effectContext(
  Effect.gen(function* () {
    const digest = yield* Digest.Digest
    const random = yield* SecureRandom.SecureRandom
    const ref = yield* Ref.make(empty)

    const scopeOf = (organizationId: OrganizationId) =>
      ref.pipe(
        Ref.get,
        Effect.map(({ scopes }) => HashMap.get(scopes, organizationId))
      )

    const newHead = Effect.fnUntraced(function* (organizationId: OrganizationId): Effect.fn.Return<ScopeHead> {
      const id = yield* random.uuidV4()
      const source = ComparisonSourceId.make(Str.replaceAll("-", "")(id))
      return ScopeHead.make({ organizationId, source, position: start })
    })

    /** One step of the inventory on a scope that is there. Without one, nothing changes. */
    const amend = (input: {
      readonly organizationId: OrganizationId
      readonly next: (held: Held) => Inventory
    }): Effect.Effect<void> =>
      Ref.update(ref, (inventory) =>
        inventory.scopes.pipe(
          HashMap.get(input.organizationId),
          O.match({ onNone: () => inventory, onSome: (scope) => input.next({ inventory, scope }) })
        )
      )

    const organizations: ChangeLogShape["organizations"] = ({ after, take }) =>
      ref.pipe(
        Ref.get,
        Effect.map(({ scopes }) => idPage({ held: scopes, after, take }))
      )

    const head: ChangeLogShape["head"] = (organizationId) =>
      Effect.map(scopeOf(organizationId), O.map(Struct.get("head")))

    const opened = Effect.fn("ChangeLog.open")(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<O.Option<ScopeHead>> {
      const fresh = yield* newHead(organizationId)
      return yield* Ref.modify(ref, (inventory) =>
        inventory.scopes.pipe(
          HashMap.get(organizationId),
          O.match({
            onNone: () =>
              HashSet.has(inventory.departed, organizationId)
                ? Tuple.make(O.none<ScopeHead>(), inventory)
                : Tuple.make(O.some(fresh), withScope(inventory, newScope(fresh))),
            onSome: (scope) => Tuple.make(O.some(scope.head), inventory)
          })
        )
      )
    })

    const open: ChangeLogShape["open"] = opened

    const read: ChangeLogShape["read"] = ({ organizationId, after, take }) =>
      Effect.map(
        scopeOf(organizationId),
        O.map((scope) => {
          const later = A.filter(scope.entries, (entry) => positionOf(entry) > after)
          return LogPage.make({ head: scope.head, entries: A.take(later, take) })
        })
      )

    const acknowledge: ChangeLogShape["acknowledge"] = ({ organizationId, source, position }) =>
      amend({
        organizationId,
        next: ({ inventory, scope }) =>
          scope.head.source === source && position > scope.acknowledged && position <= scope.head.position
            ? withScope(inventory, Struct.assign(scope, { acknowledged: position }))
            : inventory
      })

    const prune: ChangeLogShape["prune"] = ({ organizationId, take }) =>
      Ref.modify(ref, (inventory) =>
        inventory.scopes.pipe(
          HashMap.get(organizationId),
          O.match({
            onNone: () => Tuple.make(0, inventory),
            onSome: (scope) => {
              const held = A.filter(scope.entries, (entry) => positionOf(entry) <= scope.acknowledged)
              const removed = Math.min(held.length, take)
              const entries = A.drop(scope.entries, removed)
              return Tuple.make(removed, withScope(inventory, Struct.assign(scope, { entries })))
            }
          })
        )
      )

    const scan: ChangeLogShape["scan"] = Effect.fn("ChangeLog.scan")(function* ({
      organizationId,
      after,
      take
    }): Effect.fn.Return<ReadonlyArray<ItemFields>> {
      const scope = yield* scopeOf(organizationId)
      const later = A.filter(A.flatMap(O.toArray(scope), itemsOf), (item) =>
        O.match(after, { onNone: () => true, onSome: (sku) => item.sku > sku })
      )
      return A.take(later, take)
    })

    const cut: ChangeLogShape["cut"] = Effect.fn("ChangeLog.cut")(function* (organizationId): Effect.fn.Return<
      O.Option<SourceCut>,
      UnreadableItem
    > {
      const scope = yield* scopeOf(organizationId)
      if (O.isNone(scope)) {
        return O.none()
      }
      const held = yield* cutOf({ digest, head: scope.value.head, items: itemsOf(scope.value) })
      return O.some(held)
    })

    const put: InventoryMemoryShape["put"] = Effect.fn("InventoryMemory.put")(function* ({
      organizationId,
      fields
    }): Effect.fn.Return<void> {
      yield* opened(organizationId)
      yield* amend({
        organizationId,
        next: ({ inventory, scope }) =>
          recorded({
            inventory,
            scope,
            entry: (place) =>
              LogEntry.cases.Readable.make({ change: ComparisonChange.cases.Upsert.make({ ...place, fields }) }),
            items: HashMap.set(scope.items, fields.sku, fields)
          })
      })
    })

    const remove: InventoryMemoryShape["remove"] = ({ organizationId, sku }) =>
      amend({
        organizationId,
        next: ({ inventory, scope }) =>
          scope.items.pipe(
            HashMap.get(sku),
            O.match({
              onNone: () => inventory,
              onSome: (item) =>
                recorded({
                  inventory,
                  scope,
                  entry: (place) =>
                    LogEntry.cases.Readable.make({
                      change: ComparisonChange.cases.Delete.make({ ...place, sku: item.sku })
                    }),
                  items: HashMap.remove(scope.items, item.sku)
                })
            })
          )
      })

    const spoil: InventoryMemoryShape["spoil"] = (organizationId) =>
      amend({
        organizationId,
        next: ({ inventory, scope }) =>
          recorded({
            inventory,
            scope,
            entry: ({ position }) => LogEntry.cases.Unreadable.make({ position }),
            items: scope.items
          })
      })

    const lose: InventoryMemoryShape["lose"] = (organizationId) =>
      amend({
        organizationId,
        next: ({ inventory, scope }) =>
          withScope(inventory, Struct.assign(scope, { entries: A.drop(scope.entries, 1) }))
      })

    const depart: InventoryMemoryShape["depart"] = (organizationId) =>
      Ref.update(ref, (inventory) =>
        Struct.assign(inventory, {
          departed: HashSet.add(inventory.departed, organizationId),
          scopes: HashMap.remove(inventory.scopes, organizationId)
        })
      )

    const startAgain: InventoryMemoryShape["startAgain"] = Ref.set(ref, empty)

    return Context.make(
      ChangeLog,
      ChangeLog.of({ organizations, head, open, read, acknowledge, prune, scan, cut })
    ).pipe(Context.add(InventoryMemory, InventoryMemory.of({ put, remove, spoil, lose, depart, startAgain })))
  })
)
