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
