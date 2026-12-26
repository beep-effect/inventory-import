/**
 * Read one field of a 1Password item, and replace it, through the machine's `op` command.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { SecretReference } from "./RefusedSessions.schema.ts"
import { $I } from "./internal/identity.ts"

/** Asks the service account itself, past the local server and the command's own cache. */
const latestOnly = { OP_AGENT_BACKEND: "sa", OP_CACHE: "false" }

/**
 * How long `op` may take to answer before it counts as one that does not.
 *
 * @category constants
 */
export const longestReading = Duration.minutes(1)

/** What a command printed, or nothing when it fails or gives no answer in time. */
const answerOf = Effect.fnUntraced(
  function* (
    command: ChildProcess.Command
  ): Effect.fn.Return<
    O.Option<string>,
    PlatformError.PlatformError,
    ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
  > {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const child = yield* spawner.spawn(command)
    const value = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)
    const code = yield* child.exitCode
    return code === 0 ? O.some(value) : O.none()
  },
  Effect.scoped,
  Effect.timeoutOption(longestReading),
  Effect.map(O.flatten)
)

/**
 * The value that an `op://` reference names, or nothing when `op` refuses it or does not answer within a minute.
 *
 * **Details**
 *
 * `latest` asks the service account itself, past the local server and the command's own cache. Either can lag behind a
 * value that was just written.
 *
 * @category programs
 */
export const readReference = (input: { readonly reference: string; readonly latest?: true }) =>
  answerOf(
    ChildProcess.make("op", ["read", "--no-newline", input.reference], {
      stdin: "ignore",
      stderr: "ignore",
      env: input.latest === true ? latestOnly : {},
      extendEnv: true,
      forceKillAfter: "5 seconds"
    })
  ).pipe(Effect.withSpan("agents.readReference"))

const kept = S.Record(S.String, S.Json)

/** An item as `op` prints it. Only the values are looked at, and every other key goes back as it came. */
const StoredItem = S.StructWithRest(
  S.Struct({
    fields: S.Array(
      S.StructWithRest(
        S.Struct({ value: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The field's value, if set" })) }),
        [kept]
      )
    ).pipe(S.annotateKey({ description: "The item's fields" }))
  }),
  [kept]
).pipe($I.annotate("StoredItem", { description: "A 1Password item as its command prints it" }))

const StoredItemText = S.fromJsonString(StoredItem).pipe(
  withStatics((codec) => ({ decodeOption: S.decodeOption(codec), encodeEffect: S.encodeEffect(codec) }))
)

/**
 * Replace the value that an `op://` reference names, where the item's one field with the value `from` is the field.
 *
 * **Details**
 *
 * The item goes to `op` on standard input, so no part of it is in a command line. Nothing changes when no field or
 * more than one holds `from`.
 *
 * **Gotchas**
 *
 * 1Password has no way to refuse a value that another machine changed meanwhile, and `op` can exit 0 without storing
 * anything. Only reading the reference again tells what it holds.
 *
 * @category programs
 */
export const replaceReference = Effect.fn("agents.replaceReference")(function* (input: {
  readonly reference: SecretReference
  readonly from: string
  readonly to: string
}): Effect.fn.Return<void, PlatformError.PlatformError | S.SchemaError, ChildProcessSpawner.ChildProcessSpawner> {
  const [, , vault = "", item = ""] = Str.split("/")(input.reference)
  const options = { env: latestOnly, extendEnv: true, forceKillAfter: "5 seconds", stderr: "ignore" } as const
  const printed = yield* answerOf(
    ChildProcess.make("op", ["item", "get", item, "--vault", vault, "--format", "json"], {
      ...options,
      stdin: "ignore"
    })
  )
  const found = O.flatMap(printed, StoredItemText.decodeOption)
  if (O.isNone(found)) return
  const holds = (field: { readonly value?: string }) => field.value === input.from
  if (A.length(A.filter(found.value.fields, holds)) !== 1) return
  const fields = A.map(found.value.fields, (field) =>
    holds(field) ? Struct.assign(field, { value: input.to }) : field
  )
  const text = yield* StoredItemText.encodeEffect(Struct.assign(found.value, { fields }))
  // `op` reads an item only from a real pipe, and the one a process gets here is a socket. `cat` makes the pipe.
  yield* answerOf(
    ChildProcess.make("sh", ["-c", 'cat | exec op "$@"', "sh", "item", "edit", item, "--vault", vault], {
      ...options,
      stdin: Stream.make(text).pipe(Stream.encodeText),
      stdout: "ignore"
    })
  )
})
