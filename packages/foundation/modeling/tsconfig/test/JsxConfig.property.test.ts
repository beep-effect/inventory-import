import { describe } from "@effect/vitest"

import { JsxConfig } from "@beep/tsconfig/JsxConfig"

import { roundTrips } from "./support/fcRuns.ts"

describe("JsxConfig property floor", () => {
  roundTrips({ name: "JsxConfig", schema: JsxConfig })
})
