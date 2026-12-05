/**
 * What the browser remembers of the sidebar: whether it was left open, read from the cookie the sidebar writes itself
 * when it is toggled.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

const SidebarPreference = S.String.pipe(
  S.decodeTo(
    S.Boolean,
    SchemaTransformation.transform({
      decode: (cookie) => !A.contains(Str.split("; ")(cookie), "sidebar_state=false"),
      encode: (open) => (open ? "sidebar_state=true" : "sidebar_state=false")
    })
  )
)
  .annotate({ description: "The sidebar starts open unless the cookie text contains an exact closed preference." })
  .pipe(
    withStatics((schema) => ({
      decodeResult: S.decodeResult(schema)
    }))
  )

/**
 * Whether the sidebar was left open last time. The sidebar writes this cookie itself when it is toggled.
 *
 * @category predicates
 */
export const sidebarWasOpen = (): boolean =>
  Result.getOrThrowWith(SidebarPreference.decodeResult(document.cookie), identity)
