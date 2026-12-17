/**
 * The site's knowledge routes as the signing page calls them: the read of one pending proposal and the two rulings,
 * each a JSON post on the app's own origin with the person's session. The one thing a reader must not break: a refused
 * answer fails as `KnowledgeRouteRefused` under the route's own name for it, never as a success or a bare status.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"

import { makeApiAtoms } from "@inventory/client/Api.runtime"
import { KnowledgeRefusalReason } from "@inventory/knowledge-contract/Knowledge.rejection"
import { AcceptPayload, RejectPayload } from "@inventory/knowledge-contract/Ruling.payload"
import { GetPendingProposalInput } from "@inventory/knowledge-contract/values/GetPendingProposalInput.value"
import { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"

import { $I } from "../../internal/identity.ts"
import { RouteRefusal } from "./values/RouteRefusal.value.ts"
import { RouteRefusalName } from "./values/RouteRefusalName.value.ts"
import { RulingRecorded } from "./values/RulingRecorded.value.ts"

/**
 * A knowledge route refused the call: its name for the refusal, and which of its checks refused when one did.
 *
 * @see {@link KnowledgeRouteRefused.Encoded} for the form it is encoded as.
 * @category errors
 */
export class KnowledgeRouteRefused extends S.TaggedError<KnowledgeRouteRefused, { readonly brand: unique symbol }>(
  $I.id("KnowledgeRouteRefused")
)(
  "KnowledgeRouteRefused",
  {
    refused: RouteRefusalName.annotateKey({ description: "The route's name for the refusal." }),
    reason: KnowledgeRefusalReason.annotateKey({ description: "Which check of the route refused." }).pipe(
      S.OptionFromOptionalKey
    )
  },
  {
    description:
      "A knowledge route refused the call: its name for the refusal, and which of its checks refused when one did."
  }
) {
  static readonly is = S.is(this)
}

export declare namespace KnowledgeRouteRefused {
  /**
   * `KnowledgeRouteRefused` as it is encoded.
   *
   * @see {@link KnowledgeRouteRefused} for the error it encodes.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "KnowledgeRouteRefused"
    readonly refused: RouteRefusalName.Encoded
    readonly reason?: KnowledgeRefusalReason.Encoded
  }
}

/**
 * Every way a call to a knowledge route can fail: refused, not sent, or answered with a body that does not read.
 *
 * @category models
 */
export type KnowledgeCallFailure =
  | KnowledgeRouteRefused
  | HttpClientError.HttpClientError
  | HttpBody.HttpBodyError
  | S.SchemaError

/**
 * The knowledge routes the signing page calls: one pending proposal, an accept and a return.
 *
 * @category services
 */
export interface KnowledgeClientShape {
  /** The proposal waiting for a ruling, with the digests to sign, or word that none with that id is waiting. */
  readonly pendingProposal: (
    input: GetPendingProposalInput
  ) => Effect.Effect<PendingProposalAnswer, KnowledgeCallFailure>
  /** Accepts a proposal with a signed ruling. */
  readonly accept: (payload: AcceptPayload) => Effect.Effect<RulingRecorded, KnowledgeCallFailure>
  /** Returns a proposal with a reason and a signed ruling. */
  readonly reject: (payload: RejectPayload) => Effect.Effect<RulingRecorded, KnowledgeCallFailure>
}

/**
 * The client of the site's knowledge routes, which the app's runtime holds.
 *
 * @category services
 */
export class KnowledgeClient extends Context.Service<KnowledgeClient, KnowledgeClientShape>()(
  $I.id("KnowledgeClient")
) {}

/** Where the routes are mounted on the site, as the knowledge host's `knowledgePaths` names them. */
const routes = {
  pendingProposal: "/knowledge/proposal",
  accept: "/knowledge/accept",
  reject: "/knowledge/reject"
} as const

/** A refused answer, read as the refusal it names. */
const refusalOf = (response: HttpClientResponse.HttpClientResponse) =>
  HttpIncomingMessage.schemaBodyJson(RouteRefusal)(response).pipe(
    Effect.flatMap((body) => Effect.fail(KnowledgeRouteRefused.make({ refused: body.refused, reason: body.reason })))
  )

/** Posts `body` to `path` and reads the answer as `answer`, or the refusal it names. */
const posted = <
  Sent extends S.Constraint & { readonly EncodingServices: never },
  Answer extends S.Constraint & { readonly DecodingServices: never }
>(call: {
  readonly http: HttpClient.HttpClient
  readonly path: string
  readonly sent: Sent
  readonly body: Sent["Type"]
  readonly answer: Answer
}): Effect.Effect<Answer["Type"], KnowledgeCallFailure> =>
  HttpClientRequest.post(call.path).pipe(
    HttpClientRequest.schemaBodyJson(call.sent)(call.body),
    Effect.flatMap((request) => call.http.execute(request)),
    Effect.flatMap(
      HttpClientResponse.matchStatus({
        "2xx": (ok) => HttpIncomingMessage.schemaBodyJson(call.answer)(ok),
        orElse: refusalOf
      })
    )
  )

/**
 * The knowledge client over the HTTP client it is given: the runtime gives it the page's, its requests named for the
 * page's member as every API request is.
 *
 * @category layers
 */
export const KnowledgeClientLive = Layer.effect(
  KnowledgeClient,
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient
    const pendingProposal: KnowledgeClientShape["pendingProposal"] = (input) =>
      posted({
        http,
        path: routes.pendingProposal,
        sent: GetPendingProposalInput,
        body: input,
        answer: PendingProposalAnswer
      })
    const accept: KnowledgeClientShape["accept"] = (payload) =>
      posted({
        http,
        path: routes.accept,
        sent: AcceptPayload,
        body: payload,
        answer: RulingRecorded
      })
    const reject: KnowledgeClientShape["reject"] = (payload) =>
      posted({
        http,
        path: routes.reject,
        sent: RejectPayload,
        body: payload,
        answer: RulingRecorded
      })
    return KnowledgeClient.of({ pendingProposal, accept, reject })
  })
)

/**
 * The signing page's read and its rulings as atoms on the app's runtime.
 *
 * @category constants
 */
export const knowledgeApi = makeApiAtoms(KnowledgeClient)
