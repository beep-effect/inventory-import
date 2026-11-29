// Where a value an import wrote came from: a rule, a model's suggestion, or the person.
import { LiteralKit } from "@beep/schema/LiteralKit"

/** Where a written value came from: a rule, a model's suggestion, or the person. */
export const ChangeSource = LiteralKit(["rule", "model", "person"]).annotate({
  identifier: "ChangeSource",
  description: "Where the new value came from: a rule, a model's suggestion the person accepted, or the person"
})
/** The decoded value of `ChangeSource`. */
export type ChangeSource = typeof ChangeSource.Type
/** `ChangeSource` as it is written and sent. */
export declare namespace ChangeSource {
  export type Encoded = "rule" | "model" | "person"
}
