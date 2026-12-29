/**
 * An upload as a record of its own, on the memory host: each of its commands taken and each refusal, the deadline with
 * the clock moved, and the staging that finishes the upload and stages its import together. A story fails on any event
 * it did not state, so "nothing recorded" is said by a `then` with no event. The one thing not to break: these are
 * stories, which say that each valid act is taken and each refusal given; what must never happen is the proofs'
 * (`Upload.prove.test.ts`, `Staging.prove.test.ts`).
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import type * as Policy from "@alchemy.run/domain/Policy"
import { Story } from "@alchemy.run/domain/Story"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import { AlreadyStaged } from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { abandonedAfter } from "@inventory/catalog-domain/Staging/Upload.rules"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import { NotUploading, UploadEnded } from "@inventory/catalog-domain/Upload/Upload.rejection"
import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
import * as BeginUpload from "@inventory/catalog-domain/Upload/commands/BeginUpload.command"
import { AlreadyBegun } from "@inventory/catalog-domain/Upload/commands/BeginUpload.command"
import * as DiscardUpload from "@inventory/catalog-domain/Upload/commands/DiscardUpload.command"
import * as ExpireUpload from "@inventory/catalog-domain/Upload/commands/ExpireUpload.command"
import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"
import * as UploadDiscarded from "@inventory/catalog-domain/Upload/events/UploadDiscarded.event"
import * as UploadExpired from "@inventory/catalog-domain/Upload/events/UploadExpired.event"
import * as UploadFinished from "@inventory/catalog-domain/Upload/events/UploadFinished.event"

import { UploadDeadline, UploadDeadlineLive } from "../src/Upload/UploadDeadline.policy.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { CatalogHandlersAnyone } from "./session.ts"

const story = Story.make(Catalog, { layer: CatalogHandlersAnyone })
const id = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
const upload = Upload.ref(id)
const life = Import.ref(id)

const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})
// Another editor of the same organization: an upload is its starter's alone.
const dana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "dana",
  name: "Dana",
  role: "editor",
  agent: O.none()
})
const anaViewer: Actor = Actor.make(Struct.assign(ana, { role: "viewer" } as const))
// An admin of another organization: a role is no key to an organization's uploads.
const oli: Actor = Actor.make({
  organizationId: "org_other",
  memberId: "oli",
  name: "Oli",
  role: "admin",
  agent: O.none()
})

const begin = BeginUpload.Command.make({ uploadId: id, rows: 200, pieces: 2 })
const begun = UploadBegun.Event.make({ organizationId: "org_prairie", by: "ana", rows: 200, pieces: 2 })
const discard = DiscardUpload.Command.make({ uploadId: id })
const expire = ExpireUpload.Command.make({ uploadId: id })
const stage = StageImport.Command.make({ importId: id, fileName: "items.csv", rows: 200, columns: columnsByHeading })
const staged = ImportStaged.Event.make({
  organizationId: "org_prairie",
  fileName: "items.csv",
  rows: 200,
  columns: columnsByHeading,
  by: "ana"
})
const finished = UploadFinished.Event.make({ by: "ana" })
const expired = UploadExpired.Event.make({ organizationId: "org_prairie" })

// The deadline, in milliseconds: an hour after the upload began.
const hour = Duration.toMillis(abandonedAfter)
const minute = Duration.toMillis(Duration.minutes(1))

// The name the policy arms an upload's deadline under, on the upload's own instance.
const deadlineName = "expire"

// `UploadDeadline` as the catalog writes it, armed twice in one run for each `UploadBegun` (the second arming replaces
// the first under the same name), then the upload's one named deadline cancelled once. A second deadline armed under
// another name would still end the upload at the hour, and a cancelling that finds no deadline under the name dies,
// failing the story on the policy's defect.
const armedTwiceThenCancelled = UploadDeadline.toLayer(
  Effect.gen(function* () {
    const arm = yield* UploadDeadline
    const uploads = yield* Upload
    const twice: Policy.Handler<Policy.TriggerOf<typeof UploadDeadline>> = (trigger) =>
      arm(trigger).pipe(
        Effect.andThen(arm(trigger)),
        Effect.andThen(uploads.unschedule(trigger.source, deadlineName)),
        Effect.orDie
      )
    return twice
  })
).pipe(Layer.provide(UploadDeadlineLive))
const storyArmedTwice = Story.make(Catalog, { layer: Layer.mergeAll(CatalogHandlersAnyone, armedTwiceThenCancelled) })

// ---- begin
it.effect("a viewer may not begin an upload; an editor begins it, once, in their own organization and name", () =>
  story(
    Story.provide(CurrentActor, anaViewer),
    Story.when(begin),
    Story.rejected(NotPermitted.make({ required: "editor" })),
    Story.provide(CurrentActor, ana),
    Story.when(begin),
    Story.then(upload, begun),
    Story.state(upload, (state) =>
      expect(state).toEqual(
        UploadState.Uploading.make({ organizationId: "org_prairie", by: "ana", rows: 200, pieces: 2 })
      )
    ),
    Story.when(begin),
    Story.rejected(AlreadyBegun.make({})),
    // Anyone else who names the id learns only that it is taken.
    Story.provide(CurrentActor, oli),
    Story.when(begin),
    Story.rejected(AlreadyBegun.make({})),
    Story.then(upload)
  )
)
it.effect("a begin sent again under the same command id records one beginning", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(begin, { commandId: `upload:${id}` }),
    Story.then(upload, begun),
    Story.when(begin, { commandId: `upload:${id}` }),
    Story.then(upload)
  )
)

// ---- cancel
it.effect(
  "only its starter cancels an upload, once: a viewer, another member and another organization are refused",
  () =>
    story(
      Story.given(upload, begun),
      Story.provide(CurrentActor, anaViewer),
      Story.when(discard),
      Story.rejected(NotPermitted.make({ required: "editor" })),
      Story.provide(CurrentActor, dana),
      Story.when(discard),
      Story.rejected(NotUploading.make({})),
      Story.provide(CurrentActor, oli),
      Story.when(discard),
      Story.rejected(NotUploading.make({})),
      Story.then(upload),
      Story.provide(CurrentActor, ana),
      Story.when(discard, { commandId: `discard:${id}` }),
      Story.then(upload, UploadDiscarded.Event.make({ by: "ana" })),
      Story.state(upload, (state) =>
        expect(state).toEqual(UploadState.Discarded.make({ organizationId: "org_prairie", by: "ana" }))
      ),
      Story.when(discard),
      Story.rejected(NotUploading.make({})),
      // A cancelled upload is not begun again, and is not staged. Its starter is told how it ended, a colleague and
      // another organization are not.
      Story.when(begin),
      Story.rejected(UploadEnded.make({ stands: "Discarded" })),
      Story.provide(CurrentActor, dana),
      Story.when(begin),
      Story.rejected(AlreadyBegun.make({})),
      Story.provide(CurrentActor, oli),
      Story.when(begin),
      Story.rejected(AlreadyBegun.make({})),
      Story.provide(CurrentActor, ana),
      Story.when(stage),
      Story.rejected(NotUploading.make({})),
      Story.then(upload),
      Story.then(life)
    )
)
it.effect("an upload nobody began is not cancelled", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(discard),
    Story.rejected(NotUploading.make({})),
    Story.then(upload)
  )
)

// ---- the deadline
it.effect("an unfinished upload ends 60 minutes after it began, and not a millisecond earlier", () =>
  story(
    Story.clock("2026-11-29T09:00:00.000Z"),
    Story.provide(CurrentActor, ana),
    Story.when(begin),
    Story.then(upload, begun),
    Story.advance(hour - 1),
    Story.then(upload),
    Story.advance(1),
    Story.then(upload, expired),
    Story.state(upload, (state) =>
      expect(state).toEqual(UploadState.Expired.make({ organizationId: "org_prairie", by: "ana" }))
    ),
    // An upload that ended at its deadline is neither staged nor cancelled, and is not begun again.
    Story.when(stage),
    Story.rejected(NotUploading.make({})),
    Story.when(discard),
    Story.rejected(NotUploading.make({})),
    Story.when(begin),
    Story.rejected(UploadEnded.make({ stands: "Expired" })),
    Story.then(upload),
    Story.then(life)
  )
)
it.effect("an upload finished at minute 59 is left as it ended when its deadline comes", () =>
  story(
    Story.clock("2026-11-29T09:00:00.000Z"),
    Story.provide(CurrentActor, ana),
    Story.when(begin),
    Story.then(upload, begun),
    Story.advance(59 * minute),
    Story.when(stage),
    Story.then(upload, finished),
    Story.then(life, staged),
    Story.when(begin),
    Story.rejected(UploadEnded.make({ stands: "Finished" })),
    Story.then(upload),
    Story.advance(minute),
    Story.then(upload),
    Story.then(life),
    Story.state(upload, (state) =>
      expect(state).toEqual(UploadState.Finished.make({ organizationId: "org_prairie", by: "ana" }))
    )
  )
)
it.effect("an upload cancelled at minute 59 is left as it ended when its deadline comes", () =>
  story(
    Story.clock("2026-11-29T09:00:00.000Z"),
    Story.provide(CurrentActor, ana),
    Story.when(begin),
    Story.then(upload, begun),
    Story.advance(59 * minute),
    Story.when(discard),
    Story.then(upload, UploadDiscarded.Event.make({ by: "ana" })),
    Story.advance(minute),
    Story.then(upload)
  )
)
it.effect("the deadline's policy run twice for one beginning arms one deadline, which one cancelling ends", () =>
  storyArmedTwice(
    Story.clock("2026-11-29T09:00:00.000Z"),
    Story.provide(CurrentActor, ana),
    Story.when(begin),
    Story.then(upload, begun),
    // Both runs armed the one deadline, and it was cancelled once: nothing is left to end the upload.
    Story.advance(hour),
    Story.then(upload),
    Story.state(upload, (state) =>
      expect(state).toEqual(
        UploadState.Uploading.make({ organizationId: "org_prairie", by: "ana", rows: 200, pieces: 2 })
      )
    )
  )
)
it.effect("the deadline's command records nothing on an upload nobody began, a finished one or a cancelled one", () =>
  story(
    Story.when(expire),
    Story.then(upload),
    Story.given(upload, begun, finished),
    Story.when(expire),
    Story.then(upload)
  )
)
it.effect("the deadline's command asks for no one: sent with nobody acting, it ends an upload on its way", () =>
  story(Story.given(upload, begun), Story.when(expire), Story.then(upload, expired))
)

// ---- staging
it.effect("a staging finishes the upload and stages its import together, once", () =>
  story(
    Story.given(upload, begun),
    Story.provide(CurrentActor, ana),
    Story.when(stage),
    Story.then(upload, finished),
    Story.then(life, staged),
    Story.when(stage),
    Story.rejected(AlreadyStaged.make({})),
    Story.then(upload),
    Story.then(life)
  )
)
it.effect("a staging with no upload on its way for its sender records nothing on the upload or the import", () =>
  story(
    // Nobody began it.
    Story.provide(CurrentActor, ana),
    Story.when(stage),
    Story.rejected(NotUploading.make({})),
    Story.given(upload, begun),
    // A viewer, another member of the organization, and an admin of another organization.
    Story.provide(CurrentActor, anaViewer),
    Story.when(stage),
    Story.rejected(NotPermitted.make({ required: "editor" })),
    Story.provide(CurrentActor, dana),
    Story.when(stage),
    Story.rejected(NotUploading.make({})),
    Story.provide(CurrentActor, oli),
    Story.when(stage),
    Story.rejected(NotUploading.make({})),
    Story.then(upload),
    Story.then(life)
  )
)
