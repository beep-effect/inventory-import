/**
 * Old commands, socket attachments and scheduled jobs must resolve the registered actor.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"

import * as RequestContext from "alchemy/RequestContext"

import { CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"

const key = "@inventory/catalog-domain/Actor/CurrentActor"
const actor = { name: "Ana", organizationId: "org_prairie", memberId: "ana", role: "editor" }
const meta = { context: R.singleton(key, actor) }
const attachment = { subscription: { context: R.singleton(key, actor) } }
const job = { meta: { context: R.singleton(key, actor) } }

it.effect(
  "restores the historical actor from every persisted carrier",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RequestContext.RequestContextError> {
    expect(CurrentActor.key).toBe(key)
    for (const payload of [meta.context, attachment.subscription.context, job.meta.context]) {
      const restored = yield* RequestContext.restore(payload)
      const current = Context.getUnsafe(restored, CurrentActor)
      expect(current.memberId).toBe(actor.memberId)
      const captured = yield* RequestContext.capture.pipe(Effect.provideService(CurrentActor, current))
      expect(captured[key]).toEqual(actor)
    }
  })
)
