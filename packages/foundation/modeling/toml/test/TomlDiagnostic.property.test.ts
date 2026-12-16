import { describe } from "@effect/vitest"

import * as D from "@beep/toml/TomlDiagnostic"

import { roundTrips } from "./support/roundTrips.ts"

describe("diagnostic schema identity", () => {
  roundTrips("lex error codes", D.TomlLexErrorCode)
  roundTrips("parse error codes", D.TomlParseErrorCode)
  roundTrips("semantic error codes", D.TomlSemanticErrorCode)
  roundTrips("stringify error codes", D.TomlStringifyErrorCode)
  roundTrips("all error codes", D.TomlErrorCode)
  roundTrips("positioned diagnostics", D.TomlDiagnostic)
})
