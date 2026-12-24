/**
 * The Chrome DevTools Protocol events the browser-wide guard reads: a target attached, a request paused, a session
 * detached. Only the fields the guard acts on are decoded; the protocol's others are ignored.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * A target whose script runs in a worker's global scope
 *
 * **Details**
 *
 * The kinds of target whose script runs in a worker's global scope, with no page and no frame
 *
 * @see {@link WorkerTargetType.Encoded} for the input alternatives including `"worker"` and `"shared_worker"`
 * @category models
 */
// literal-case: Chrome DevTools Protocol target types, compared as Chrome writes them
export const WorkerTargetType = LiteralKit(["worker", "shared_worker", "service_worker"]).pipe(
  $I.annotate("WorkerTargetType", { description: "A target whose script runs in a worker's global scope" })
)
export type WorkerTargetType = typeof WorkerTargetType.Type
export declare namespace WorkerTargetType {
  /**
   * The encoded representation.
   *
   * @see {@link WorkerTargetType} for the schema that checks the `"worker" | "shared_worker" | "service_worker"` input
   * @category models
   */
  export type Encoded = "worker" | "shared_worker" | "service_worker"
}

/**
 * A target that loads a document of a page or a frame
 *
 * **Details**
 *
 * The kinds of target that load a document of a page or a frame
 *
 * @see {@link DocumentTargetType.Encoded} for the input alternatives `"page"` and `"iframe"`
 * @category models
 */
// literal-case: Chrome DevTools Protocol target types, compared as Chrome writes them
export const DocumentTargetType = LiteralKit(["page", "iframe"]).pipe(
  $I.annotate("DocumentTargetType", { description: "A target that loads a document of a page or a frame" })
)
export type DocumentTargetType = typeof DocumentTargetType.Type
export declare namespace DocumentTargetType {
  /**
   * The encoded representation.
   *
   * @see {@link DocumentTargetType} for the schema that checks the `"page" | "iframe"` input
   * @category models
   */
  export type Encoded = "page" | "iframe"
}

/**
 * The target a session was attached to
 *
 * @see {@link AttachedTarget.Encoded} for fields such as `targetId` and `type`
 * @see {@link DocumentTargetType} for the page and iframe kinds
 * @see {@link WorkerTargetType} for the three worker kinds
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
   * @see {@link AttachedTarget} for the schema that checks input fields such as `targetId` and `type`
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
 * A session attached to a target
 *
 * **Details**
 *
 * `Target.attachedToTarget`: a new session on a target, which waits for the guard before it runs
 *
 * @see {@link TargetAttached.Encoded} for fields such as `sessionId` and `targetInfo`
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
   * @see {@link TargetAttached} for the schema that checks input fields such as `sessionId` and `targetInfo`
   * @category models
   */
  export interface Encoded {
    readonly sessionId: string
    readonly targetInfo: AttachedTarget.Encoded
    readonly waitingForDebugger: boolean
  }
}

/**
 * The targets a browser has
 *
 * **Details**
 *
 * `Target.getTargets`: the targets a browser has, read before the guard attaches
 *
 * @see {@link TargetList.Encoded} for the `targetInfos` field
 * @category models
 */
export class TargetList extends S.Opaque<TargetList, { readonly brand: unique symbol }>()(
  S.Struct({
    targetInfos: S.Array(AttachedTarget).pipe(S.annotateKey({ description: "Every target the browser has" }))
  }).pipe($I.annotate("TargetList", { description: "The targets a browser has" }))
) {}
export declare namespace TargetList {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link TargetList} for the schema that checks input field `targetInfos`
   * @category models
   */
  export interface Encoded {
    readonly targetInfos: ReadonlyArray<AttachedTarget.Encoded>
  }
}

/**
 * The addresses a page has been at
 *
 * **Details**
 *
 * `Page.getNavigationHistory`: the addresses a page has been at, read for the startup page before the guard
 *
 * @see {@link NavigationHistory.Encoded} for the `entries` field
 * @category models
 */
export class NavigationHistory extends S.Opaque<NavigationHistory, { readonly brand: unique symbol }>()(
  S.Struct({
    entries: S.Array(
      S.Struct({ url: S.String.pipe(S.annotateKey({ description: "An address the page has been at" })) })
    ).pipe(S.annotateKey({ description: "The page's history, oldest first" }))
  }).pipe($I.annotate("NavigationHistory", { description: "The addresses a page has been at" }))
) {}
export declare namespace NavigationHistory {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link NavigationHistory} for the schema that checks input fields such as `entries` and `url`
   * @category models
   */
  export interface Encoded {
    readonly entries: ReadonlyArray<{ readonly url: string }>
  }
}

