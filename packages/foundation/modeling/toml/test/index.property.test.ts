import { describe } from "@effect/vitest"

import { TomlParseError, TomlStringifyError, TomlStringifyOptions } from "@beep/toml/Toml"
import { TomlLocalDate, TomlLocalDateTime, TomlLocalTime, TomlOffsetDateTime } from "@beep/toml/TomlDateTime"
import {
  TomlDiagnostic,
  TomlErrorCode,
  TomlLexErrorCode,
  TomlParseErrorCode,
  TomlSemanticErrorCode,
  TomlStringifyErrorCode
} from "@beep/toml/TomlDiagnostic"
import { TomlDocument } from "@beep/toml/TomlDocument"
import { TomlEdit, TomlRange } from "@beep/toml/TomlEdit"
import { TomlFormattingOptions, TomlModificationError } from "@beep/toml/TomlFormat"

import { roundTrips } from "./support/roundTrips.ts"

describe("public barrel schema property floor", () => {
  roundTrips("TomlParseError encode/decode", TomlParseError)
  roundTrips("TomlStringifyError encode/decode", TomlStringifyError)
  roundTrips("TomlStringifyOptions encode/decode", TomlStringifyOptions)
  roundTrips("TomlLocalDate encode/decode", TomlLocalDate)
  roundTrips("TomlLocalDateTime encode/decode", TomlLocalDateTime)
  roundTrips("TomlLocalTime encode/decode", TomlLocalTime)
  roundTrips("TomlOffsetDateTime encode/decode", TomlOffsetDateTime)
  roundTrips("TomlDiagnostic encode/decode", TomlDiagnostic)
  roundTrips("TomlErrorCode encode/decode", TomlErrorCode)
  roundTrips("TomlLexErrorCode encode/decode", TomlLexErrorCode)
  roundTrips("TomlParseErrorCode encode/decode", TomlParseErrorCode)
  roundTrips("TomlSemanticErrorCode encode/decode", TomlSemanticErrorCode)
  roundTrips("TomlStringifyErrorCode encode/decode", TomlStringifyErrorCode)
  roundTrips("TomlDocument encode/decode", TomlDocument)
  roundTrips("TomlEdit encode/decode", TomlEdit)
  roundTrips("TomlRange encode/decode", TomlRange)
  roundTrips("TomlFormattingOptions encode/decode", TomlFormattingOptions)
  roundTrips("TomlModificationError encode/decode", TomlModificationError)
})
