/**
 * A status stays legible without colour. The caller owns the wording, and the theme supplies the
 * concrete values for the chip radius, fill, border and text.
 *
 * @packageDocumentation
 */

import * as Struct from "effect/Struct"

import { ComponentDescription } from "./ComponentDescription.schema.ts"

const states = [
  ["Neutral", ["secondary", "secondary-foreground"]],
  ["Success", ["success", "success-foreground"]],
  ["Warning", ["warning", "warning-foreground"]],
  ["Danger", ["danger", "danger-foreground"]],
  ["Info", ["info", "info-foreground"]],
  ["Outline", ["input", "foreground"]]
] as const satisfies ComponentDescription.Encoded["states"]

/**
 * A treatment available on {@link statusPill}.
 *
 * @category models
 */
export type StatusTone = (typeof states)[number][0]

/**
 * The status pill with the visible content supplied by its host.
 *
 * **Details**
 *
 * Neutral is the default {@link StatusTone}. Outline uses the input border and leaves
 * the surface visible.
 * All other states pair their fill with its matching foreground. Use {@link statusPillWithLabel}
 * to include a localized phrase in the description.
 *
 * @category constants
 */
export const statusPill = ComponentDescription.make({
  name: "StatusPill",
  tokens: ["radius-chip"],
  states,
  words: [],
  accessibility: ComponentDescription.accessibility.Content.make({})
})

/**
 * Bind the visible status to the caller's localized phrase.
 *
 * **Details**
 *
 * A label that cannot be represented as a single trimmed phrase stays with the host,
 * just as rich content does. The host can still draw {@link statusPill} with its own content.
 *
 * @category constructors
 */
export const statusPillWithLabel = (label: string) =>
  ComponentDescription.makeOption(Struct.assign(statusPill, { words: [["Label", label]] as const }))
