import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { PopupState } from "./FilterPopup.atoms.ts"
import { HeadingItem } from "./HeaderMenu.rules.ts"

it.each([
  ["HeadingItem", HeadingItem],
  ["PopupState", PopupState]
] as const)("%s generates only valid values", (_name, schema) => {
  new TestSchema.Asserts(schema).arbitrary().verifyGeneration()
})
