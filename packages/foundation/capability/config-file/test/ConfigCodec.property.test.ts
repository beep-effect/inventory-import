import { describe } from "@effect/vitest"

import { ConfigCodecError } from "@beep/config-file/ConfigCodec"

import { roundTrips } from "./support/roundTrips.ts"

describe("ConfigCodec schema properties", () => {
  roundTrips({ name: "ConfigCodecError", schema: ConfigCodecError })
})
