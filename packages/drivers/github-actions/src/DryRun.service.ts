/**
 * The rehearsal guard every mutation an action performs goes through.
 *
 * @packageDocumentation
 */

import * as Bool from "effect/Boolean"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"

import { ActionInput } from "./ActionInput.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * The {@link DryRun} service shape.
 *
 * @category services
 */
export interface DryRunShape {
  /**
   * Run a mutation, or skip it and take the fallback.
   *
   * **Details**
   *
   * The `label` is what a dry run reports instead of doing the work, so it
   * should name the mutation from the workflow author's point of view
   * (`"publish thing 1.2.3"`), not the function that would have run it.
   *
   * The fallback is required rather than optional on purpose: a mutation whose
   * result the caller uses must say what a rehearsal produces instead, and the
   * type is the place to force that. For a `void` mutation it is simply
   * `undefined`.
   *
   */
  readonly guard: {
    /**
     * Data-last: the mutation and its fallback, then the label.
     *
     * **Example** (Guard a mutation in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * import type { DryRunShape } from "@beep/github-actions/DryRun"
     * import { DryRun } from "@beep/github-actions/DryRun"
     *
     * const program = Effect.flatMap(DryRun, (dryRun: DryRunShape) =>
     *   pipe("publish thing 1.2.3", dryRun.guard(Effect.succeed("published"), "rehearsed"))
     * )
     * Effect.runSync(program.pipe(Effect.provide(DryRun.layerFrom(true)))) // => "rehearsed"
     * ```
     */
    <A, E, R>(effect: Effect.Effect<A, E, R>, fallback: A): (self: string) => Effect.Effect<A, E, R>
    /**
     * Data-first: the label, the mutation and its fallback in one call.
     *
     * **Example** (Guard a mutation)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { DryRunShape } from "@beep/github-actions/DryRun"
     * import { DryRun } from "@beep/github-actions/DryRun"
     *
     * const program = Effect.flatMap(DryRun, (dryRun: DryRunShape) =>
     *   dryRun.guard("publish thing 1.2.3", Effect.succeed("published"), "rehearsed")
     * )
     * Effect.runSync(program.pipe(Effect.provide(DryRun.layerFrom(false)))) // => "published"
     * ```
     */
    <A, E, R>(self: string, effect: Effect.Effect<A, E, R>, fallback: A): Effect.Effect<A, E, R>
  }
  /**
   * Whether this run is a rehearsal.
   *
   */
  readonly isDryRun: Effect.Effect<boolean>
}

// The action input that DryRun.layer reads.
const DEFAULT_INPUT = "dry-run"

const make = (enabled: boolean): DryRunShape => {
  const guard: DryRunShape["guard"] = dual(
    3,
    <A, E, R>(label: string, effect: Effect.Effect<A, E, R>, fallback: A): Effect.Effect<A, E, R> =>
      Bool.match(enabled, {
        onFalse: () => effect,
        onTrue: () => Effect.as(Effect.logInfo(`[DRY-RUN] ${label}`), fallback)
      })
  )
  const isDryRun: DryRunShape["isDryRun"] = Effect.succeed(enabled)
  return { guard, isDryRun }
}

/**
 * The rehearsal guard: every mutation an action performs goes through it, so a
 * workflow can be run end to end without changing anything.
 *
 * **Details**
 *
 * A service rather than a boolean threaded through call sites, because the
 * decision has to be available wherever a mutation is, and because a test that
 * wants to prove "this path mutates nothing" provides one layer instead of
 * auditing every branch.
 *
 * **Example** (Guard package publication during a dry run)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import type { DryRunShape } from "@beep/github-actions/DryRun"
 * import { DryRun } from "@beep/github-actions/DryRun"
 *
 * const publish = Effect.succeed("published")
 * const program = Effect.gen(function* () {
 *   const dryRun: DryRunShape = yield* DryRun
 *   return yield* dryRun.guard("publish thing 1.2.3", publish, "rehearsed")
 * })
 * Effect.runSync(program.pipe(Effect.provide(DryRun.layerFrom(true)))) // => "rehearsed"
 * ```
 *
 * @category services
 */
