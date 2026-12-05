---
status: open
started: 2026-12-05
template: probe
libraries: mutative
---

# Object spread, Struct.evolve and Mutative

How much does it cost to close sign-up and clear the test accounts on a three-field `SignInFeatures` value?

From the repository root, run `bun install --cwd scratchpad --frozen-lockfile` once, then `bun run beep scratch test spread-vs-evolve` to print fresh timings.

## What was tried

All three implementations replace `signUp` and `testAccounts` and copy `pwnedPasswordCheck`. The evolve case reuses its transform functions and their containing object. Mutative reuses its draft recipe and runs with its default settings (auto-freeze and patches off). Each implementation also runs with `SignInFeatures.make` around its output, as in the component.

The test alternates two prebuilt inputs, retains the last 256 outputs, and checks their booleans outside the timer. Each case gets four warm-up batches and eight measured batches of 100,000 updates. The order rotates each round. A separate assertion checks the field values, prototype and source immutability.

## What was found

One local run on Node 22.23.4 (V8 12.4), Effect 4.2.0, Mutative 2.0.2, Intel Xeon Silver 4210R. Values are median nanoseconds per update across the eight measured batches.

| Operation | Object spread | Struct.evolve | Mutative |
| --- | ---: | ---: | ---: |
| Update only | 56.6 | 416.1 | 1109.7 |
| Update and call .make() | 521.6 | 916.8 | 1626.3 |

Mutative took 19.6× as long as spread for the update alone. Including the constructor, it took 3.12× as long, a difference of 1.10 microseconds per update. Both fields changed on every invocation. The experiment times the object operation in Node. Browser rendering and end-to-end sign-in latency were outside the measurement.

In this checkout, `SignInFeatures` uses `S.Opaque` over `S.Struct`. Its constructed values and all six outputs had `Object.prototype`. Switching to `Struct.evolve` provided no prototype-preservation benefit for this value.

## Deeply nested updates

`NestedUpdates.ts` builds an inventory tree (organization → warehouses → bins → items → price) and raises one item's quantity and price by one at each path. It compares four strategies:

- **spread**: hand-written `{ ...x, field: … }` down the path, one edit at a time.
- **evolve**: the same path with nested `Struct.evolve`, one edit at a time.
- **spread batched**: hand-written copy-on-write that copies each touched array and object once per update.
- **mutative**: one `create()` whose recipe assigns to every path.

Spread and evolve share one array helper (`slice` and assign), so the comparison isolates the object updates. A test checks that all four produce equal trees, leave the source unchanged and reuse untouched siblings. Each case runs four warm-up batches and eight measured batches of 2,000 updates. Run alone with `bunx vitest run experiments/spread-vs-evolve/NestedUpdates.test.ts` from `scratchpad/`.

Median microseconds per update, same machine and versions as above:

| Tree | Edit | Spread | Evolve | Spread batched | Mutative |
| --- | --- | ---: | ---: | ---: | ---: |
| 10 × 20 × 50 | 1 leaf | 0.29 | 2.22 | 0.49 | 5.20 |
| 10 × 20 × 50 | 20 leaves, one bin | 4.99 | 43.15 | 2.16 | 54.41 |
| 10 × 20 × 50 | 20 leaves, scattered | 5.79 | 47.50 | 7.75 | 85.03 |
| 1 × 1 × 10,000 | 1 leaf | 21.15 | 23.62 | 21.26 | 28.46 |
| 1 × 1 × 10,000 | 20 leaves, one bin | 327.14 | 368.68 | 25.68 | 121.20 |
| 1 × 1 × 10,000 | 20 leaves, scattered | 334.35 | 370.51 | 26.74 | 102.85 |

With small arrays, depth alone did not help Mutative: it was 10–18× slower than spread. Mutative beat one-edit-at-a-time spread only when several edits hit one large array, where the fold copies the 10,000-item array 20 times and Mutative copies it once (about 2.7–3.3× faster). Hand-written batching beat Mutative there as well, but it took 20 lines of grouping code. Nested `Struct.evolve` added roughly 2 µs per edit over spread and never led.
