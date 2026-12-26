/**
 * An invented list of erased sessions, and a stand-in for the `op` command that answers with it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { StoredHarness } from "@beep/agent-record-model/Common"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import type { RefusedSession } from "../../src/RefusedSessions.schema.ts"
import { RefusedSessions } from "../../src/RefusedSessions.schema.ts"
import { effectfulSpawner, printed } from "./Processes.fixture.ts"

/** Where the invented list is said to be. */
export const listReference = "op://Invented/refused/list"

/** One invented session on a list, sent by `example` from `one` unless the test names another machine. */
export const refusedSession = (input: {
  readonly sessionId: string
  readonly harness?: StoredHarness.Encoded
  readonly machine?: string
}): RefusedSession.Encoded => ({
  harness: input.harness ?? "ClaudeCode",
  sender: { person: "example", machine: input.machine ?? "one" },
  sessionId: input.sessionId,
  refusedAt: "2031-01-01T00:00:00.000Z"
})

/** A list with the sessions given, and one hold when the test names its end. */
export const refusedList = (input: {
  readonly entries: ReadonlyArray<RefusedSession.Encoded>
  readonly heldUntil?: string
}) =>
  S.decodeEffect(RefusedSessions)({
    writtenAt: "2031-01-01T00:00:00.000Z",
    holds: input.heldUntil === undefined ? [] : [{ id: "an-erase", until: input.heldUntil }],
    entries: input.entries
  })

/** The same list as the text that its 1Password field holds. */
export const refusedText = (input: Parameters<typeof refusedList>[0]) =>
  refusedList(input).pipe(Effect.flatMap(RefusedSessions.FromJson.encodeEffect), Effect.orDie)

/** The item with the list in one field, beside a field with no value, one with `other` and a key of its own. */
export const itemText = ({ list, other = "stays" }: { readonly list: string; readonly other?: string }) =>
  UnknownValue.FromJson.encodeEffect({
    id: "refused",
    version: 7,
    fields: [
      { id: "notesPlain", type: "STRING", purpose: "NOTES" },
      { id: "other", type: "STRING", value: other },
      { id: "list", type: "CONCEALED", value: list, section: { id: "added" } }
    ]
  }).pipe(Effect.orDie)

const EditedItem = S.fromJsonString(
  S.Struct({
    fields: S.Array(
      S.Struct({
        id: S.String.pipe(S.annotateKey({ description: "The field's id" })),
        value: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The field's value" }))
      })
    ).pipe(S.annotateKey({ description: "The item's fields" }))
  })
)
  .annotate({ description: "The parts of an edited item that the stand-in stores" })
  .pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) })))

const isEdit = (args: ReadonlyArray<string>) => Str.endsWith("sh item edit refused --vault Invented")(A.join(args, " "))

/** One command as the stand-in for `op` gets it. */
export type OpCommand = Parameters<Parameters<typeof effectfulSpawner>[0]>[0]

/** Tell whether a command edits the item with the list. */
export const editsList = ({ program, args }: Pick<OpCommand, "program" | "args">) => program === "sh" && isEdit(args)

/** What `op` does with one command over what `field` holds: read it, print its item, or store an edited item. */
export const opOver =
  (field: Ref.Ref<O.Option<string>>) =>
  (command: OpCommand): ReturnType<Parameters<typeof effectfulSpawner>[0]> => {
    const line = A.join([command.program, ...command.args], " ")
    if (line === `op read --no-newline ${listReference}`) return field.pipe(Ref.get, Effect.map(O.flatMap(printed)))
    if (line === "op item get refused --vault Invented --format json")
      return Ref.get(field).pipe(
        Effect.flatMap((held) =>
          held.pipe(
            O.map((list) => itemText({ list })),
            Effect.transposeOption
          )
        ),
        Effect.map(O.flatMap(printed))
      )
    if (!editsList(command)) return Effect.succeedNone
    return EditedItem.decodeEffect(command.stdin).pipe(
      Effect.orDie,
      Effect.map(({ fields }) => A.findFirst(fields, ({ id }) => id === "list")),
      Effect.tap((list) =>
        Ref.set(
          field,
          O.flatMapNullishOr(list, ({ value }) => value)
        )
      ),
      Effect.as(printed(""))
    )
  }

/** The `op` command over what `field` holds. It fails when the field holds nothing. */
export const listOn = (field: Ref.Ref<O.Option<string>>) =>
  Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, field.pipe(opOver, effectfulSpawner))
