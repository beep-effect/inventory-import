import { describe } from "@effect/vitest"

import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"

import { roundTrips } from "./support/fcRuns.ts"

describe("ResolvedTsconfig property floor", () => {
  roundTrips({ name: "ResolvedTsconfig", schema: ResolvedTsconfig })
})
