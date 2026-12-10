import { describe } from "@effect/vitest"

import { DependencyField, DependencyKind, DependencySection } from "@beep/npm-spec/DependencySection"

import { roundTrips } from "./support/fcRuns.ts"

describe("DependencySection property floor", () => {
  roundTrips("DependencyKind", DependencyKind)
  roundTrips("DependencyField", DependencyField)
  roundTrips("DependencySection.Kind", DependencySection.Kind)
  roundTrips("DependencySection.Field", DependencySection.Field)
})
