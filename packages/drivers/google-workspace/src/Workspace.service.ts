/**
 * The host supplies an HTTP client and a synthetic delegated identity to {@link Workspace.testLayer}.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as HttpClient from "effect/http/HttpClient"

import type { ReadFailed } from "./Workspace.errors.ts"
import type { Page, Progress, Scope } from "./Workspace.schema.ts"
import { $I } from "./internal/identity.ts"
import { reader } from "./internal/reader.ts"

/** Read one atomic page at a time.
 * @category services
 */
export interface WorkspaceShape {
  /** Start with None. Pass the next position from the last accepted {@link Page}, or repeat an input to replay.
   * @see {@link ReadFailed} for when to keep the last acknowledged position
   */
  readonly read: (position: O.Option<Redacted.Redacted<Progress>>) => Effect.Effect<Page, ReadFailed>
}

/** Read-only access to direct native Docs under a single parent.
 * @see {@link Workspace.testLayer} for an offline reader with a supplied HTTP client
 * @category services
 */
export class Workspace extends Context.Service<Workspace, WorkspaceShape>()($I.id("Workspace")) {
  /** No default network client or credential discovery.
   * @see {@link Scope} for the delegated identity and permitted folder
   */
  static readonly testLayer = (scope: Scope) =>
    Layer.effect(
      Workspace,
      Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient
        const read: WorkspaceShape["read"] = reader({ scope, client })
        return Workspace.of({ read })
      })
    )
}
