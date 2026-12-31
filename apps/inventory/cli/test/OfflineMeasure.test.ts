/**
 * The measuring command's own parts: the files it makes, the inventory it serves, when it stops and what it prints.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as TestClock from "effect/testing/TestClock"

import { JsonValue } from "@beep/schema/Wire"
import type { XlsxStringifyError } from "@beep/xlsx/XlsxError"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { maxFileBytes } from "@inventory/catalog-domain/Reading/Spreadsheet.rules"
import type { Review } from "@inventory/catalog-domain/Review/Review.rules"
import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
import { stageTable } from "@inventory/catalog-domain/Staging/Staging.rules"
import { readSpreadsheet } from "@inventory/catalog-web/Reading/Spreadsheet.rules"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import type { FileMoved } from "@inventory/client/File.browser"
import { Invariant } from "@inventory/kernel/Invariant"

import { JourneyFailed, StepThrew } from "../src/commands/Journey/Journey.errors.ts"
import { afterFirst, runParts, untilRefused, withBeside } from "../src/commands/OfflineMeasure/FileReading.task.ts"
import type { Conditions, Phase } from "../src/commands/OfflineMeasure/OfflineMeasure.schema.ts"
import {
  FileReading,
  Measured,
  Outcome,
  Seen,
  SpaceReading
} from "../src/commands/OfflineMeasure/OfflineMeasure.schema.ts"
import { editUntilRefused } from "../src/commands/OfflineMeasure/SpaceReading.task.ts"
import type { Wanted } from "../src/commands/OfflineMeasure/SyntheticFile.rules.ts"
import { syntheticFile } from "../src/commands/OfflineMeasure/SyntheticFile.rules.ts"
import { syntheticInventory } from "../src/commands/OfflineMeasure/SyntheticInventory.task.ts"

const made = Effect.fnUntraced(function* (
  wanted: Wanted
): Effect.fn.Return<
  { readonly size: number; readonly counts: Review["counts"] },
  ChunkNotLoaded | FileMoved | FileProblem | XlsxStringifyError
> {
  const bytes = yield* syntheticFile(wanted)
  const file = new File([new Uint8Array(bytes)], wanted.kind === "Csv" ? "made.csv" : "made.xlsx")
  const read = yield* readSpreadsheet({ file, sheet: O.none(), onProgress: () => {} })
  const { counts } = review({
    formatters: englishReviewFormatters,
    table: stageTable({ table: read }),
    choices: [],
    decisions: {},
    storedItems: [],
    ...noHistory
  })
  return { size: bytes.length, counts }
})

it.effect.each([
  { kind: "Csv", rows: 300, full: false, columns: O.none(), filled: false },
  { kind: "Workbook", rows: 300, full: false, columns: O.none(), filled: false },
  { kind: "Csv", rows: 5000, full: true, columns: O.none(), filled: false },
  { kind: "Workbook", rows: 1000, full: true, columns: O.none(), filled: false },
  { kind: "Csv", rows: 300, full: false, columns: O.some(60), filled: false },
  { kind: "Csv", rows: 300, full: false, columns: O.some(60), filled: true }
] satisfies ReadonlyArray<Wanted>)(
  "makes a $kind of $rows rows that all review as Ready (full: $full, columns: $columns, filled: $filled)",
  Effect.fnUntraced(function* (wanted): Effect.fn.Return<
    void,
    ChunkNotLoaded | FileMoved | FileProblem | XlsxStringifyError
  > {
    const { counts, size } = yield* made(wanted)
    expect(counts).toMatchObject({ rows: wanted.rows, ready: wanted.rows, needs: 0 })
    const limit = wanted.kind === "Csv" ? maxFileBytes.csv : maxFileBytes.xlsx
    expect(size).toBeLessThan(limit)
    // "Just under": within 2 percent of what the reader takes.
    expect(size > limit * 0.98).toBe(wanted.full)
  })
)

layer(Digest.layerWebCrypto)("the synthetic inventory", (it) => {
  it.effect(
    "serves the whole inventory, then sends a reader of it to an empty one once released",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const inventory = yield* syntheticInventory({ count: 3, matching: false })
      const ask = Effect.fnUntraced(function* (
        query: string
      ): Effect.fn.Return<{ readonly status: number; readonly handle: string | null; readonly text: string }> {
        const answer = yield* inventory.shape(new URL(`http://127.0.0.1/shape?${query}`))
        const response = HttpServerResponse.toWeb(answer)
        const text = yield* Effect.promise(() => response.text())
        return { status: response.status, handle: response.headers.get("electric-handle"), text }
      })
      const items = (text: string) => A.length(A.fromIterable(Str.matchAll(/"kind":"Item"/g)(text)))

      const full = yield* ask("offset=-1")
      expect({ status: full.status, items: items(full.text) }).toEqual({ status: 200, items: 3 })

      yield* inventory.release
      const old = yield* ask(`offset=1_0&handle=${full.handle}&live=true`)
      expect(old.status).toBe(409)
      expect(old.text).toContain("must-refetch")

      const empty = yield* ask(`offset=-1&handle=${old.handle}`)
      expect({ status: empty.status, items: items(empty.text) }).toEqual({ status: 200, items: 0 })
      expect(empty.text).toContain('"kind":"Coverage"')
    })
  )
})

const took = Duration.millis(5)
const phaseOf = (input: { readonly phase: Phase; readonly outcome: Outcome }) =>
  Measured.make({ ...input, peak: O.some(ByteSize.kibibytes(2)), stored: O.none() })

it.effect(
  "keeps the refused phase in the record and runs nothing after it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const kept = yield* Ref.make<ReadonlyArray<Measured>>([])
    const phases = [
      Effect.succeed(phaseOf({ phase: "Choose", outcome: Outcome.cases.Done.make({ took, seen: Seen.make({}) }) })),
      Effect.succeed(phaseOf({ phase: "FirstEdit", outcome: Outcome.cases.Refused.make({ took, why: "Save" }) })),
      Effect.die(Invariant.make({ message: "A phase ran after a refused one" }))
    ]
    yield* untilRefused({ phases, reached: kept })
    const reached = yield* Ref.get(kept)
    expect(A.map(reached, ({ phase }) => phase)).toEqual(["Choose", "FirstEdit"])
  })
)

const written = {
  commit: "14bd5b3b3958b1eec1676aa7f11155b7953e4257",
  changed: false,
  browser: "Chromium 1",
  system: "Linux",
  processors: 10,
  memory: 4096,
  spare: 2048,
  spareAfter: 1024,
  pressure: 0,
  pressureAfter: 0.5,
  waited: 0.1,
  load: 0.5,
  method: "As written."
} satisfies Conditions.Encoded

it.effect(
  "prints sizes in bytes and times in milliseconds, and leaves out what was not measured",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const printed = yield* JsonValue.FromJson.encodeEffect({
      record: "FileReading",
      kind: "Csv",
      rows: 25,
      columns: 15,
      filled: true,
      items: 0,
      size: 8778,
      conditions: written,
      phases: [
        { phase: "Choose", outcome: { _tag: "Done", took: 5, seen: { rows: 25, waited: 3, reading: 1 } }, peak: 2048 }
      ]
    } satisfies FileReading.Encoded)
    const reading = yield* FileReading.Json.decodeEffect(printed)
    const [chosen] = reading.phases
    expect(chosen?.outcome.took).toEqual(took)
    expect(chosen?.stored).toEqual(O.none())
    const again = yield* FileReading.Json.encodeEffect(reading)
    expect(again).toBe(printed)
  })
)

it.effect(
  "prints the storage limit of an attempt only where there was one",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const record = {
      record: "SpaceReading",
      items: 3,
      conditions: written,
      attempts: [
        { tried: "Save", before: 10, after: 12, outcome: { _tag: "Done", took: 5, seen: {} }, aborted: [] },
        {
          tried: "Save again",
          limit: 13,
          before: 12,
          after: 12,
          outcome: { _tag: "Refused", took: 5, why: "Save" },
          aborted: ["QuotaExceededError"]
        }
      ]
    } satisfies SpaceReading.Encoded
    const reading = yield* S.decodeEffect(SpaceReading)(record)
    expect(A.map(reading.attempts, ({ limit }) => limit)).toEqual([O.none(), O.some(ByteSize.bytes(13))])
    const printed = yield* SpaceReading.encodeJson(reading)
    const again = yield* S.decodeEffect(JsonValue.FromJson)(printed)
    expect(again).toEqual(record)
  })
)

const done = Outcome.cases.Done.make({ took, seen: Seen.make({}) })
const refused = Outcome.cases.Refused.make({ took, why: "Save" })

/** What the edits after the first come to, when they end as given and then well. */
const answering = Effect.fn("answering")(function* (
  outcomes: ReadonlyArray<Outcome>
): Effect.fn.Return<Effect.Success<ReturnType<typeof editUntilRefused>>, JourneyFailed | StepThrew> {
  return yield* editUntilRefused({
    limits: { fill: Effect.void, attempt: ({ run }) => run },
    edit: (nth) =>
      A.get(outcomes, nth - 2).pipe(
        O.getOrElse(() => done),
        Effect.succeed
      )
  })
})

