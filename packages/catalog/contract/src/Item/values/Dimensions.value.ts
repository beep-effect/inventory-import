// An item's size: three measurements together, each above zero, and their unit.
import * as S from "effect/Schema"

const Measure = S.Finite.check(S.isGreaterThan(0))

/** An item's size: all three measurements together, each above zero, in centimetres or inches. */
export const Dimensions = S.Struct({
  length: Measure.annotate({ description: "Length, above zero", examples: [78.8] }).annotateKey({
    description: "How long the item is, in `unit`",
    messageMissingKey: "Give the length: an item's three measurements come together."
  }),
  width: Measure.annotate({ description: "Width, above zero", examples: [56.9] }).annotateKey({
    description: "How wide the item is, in `unit`",
    messageMissingKey: "Give the width: an item's three measurements come together."
  }),
  height: Measure.annotate({ description: "Height, above zero", examples: [2.6] }).annotateKey({
    description: "How high the item is, in `unit`",
    messageMissingKey: "Give the height: an item's three measurements come together."
  }),
  unit: S.Literals(["cm", "in"])
    .annotate({ description: "cm or in; cm when the file does not say", examples: ["cm"] })
    .annotateKey({ description: "The unit all three measurements are in: centimetres or inches" })
}).annotate({ identifier: "Dimensions", description: "An item's size: three measurements together and their unit" })
/** The decoded value of `Dimensions`. */
export type Dimensions = typeof Dimensions.Type
