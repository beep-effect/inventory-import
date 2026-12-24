/**
 * What `orchestrator route <pr>` finds: where the owner of a pull request was read from, the owning sessions or
 * register units, and the literal call that reaches each one's T3 thread.
 *
 * **Details**
 *
 * Must not break: every route says its source, the pull request's provenance footer or the register, and a thread is
 * named only when the footer or a register row names it. Nothing here guesses a thread.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { PrNumber, Session } from "../Pr/Provenance.schema.ts"
import { MachineName, RegisterUnit } from "./Role.schema.ts"

/**
 * Why a pull request's footer named no owner
 *
 * **Details**
 *
 * `Missing` when its body has no provenance footer, `Unreadable` when the footer's hidden twin is absent or does not
 * decode, `NoSession` when the footer names no session.
 *
 * @see {@link FooterLack.Encoded} for the accepted footer lack values
 * @category models
 */
export const FooterLack = LiteralKit(["Missing", "Unreadable", "NoSession"]).pipe(
  $I.annotate("FooterLack", { description: "Why a pull request's footer named no owner" })
)

export type FooterLack = typeof FooterLack.Type

export declare namespace FooterLack {
  /**
   * The encoded form accepted by the `FooterLack` schema.
   *
   * @see {@link FooterLack} for the schema that checks the accepted footer lack values
   * @category models
   */
  export type Encoded = FooterLack
}

const numberKey = PrNumber.pipe(S.annotateKey({ description: "The pull request's number" }))
const lackKey = FooterLack.pipe(S.annotateKey({ description: "Why its footer named no owner" }))

/**
 * What a route of a pull request found, one line each
 *
 * @see {@link RouteFinding.Encoded} for the cases tagged `FromFooter` and `FromRegister` among others
 * @category models
 */
export const RouteFinding = S.TaggedUnion({
  FromFooter: { number: numberKey },
  FromRegister: { number: numberKey, footer: lackKey },
  Owner: {
    session: Session,
    machine: MachineName.pipe(
      S.annotateKey({ description: "The machine the role's record knows the session to run on" }),
      S.OptionFromOptionalKey
    )
  },
  Unit: { unit: RegisterUnit },
  Reach: {
    threadId: S.String.pipe(S.annotateKey({ description: "The T3 thread a footer or a register row names" }))
  },
  NoOwner: { number: numberKey, footer: lackKey },
  RegisterUnreadable: {
    number: numberKey,
    footer: lackKey,
    said: S.String.pipe(S.annotateKey({ description: "What git or the record said, on one line" }))
  }
}).pipe($I.annotate("RouteFinding", { description: "What a route of a pull request found, one line each" }))

export type RouteFinding = typeof RouteFinding.Type

export declare namespace RouteFinding {
  /**
   * What a route of a pull request found, written out
   *
   * @see {@link RouteFinding} for the schema that checks the cases tagged `FromFooter` and `FromRegister` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "FromFooter"; readonly number: number }
    | { readonly _tag: "FromRegister"; readonly number: number; readonly footer: FooterLack.Encoded }
    | { readonly _tag: "Owner"; readonly session: Session.Encoded; readonly machine?: string }
    | { readonly _tag: "Unit"; readonly unit: RegisterUnit.Encoded }
    | { readonly _tag: "Reach"; readonly threadId: string }
    | { readonly _tag: "NoOwner"; readonly number: number; readonly footer: FooterLack.Encoded }
    | {
        readonly _tag: "RegisterUnreadable"
        readonly number: number
        readonly footer: FooterLack.Encoded
        readonly said: string
      }
}
