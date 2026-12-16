/**
 * State that survives the `pre` to `main` to `post` phase boundary.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnknownValue } from "@beep/schema/Wire"

import { ActionEnvironment } from "./ActionEnvironment.service.ts"
import { ActionOutputs } from "./ActionOutputs.service.ts"
import { $I } from "./internal/identity.ts"
import { isWindowsRunner } from "./internal/runner.ts"
import { heredocBlock, isUsableName } from "./internal/runnerFile.ts"
import { unstubbed } from "./internal/testDouble.ts"

/**
 * An invalid name cannot head an action-state runner-file entry.
 *
 * **Details**
 *
 * A state key that cannot head a `GITHUB_STATE` entry.
 *
 * **Example** (Describe an invalid state key)
 *
 * ```ts
 * import { InvalidActionStateNameError } from "@beep/github-actions/ActionState"
 *
 * InvalidActionStateNameError.make({ message: "A state key cannot contain a line break" }).message
 * // => "A state key cannot contain a line break"
 * ```
 *
 * @see {@link InvalidActionStateNameError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class InvalidActionStateNameError extends S.TaggedError<
  InvalidActionStateNameError,
  { readonly brand: unique symbol }
>($I.id("InvalidActionStateNameError"))(
  "InvalidActionStateNameError",
  {
    message: S.String.pipe(S.annotateKey({ description: "Why the key cannot name a state entry." }))
  },
  { description: "An invalid name cannot head an action-state runner-file entry." }
) {}

export declare namespace InvalidActionStateNameError {
  /**
   * {@link InvalidActionStateNameError} as it is encoded.
   *
   * @see {@link InvalidActionStateNameError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidActionStateNameError"
    readonly message: string
  }
}

/**
 * Why an action-state operation failed: missing, malformed, not plain JSON, or a failed write.
 *
 * **Details**
 *
 * `Missing`: no value was saved under this key in an earlier phase. `Malformed`: a value is there but is not JSON, or
 * does not satisfy the schema it was read with. `NotPlainJson`: caught at save time, the schema's encoded form does
 * not survive `JSON.stringify` and `JSON.parse`, so persisting it would present one phase later as a `Malformed`
 * mystery with no pointer to the cause. `WriteFailed`: the state file could not be appended to.
 *
 * **Example** (Name a missing value)
 *
 * ```ts
 * import { ActionStateReason } from "@beep/github-actions/ActionState"
 *
 * ActionStateReason.is.Missing("Missing") // => true
 * ```
 *
 * @see {@link ActionStateReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ActionStateReason = LiteralKit(["Missing", "Malformed", "NotPlainJson", "WriteFailed"]).pipe(
  $I.annotate("ActionStateReason", {
    description: "Why an action-state operation failed: missing, malformed, not plain JSON, or a failed write."
  })
)

export type ActionStateReason = typeof ActionStateReason.Type

export declare namespace ActionStateReason {
  /**
   * {@link ActionStateReason} as it is encoded.
   *
   * @see {@link ActionStateReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Missing" | "Malformed" | "NotPlainJson" | "WriteFailed"
}

/**
 * Raised when action state cannot be saved, read or decoded across the phase boundary.
 *
 * **Example** (Describe missing phase state)
 *
 * ```ts
 * import { ActionStateError } from "@beep/github-actions/ActionState"
 *
 * ActionStateError.make({ reason: "Missing", key: "server-pid" }).message
 * // => "No action state was saved under \"server-pid\""
 * ```
 *
 * @see {@link ActionStateError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class ActionStateError extends S.TaggedError<ActionStateError, { readonly brand: unique symbol }>(
  $I.id("ActionStateError")
)(
  "ActionStateError",
  {
    /** Why the operation failed; see {@link ActionStateReason}. */
    reason: ActionStateReason.pipe(
      S.annotateKey({
        description:
          "`Missing`: no value was saved under this key in an earlier phase. `Malformed`: a value is there but is not JSON, or does not satisfy the schema it was read with. `NotPlainJson`: caught at save time, the schema's encoded form does not survive `JSON.stringify` and `JSON.parse`. `WriteFailed`: the state file could not be appended to."
      })
    ),
    /** The state key that was being saved or read. */
    key: S.String.pipe(S.annotateKey({ description: "The state key that was being saved or read." })),
    /** The underlying failure, preserved structurally. */
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when action state cannot be saved, read or decoded across the phase boundary." }
) {
  static readonly is = S.is(this)

  /**
   * Explains the state failure using its reason and the affected key.
   *
   * **Example** (Read a missing-state diagnostic)
   *
   * ```ts
   * import { ActionStateError } from "@beep/github-actions/ActionState"
   *
   * ActionStateError.make({ reason: "WriteFailed", key: "server-pid" }).message
   * // => "Failed to persist action state under \"server-pid\""
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return ActionStateReason.match(this.reason, {
      Missing: () => `No action state was saved under "${this.key}"`,
      Malformed: () => `Action state under "${this.key}" could not be decoded`,
      NotPlainJson: () =>
        `The encoded form of action state under "${this.key}" is not plain JSON and would not survive the phase boundary — encode to a plain-JSON form (e.g. Schema.OptionFromNullOr rather than Schema.Option)`,
      WriteFailed: () => `Failed to persist action state under "${this.key}"`
    })
  }
}

export declare namespace ActionStateError {
  /**
   * {@link ActionStateError} as it is encoded.
   *
   * @see {@link ActionStateError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ActionStateError"
    readonly reason: ActionStateReason.Encoded
    readonly key: string
    readonly cause?: S.Json
  }
}

/**
 * The members of the {@link ActionState} service: save and read values, and persist secrets, across the `pre` to
 * `main` to `post` boundary.
 *
 * @category services
 */
export interface ActionStateShape {
  /** Read a value saved by an earlier phase. */
  readonly get: {
    /**
     * Data-last: the schema first, then the key.
     *
     * **Example** (Read a saved PID in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import * as S from "effect/Schema"
     *
     * import type { ActionStateShape } from "@beep/github-actions/ActionState"
     * import { ActionState } from "@beep/github-actions/ActionState"
     *
     * const program = Effect.flatMap(ActionState, (state: ActionStateShape) =>
     *   pipe("server-pid", state.get(S.Finite))
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, I>(schema: S.Codec<A, I>): (self: string) => Effect.Effect<A, ActionStateError>
    /**
     * Data-first: the key and the schema in one call.
     *
     * **Example** (Read a saved PID)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import type { ActionStateShape } from "@beep/github-actions/ActionState"
     * import { ActionState } from "@beep/github-actions/ActionState"
     *
     * const program = Effect.flatMap(ActionState, (state: ActionStateShape) =>
     *   state.get("server-pid", S.Finite)
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, I>(self: string, schema: S.Codec<A, I>): Effect.Effect<A, ActionStateError>
  }
  /** Read a value that may not have been saved. */
  readonly getOptional: {
    /**
     * Data-last: the schema first, then the key.
     *
     * **Example** (Read an optional value in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import * as S from "effect/Schema"
     *
     * import type { ActionStateShape } from "@beep/github-actions/ActionState"
     * import { ActionState } from "@beep/github-actions/ActionState"
     *
     * const program = Effect.flatMap(ActionState, (state: ActionStateShape) =>
     *   pipe("server-pid", state.getOptional(S.Finite))
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, I>(schema: S.Codec<A, I>): (self: string) => Effect.Effect<O.Option<A>, ActionStateError>
    /**
     * Data-first: the key and the schema in one call.
     *
     * **Example** (Read an optional value)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import type { ActionStateShape } from "@beep/github-actions/ActionState"
     * import { ActionState } from "@beep/github-actions/ActionState"
     *
     * const program = Effect.flatMap(ActionState, (state: ActionStateShape) =>
     *   state.getOptional("server-pid", S.Finite)
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, I>(self: string, schema: S.Codec<A, I>): Effect.Effect<O.Option<A>, ActionStateError>
  }
  /**
   * Persist a value for a later phase.
   *
   * **Gotchas**
   *
   * The schema's encoded form must be plain JSON: `GITHUB_STATE` is a text file and the value crosses it as
   * `JSON.stringify(encoded)`. A schema whose encoded side is a class instance (`Schema.Option`'s is an `Option`,
   * serialized via its `toJSON` to `{"_id":"Option",…}`) writes something no later phase can decode; use the
   * plain-JSON codec instead, `Schema.OptionFromNullOr` for an optional value.
   *
   * Every save proves the rule: the encoded value is round-tripped through `JSON.stringify` and `JSON.parse` and
   * re-decoded, and a value that does not survive fails here, typed (`reason: "NotPlainJson"`, naming the key),
   * rather than one phase later as a `Malformed` mystery in `post` that `main` believed it saved. Action state is
   * small by protocol, so the per-save round-trip costs effectively nothing.
   */
  readonly save: {
    /**
     * Data-last: the value and its schema, then the key.
     *
     * **Example** (Save a PID in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import * as S from "effect/Schema"
     *
     * import type { ActionStateShape } from "@beep/github-actions/ActionState"
     * import { ActionState } from "@beep/github-actions/ActionState"
     *
     * const program = Effect.flatMap(ActionState, (state: ActionStateShape) =>
     *   pipe("server-pid", state.save(4242, S.Finite))
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, I>(value: A, schema: S.Codec<A, I>): (self: string) => Effect.Effect<void, ActionStateError>
    /**
     * Data-first: the key, the value and its schema in one call.
     *
     * **Example** (Save a PID)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import type { ActionStateShape } from "@beep/github-actions/ActionState"
     * import { ActionState } from "@beep/github-actions/ActionState"
     *
     * const program = Effect.flatMap(ActionState, (state: ActionStateShape) =>
     *   state.save("server-pid", 4242, S.Finite)
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, I>(self: string, value: A, schema: S.Codec<A, I>): Effect.Effect<void, ActionStateError>
  }
  /**
   * Persist a secret, masking it in the runner log first.
   *
   * **Details**
   *
   * `GITHUB_STATE` is plaintext by GitHub's protocol (a `Redacted` cannot survive that boundary by design), so
   * masking is the only available defense, and coupling it to the write is what makes it unforgettable.
   */
  readonly saveSecret: {
    /**
     * Data-last: the secret first, then the key.
     *
     * **Example** (Save a token in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * import type { ActionStateShape } from "@beep/github-actions/ActionState"
     * import { ActionState } from "@beep/github-actions/ActionState"
     *
     * const program = Effect.flatMap(ActionState, (state: ActionStateShape) =>
     *   pipe("gh-token", state.saveSecret("ghs_example"))
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (secret: string): (self: string) => Effect.Effect<void, ActionStateError>
    /**
     * Data-first: the key and the secret in one call.
     *
     * **Example** (Save a token)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ActionStateShape } from "@beep/github-actions/ActionState"
     * import { ActionState } from "@beep/github-actions/ActionState"
     *
     * const program = Effect.flatMap(ActionState, (state: ActionStateShape) =>
     *   state.saveSecret("gh-token", "ghs_example")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, secret: string): Effect.Effect<void, ActionStateError>
  }
}

// The variable the runner republishes a saved entry under in the next phase.
const stateVariable = (key: string): string => `STATE_${key}`

const make = Effect.gen(function* () {
  const env = yield* ActionEnvironment
  const fs = yield* FileSystem.FileSystem
  const outputs = yield* ActionOutputs
  const lineEnding = (yield* isWindowsRunner(env)) ? "\r\n" : "\n"

  const write: {
    (serialized: string): (key: string) => Effect.Effect<void, ActionStateError>
    (key: string, serialized: string): Effect.Effect<void, ActionStateError>
  } = dual(
    2,
    Effect.fnUntraced(function* (key: string, serialized: string): Effect.fn.Return<void, ActionStateError> {
      const writeFailed = (cause: unknown): ActionStateError =>
        ActionStateError.make({ reason: ActionStateReason.Enum.WriteFailed, key, cause })
      if (!isUsableName(key)) {
        return yield* writeFailed(
          InvalidActionStateNameError.make({ message: `"${key}" cannot name a GITHUB_STATE entry` })
        )
      }
      const path = yield* env.get("GITHUB_STATE").pipe(Effect.mapError(writeFailed))
      yield* fs
        .writeFileString(path, heredocBlock({ name: key, value: serialized, lineEnding }), { flag: "a" })
        .pipe(Effect.mapError(writeFailed))
    })
  )

  const getOptional: ActionStateShape["getOptional"] = dual(
    2,
    Effect.fnUntraced(function* <A, I>(
      key: string,
      schema: S.Codec<A, I>
    ): Effect.fn.Return<O.Option<A>, ActionStateError> {
      const raw = yield* env.getOptional(stateVariable(key))
      if (O.isNone(raw)) {
        return O.none<A>()
      }
      const decoded = yield* S.decodeEffect(S.fromJsonString(schema))(raw.value).pipe(
        Effect.mapError((cause) => ActionStateError.make({ reason: ActionStateReason.Enum.Malformed, key, cause }))
      )
      return O.some(decoded)
    })
  )

  const get: ActionStateShape["get"] = dual(
    2,
    <A, I>(key: string, schema: S.Codec<A, I>): Effect.Effect<A, ActionStateError> =>
      Effect.flatMap(getOptional(key, schema), (found) =>
        Effect.fromOption(found).pipe(
          Effect.mapError(() => ActionStateError.make({ reason: ActionStateReason.Enum.Missing, key }))
        )
      )
  )

  const save: ActionStateShape["save"] = dual(
    3,
    Effect.fn("ActionState.save")(function* <A, I>(
      key: string,
      value: A,
      schema: S.Codec<A, I>
    ): Effect.fn.Return<void, ActionStateError> {
      const encoded = yield* S.encodeUnknownEffect(schema)(value).pipe(
        Effect.mapError((cause) => ActionStateError.make({ reason: ActionStateReason.Enum.Malformed, key, cause }))
      )
      const notPlainJson = (cause: unknown): ActionStateError =>
        ActionStateError.make({ reason: ActionStateReason.Enum.NotPlainJson, key, cause })
      const plainJson = yield* S.decodeUnknownEffect(S.Json)(encoded).pipe(Effect.mapError(notPlainJson))
      const serialized = yield* UnknownValue.FromJson.encodeEffect(plainJson).pipe(Effect.mapError(notPlainJson))
      const parsed = yield* UnknownValue.FromJson.decodeEffect(serialized).pipe(Effect.mapError(notPlainJson))
      yield* S.decodeUnknownEffect(schema)(parsed).pipe(Effect.mapError(notPlainJson))
      yield* write(key, serialized)
    })
  )

  const saveSecret: ActionStateShape["saveSecret"] = dual(
    2,
    Effect.fn("ActionState.saveSecret")(function* (
      key: string,
      secret: string
    ): Effect.fn.Return<void, ActionStateError> {
      yield* outputs.setSecret(secret)
      // A string always encodes as JSON; the mapping keeps the impossible failure typed rather than a defect.
      const serialized = yield* UnknownValue.FromJson.encodeEffect(secret).pipe(
        Effect.mapError((cause) => ActionStateError.make({ reason: ActionStateReason.Enum.NotPlainJson, key, cause }))
      )
      yield* write(key, serialized)
    })
  )

  return ActionState.of({ get, getOptional, save, saveSecret })
})

const dies = unstubbed("ActionState.makeTest")

const unstubbedMembers: ActionStateShape = {
  get: dual(2, <A, I>(_key: string, _schema: S.Codec<A, I>): Effect.Effect<A, ActionStateError> => dies("get")),
  getOptional: dual(2, <A, I>(_key: string, _schema: S.Codec<A, I>): Effect.Effect<O.Option<A>, ActionStateError> =>
    dies("getOptional")
  ),
  save: dual(3, <A, I>(_key: string, _value: A, _schema: S.Codec<A, I>): Effect.Effect<void, ActionStateError> =>
    dies("save")
  ),
  saveSecret: dual(2, (_key: string, _secret: string): Effect.Effect<void, ActionStateError> => dies("saveSecret"))
}

/**
 * State that survives the `pre` to `main` to `post` phase boundary.
 *
 * **Details**
 *
 * Each phase of an action is a separate process. GitHub's protocol is a write-only file (`GITHUB_STATE`) whose entries
 * the runner republishes to the next phase as `STATE_<key>` environment variables, so saving and reading go through
 * different mechanisms, which is why this is a service rather than a pair of helpers. Every member fails with
 * {@link ActionStateError}.
 *
 * **Example** (Save and retrieve a server PID across action phases)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * import { ActionState } from "@beep/github-actions/ActionState"
 *
 * // in `pre`
 * const pre = Effect.flatMap(ActionState, (state) => state.save("server-pid", 4242, S.Finite))
 *
 * // in `post`
 * const post = Effect.flatMap(ActionState, (state) => state.get("server-pid", S.Finite))
 *
 * Effect.isEffect(pre) && Effect.isEffect(post) // => true
 * ```
 *
 * @category services
 */
export class ActionState extends Context.Service<ActionState, ActionStateShape>()($I.id("ActionState")) {
  /**
   * The live service, writing to the runner's `GITHUB_STATE` file and reading the `STATE_<key>` variables it
   * republishes.
   *
   * **Details**
   *
   * `ActionRuntime.layer` already provides every requirement.
   *
   * **Example** (Inspect the live state layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ActionState } from "@beep/github-actions/ActionState"
   *
   * Layer.isLayer(ActionState.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ActionState, never, ActionEnvironment | FileSystem.FileSystem | ActionOutputs> =
    Layer.effect(this, make)

  /**
   * A test double. Unstubbed members die rather than answering wrongly.
   *
   * **Example** (Stub a saved PID)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as S from "effect/Schema"
   *
   * import { ActionState } from "@beep/github-actions/ActionState"
   *
   * const state = ActionState.makeTest({
   *   get: dual(2, <A, I>(_key: string, schema: S.Codec<A, I>) => S.decodeUnknownEffect(schema)(4242))
   * })
   * Effect.runSync(state.get("server-pid", S.Finite)) // => 4242
   * ```
   *
   * @category constructors
   */
  static readonly makeTest: (overrides?: Partial<ActionStateShape>) => ActionStateShape = (overrides) => ({
    ...unstubbedMembers,
    ...overrides
  })

  /**
   * {@link ActionState.makeTest} behind a `Layer`.
   *
   * **Example** (Provide a state test double)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as Layer from "effect/Layer"
   * import * as S from "effect/Schema"
   *
   * import { ActionState } from "@beep/github-actions/ActionState"
   *
   * const program = Effect.flatMap(ActionState, (state) => state.get("server-pid", S.Finite))
   * const layer = ActionState.layerTest({
   *   get: dual(2, <A, I>(_key: string, schema: S.Codec<A, I>) => S.decodeUnknownEffect(schema)(4242))
   * })
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(layer)
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.runSync(task) // => 4242
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<ActionStateShape>): Layer.Layer<ActionState> =>
    Layer.sync(ActionState, () => {
      const shape = ActionState.makeTest(overrides)
      const get: ActionStateShape["get"] = shape.get
      const getOptional: ActionStateShape["getOptional"] = shape.getOptional
      const save: ActionStateShape["save"] = shape.save
      const saveSecret: ActionStateShape["saveSecret"] = shape.saveSecret
      return ActionState.of({ get, getOptional, save, saveSecret })
    })
}
