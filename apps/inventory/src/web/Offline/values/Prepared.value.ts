/**
 * The browser keeps a small signed access record for each prepared membership.
 * The active grant is a fence, independent of the membership and the file identity.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { OfflineAnswer } from "@inventory/access-contract/Session/OfflineAccess.payload"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { Enrollment } from "@inventory/catalog-local/Draft"
import { MemberKey } from "@inventory/kernel/Member"

import { $I } from "../../../internal/identity.ts"
import { Handover } from "./Handover.value.ts"

/**
 * One explicitly prepared membership on this browser
 *
 * **Details**
 *
 * Metadata sufficient to resume or erase one workspace, even when its organization has disappeared from the menu.
 *
 * @see {@link Prepared.Encoded} for the durable record
 * @category models
 */
export class Prepared extends S.Opaque<Prepared, { readonly brand: unique symbol }>()(
  S.Struct({
    enrollment: Enrollment,
    account: Enrollment.fields.scope.annotateKey({ description: "Opaque account handle for sign-out" }),
    cleanupOwner: Enrollment.fields.scope.annotateKey({ description: "Account lookup for sign-out after removal" }),
    member: MemberKey.annotateKey({ description: "The signed-in page that requested preparation" }),
    proof: OfflineAnswer,
    pin: S.Uint8ArrayFromBase64.annotateKey({ description: "Verification key from the explicit preparation" }),
    session: S.OptionFromNullOr(S.String).annotateKey({
      description: "Browser session-change marker at authorization"
    }),
    observed: S.DateTimeUtcFromMillis.annotateKey({ description: "Latest observed device time" }),
    file: S.OptionFromNullOr(Uuid).annotateKey({ description: "Private saved file, including one still being read" }),
    fileName: S.OptionFromNullOr(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.withDecodingDefaultTypeKey(Effect.succeedNone),
      S.annotateKey({ description: "The name of the saved file, to say which draft the browser cleared" })
    ),
    sharingTold: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.annotateKey({
        description:
          "The person chose the file where the page said that it will be shared. Without this it stays private"
      })
    ),
    promiseLost: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.annotateKey({
        description: "Nobody knows what the page said beside the file choice, so the file stays private without a cause"
      })
    ),
    gaveWay: S.OptionFromNullOr(Uuid).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.withDecodingDefaultTypeKey(Effect.succeedNone),
      S.annotateKey({
        description:
          "The unread file this record named when the draft of another tab was saved first, for the tab that asks about it"
      })
    ),
    revision: S.OptionFromNullOr(S.Natural).annotateKey({
      description: "Absent until every numbered piece is durable"
    }),
    pending: S.Natural.annotateKey({
      description: "Pending actions of a private draft, or the choices of a shared one that are not settled"
    }),
    sharedFile: S.OptionFromNullOr(Uuid).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.withDecodingDefaultTypeKey(Effect.succeedNone),
      S.annotateKey({
        description: "The saved file the server has too. Absent while this browser may hold the only copy"
      })
    ),
    pressing: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.annotateKey({
        description: "A press on the shared draft went to the worker, and the draft was not read since"
      })
    ),
    handover: S.OptionFromNullOr(Handover).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.withDecodingDefaultTypeKey(Effect.succeedNone),
      S.annotateKey({ description: "How the shared draft stands with its import. Absent for a private draft" })
    ),
    leaving: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.annotateKey({
        description: "The worker was asked to let the draft go, so a missing draft means that its file goes too"
      })
    ),
    paused: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.annotateKey({ description: "Edit permission was lost once, so nothing is sent until the person resumes" })
    ),
    locked: S.Boolean.annotateKey({ description: "Wait for an explicit successful online check" }),
    clearing: S.Boolean.annotateKey({ description: "Locked until database and file deletion both succeed" })
  }).pipe($I.annotate("Prepared", { description: "One explicitly prepared membership on this browser" }))
) {}
export declare namespace Prepared {
  /**
   * One locally stored permission and cleanup record.
   *
   * @see {@link Prepared} for the schema that checks the record
   * @category models
   */
  export interface Encoded {
    readonly enrollment: Enrollment.Encoded
    readonly account: string
    readonly cleanupOwner: string
    readonly member: string
    readonly proof: OfflineAnswer.Encoded
    readonly pin: string
    readonly session: string | null
    readonly observed: number
    readonly file: string | null
    readonly fileName?: string | null
    readonly sharingTold?: boolean
    readonly promiseLost?: boolean
    readonly gaveWay?: string | null
    readonly revision: number | null
    readonly pending: number
    readonly sharedFile?: string | null
    readonly pressing?: boolean
    readonly handover?: Handover.Encoded | null
    readonly leaving?: boolean
    readonly paused?: boolean
    readonly locked: boolean
    readonly clearing: boolean
  }
}
