/**
 * The single seam for identity: the middleware that resolves the acting member and provides `CurrentActor` to every
 * endpoint it is attached to. The app chooses its implementation (the session cookie in the Worker, a header in
 * tests); handlers do not know which one is in place.
 *
 * @packageDocumentation
 */

import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import { NotSignedIn } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"

import { StorageUnavailable } from "./Storage.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * Resolves the acting member and provides `CurrentActor`, or fails with `NotSignedIn` (401), or with `StorageUnavailable` (503) when the session could not be read.
 *
 * @category middleware
 */
export class Identity extends HttpApiMiddleware.Service<
  Identity,
  { readonly provides: CurrentActor; readonly requires: never }
>()($I.id("Identity"), { error: [NotSignedIn, StorageUnavailable] }) {}
