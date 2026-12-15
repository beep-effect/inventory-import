/**
 * The usage model as the model's Worker hosts it: the model's Layer with its views' `validate`, and its two Apis, which
 * the Worker's `fetch` serves at usage's two addresses, `/usage/member` and `/usage/server` (`Model.route.ts`). Both are written against whatever
 * platform and session they are given, so the Worker gives them Durable Objects and its session, and a test gives them
 * `Domain.InMemory` and a test session, and nothing else changes (the library's hosting reference:
 * `@alchemy.run/domain/skills/alchemy-domain/references/hosting.md`). The one thing not to break: `TakeCall` is served
 * at the server address only, and the member address serves no command.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { AllowanceDaysLive } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
import { AllowanceTodayLive } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { Usage } from "@inventory/usage-domain/Usage.model"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import type { ServedApis } from "./Model.route.ts"

/**
 * How the Worker hosts the usage model, apart from its handlers.
 *
 * **Details**
 *
 * - `legacyData: false` (host-12): nothing was hosted before Domain version 0 in this Worker, so the model takes over
 *   no earlier Durable Object class; its classes are its own (`Usage.AllowanceAggregate`) and claim no former name,
 *   as decision 37 ("Start empty") says of the data.
 * - `lazy` (host-11): `AllowanceToday` and `AllowanceDays` each read one aggregate, the allowance, and are keyed by
 *   it, so each key reads its own allowance's history the first time it is read, and a deploy that adds one, or bumps
 *   its `version`, waits on no backfill for it. `DaysToClose`, the cron's list keyed by one value, is filled by the
 *   deploy. A view over several sources or keyed otherwise could not be named here: the model's Layer dies
 *   with `LazyViewNeedsOneSource` (`@alchemy.run/domain/src/Model.ts`), and the deploy fills such a view.
 * - `telemetry` (host-05, host-13): a span for every event a view applies, on purpose: the allowance's view applies
 *   one event a model call. The catalog's views, which apply one event a row of a group act, are the ones to turn off
 *   when the catalog is hosted (move 3).
 *
 * @category constants
 */
export const usageLayerOptions = {
  legacyData: false,
  lazy: ["AllowanceToday", "AllowanceDays"],
  telemetry: { views: true }
} as const

/**
 * Who may read each of the usage model's served views: any member of the organization its count (`AllowanceToday`),
 * an admin of it its closed days (`AllowanceDays`), each reading the member record through the kernel's `SessionLookup`.
 *
 * @category layers
 */
export const UsageReads = Layer.merge(AllowanceTodayLive, AllowanceDaysLive)

/**
 * The usage model hosted, on the platform provided to it, its views' `validate` reading the member record through the
 * kernel's `SessionLookup` the Worker gives it. Its commands, events and reads are traced and counted by the library
 * itself (`Domain.send`, `Domain.decide`, `domain.commands` and the rest, `@alchemy.run/domain/src/Telemetry.layer.ts`),
 * into whatever exporter the Worker is given (`Telemetry.layer.ts`).
 *
 * @category layers
 */
export const UsageHosted = Usage.layer(UsageReads, usageLayerOptions)

/**
 * The usage model's two Apis as the Worker serves them: the member's (`AllowanceToday`, `AllowanceDays` for an admin,
 * no command) at
 * `/usage/member` and the server's (`TakeCall`, no read) at `/usage/server`. Resolved once, when the Worker starts.
 *
 * @category programs
 */
export const usageServed = Effect.gen(function* () {
  const member = yield* UsageMemberApi
  const server = yield* UsageServerApi
  const served: ServedApis = { member, server }
  return served
})
