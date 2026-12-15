import { describe } from "@effect/vitest"

import { ConfigEvent, ConfigEventPayload, ConfigSourceRef } from "@beep/config-file/ConfigEvent"

import { roundTrips } from "./support/roundTrips.ts"

describe("ConfigEvent schema properties", () => {
  roundTrips({ name: "ConfigSourceRef", schema: ConfigSourceRef })
  roundTrips({ name: "ConfigEventPayload", schema: ConfigEventPayload })
  roundTrips({ name: "ConfigEvent", schema: ConfigEvent })
})
