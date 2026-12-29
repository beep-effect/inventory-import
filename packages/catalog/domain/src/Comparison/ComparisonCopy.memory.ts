/**
 * `ComparisonCopy` in memory. One state holds each organization's build and its published marker, and each write is
 * one step from a state to the next, as it is one transaction in PostgreSQL.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"
import * as Digest from "effect/crypto/Digest"

import { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import type { ComparisonGenerationId } from "@inventory/catalog-contract/Comparison/values/ComparisonGenerationId.id"
import { CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { OrganizationId } from "@inventory/kernel/Ids"

import { cutOf } from "../internal/cutOf.ts"
import { idPage } from "../internal/idPage.ts"
import type { ComparisonCopyShape } from "./ComparisonCopy.port.ts"
import { ComparisonCopy } from "./ComparisonCopy.port.ts"
import type { UnreadableItem } from "./UnreadableItem.rejection.ts"
import type { ApplyOutcome } from "./values/ApplyOutcome.value.ts"
import { CopyProgress, CopyStanding } from "./values/CopyProgress.value.ts"

/** The build that takes an organization's changes, its items by SKU, and the marker published last. */
interface Build {
  readonly progress: CopyProgress
  readonly items: HashMap.HashMap<string, ItemFields>
  readonly published: O.Option<CoverageMarker>
}

type Builds = HashMap.HashMap<OrganizationId, Build>

/** The build's place after a step: where it stands, and what it is doing. */
const moved = (input: {
  readonly progress: CopyProgress
  readonly position: CopyProgress["position"]
  readonly standing: CopyProgress["standing"]
}): CopyProgress =>
  CopyProgress.make(Struct.assign(input.progress, { position: input.position, standing: input.standing }))

const itemsAfter = (input: { readonly items: Build["items"]; readonly change: ComparisonChange }): Build["items"] =>
  ComparisonChange.match(input.change, {
    Upsert: ({ fields }) => HashMap.set(input.items, fields.sku, ItemFields.make(fields)),
    Delete: ({ sku }) => HashMap.remove(input.items, sku)
  })

/** What becomes of the change on this build. */
const outcomeOn = ({
  progress,
  generation,
  change
}: {
  readonly progress: CopyProgress
  readonly generation: ComparisonGenerationId
  readonly change: ComparisonChange
}): ApplyOutcome => {
  if (progress.generation !== generation || progress.standing === "Filling") {
    return "Superseded"
  }
  if (change.position <= progress.position) {
    return "AlreadyHeld"
  }
  return change.previousPosition === progress.position ? "Applied" : "Gap"
}

/** The place a build or a marker names. */
const headOf = (at: Omit<ScopeHead, "brand">): ScopeHead =>
  ScopeHead.make(Struct.pick(at, ["organizationId", "source", "position"]))

/** Whether the marker may be published over this build: it is full, and stands where the marker was checked. */
const publishable = ({ progress, marker }: { readonly progress: CopyProgress; readonly marker: CoverageMarker }) =>
  progress.standing !== "Filling" &&
  progress.generation === marker.generation &&
  Eq.equals(headOf(progress), headOf(marker.cut))

/**
 * `ComparisonCopy` in memory.
 *
 * @category layers
 */
