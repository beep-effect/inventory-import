import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as S from "effect/Schema"

import { entity, literal, make, pos, withMark } from "@beep/nlp-processing/Core/PatternBuilders"
import { WinkEngineCustomEntities } from "@beep/wink/WinkModels"

const company = withMark(make("company", [literal("Acme", "Initech"), literal("Inc.")]), [
  S.Natural.make(0),
  S.Natural.make(1)
])
const dated = make("dated", [entity("DATE"), pos("VERB")])
const empty = make("empty", [])

describe("WinkEngineCustomEntities", () => {
  it("renders each pattern element as one bracket string and skips an empty pattern", () => {
    const group = WinkEngineCustomEntities.fromPatterns(Chunk.make(company, dated, empty), "organizations")
    strictEqual(group.size(), 2)
    assertFalse(group.isEmpty())

    const patterns = A.map(group.toArray(), (example) => example.patterns)
    deepStrictEqual(patterns, [
      ["[Acme|Initech]", "[Inc.]"],
      ["[DATE]", "[VERB]"]
    ])
    deepStrictEqual(group.toWinkFormat(), [
      { mark: [0, 1], name: "organizations", patterns: ["[Acme|Initech] [Inc.]"] },
      { name: "organizations", patterns: ["[DATE] [VERB]"] }
    ])
  })

  it("merges two groups by example content under the new name", () => {
    const first = WinkEngineCustomEntities.fromPatterns("first")([company])
    const second = WinkEngineCustomEntities.fromPatterns([company, dated], "first")
    const merged = first.merge({ name: "both", other: second })
    strictEqual(merged.name, "both")
    strictEqual(merged.size(), 2)
    strictEqual(first.merge({ other: second }).name, "first")
    assertTrue(WinkEngineCustomEntities.fromPatterns([empty], "none").isEmpty())
  })
})
