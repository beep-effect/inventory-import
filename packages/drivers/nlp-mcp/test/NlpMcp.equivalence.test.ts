import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as O from "effect/Option"

import { DatasetLoadError } from "@beep/nlp-mcp/Streaming/DatasetLoader"

describe("NLP MCP declared-field equivalence", () => {
  it("treats field-equal errors as equivalent and field-different errors as distinct", () => {
    const a = DatasetLoadError.make({ location: "/tmp/data.json", message: "decode failed" })
    const b = DatasetLoadError.make({ location: "/tmp/data.json", message: "decode failed" })
    const c = DatasetLoadError.make({ location: "/tmp/other.json", message: "decode failed" })

    assertTrue(DatasetLoadError.equivalence(a, b))
    assertFalse(DatasetLoadError.equivalence(a, c))
  })

  it("ignores the opaque defect cause", () => {
    const a = DatasetLoadError.make({
      cause: O.some("first cause"),
      location: "/tmp/data.json",
      message: "decode failed"
    })
    const b = DatasetLoadError.make({
      cause: O.some("second cause"),
      location: "/tmp/data.json",
      message: "decode failed"
    })

    assertTrue(DatasetLoadError.equivalence(a, b))
  })
})
