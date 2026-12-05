---
status: open
started: 2026-12-05
template: probe
libraries:
---

# Object spread vs. Struct.evolve

How much does it cost to close sign-up and clear the test accounts on a three-field `SignInFeatures` value?

Run `bun run beep scratch test spread-vs-evolve` from the repository root to print fresh timings.

## What was tried

Both implementations replace `signUp` and `testAccounts` and copy `pwnedPasswordCheck`. The evolve case reuses its transform functions and their containing object. Each implementation also runs with `SignInFeatures.make` around its output, as in the component.

The test alternates two prebuilt inputs, retains the last 256 outputs, and checks their booleans outside the timer. Each case gets four warm-up batches and eight measured batches of 100,000 updates. The order rotates each round. A separate assertion checks the field values, prototype and source immutability.

## What was found

One local run on Node 22.23.4 (V8 12.4), Effect 4.2.0, Intel Xeon Silver 4210R. Values are median nanoseconds per update across the eight measured batches.

| Operation | Object spread | Struct.evolve | Evolve / spread |
| --- | ---: | ---: | ---: |
| Update only | 54.2 | 407.1 | 7.51× |
| Update and call .make() | 517.1 | 900.5 | 1.74× |

With the constructor included, spread saved about 0.38 microseconds per update on this run. The experiment times the object operation in Node. Browser rendering and end-to-end sign-in latency were outside the measurement.

In this checkout, `SignInFeatures` uses `S.Opaque` over `S.Struct`. Its constructed values and all four outputs had `Object.prototype`. Switching to `Struct.evolve` provided no prototype-preservation benefit for this value.
