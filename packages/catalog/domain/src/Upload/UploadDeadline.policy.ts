/**
 * Arms the deadline of every upload when it begins: one scheduled `ExpireUpload`, due an hour after `UploadBegun`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Schedule from "effect/Schedule"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"

import { abandonedAfter } from "../Staging/Upload.rules.ts"
import { $I } from "../internal/identity.ts"
import { Upload } from "./Upload.aggregate.ts"
import * as ExpireUpload from "./commands/ExpireUpload.command.ts"
import * as UploadBegun from "./events/UploadBegun.event.ts"

/**
 * End every upload nobody finishes or cancels, an hour after it began
 *
 * **Details**
 *
 * Every begun upload gets one deadline, named `expire:<id>` on its own instance. An upload that was finished or
 * cancelled first is left as it ended: `ExpireUpload` records nothing there, so nothing is unscheduled.
 *
 * @category models
 */
export class UploadDeadline extends Domain.Policy(
  "UploadDeadline",
  { from: Upload, on: [UploadBegun.Event] },
  $I.named("UploadDeadline", { description: "End every upload nobody finishes or cancels, an hour after it began" })
) {}

/**
 * Schedules the upload's `ExpireUpload`, acting as no one: the command asks for no session and names no member.
 *
 * **Details**
 *
 * The deadline is counted from when the policy runs for `UploadBegun`, `abandonedAfter` later. A redelivery of the
 * same event schedules under the same id, so one deadline is armed however often the policy runs.
 *
 * @category layers
 */
export const UploadDeadlineLive = UploadDeadline.toLayer(
  Effect.gen(function* () {
    const uploads = yield* Upload
    return Effect.fn("UploadDeadline.arm")(function* ({
      source
    }: TriggerOf<typeof UploadDeadline>): Effect.fn.Return<void> {
      yield* uploads.schedule(ExpireUpload.Command.make({ uploadId: source.id }), {
        after: abandonedAfter,
        commandId: `expire:${source.id}`
      })
    })
  }),
  // A schedule that dies (the host's storage not reached) is tried three times more, 200 ms, 400 ms and 800 ms apart,
  // before the platform's redelivery. The deadline is named, so a try that did arm it and died after arms nothing twice.
  { retry: Schedule.max([Schedule.exponential("200 millis"), Schedule.recurs(3)]) }
)
