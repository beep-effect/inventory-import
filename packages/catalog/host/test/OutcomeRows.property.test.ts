/**
 * What a confirm stores for each item of the file, and what the result reads back from it: its outcome, its reason and,
 * for a row left out, who left it out.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { optionalPart } from "@inventory/catalog-domain/values/SplitPart.value"
import { StoredOutcome } from "@inventory/catalog-host/ImportBatchStoreD1"
import { DisplayName } from "@inventory/kernel/Text"

const runs = { arbitrary: { runs: 300 } }

describe("the SQL part sentinel", () => {
  const part = optionalPart(PlannedRow.cases.Ready.fields.part)
  const asserts = new TestSchema.Asserts(part)

  it.effect("round-trips every generated bounded part", () => asserts.verifyRoundTripEffect())
  it.effect("decodes zero as an unsplit row", () => asserts.decoding().succeedEffect(0, O.none()))
  it.effect("round-trips a split row", () =>
    Effect.andThen(asserts.decoding().succeedEffect(1, O.some(1)), asserts.encoding().succeedEffect(O.some(1), 1))
  )
  it.effect("keeps negative historical integer parts", () =>
    new TestSchema.Asserts(optionalPart(S.Int)).decoding().succeedEffect(-1, O.some(-1))
  )
  it("rejects a decoded Some of the zero sentinel", () => {
    O.some(0).pipe(S.is(part), assertFalse)
  })
})

describe("the outcome rows a confirm stores", () => {
  const outcome = new TestSchema.Asserts(StoredOutcome)
  const at = {
    importId: "import-1",
    rowNumber: 2,
    part: 0,
    sku: "ABC-1234",
    name: "Bracket",
    outcome: "NotImported",
    reason: "Left out",
    reasonFormat: null
  } as const

  it.effect.each([
    {
      decidedBy: DecidedBy.cases.Person.make({ name: DisplayName.makeOption("Dana Whitfield") }),
      stored: '{"kind":"Person","name":"Dana Whitfield"}'
    },
    // A person with no recorded name is stored as a person and no name: never as someone else's.
    { decidedBy: DecidedBy.cases.Person.make({ name: O.none() }), stored: '{"kind":"Person"}' },
    { decidedBy: DecidedBy.cases.Nobody.make({}), stored: '{"kind":"Nobody"}' }
  ] as const)(
    "keeps who left the row out as $stored",
    Effect.fnUntraced(function* ({ decidedBy, stored }): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* S.decodeEffect(StoredOutcome)({ ...at, decidedBy: stored })
      expect(read.decidedBy).toStrictEqual(decidedBy)
      yield* outcome.encoding().succeedEffect(read, { ...at, decidedBy: stored })
    })
  )

  it.effect("writes and reads back every outcome, with its reason and who decided it", () =>
    outcome.verifyRoundTripEffect(runs.arbitrary)
  )
})