/**
 * The browser contexts a browser has
 *
 * **Details**
 *
 * `Target.getBrowserContexts`: the browser's contexts, and its default one when Chrome names it
 *
 * @see {@link BrowserContexts.Encoded} for the `browserContextIds` and `defaultBrowserContextId` fields
 * @category models
 */
export class BrowserContexts extends S.Opaque<BrowserContexts, { readonly brand: unique symbol }>()(
  S.Struct({
    browserContextIds: S.Array(S.String).pipe(S.annotateKey({ description: "Every context made after launch" })),
    defaultBrowserContextId: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The context the browser launched with, when Chrome names it" })
    )
  }).pipe($I.annotate("BrowserContexts", { description: "The browser contexts a browser has" }))
) {}
export declare namespace BrowserContexts {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link BrowserContexts} for the schema that checks input fields such as `browserContextIds` and `defaultBrowserContextId`
   * @category models
   */
  export interface Encoded {
    readonly browserContextIds: ReadonlyArray<string>
    readonly defaultBrowserContextId?: string
  }
}

/**
 * A realm a page has
 *
 * **Details**
 *
 * `Runtime.executionContextCreated`: one realm of a page, in any frame and any world
 *
 * @see {@link ExecutionContextCreated.Encoded} for the `context` field
 * @category models
 */
export class ExecutionContextCreated extends S.Opaque<ExecutionContextCreated, { readonly brand: unique symbol }>()(
  S.Struct({
    context: S.Struct({
      id: S.Int.pipe(S.annotateKey({ description: "The realm's identifier in the session that saw it" }))
    }).pipe(S.annotateKey({ description: "The realm" }))
  }).pipe($I.annotate("ExecutionContextCreated", { description: "A realm a page has" }))
) {}
export declare namespace ExecutionContextCreated {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ExecutionContextCreated} for the schema that checks input fields such as `context` and `id`
   * @category models
   */
  export interface Encoded {
    readonly context: { readonly id: number }
  }
}

/**
 * The frames a page has
 *
 * **Details**
 *
 * `Page.getFrameTree`, read only for whether the page's main frame has any child frame
 *
 * @see {@link FrameTree.Encoded} for the `frameTree` field
 * @category models
 */
export class FrameTree extends S.Opaque<FrameTree, { readonly brand: unique symbol }>()(
  S.Struct({
    frameTree: S.Struct({
      childFrames: S.Unknown.pipe(
        S.Array,
        S.optionalKey,
        S.annotateKey({ description: "The main frame's child frames, of any address" })
      )
    }).pipe(S.annotateKey({ description: "The page's main frame" }))
  }).pipe($I.annotate("FrameTree", { description: "The frames a page has" }))
) {}
export declare namespace FrameTree {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link FrameTree} for the schema that checks input fields such as `frameTree` and `childFrames`
   * @category models
   */
  export interface Encoded {
    readonly frameTree: { readonly childFrames?: ReadonlyArray<unknown> }
  }
}

/**
 * A context launched offline asked to go online before the guard held its browser
 *
 * **Details**
 *
 * A context named offline was asked to go online before the guard held its browser with a judge: refused, and the guard
 * never installs on that context
 *
 * @see {@link OnlineRefused.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class OnlineRefused extends S.TaggedError<OnlineRefused, { readonly brand: unique symbol }>(
  $I.id("OnlineRefused")
)(
  "OnlineRefused",
  { message: S.NonEmptyString.pipe(S.annotateKey({ description: "What was refused and why" })) },
  { description: "A context launched offline asked to go online before the guard held its browser" }
) {}
export declare namespace OnlineRefused {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link OnlineRefused} for the schema that checks the `OnlineRefused` record
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OnlineRefused"
    readonly message: string
  }
}

/**
 * The answer of an evaluation to a yes-or-no question
 *
 * **Details**
 *
 * The answer of `Runtime.evaluate` to a yes-or-no question, returned by value
 *
 * @see {@link EvaluatedFlag.Encoded} for the `result` field
 * @category models
 */
export class EvaluatedFlag extends S.Opaque<EvaluatedFlag, { readonly brand: unique symbol }>()(
  S.Struct({
    result: S.Struct({
      value: S.Boolean.pipe(S.annotateKey({ description: "The answer the page gave" }))
    }).pipe(S.annotateKey({ description: "The evaluated value" }))
  }).pipe($I.annotate("EvaluatedFlag", { description: "The answer of an evaluation to a yes-or-no question" }))
) {}
export declare namespace EvaluatedFlag {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link EvaluatedFlag} for the schema that checks input fields such as `result` and `value`
   * @category models
   */
  export interface Encoded {
    readonly result: { readonly value: boolean }
  }
}

