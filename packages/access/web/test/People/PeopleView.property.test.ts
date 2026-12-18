import { expect, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { PeopleView } from "@inventory/access-web/People/values/PeopleView.value"

const views = new TestSchema.Asserts(PeopleView)

it("generates only supported People views", () => views.arbitrary().verifyGeneration())
it.effect("a People view round trips through the query value", () => views.verifyRoundTripEffect())
it("an unrelated view cannot select an admin panel", () => expect(PeopleView.is("settings")).toBe(false))
