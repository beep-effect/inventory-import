/**
 * `AppliedHow`, as `ReviewRegion.schema.ts` and `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Fix } from "../../Region/values/Fix.value.ts"
import { $ReviewId } from "../../internal/identity.ts"
import { MarkSource } from "./MarkSource.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/**
 * How a value in force came to be there: the person typed or picked it, the person accepted a fix, or a rule put a
 * fix in force by itself.
 */
export const AppliedHowKind = LiteralKit(["Typed", "Accepted", "Ruled"]).pipe(
  $I.annoteSchema("AppliedHowKind", {
    description: "How a value in force came there: typed by the person, a fix they accepted, or a rule's own fix"
  })
)

/** The decoded value of `AppliedHowKind`. */
export type AppliedHowKind = typeof AppliedHowKind.Type
/** The encoded value of `AppliedHowKind`, written out. */
export declare namespace AppliedHowKind {
  export type Encoded = "Typed" | "Accepted" | "Ruled"
}

/**
 * How a value in force came there. `typed`: the person typed or picked it. `accepted`: the person took a fix.
 * `ruled`: a rule put its fix in force by itself. Branch with `AppliedHow.match`.
 */
export const AppliedHow = AppliedHowKind.toTaggedUnion("kind")({
  Typed: {},
  Accepted: {
    by: MarkSource.pipe(S.annotateKey({ description: "Who prepared the fix" })),
    fix: S.suspend(() => Fix).pipe(S.annotateKey({ description: "The fix the person took" }))
  },
  Ruled: {
    by: MarkSource.pipe(S.annotateKey({ description: "Who prepared the fix" })),
    fix: S.suspend(() => Fix).pipe(S.annotateKey({ description: "The fix the rule put in force" }))
  }
}).pipe($I.annoteSchema("AppliedHow", { description: "How a value in force came there" }))

/** The decoded value of `AppliedHow`. */
export type AppliedHow = typeof AppliedHow.Type
/** Each case of `AppliedHow`, and `AppliedHow` as it is encoded. */
export declare namespace AppliedHow {
  /** Typed or picked by the person. */
  export type Typed = Extract<AppliedHow, { readonly kind: "Typed" }>
  /** A fix the person accepted. */
  export type Accepted = Extract<AppliedHow, { readonly kind: "Accepted" }>
  /** A fix a rule put in force. */
  export type Ruled = Extract<AppliedHow, { readonly kind: "Ruled" }>
  export type Encoded = Typed.Encoded | Accepted.Encoded | Ruled.Encoded
  export namespace Typed {
    export interface Encoded {
      readonly kind: "Typed"
    }
  }
  export namespace Accepted {
    export interface Encoded {
      readonly kind: "Accepted"
      readonly by: MarkSource.Encoded
      readonly fix: Fix.Encoded
    }
  }
  export namespace Ruled {
    export interface Encoded {
      readonly kind: "Ruled"
      readonly by: MarkSource.Encoded
      readonly fix: Fix.Encoded
    }
  }
}

/** The fix a value in force came from: none for a value the person typed. */
export const appliedFix: (how: AppliedHow) => O.Option<Fix> = AppliedHow.match({
  Typed: () => O.none(),
  Accepted: (how) => O.some(how.fix),
  Ruled: (how) => O.some(how.fix)
})