export const ComparisonCopyMemory: Layer.Layer<ComparisonCopy, never, Digest.Digest> = Layer.effect(
  ComparisonCopy,
  Effect.gen(function* () {
    const digest = yield* Digest.Digest
    const ref = yield* Ref.make<Builds>(HashMap.empty())

    const buildOf = (organizationId: OrganizationId) => Effect.map(Ref.get(ref), HashMap.get(organizationId))

    /** One step on the organization's build when it passes the check; says whether it did. */
    const stepWhen = (input: {
      readonly organizationId: OrganizationId
      readonly when: (build: Build) => boolean
      readonly next: (build: Build) => Build
    }): Effect.Effect<boolean> =>
      Ref.modify(ref, (builds) =>
        HashMap.get(builds, input.organizationId).pipe(
          O.filter(input.when),
          O.match({
            onNone: () => Tuple.make(false, builds),
            onSome: (build) => Tuple.make(true, HashMap.set(builds, input.organizationId, input.next(build)))
          })
        )
      )

    const organizations: ComparisonCopyShape["organizations"] = ({ after, take }) =>
      ref.pipe(
        Ref.get,
        Effect.map((builds) => idPage({ held: builds, after, take }))
      )

    const progress: ComparisonCopyShape["progress"] = (organizationId) =>
      Effect.map(buildOf(organizationId), O.map(Struct.get("progress")))

    const begin: ComparisonCopyShape["begin"] = ({ generation, head }) =>
      Ref.update(ref, (builds) =>
        HashMap.set(builds, head.organizationId, {
          progress: CopyProgress.make(Struct.assign(head, { generation, standing: CopyStanding.Enum.Filling })),
          items: HashMap.empty<string, ItemFields>(),
          published: O.flatMap(HashMap.get(builds, head.organizationId), Struct.get("published"))
        })
      )

    const fill: ComparisonCopyShape["fill"] = ({ organizationId, generation, items, last }) =>
      stepWhen({
        organizationId,
        when: (build) => build.progress.generation === generation && build.progress.standing === "Filling",
        next: (build) => ({
          progress: moved({
            progress: build.progress,
            position: build.progress.position,
            standing: last ? "Replaying" : "Filling"
          }),
          items: HashMap.setMany(
            build.items,
            A.map(items, (item) => Tuple.make(item.sku, item))
          ),
          published: build.published
        })
      })

    const apply: ComparisonCopyShape["apply"] = ({ generation, change }) =>
      Ref.modify(ref, (builds): readonly [ApplyOutcome, Builds] =>
        builds.pipe(
          HashMap.get(change.organizationId),
          O.match({
            onNone: () => Tuple.make("Superseded", builds),
            onSome: ({ progress: at, items, published: marker }) => {
              const outcome = outcomeOn({ progress: at, generation, change })
              const next: Build = {
                progress: moved({ progress: at, position: change.position, standing: at.standing }),
                items: itemsAfter({ items, change }),
                published: marker
              }
              return Tuple.make(
                outcome,
                outcome === "Applied" ? HashMap.set(builds, change.organizationId, next) : builds
              )
            }
          })
        )
      )

    const contents: ComparisonCopyShape["contents"] = Effect.fn("ComparisonCopy.contents")(
      function* (organizationId): Effect.fn.Return<O.Option<CoverageMarker>, UnreadableItem> {
        const build = yield* buildOf(organizationId)
        if (O.isNone(build) || build.value.progress.standing === "Filling") {
          return O.none()
        }
        const items = build.value.items.pipe(HashMap.values, A.fromIterable)
        const cut = yield* cutOf({ digest, head: headOf(build.value.progress), items })
        return O.some(CoverageMarker.make({ generation: build.value.progress.generation, cut }))
      }
    )

    const publish: ComparisonCopyShape["publish"] = (marker) =>
      stepWhen({
        organizationId: marker.cut.organizationId,
        when: (build) => publishable({ progress: build.progress, marker }),
        next: (build) => ({
          progress: moved({ progress: build.progress, position: build.progress.position, standing: "Published" }),
          items: build.items,
          published: O.some(marker)
        })
      })

    const published: ComparisonCopyShape["published"] = (organizationId) =>
      Effect.map(buildOf(organizationId), O.flatMap(Struct.get("published")))

    const drop: ComparisonCopyShape["drop"] = (organizationId) => Ref.update(ref, HashMap.remove(organizationId))

    return ComparisonCopy.of({
      organizations,
      progress,
      begin,
      fill,
      apply,
      contents,
      publish,
      published,
      drop
    })
  })
)
