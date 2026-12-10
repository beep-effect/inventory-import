/**
 * Read the named scalar controls of a native browser action into its submission schema.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

/**
 * Decode a single snapshot of a submitted form. Each declared text field takes its first successful control,
 * as a native scalar read does. A file in that position supplies no text. Undeclared names cannot reshape the payload.
 *
 * @category constructors
 */
export const readScalarForm = <
  Shape extends S.ConstraintDecoder<unknown> & {
    readonly fields: S.Struct.Fields
  }
>(
  shape: Shape
) => {
  const decode = S.decodeOption(S.fromFormData(shape))
  const names = Struct.keys(shape.fields)
  return (form: HTMLFormElement) => {
    const snapshot = new FormData(form)
    const fields = new FormData()
    for (const name of names) {
      const first = snapshot.get(name)
      if (typeof first === "string") fields.append(name, first)
    }
    return decode(fields)
  }
}