it.effect(
  "says of the last edit on a full disk whether it was refused, also when none was",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, JourneyFailed | StepThrew> {
    const one = yield* answering([done, refused])
    expect(one).toEqual({ nth: 3, last: refused })
    const none = yield* answering([])
    expect(none).toEqual({ nth: 7, last: done })
  })
)

/** One part of a run that reaches this phase, and then ends as given. */
const part =
  (input: { readonly phase: Phase; readonly outcome: Outcome; readonly end: Effect.Effect<void, StepThrew> }) =>
  (reached: Ref.Ref<ReadonlyArray<Measured>>) =>
    untilRefused({ phases: [Effect.succeed(phaseOf(input))], reached }).pipe(Effect.andThen(input.end))
const crashed = StepThrew.make({ thrown: new Error("Target closed\n  at a line") })

// Breaks when a failure throws away the phases before it: twenty minutes of a reading end in one line.
it.effect(
  "keeps the phases reached when the browser fails late, and says what ended the run",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, JourneyFailed | StepThrew> {
    const { phases, stopped } = yield* runParts({
      parts: [
        part({ phase: "Choose", outcome: done, end: Effect.void }),
        part({ phase: "Reopen", outcome: done, end: Effect.fail(crashed) }),
        part({ phase: "SecondTab", outcome: done, end: Effect.void })
      ],
      last: part({ phase: "ChooseAcross", outcome: done, end: Effect.void })
    })
    expect(A.map(phases, ({ phase }) => phase)).toEqual(["Choose", "Reopen"])
    expect(stopped).toEqual(O.some("The browser could not be driven: Target closed"))
  })
)

