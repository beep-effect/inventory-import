/** Deep updates of a warehouse tree by hand-written spread, nested Struct.evolve and a Mutative draft. */
import * as A from "effect/Array"
import * as Struct from "effect/Struct"
import { create } from "mutative"

export type Price = { readonly cents: number; readonly currency: string }
export type Item = { readonly sku: string; readonly quantity: number; readonly price: Price; readonly note: string }
export type Bin = { readonly code: string; readonly items: ReadonlyArray<Item> }
export type Warehouse = { readonly name: string; readonly bins: ReadonlyArray<Bin> }
export type Inventory = { readonly organization: string; readonly warehouses: ReadonlyArray<Warehouse> }

/** A location in the tree: warehouse, bin and item index. */
export type Path = readonly [number, number, number]

export const buildInventory = ({ bins, items, warehouses }: { readonly warehouses: number; readonly bins: number; readonly items: number }): Inventory => ({
  organization: "acme",
  warehouses: Array.from({ length: warehouses }, (_, w) => ({
    name: `W${w}`,
    bins: Array.from({ length: bins }, (_, b) => ({
      code: `W${w}-B${b}`,
      items: Array.from({ length: items }, (_, i) => ({
        sku: `SKU-${w}-${b}-${i}`,
        quantity: i,
        price: { cents: 100 + i, currency: "USD" },
        note: ""
      }))
    }))
  }))
})

// The same array step for spread and evolve, so the comparison is about the objects.
const replaceAt = <A>(array: ReadonlyArray<A>, index: number, f: (a: A) => A): ReadonlyArray<A> => {
  const copy = array.slice()
  copy[index] = f(array[index] as A)
  return copy
}

const restock = (item: Item): Item => ({
  ...item,
  quantity: item.quantity + 1,
  price: { ...item.price, cents: item.price.cents + 1 }
})

const spreadOne = (state: Inventory, [w, b, i]: Path): Inventory => ({
  ...state,
  warehouses: replaceAt(state.warehouses, w, (warehouse) => ({
    ...warehouse,
    bins: replaceAt(warehouse.bins, b, (bin) => ({
      ...bin,
      items: replaceAt(bin.items, i, restock)
    }))
  }))
})

const evolveOne = (state: Inventory, [w, b, i]: Path): Inventory =>
  Struct.evolve(state, {
    warehouses: (warehouses) =>
      replaceAt(warehouses, w, (warehouse) =>
        Struct.evolve(warehouse, {
          bins: (bins) =>
            replaceAt(bins, b, (bin) =>
              Struct.evolve(bin, {
                items: (items) =>
                  replaceAt(items, i, (item) =>
                    Struct.evolve(item, {
                      quantity: (quantity) => quantity + 1,
                      price: (price) => Struct.evolve(price, { cents: (cents) => cents + 1 })
                    })
                  )
              })
            )
        })
      )
  })

// Hand-written copy-on-write: each touched array and object is copied once, however many edits reach it.
const spreadBatched = (state: Inventory, paths: ReadonlyArray<Path>): Inventory => {
  const byWarehouse = new Map<number, Map<number, Array<number>>>()
  for (const [w, b, i] of paths) {
    const byBin = byWarehouse.get(w) ?? new Map<number, Array<number>>()
    byWarehouse.set(w, byBin)
    const items = byBin.get(b) ?? []
    byBin.set(b, items)
    items.push(i)
  }
  const warehouses = state.warehouses.slice()
  for (const [w, byBin] of byWarehouse) {
    const warehouse = warehouses[w]!
    const bins = warehouse.bins.slice()
    for (const [b, indexes] of byBin) {
      const bin = bins[b]!
      const items = bin.items.slice()
      for (const i of indexes) items[i] = restock(items[i]!)
      bins[b] = { ...bin, items }
    }
    warehouses[w] = { ...warehouse, bins }
  }
  return { ...state, warehouses }
}

const mutativeMany =(state: Inventory, paths: ReadonlyArray<Path>): Inventory =>
  create(state, (draft) => {
    for (const [w, b, i] of paths) {
      const item = draft.warehouses[w]!.bins[b]!.items[i]!
      item.quantity += 1
      item.price.cents += 1
    }
  })

/** Each strategy applies every path in one update. Spread and evolve fold one edit at a time, as written by hand. */
export const strategies = [
  { name: "spread", update: (state: Inventory, paths: ReadonlyArray<Path>) => A.reduce(paths, state, spreadOne) },
  { name: "evolve", update: (state: Inventory, paths: ReadonlyArray<Path>) => A.reduce(paths, state, evolveOne) },
  { name: "spread batched", update: spreadBatched },
  { name: "mutative", update: mutativeMany }
]
