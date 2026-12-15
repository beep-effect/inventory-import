/**
 * A renderer can bind the same choice to a different theme without changing its states.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { ComponentDescription } from "@beep/kit-description/ComponentDescription"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { buttonVariants } from "@inventory/ui/components/button"

describe("the kit's independent choices", () => {
  it("round trips every dimension without renderer bindings", () => {
    A.forEach(R.values(kitChoices), ({ description }) => {
      const roundTrip = ComponentDescription.encodeOption(description).pipe(
        O.flatMap(ComponentDescription.decodeUnknownOption)
      )
      assertSome(roundTrip, description)
    })
  })

  it("leaves the default first even when the renderer lists it last", () => {
    const side = kitChoices.bubbleReactionsSide
    expect(side.initial).toBe("bottom")
    expect(side.description.states[0][0]).toBe("Bottom")
    expect(side.bind({ top: "above", bottom: "below" })).toEqual({ top: ["above"], bottom: ["below"] })
  })

  it("composes the button's emphasis, target size and interaction treatment", () => {
    const classes = buttonVariants({ variant: "attention", size: "icon-touch", look: "handle" })
    expect(classes).toContain("bg-warning")
    expect(classes).toContain("size-11")
    expect(classes).toContain("data-dragging:opacity-100")
    expect(buttonVariants()).toContain("bg-brand")
  })
})