// Breaks when a run that reached nothing prints an empty record, as if there had been something to measure.
it.effect(
  "fails as it did when the browser fails before the first phase",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Success<ReturnType<typeof runParts>>> {
    const never = () => Effect.fail(crashed)
    const failure = yield* runParts({ parts: [never], last: never }).pipe(Effect.flip)
    expect(failure).toBe(crashed)
  })
)

// Breaks when a refused phase ends the run before the first save from another tab, which needs none of the others.
it.effect(
  "measures the last part also after a refused phase",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, JourneyFailed | StepThrew> {
    const { phases, stopped } = yield* runParts({
      parts: [
        part({ phase: "Choose", outcome: refused, end: Effect.void }),
        part({ phase: "Reopen", outcome: done, end: Effect.void })
      ],
      last: part({ phase: "ChooseAcross", outcome: done, end: Effect.void })
    })
    expect([A.map(phases, ({ phase }) => phase), stopped]).toEqual([["Choose", "ChooseAcross"], O.none()])
  })
)

// Breaks when the first tab's end is dropped: the second one is then timed against a tab that holds nothing.
it.effect(
  "names the first tab when it did not open, and does not open the second",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const second = Effect.die(Invariant.make({ message: "The second tab was opened" }))
    const outcome = yield* afterFirst({ first: refused, second })
    expect(outcome).toEqual(Outcome.cases.Refused.make({ took, why: "The first tab: Save" }))
  })
)

// Breaks when a first tab that is late, or gone, takes the time of the tab that saved with it.
it.effect(
  "keeps the time of an act when the other tab does not show it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const late = "The other tab did not show it"
    const waiting = yield* Effect.forkChild(withBeside({ outcome: done, beside: Effect.never, late }))
    yield* TestClock.adjust("10 minutes")
    const slow = yield* Fiber.join(waiting)
    expect(slow).toMatchObject({ took, seen: { missed: O.some(`${late} within 10 minutes`) } })
    const gone = yield* withBeside({ outcome: done, beside: Effect.fail(crashed), late })
    expect(gone).toMatchObject({ took, seen: { missed: O.some("Target closed") } })
  })
)
