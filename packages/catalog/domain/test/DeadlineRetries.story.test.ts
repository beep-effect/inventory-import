/**
 * The scheduler can be unavailable when a press commits. Let the first two attempts die and pass the third
 * through to the memory host. Each deadline must still fire once, under the same command ID on every try.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import type { StoryFailure } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as SuggestionPassEnded from "@inventory/catalog-domain/Import/events/SuggestionPassEnded.event"
import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
import { abandonedAfter } from "@inventory/catalog-domain/Staging/Upload.rules"
import { passEndsAfter } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { PassOutcome, PassOutcomeText } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import * as BeginUpload from "@inventory/catalog-domain/Upload/commands/BeginUpload.command"
import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"
import * as UploadExpired from "@inventory/catalog-domain/Upload/events/UploadExpired.event"
import { Invariant } from "@inventory/kernel/Invariant"

import { SuggestionDeadline, SuggestionDeadlineLive } from "../src/Suggestion/SuggestionDeadline.policy.ts"
import { UploadDeadline, UploadDeadlineLive } from "../src/Upload/UploadDeadline.policy.ts"
import { columnsByHeading } from "./columnTexts.ts"

class UploadSchedule extends Domain.Model("UploadSchedule", { aggregates: [Upload], policies: [UploadDeadline] }) {}
class PassSchedule extends Domain.Model("PassSchedule", { aggregates: [Import], policies: [SuggestionDeadline] }) {}

const id = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
const organizationId = "org_prairie"
const ana = Actor.make({ organizationId, memberId: "ana", name: "Ana", role: "editor", agent: O.none() })

// Advance retry delays while the story runs. Story.advance controls the durable deadline separately.
const runWithRetries = (story: Effect.Effect<void, StoryFailure>) =>
  story.pipe(Effect.raceFirst(Effect.forever(TestClock.adjust("1 second"))))

const failTwice = (attempts: Ref.Ref<ReadonlyArray<string>>) => (commandId: string) =>
  Ref.updateAndGet(attempts, A.append(commandId)).pipe(
    Effect.flatMap((ids) =>
      ids.length <= 2 ? Effect.die(Invariant.make({ message: "scheduler unavailable" })) : Effect.void
    )
  )

it.effect(
  "UploadDeadline retries scheduling and the upload expires once",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const attempts = yield* Ref.make<ReadonlyArray<string>>([])
    const layer = UploadDeadlineLive.pipe(
      Layer.updateService(Upload, (uploads) => {
        const schedule: typeof uploads.schedule = (command, options) => {
          assertDefined(options.commandId)
          return failTwice(attempts)(options.commandId).pipe(Effect.andThen(uploads.schedule(command, options)))
        }
        return Struct.assign(uploads, { schedule })
      })
    )
    const upload = Upload.ref(id)
    yield* runWithRetries(
      Story.make(UploadSchedule, { layer })(
        Story.provide(CurrentActor, ana),
        Story.when(BeginUpload.Command.make({ uploadId: id, rows: 3, pieces: 1 })),
        Story.then(upload, UploadBegun.Event.make({ organizationId, by: ana.memberId, rows: 3, pieces: 1 })),
        Story.advance(Duration.toMillis(abandonedAfter)),
        Story.then(upload, UploadExpired.Event.make({ organizationId })),
        Story.advance(Duration.toMillis(abandonedAfter)),
        Story.then(upload)
      )
    )
    const commandIds = yield* Ref.get(attempts)
    expect(commandIds).toEqual(["expire", "expire", "expire"])
  })
)

it.effect(
  "SuggestionDeadline retries scheduling and ends the unanswered pass once",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const attempts = yield* Ref.make<ReadonlyArray<string>>([])
    const layer = SuggestionDeadlineLive.pipe(
      Layer.updateService(Import, (imports) => {
        const schedule: typeof imports.schedule = (command, options) => {
          assertDefined(options.commandId)
          return failTwice(attempts)(options.commandId).pipe(Effect.andThen(imports.schedule(command, options)))
        }
        return Struct.assign(imports, { schedule })
      })
    )
    const life = Import.ref(id)
    const outcome = O.getOrThrow(S.encodeOption(PassOutcomeText)(PassOutcome.cases.Failed.make({})))
    yield* runWithRetries(
      Story.make(PassSchedule, { layer })(
        Story.provide(CurrentActor, ana),
        Story.given(
          life,
          ImportStaged.Event.make({
            organizationId,
            fileName: "items.csv",
            rows: 3,
            columns: columnsByHeading,
            by: ana.memberId
          })
        ),
        Story.when(RecordSuggestion.Command.make({ importId: id })),
        Story.then(
          life,
          SuggestionRecorded.Event.make({
            by: ana.memberId,
            agent: O.none(),
            byName: O.some(ana.name),
            role: O.some("editor"),
            pass: 1,
            opening: 0
          })
        ),
        Story.advance(passEndsAfter),
        Story.then(life, SuggestionPassEnded.Event.make({ pass: 1, by: ana.memberId, outcome })),
        Story.advance(passEndsAfter),
        Story.then(life)
      )
    )
    const commandIds = yield* Ref.get(attempts)
    expect(commandIds).toEqual(["suggestion-pass", "suggestion-pass", "suggestion-pass"])
  })
)
