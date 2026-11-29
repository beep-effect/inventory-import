/**
 * The usage model as the model's Worker hosts it: the model's Layer with its view's `validate`, and the Worker's
 * `fetch` that serves its two Apis, each at its own prefix (`Model.route.ts`). Both are written against whatever
 * platform and session they are given, so the Worker gives them Durable Objects and its session, and a test gives them
 * `Domain.InMemory` and a test session, and nothing else changes (the library's hosting reference:
 * `@alchemy.run/domain/skills/alchemy-domain/references/hosting.md`). The one thing not to break: `TakeCall` is served
 * under the server prefix only, and the member prefix serves no command.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { AllowanceTodayLive } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { Usage } from "@inventory/usage-domain/Usage.model"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { routeByPrefix } from "./Model.route.ts"

/**
 * How the Worker hosts the usage model, apart from its handlers:
 *
 * - `legacyData: false` (host-12): nothing was hosted before Domain version 0 in this Worker, so the model takes over
 *   no earlier Durable Object class; its classes are its own (`Usage.AllowanceAggregate`) and claim no former name,
 *   as decision 37 ("Start empty") says of the data.
 * - `lazy` (host-11): `AllowanceToday` reads one aggregate, the allowance, and is keyed by it, so each key reads its
 *   own allowance's history the first time it is read, and a deploy that adds it, or bumps its `version`, waits on no
 *   backfill for it. A view over several sources or keyed otherwise could not be named here: the model's Layer dies
 *   with `LazyViewNeedsOneSource` (`@alchemy.run/domain/src/Model.ts`), and the deploy fills such a view.
 * - `telemetry` (host-05, host-13): a span for every event a view applies, on purpose: the allowance's view applies
 *   one event a model call. The catalog's views, which apply one event a row of a group act, are the ones to turn off
 *   when the catalog is hosted (move 3).
 */
export const usageLayerOptions = {
  legacyData: false,
  lazy: ["AllowanceToday"],
  telemetry: { views: true }
} as const

/**
 * The usage model hosted, on the platform provided to it, its view's `validate` reading the member record through the
 * kernel's `SessionLookup` the Worker gives it. Its commands, events and reads are traced and counted by the library
 * itself (`Domain.send`, `Domain.decide`, `domain.commands` and the rest, `@alchemy.run/domain/src/Telemetry.layer.ts`),
 * into whatever exporter the Worker is given (`Telemetry.layer.ts`).
 */
export const UsageHosted = Usage.layer(AllowanceTodayLive, usageLayerOptions)

/**
 * What the Worker answers for the usage model: its `fetch`, with the member's Api (`AllowanceToday`, no command)
 * under the member prefix and the server's (`TakeCall`, no read) under the server prefix. Resolved once, when the
 * Worker starts.
 */
export const usageWorker = Effect.gen(function* () {
  const member = yield* UsageMemberApi
  const server = yield* UsageServerApi
  return { fetch: routeByPrefix({ member, server }) }
})
