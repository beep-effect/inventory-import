/**
 * What `orchestrator route <pr>` finds: where the owner of a pull request was read from, the owning sessions or
 * register units, and the literal call that reaches each one's T3 thread.
 *
 * **Details**
 *
 * Must not break: every route says its source, the pull request's provenance footer or the register, and a thread is
 * named only when the footer or a register row names it. Nothing here guesses a thread. Where the footer names the
 * helper that did the work, the helper is the thread to reach, and the session's root thread is the one it falls back to.
 * A helper whose root the footer does not know is said to have none to fall back to, and a thread that is gone is said
 * to be lost, never given as one to reach.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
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
    threadId: S.String.pipe(S.annotateKey({ description: "The T3 thread a footer or a register row names" })),
    root: S.String.pipe(
      S.annotateKey({
        description: "The root thread to reach instead, when the thread is a helper's that may be gone"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  HelperLost: {
    threadId: S.String.pipe(S.annotateKey({ description: "The helper's T3 thread, which could not be found" })),
    root: S.String.pipe(S.annotateKey({ description: "The root thread reached instead" })),
    said: S.String.pipe(S.annotateKey({ description: "Why the helper's thread could not be found, on one line" }))
  },
  RootUnknown: {
    threadId: S.String.pipe(
      S.annotateKey({ description: "The helper's T3 thread, which the footer names without its root" })
    )
  },
  ThreadLost: {
    threadId: S.String.pipe(S.annotateKey({ description: "The T3 thread that is gone, with none in its place" })),
    said: S.String.pipe(S.annotateKey({ description: "Why the thread could not be found, on one line" }))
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
    | { readonly _tag: "Reach"; readonly threadId: string; readonly root?: string }
    | { readonly _tag: "HelperLost"; readonly threadId: string; readonly root: string; readonly said: string }
    | { readonly _tag: "RootUnknown"; readonly threadId: string }
    | { readonly _tag: "ThreadLost"; readonly threadId: string; readonly said: string }
    | { readonly _tag: "NoOwner"; readonly number: number; readonly footer: FooterLack.Encoded }
    | {
        readonly _tag: "RegisterUnreadable"
        readonly number: number
        readonly footer: FooterLack.Encoded
        readonly said: string
      }
}