/**
 * A session that ended
 *
 * **Details**
 *
 * `Target.detachedFromTarget`: a session ended
 *
 * @see {@link TargetDetached.Encoded} for the `sessionId` field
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
   * @see {@link TargetDetached} for the schema that checks input field `sessionId`
   * @category models
   */
  export interface Encoded {
    readonly sessionId: string
  }
}

/**
 * One part of a paused request's body
 *
 * @see {@link PostDataEntry.Encoded} for the `bytes` field
 * @category models
 */
export class PostDataEntry extends S.Opaque<PostDataEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    bytes: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The part's bytes, base64" }))
  }).pipe($I.annotate("PostDataEntry", { description: "One part of a paused request's body" }))
) {}
export declare namespace PostDataEntry {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link PostDataEntry} for the schema that checks input field `bytes`
   * @category models
   */
  export interface Encoded {
    readonly bytes?: string
  }
}

/**
 * The request of a paused fetch
 *
 * **Details**
 *
 * The request of a `Fetch.requestPaused` event
 *
 * @see {@link PausedRequest.Encoded} for fields such as `url` and `urlFragment`
 * @category models
 */
export class PausedRequest extends S.Opaque<PausedRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(S.annotateKey({ description: "The request's address, without its fragment" })),
    urlFragment: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The address's fragment, from #" })),
    method: S.String.pipe(S.annotateKey({ description: "The request's method" })),
    headers: S.Record(S.String, S.String).pipe(S.annotateKey({ description: "The request's headers" })),
    postData: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The request's body, when Chrome sent it" })),
    postDataEntries: PostDataEntry.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "The request's body as base64 parts, when Chrome sent it" })
    ),
    hasPostData: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Whether the request has a body" }))
  }).pipe($I.annotate("PausedRequest", { description: "The request of a paused fetch" }))
) {}
export declare namespace PausedRequest {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link PausedRequest} for the schema that checks input fields such as `url` and `urlFragment`
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly urlFragment?: string
    readonly method: string
    readonly headers: R.ReadonlyRecord<string, string>
    readonly postData?: string
    readonly postDataEntries?: ReadonlyArray<PostDataEntry.Encoded>
    readonly hasPostData?: boolean
  }
}

/**
 * A request held until the guard answers
 *
 * **Details**
 *
 * `Fetch.requestPaused` at the request stage: a request of any target of the browser, held until the guard answers
 *
 * @see {@link RequestPaused.Encoded} for fields such as `requestId` and `request`
 * @category models
 */
export class RequestPaused extends S.Opaque<RequestPaused, { readonly brand: unique symbol }>()(
  S.Struct({
    requestId: S.String.pipe(S.annotateKey({ description: "The paused request's identifier" })),
    request: PausedRequest,
    frameId: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The frame that sent the request" })),
    resourceType: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Document, XHR, Fetch, EventSource, WebSocket and more" })
    ),
    redirectedRequestId: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The request this one follows a redirect of, when it does" })
    )
  }).pipe($I.annotate("RequestPaused", { description: "A request held until the guard answers" }))
) {}
export declare namespace RequestPaused {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link RequestPaused} for the schema that checks input fields such as `requestId` and `request`
   * @category models
   */
  export interface Encoded {
    readonly requestId: string
    readonly request: PausedRequest.Encoded
    readonly frameId?: string
    readonly resourceType?: string
    readonly redirectedRequestId?: string
  }
}

/**
 * The browser-wide session
 *
 * **Details**
 *
 * `Target.attachToBrowserTarget`'s result: the browser-wide session
 *
 * @see {@link BrowserSession.Encoded} for the `sessionId` field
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
   * @see {@link BrowserSession} for the schema that checks input field `sessionId`
   * @category models
   */
  export interface Encoded {
    readonly sessionId: string
  }
}

/**
 * A paused request's body
 *
 * **Details**
 *
 * `Fetch.getRequestPostData`'s result
 *
 * @see {@link PostData.Encoded} for the `postData` field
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
   * @see {@link PostData} for the schema that checks the `postData` field
   * @category models
   */
  export interface Encoded {
    readonly postData: string
  }
}

/**
 * How a held request is failed
 *
 * **Details**
 *
 * How a held request is failed: refused by the guard, or failed because it could not be settled
 *
 * @see {@link FailReason.Encoded} for the input alternatives `"BlockedByClient"` and `"Failed"`
 * @category models
 */
export const FailReason = LiteralKit(["BlockedByClient", "Failed"]).pipe(
  $I.annotate("FailReason", { description: "How a held request is failed" })
)
export type FailReason = typeof FailReason.Type
export declare namespace FailReason {
  /**
   * The encoded representation.
   *
   * @see {@link FailReason} for the schema that distinguishes the cases `"BlockedByClient"` and `"Failed"`
   * @category models
   */
  export type Encoded = "BlockedByClient" | "Failed"
}
