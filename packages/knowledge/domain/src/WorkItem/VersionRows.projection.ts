/**
 * Record one publication history per organization and step.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"
import type * as Projection from "@alchemy.run/domain/Projection"

import { $I } from "../internal/identity.ts"
import { writeBatch } from "../internal/rowStore.ts"
import { VersionRows } from "./VersionRows.port.ts"
import { WorkItem } from "./WorkItem.aggregate.ts"
import type { WorkItemState } from "./WorkItem.state.ts"
import { Unpublished } from "./WorkItem.state.ts"
import * as PublicationVersionPublished from "./events/PublicationVersionPublished.event.ts"
import * as PublicationWithdrawn from "./events/PublicationWithdrawn.event.ts"

/**
 * Record one publication history per organization and step.
 *
 * @category models
 */
export class VersionRowsProjection extends Domain.Projection(
  "VersionRowsProjection",
  {
    from: [WorkItem],
    key: WorkItem,
    on: [PublicationVersionPublished.Event, PublicationWithdrawn.Event]
  },
  $I.named("VersionRowsProjection", { description: "Record one publication history per organization and step." })
) {}

const VersionRowsEvent = S.Union(VersionRowsProjection.definition.on).pipe(S.toTaggedUnion("_tag"))

type Input = Projection.InputOf<typeof VersionRowsProjection>
const change =
  ({ event, envelope }: Input) =>
  (previous: O.Option<WorkItemState>): WorkItemState => {
    const state = O.isSome(previous) ? previous.value : Unpublished.make({})
    return VersionRowsEvent.guards.PublicationVersionPublished(event)
      ? PublicationVersionPublished.evolve({ state, event, envelope })
      : PublicationWithdrawn.evolve({ state, event, envelope })
  }

/**
 * Apply each event once in stream order.
 *
 * @category layers
 */
export const VersionRowsLive = VersionRowsProjection.toLayer(
  Effect.gen(function* () {
    const store = yield* VersionRows
    // Organization departure sweeps the rows and markers together after every model has settled.
    return { write: writeBatch(store)(change), rewrite: () => Effect.void }
  })
)
