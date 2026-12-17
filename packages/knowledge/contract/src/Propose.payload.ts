/**
 * What a caller sends the `Propose` route: the claim, its cited pointers and the probes it names. Nothing in it says
 * who proposes, how a source relates to the proposer or what a source's digest is: the route reads those itself.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"
import { BlockerState } from "./values/BlockerState.value.ts"
import { Correction } from "./values/Correction.value.ts"
import { Note } from "./values/Note.value.ts"
import { Pointer } from "./values/Pointer.value.ts"
import { Probe } from "./values/Probe.value.ts"
import { ProposalId } from "./values/ProposalId.id.ts"
import { Reason } from "./values/Reason.value.ts"
import { Revision } from "./values/Revision.value.ts"
import { WorkItemRef } from "./values/WorkItemRef.value.ts"

/**
 * One cited source as a caller sends it.
 *
 * **Details**
 *
 * It carries the pointer alone.
 *
 * **Gotchas**
 *
 * An `authorship` label or a `digest` sent beside the pointer is not read: the route opens the pointer, attaches the
 * digest it read and labels the source against the proposer itself.
 *
 * @see {@link ProposedSource.Encoded} for the pointer on the wire.
 * @category models
 */
export class ProposedSource extends S.Opaque<ProposedSource, { readonly brand: unique symbol }>()(
  S.Struct({
    pointer: Pointer.annotateKey({ description: "Cited location." })
  }).pipe($I.annotate("ProposedSource", { description: "One cited source as a caller sends it." }))
) {}
export declare namespace ProposedSource {
  /**
   * The encoded form of ProposedSource.
   *
   * @see {@link ProposedSource} for what the route adds to it.
   * @category models
   */
  export interface Encoded {
    readonly pointer: Pointer.Encoded
  }
}

/**
 * The harness and session a proposing agent reports.
 *
 * **Details**
 *
 * The CLI reads them from its environment.
 *
 * @see {@link ReportedSession.Encoded} for the two labels.
 * @category models
 */
export class ReportedSession extends S.Opaque<ReportedSession, { readonly brand: unique symbol }>()(
  S.Struct({
    harness: S.NonEmptyString.annotateKey({ description: "Reporting harness, for example claude-code." }),
    session: S.NonEmptyString.annotateKey({ description: "The harness's session identifier." })
  }).pipe($I.annotate("ReportedSession", { description: "The harness and session a proposing agent reports." }))
) {}
export declare namespace ReportedSession {
  /**
   * The encoded form of ReportedSession.
   *
   * @see {@link ReportedSession} for requiring both labels.
   * @category models
   */
  export interface Encoded {
    readonly harness: string
    readonly session: string
  }
}

/**
 * The body of the Propose route.
 *
 * **Details**
 *
 * The organization and the proposer come from the caller's credential. `session` and `model` are an agent's own
 * report and are kept only on an agent's proposal. `probes` names the checks; the route observes each itself.
 *
 * @see {@link ProposePayload.Encoded} for the body on the wire.
 * @category models
 */
export class ProposePayload extends S.Opaque<ProposePayload, { readonly brand: unique symbol }>()(
  S.Struct({
    item: WorkItemRef.annotateKey({ description: "Step being reviewed." }),
    proposalId: ProposalId.annotateKey({ description: "Identifier chosen by the sender." }),
    state: BlockerState.annotateKey({ description: "Claim about the step." }),
    reason: Reason.annotateKey({ description: "Dependency and target." }),
    validFrom: S.DateTimeUtcFromString.annotateKey({ description: "Inclusive start of the claim." }),
    correction: Correction.annotateKey({ description: "Change or refutation of an earlier publication." }).pipe(
      S.OptionFromOptionalKey
    ),
    support: S.NonEmptyArray(ProposedSource.annotateKey({ description: "One cited source." })).annotateKey({
      description: "Sources supporting the claim."
    }),
    probes: S.Array(Probe.annotateKey({ description: "One check to observe." })).annotateKey({
      description: "Checks the route observes before it sends the claim."
    }),
    head: Revision.annotateKey({ description: "Publication head reviewed by the sender." }),
    note: Note.annotateKey({ description: "Private review text." }).pipe(S.OptionFromOptionalKey),
    session: ReportedSession.annotateKey({ description: "The proposing agent's harness and session." }).pipe(
      S.OptionFromOptionalKey
    ),
    model: S.NonEmptyString.annotateKey({ description: "Model the proposing agent ran on." }).pipe(
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("ProposePayload", { description: "The body of the Propose route." }))
) {}
export declare namespace ProposePayload {
  /**
   * The encoded form of ProposePayload.
   *
   * @see {@link ProposePayload} for what the route fills from the credential.
   * @category models
   */
  export interface Encoded {
    readonly item: WorkItemRef.Encoded
    readonly proposalId: ProposalId.Encoded
    readonly state: BlockerState.Encoded
    readonly reason: Reason.Encoded
    readonly validFrom: string
    readonly correction?: Correction.Encoded
    readonly support: readonly [ProposedSource.Encoded, ...ReadonlyArray<ProposedSource.Encoded>]
    readonly probes: ReadonlyArray<Probe.Encoded>
    readonly head: Revision.Encoded
    readonly note?: Note.Encoded
    readonly session?: ReportedSession.Encoded
    readonly model?: string
  }
}