export class DryRun extends Context.Service<DryRun, DryRunShape>()($I.id("DryRun")) {
  /**
   * Driven by a named input.
   *
   * **Gotchas**
   *
   * A parameterized layer factory mints a fresh layer per call and layers
   * memoize by reference — bind it to a `const` rather than calling it at each
   * composition site.
   *
   * **Example** (Bind a named rehearsal layer once)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { DryRun } from "@beep/github-actions/DryRun"
   *
   * const rehearsal = DryRun.layerFromInput("preview")
   * Layer.isLayer(rehearsal) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerFromInput = (name: string): Layer.Layer<DryRun, Config.ConfigError> =>
    ActionInput.boolean(name).pipe(
      Config.withDefault(false),
      Effect.map((enabled) => {
        const shape = make(enabled)
        const guard: DryRunShape["guard"] = shape.guard
        const isDryRun: DryRunShape["isDryRun"] = shape.isDryRun
        return DryRun.of({ guard, isDryRun })
      }),
      Layer.effect(DryRun)
    )

  /**
   * Driven by the `dry-run` action input, defaulting to a real run.
   *
   * **Gotchas**
   *
   * Fails with a `ConfigError` when the input is present but is not a YAML 1.2
   * core-schema boolean — a workflow that writes `dry-run: yes` should stop,
   * not quietly perform the mutations it meant to rehearse.
   *
   * **Example** (Inspect the action-input rehearsal layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { DryRun } from "@beep/github-actions/DryRun"
   *
   * Layer.isLayer(DryRun.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<DryRun, Config.ConfigError> = DryRun.layerFromInput(DEFAULT_INPUT)

  /**
   * Driven by an explicit decision the caller has already made.
   *
   * **Example** (Read an explicit rehearsal decision)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { DryRunShape } from "@beep/github-actions/DryRun"
   * import { DryRun } from "@beep/github-actions/DryRun"
   *
   * const program = Effect.flatMap(DryRun, (dryRun: DryRunShape) => dryRun.isDryRun)
   * Effect.runSync(program.pipe(Effect.provide(DryRun.layerFrom(true)))) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerFrom = (enabled: boolean): Layer.Layer<DryRun> =>
    Layer.sync(DryRun, () => {
      const shape = make(enabled)
      const guard: DryRunShape["guard"] = shape.guard
      const isDryRun: DryRunShape["isDryRun"] = shape.isDryRun
      return DryRun.of({ guard, isDryRun })
    })

  /**
   * A double that rehearses.
   *
   * **Details**
   *
   * **A recorded exception to the die-on-unstubbed rule.** The default is not a
   * fabrication but the safe direction: a test that forgot to say which mode it
   * wants gets the mode that mutates nothing. The members are the real
   * implementation, so the double cannot drift from it.
   *
   * **Example** (Inspect the safe default test mode)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { DryRun } from "@beep/github-actions/DryRun"
   *
   * Effect.runSync(DryRun.makeTest().isDryRun) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest: (overrides?: Partial<DryRunShape>) => DryRunShape = (overrides) => ({
    ...make(true),
    ...overrides
  })

  /**
   * Provides {@link DryRun.makeTest} behind `Layer.succeed`.
   *
   * **Example** (Provide the default rehearsal test layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { DryRunShape } from "@beep/github-actions/DryRun"
   * import { DryRun } from "@beep/github-actions/DryRun"
   *
   * const program = Effect.flatMap(DryRun, (dryRun: DryRunShape) => dryRun.isDryRun)
   * Effect.runSync(program.pipe(Effect.provide(DryRun.layerTest()))) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<DryRunShape>): Layer.Layer<DryRun> =>
    Layer.sync(DryRun, () => {
      const shape = DryRun.makeTest(overrides)
      const guard: DryRunShape["guard"] = shape.guard
      const isDryRun: DryRunShape["isDryRun"] = shape.isDryRun
      return DryRun.of({ guard, isDryRun })
    })
}
