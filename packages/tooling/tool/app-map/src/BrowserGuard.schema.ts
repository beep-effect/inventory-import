/**
 * The Chrome DevTools Protocol events the browser-wide guard reads: a target attached, a request paused, a session
 * detached. Only the fields the guard acts on are decoded; the protocol's others are ignored.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * The kinds of target whose script runs in a worker's global scope, with no page and no frame
 *
 * @category models
 */
export const WorkerTargetType = LiteralKit(["worker", "shared_worker", "service_worker"]).pipe(
  $I.annotate("WorkerTargetType", { description: "A target whose script runs in a worker's global scope" })
)
export type WorkerTargetType = typeof WorkerTargetType.Type
export declare namespace WorkerTargetType {
  /**
   * The encoded representation.
   *
   * @category models
   */
  export type Encoded = "worker" | "shared_worker" | "service_worker"
}

/**
 * The kinds of target that load a document of a page or a frame
 *
 * @category models
 */
export const DocumentTargetType = LiteralKit(["page", "iframe"]).pipe(
  $I.annotate("DocumentTargetType", { description: "A target that loads a document of a page or a frame" })
)
export type DocumentTargetType = typeof DocumentTargetType.Type
export declare namespace DocumentTargetType {
  /**
   * The encoded representation.
   *
   * @category models
   */
  export type Encoded = "page" | "iframe"
}

/**
 * The target a session was attached to
 *
 * @category models
 */
export class AttachedTarget extends S.Opaque<AttachedTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    targetId: S.String.pipe(S.annotateKey({ description: "The target's identifier" })),
    type: S.String.pipe(S.annotateKey({ description: "page, iframe, worker, shared_worker, service_worker and more" })),
    url: S.String.pipe(S.annotateKey({ description: "The target's address when it was attached" })),
    browserContextId: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The context the target is in" }))
  }).pipe($I.annotate("AttachedTarget", { description: "The target a session was attached to" }))
) {}
export declare namespace AttachedTarget {
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly targetId: string
    readonly type: string
    readonly url: string
    readonly browserContextId?: string
  }
}

/**
 * `Target.attachedToTarget`: a new session on a target, which waits for the guard before it runs
 *
 * @category models
 */
export class TargetAttached extends S.Opaque<TargetAttached, { readonly brand: unique symbol }>()(
  S.Struct({
    sessionId: S.String.pipe(S.annotateKey({ description: "The flattened session of the target" })),
    targetInfo: AttachedTarget,
    waitingForDebugger: S.Boolean.pipe(S.annotateKey({ description: "Whether the target waits to be resumed" }))
  }).pipe($I.annotate("TargetAttached", { description: "A session attached to a target" }))
) {}
export declare namespace TargetAttached {
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly sessionId: string
    readonly targetInfo: AttachedTarget.Encoded
    readonly waitingForDebugger: boolean
  }
}

/**
 * `Target.detachedFromTarget`: a session ended
 *
 * @category models
 */
export class TargetDetached extends S.Opaque<TargetDetached, { readonly brand: unique symbol }>()(
  S.Struct({
    sessionId: S.String.pipe(S.annotateKey({ description: "The session that ended" }))
  }).pipe($I.annotate("TargetDetached", { description: "A session that ended" }))
) {}
export declare namespace TargetDetached {
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly sessionId: string
  }
}

/**
 * The request of a `Fetch.requestPaused` event
 *
 * @category models
 */
export class PausedRequest extends S.Opaque<PausedRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(S.annotateKey({ description: "The request's address" })),
    method: S.String.pipe(S.annotateKey({ description: "The request's method" })),
    headers: S.Record(S.String, S.String).pipe(S.annotateKey({ description: "The request's headers" })),
    postData: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The request's body, when Chrome sent it" })),
    hasPostData: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Whether the request has a body" }))
  }).pipe($I.annotate("PausedRequest", { description: "The request of a paused fetch" }))
) {}
export declare namespace PausedRequest {
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly method: string
    readonly headers: Readonly<Record<string, string>>
    readonly postData?: string
    readonly hasPostData?: boolean
  }
}

/**
 * `Fetch.requestPaused` at the request stage: a request of any target of the browser, held until the guard answers
 *
 * @category models
 */
export class RequestPaused extends S.Opaque<RequestPaused, { readonly brand: unique symbol }>()(
  S.Struct({
    requestId: S.String.pipe(S.annotateKey({ description: "The paused request's identifier" })),
    request: PausedRequest
  }).pipe($I.annotate("RequestPaused", { description: "A request held until the guard answers" }))
) {}
export declare namespace RequestPaused {
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly requestId: string
    readonly request: PausedRequest.Encoded
  }
}

/**
 * `Target.attachToBrowserTarget`'s result: the browser-wide session
 *
 * @category models
 */
export class BrowserSession extends S.Opaque<BrowserSession, { readonly brand: unique symbol }>()(
  S.Struct({
    sessionId: S.String.pipe(S.annotateKey({ description: "The browser-wide session" }))
  }).pipe($I.annotate("BrowserSession", { description: "The browser-wide session" }))
) {}
export declare namespace BrowserSession {
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly sessionId: string
  }
}

/**
 * `Fetch.getRequestPostData`'s result
 *
 * @category models
 */
export class PostData extends S.Opaque<PostData, { readonly brand: unique symbol }>()(
  S.Struct({
    postData: S.String.pipe(S.annotateKey({ description: "The request's body" }))
  }).pipe($I.annotate("PostData", { description: "A paused request's body" }))
) {}
export declare namespace PostData {
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly postData: string
  }
}
