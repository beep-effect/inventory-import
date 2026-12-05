import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Order from "effect/Order"

import { buildInventory, type Inventory, type Path, strategies } from "./NestedUpdates.ts"

const shapes = [
  { name: "10 warehouses × 20 bins × 50 items", state: buildInventory({ warehouses: 10, bins: 20, items: 50 }) },
  { name: "1 warehouse × 1 bin × 10,000 items", state: buildInventory({ warehouses: 1, bins: 1, items: 10_000 }) }
]

const edits = (state: Inventory) => {
  const warehouses = state.warehouses.length
  const bins = state.warehouses[0]!.bins.length
  const items = state.warehouses[0]!.bins[0]!.items.length
  const step = Math.floor(items / 20)
  return [
    { name: "1 leaf", paths: [[warehouses - 1, bins - 1, items - 1]] satisfies ReadonlyArray<Path> },
    {
      name: "20 leaves, one bin",
      paths: A.makeBy(20, (k): Path => [0, 0, k * step])
    },
    {
      name: "20 leaves, scattered",
      paths: A.makeBy(20, (k): Path => [k % warehouses, (k * 7) % bins, (k * 13) % items])
    }
  ]
}

it("gives the same tree, shares what did not change and leaves the source intact", () => {
  for (const { state } of shapes) {
    const before = structuredClone(state)
    for (const { paths } of edits(state)) {
      const results = A.map(strategies, ({ update }) => update(state, paths))
      for (const result of results) {
        expect(result).toStrictEqual(results[0])
        const [w, b, i] = paths[0]!
        const item = result.warehouses[w]!.bins[b]!.items[i]!
        expect(item.quantity).toBe(state.warehouses[w]!.bins[b]!.items[i]!.quantity + 1)
        // A sibling item the update did not touch is the same object.
        const sibling = i === 0 ? 1 : i - 1
        if (!A.some(paths, ([pw, pb, pi]) => pw === w && pb === b && pi === sibling)) {
          expect(result.warehouses[w]!.bins[b]!.items[sibling]).toBe(state.warehouses[w]!.bins[b]!.items[sibling])
        }
      }
    }
    expect(state).toStrictEqual(before)
  }
})

it("reports median microseconds per update", () => {
  const iterations = 2_000
  const retained: Array<Inventory> = Array(64)
  process.stdout.write(`Node ${process.version}, V8 ${process.versions.v8}, ${iterations} updates/sample\n`)

  for (const shape of shapes) {
    for (const edit of edits(shape.state)) {
      const measurements = A.map(strategies, (s) => ({ ...s, samples: new Array<number>() }))
      for (let round = 0; round < 12; round++) {
        const offset = round % measurements.length
        for (const { update, samples } of [...measurements.slice(offset), ...measurements.slice(0, offset)]) {
          const start = performance.now()
          for (let n = 0; n < iterations; n++) retained[n % retained.length] = update(shape.state, edit.paths)
          const elapsed = performance.now() - start
          if (round >= 4) samples.push((elapsed * 1e3) / iterations)
        }
      }
      const medians = A.map(measurements, ({ name, samples }) => {
        const sorted = A.sort(samples, Order.Number)
        return `${name} ${((A.getUnsafe(sorted, 3) + A.getUnsafe(sorted, 4)) / 2).toFixed(2)} µs`
      })
      process.stdout.write(`${shape.name} | ${edit.name}: ${A.join(medians, ", ")}\n`)
    }
  }
  expect(A.every(retained, (tree) => tree.organization === "acme")).toBe(true)
}, 120_000)
