/**
 * Only the receiver's timestamp starts a new period of silence.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { GitHubLogin, Harness, MachineName } from "@beep/agent-record-model/Common"
import { WriterGrant } from "@beep/agent-record-model/Ingest"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./identity.ts"

const identity = {
  person: GitHubLogin.pipe(S.annotateKey({ description: "The authenticated sender" })),
  machine: MachineName.pipe(S.annotateKey({ description: "The enrolled machine" })),
  harness: Harness.pipe(S.annotateKey({ description: "The enrolled harness" }))
}

/** The authenticated arrival of a receipt of any coverage. */
export class Arrival extends S.Opaque<Arrival, { readonly brand: unique symbol }>()(
  S.Struct({
    ...identity,
    receivedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the Worker received the receipt" }))
  }).pipe($I.annotate("Arrival", { description: "A receipt's arrival" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace Arrival {
  export interface Encoded {
    readonly person: string
    readonly machine: string
    readonly harness: Harness.Encoded
    readonly receivedAt: string
  }
}

/** The active enrollments and arrivals at one daily check. */
export class QuietInput extends S.Opaque<QuietInput, { readonly brand: unique symbol }>()(
  S.Struct({
    grants: S.Array(WriterGrant).pipe(S.annotateKey({ description: "Active writer grants" })),
    receipts: S.Array(Arrival).pipe(S.annotateKey({ description: "Receipts stamped by the Worker" })),
    now: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "Time of the scheduled check" }))
  }).pipe($I.annotate("QuietInput", { description: "The inputs to a silence check" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuietInput {
  export interface Encoded {
    readonly grants: ReadonlyArray<WriterGrant.Encoded>
    readonly receipts: ReadonlyArray<Arrival.Encoded>
    readonly now: string
  }
}

/** The most recent receipt, or the enrollment time if none has arrived. */
export class QuietNotice extends S.Opaque<QuietNotice, { readonly brand: unique symbol }>()(
  S.Struct({
    ...identity,
    since: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When silence began" })),
    hasReceipt: S.Boolean.pipe(S.annotateKey({ description: "Whether silence began at a receipt" }))
  }).pipe($I.annotate("QuietNotice", { description: "An enrolled harness quiet for two days" }))
) {
  static readonly Collection = this.pipe(
    S.Array,
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
}

export declare namespace QuietNotice {
  export interface Encoded {
    readonly person: string
    readonly machine: string
    readonly harness: Harness.Encoded
    readonly since: string
    readonly hasReceipt: boolean
  }
}
