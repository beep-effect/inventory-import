/**
 * The label supplied to {@link statusPillWithLabel} survives a round trip through {@link ComponentDescription}.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as O from "effect/Option"

import { ComponentDescription } from "@beep/kit-description/ComponentDescription"
import type { StatusTone } from "@beep/kit-description/StatusPill"
import { statusPill, statusPillWithLabel } from "@beep/kit-description/StatusPill"

const tones: ReadonlyArray<readonly [StatusTone, string, string]> = [
  ["Success", "success", "success-foreground"],
  ["Warning", "warning", "warning-foreground"],
  ["Danger", "danger", "danger-foreground"],
  ["Info", "info", "info-foreground"],
  ["Neutral", "secondary", "secondary-foreground"],
  ["Outline", "input", "foreground"]
]

describe("status pill description", () => {
  it.each(tones)("resolves %s with its theme keys", (tone, surface, text) => {
    assertSome(ComponentDescription.tokensFor(tone)(statusPill), ["radius-chip", surface, text])
  })

  it("carries the visible label without overriding the accessible name", () => {
    const described = statusPillWithLabel("Déjà enregistré")
    const encoded = described.pipe(O.flatMap(ComponentDescription.encodeOption))
    assertSome(encoded, {
      name: "StatusPill",
      tokens: ["radius-chip"],
      states: statusPill.states,
      accessibility: ComponentDescription.accessibility.Content.make({}),
      words: [["Label", "Déjà enregistré"]]
    })
    const name = described.pipe(O.flatMap(ComponentDescription.accessibleName))
    assertNone(name)
  })

  it("leaves whitespace-sensitive content to the host", () => {
    assertNone(statusPillWithLabel("  "))
    assertNone(statusPillWithLabel(" Ready "))
  })
})
