/**
 * The page and owner ends of a mapped WebSocket. Only capture receives a connector.
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { BrowserContext, Frame } from "playwright-core"

import { $I } from "./internal/identity.ts"

/**
 * The two ends of a guarded socket. A binary frame reaches the policy as a refusal, without its payload.
 *
 * @category models
 */
export interface SocketPeer<E = string> {
  readonly send: (data: string | Buffer) => void
  readonly close: (event: { readonly code: number; readonly reason?: string }) => Effect.Effect<void, E>
  readonly onClose: (listener: (code: number, reason: string) => void) => void
  readonly onMessage: (listener: (data: string | Buffer) => void) => void
}

/**
 * A document's socket request and the events the recorder can deliver to that document.
 *
 * @category models
 */
export interface PageSocket extends SocketPeer<never> {
  readonly frame: Frame
  readonly id: string
  readonly url: string
  readonly protocols: ReadonlyArray<string>
  readonly opened: (negotiated: { readonly protocol: string; readonly extensions: string }) => void
  readonly failed: () => void
  readonly ended: (event: { readonly code: number; readonly reason: string; readonly clean: boolean }) => void
  readonly active: () => boolean
}

/**
 * Install one binding before the context goes online. Capture can replace the refusal handler before navigation.
 *
 * @category services
 */
export interface PageSocketsShape {
  readonly install: (input: {
    readonly context: BrowserContext
    readonly handle: (page: PageSocket) => Effect.Effect<void>
  }) => Effect.Effect<void, string>
}

/**
 * The document bridge shared by capture, read-only recording and guarded tests.
 *
 * @category services
 */
export class PageSockets extends Context.Service<PageSockets, PageSocketsShape>()($I.id("PageSockets")) {}
