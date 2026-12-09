/**
 * A small effect/ui component exported through a record.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as UiSchema from "effect/ui/UiSchema"
import * as Html from "effect/ui/html/Html"

/** The one message the component takes. */
export const HelloMessage = UiSchema.TaggedEnum({ Clicked: {} })

const Hello = Html.component({ name: "Hello", model: S.Struct({ n: S.Finite }), message: HelloMessage }).make({
  init: () => ({ n: 0 }),
  update: { Clicked: ($) => $.evolve({ n: (n) => n + 1 }) },
  view: (h, model) => h.p.children(String(model.n))
})

/** Exported inside a record of components. */
export const Components = { Hello }
