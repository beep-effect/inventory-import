/**
 * Works out the suggestions one press asked for, in durable steps, and tells the import when it has ended.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Activity from "effect/workflow/Activity"
import type * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"
import {
  Suggestion,
  storedSuggestion,
  suggestionField
} from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { SuggestionBy } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { SuggestionScore } from "@inventory/catalog-contract/Suggestion/values/SuggestionScore.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { ownValue } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { Actor, actingAs } from "../Actor/Actor.context.ts"
import { CallAllowance } from "../Answer/CallAllowance.external.ts"
import { AllowanceAnswer } from "../Answer/values/AllowanceAnswer.value.ts"
import { reviewDraft } from "../Draft/DraftReview.rules.ts"
import { DraftStore } from "../Draft/DraftStore.port.ts"
import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as EndSuggestionPass from "../Import/commands/EndSuggestionPass.command.ts"
import { $I } from "../internal/identity.ts"
import { stepDefect } from "../internal/stepDefect.ts"
import { NotReady, notReadyType, retriedStep, waitedOut } from "../internal/stepRetry.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { ModelAvailability } from "../values/ModelAvailability.value.ts"
import { Decider } from "./Decider.external.ts"
import { DeciderStatus } from "./DeciderStatus.external.ts"
import { Suggester } from "./Suggester.external.ts"
import { SuggesterStatus } from "./SuggesterStatus.external.ts"
import { SuggestionStore } from "./SuggestionStore.port.ts"
import { proposeWith, suggestionsWrite } from "./Suggestions.handler.ts"
import { PassOutcome, PassOutcomeText } from "./values/PassOutcome.value.ts"
import { SuggestAnswer } from "./values/SuggestAnswer.value.ts"

// A step that did not reach the store, or died of an error nobody meant, is tried three times more, 2 s, 4 s and 8 s
// apart: the person is watching "Suggesting fixes", so the pass gives up and says so, where a confirm's item writes
// never give up.
const passSchedule: Schedule.Schedule<unknown> = Schedule.max([Schedule.exponential("2 seconds"), Schedule.recurs(3)])

/** What a pass worked out, before it is stored: the suggestions with their ids, and the line's id and time. */
class Worked extends S.Opaque<Worked, { readonly brand: unique symbol }>()(
  S.Struct({
    fileName: S.OptionFromNullOr(S.String),
    suggestions: S.Array(Suggestion),
    answeredBy: SuggestionAnswer,
    lines: S.NonEmptyArray(SuggestionLine),
    audit: ActivityId,
    at: S.DateTimeUtcFromString
  }).pipe(
    $I.annotate("Worked", {
      description:
        "What a suggestion pass worked out, before it is stored: the suggestions with their ids, and the line's id and time"
    })
  )
) {}

// The outcome is read through `S.suspend`, which has the same types and carries no `tag`: the library's source loader
// takes any function with a string `tag` that the model lists for a domain class, so `PassOutcome` itself here would
// stand for every other `_tag` union the prover loads (an import's commands and events), and their guards would be
// PassOutcome's.
const result = {
  outcome: S.suspend((): S.Codec<PassOutcome, PassOutcome.Encoded> => PassOutcome).pipe(
    S.annotateKey({ description: "What the pass did" })
  )
}

/**
 * Work out the suggestions one press asked for, and record on the import that the pass ended
 *
 * **Details**
 *
 * One run for one recorded suggestion: its key is the import's id and the place of that event in the import's
 * history, so a redelivered event starts nothing twice. It acts as the member who pressed, with the role they had at
 * the press.
 *
 * @category models
 */
export class SuggestionPass extends Domain.Saga(
  "SuggestionPass",
  {
    key: S.String,
    input: {
      importId: ImportKey,
      organizationId: S.String,
      by: S.String.annotateKey({ description: "The member who pressed" }),
      byName: S.String.annotateKey({ description: "Their display name at the press" }),
      role: Role.pipe(S.annotateKey({ description: "Their role at the press" })),
      pass: S.Int.annotateKey({ description: "The number of the suggestion whose pass this is" }),
      opening: S.Int.annotateKey({ description: "The import's count of confirms at the press" })
    },
    result
  },
  $I.named("SuggestionPass", {
    description: "Work out the suggestions one press asked for, and record on the import that the pass ended"
  })
) {}

type Ran = S.Struct.Type<typeof result>
type Steps = WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance

/**
 * Work out suggestions, score guarded model fixes when calls are available, store the suggestions with one audit
 * line, and end the pass on the import.
 *
 * **Details**
 *
 * The work, scoring availability, each scoring take and answer, the write and the end on the import are recorded
 * activities. Scoring uses the suggestion IDs from the work activity, so a replay reads the same recorded results.
 * Each take also has a stable receipt key. A refused or failed score leaves the guarded suggestion intact, a scorer
 * that dies leaves every suggestion unscored, and a used-up day leaves the remaining fixes unscored. With no suggestion
 * model, no questions, a used-up suggestion allowance or a failed suggestion answer, the rules answer and the lines say
 * why. If the store cannot be reached, or the work or the write dies of an unexpected error, after retries, the pass
 * ends as `Failed` so the person can ask again.
 *
 * @see {@link Decider} for the scorer's question
 * @category layers
 */
export const SuggestionPassLive = SuggestionPass.toLayer(
  Effect.gen(function* () {
    const imports = yield* Import
    const drafts = yield* DraftStore
    const store = yield* SuggestionStore
    const model = yield* Suggester
    const modelStatus = yield* SuggesterStatus
    const decider = yield* Decider
    const deciderStatus = yield* DeciderStatus
    const allowance = yield* CallAllowance
    const random = yield* SecureRandom.SecureRandom
    return Effect.fn("SuggestionPass.run")(function* ({
      key,
      importId,
      organizationId,
      by,
      byName,
      role,
      pass,
      opening
    }): Effect.fn.Return<Ran, never, RuntimeContext | Steps> {
      const actor = Actor.make({ organizationId, memberId: by, name: byName, role, agent: O.none() })
      const who = O.all({ draft: ImportId.decodeOption(importId), name: DisplayName.decodeOption(byName) })
      // What the pass proposes, with the ids it will be stored under: worked out once, whatever is replayed after.
      const work = Effect.fn("SuggestionPass.work")(function* (): Effect.fn.Return<
        Worked,
        StorageUnavailable,
        RuntimeContext
      > {
        const written = yield* drafts.read(importId)
        const facts = yield* drafts.facts(importId)
        // The columns no field is matched to are what the model is asked about, so the pass reads the whole file.
        const compared = yield* drafts.comparedInFull({ importId })
        const { current } = reviewDraft({ written, facts, compared })
        const fileName = O.map(written.start, (start) => start.fileName)
        const auditId = yield* random.uuidV4()
        const audit = ActivityId.make(auditId)
        const at = yield* DateTime.now
        const held = O.all({ table: compared.table, fileName })
        if (O.isNone(held)) {
          // No file is held for the import: there is nothing to ask about.
          return Worked.make({
            fileName,
            suggestions: [],
            answeredBy: SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.NoQuestions.make({}) }),
            lines: [SuggestionLine.cases.NoQuestions.make({})],
            audit,
            at
          })
        }
        const status = yield* modelStatus.status()
        const proposed = yield* proposeWith({
          source: { table: held.value.table, review: current, suggestions: compared.suggestions },
          status: status.availability,
          take: allowance.take({ organizationId, memberId: by, role, purpose: "Suggest", key: `suggest/${key}` }),
          // The declared system answers the plain shape of its schema: the answer is made `SuggestAnswer` again here.
          ask: (asked) =>
            Effect.map(model.suggest({ fileName: held.value.fileName, asked }), (answered) => ({
              value: SuggestAnswer.make(answered.value),
              answeredBy: answered.answeredBy
            }))
        })
        const suggestions = yield* Effect.forEach(
          proposed.suggestions,
          (made) => Effect.map(random.uuidV4(), (id) => storedSuggestion({ id: SuggestionId.make(id), made })),
          { concurrency: 1 }
        )
        return Worked.make({ fileName, suggestions, answeredBy: proposed.answeredBy, lines: proposed.lines, audit, at })
      })
      const scoreSuggestions = Effect.fnUntraced(function* (
        found: Worked
      ): Effect.fn.Return<Worked, never, RuntimeContext | Steps> {
        if (!A.some(found.suggestions, (suggestion) => SuggestionBy.guards.Model(suggestion.by))) return found
        const availability = yield* Activity.make({
          name: "SuggestionPass.scoreStatus",
          success: ModelAvailability,
          execute: Effect.map(deciderStatus.status(), (status) => status.availability)
        })
        if (!ModelAvailability.is.On(availability)) return found

        let usedUp = false
        const suggestions = yield* Effect.forEach(
          found.suggestions,
          Effect.fnUntraced(function* (
            suggestion: Suggestion
          ): Effect.fn.Return<Suggestion, never, RuntimeContext | Steps> {
            if (usedUp || !SuggestionBy.guards.Model(suggestion.by)) return suggestion
            const taken = yield* Activity.make({
              name: `SuggestionPass.scoreTake/${suggestion.id}`,
              success: AllowanceAnswer,
              execute: allowance.take({
                organizationId,
                memberId: by,
                role,
                purpose: "Score",
                key: `score/${key}/${suggestion.id}`
              })
            })
            usedUp = AllowanceAnswer.guards.UsedUp(taken)
            if (!AllowanceAnswer.guards.Taken(taken)) return suggestion

            const field = suggestionField(suggestion)
            const change = Suggestion.guards.Column(suggestion)
              ? { from: "", to: field, heading: O.some(suggestion.heading) }
              : { from: suggestion.from, to: suggestion.to, heading: O.none<string>() }
            const score = yield* Activity.make({
              name: `SuggestionPass.score/${suggestion.id}`,
              success: S.OptionFromNullOr(SuggestionScore),
              execute: decider.score({ field, ...change, basis: suggestion.basis }).pipe(
                Effect.map((answer) => answer.probability),
                Effect.option
              )
            })
            return Suggestion.match(suggestion, {
              Name: (cell): Suggestion => Suggestion.cases.Name.make(Struct.assign(cell, { score })),
              Category: (cell): Suggestion => Suggestion.cases.Category.make(Struct.assign(cell, { score })),
              Column: (column): Suggestion => Suggestion.cases.Column.make(Struct.assign(column, { score }))
            })
          }),
          { concurrency: 1 }
        )
        return Worked.make(Struct.assign(found, { suggestions }))
      })
      // The write, and how many of this pass's suggestions are stored after it: counted from what is stored, so a
      // write tried again after it landed still says what the pass made.
      const keep = Effect.fn("SuggestionPass.keep")(function* (
        worked: Worked
      ): Effect.fn.Return<number, StorageUnavailable> {
        const target = O.all({ who, fileName: worked.fileName })
        if (A.isReadonlyArrayEmpty(worked.suggestions) || O.isNone(target)) return 0
        yield* store.store(
          suggestionsWrite({
            importId: target.value.who.draft,
            fileName: target.value.fileName,
            suggestions: worked.suggestions,
            answeredBy: worked.answeredBy,
            auditId: worked.audit,
            by: {
              organizationId: OrganizationId.make(organizationId),
              id: MemberId.make(by),
              name: target.value.who.name
            },
            createdAt: worked.at
          })
        )
        const stored = yield* store.list(target.value.who.draft, OrganizationId.make(organizationId))
        const mine = HashSet.fromIterable(A.map(worked.suggestions, (suggestion) => suggestion.id))
        return A.countBy(stored, (suggestion) => HashSet.has(mine, suggestion.id))
      })
      const worked = Activity.make({
        name: "SuggestionPass.work",
        success: Worked,
        error: NotReady,
        execute: work().pipe(Effect.catchCause(waitedOut<StorageUnavailable>))
      }).pipe(Activity.retry({ name: "SuggestionPass.work", schedule: passSchedule }))
      const kept = (found: Worked): Effect.Effect<PassOutcome, NotReady, Steps> =>
        Activity.make({
          name: "SuggestionPass.keep",
          success: S.Natural,
          error: NotReady,
          execute: keep(found).pipe(Effect.catchCause(waitedOut<StorageUnavailable>))
        }).pipe(
          Activity.retry({ name: "SuggestionPass.keep", schedule: passSchedule }),
          Effect.map((made) => PassOutcome.cases.Done.make({ made, answeredBy: found.answeredBy, lines: found.lines }))
        )
      // A score is an extra: a scorer that dies leaves the suggestions as the work made them.
      const scored = (found: Worked): Effect.Effect<Worked, never, RuntimeContext | Steps> =>
        scoreSuggestions(found).pipe(
          Effect.catchCause(waitedOut<never>),
          Effect.orElseSucceed(() => found)
        )
      // An activity of its own, so a replay does not say it again.
      const gaveUp = (failed: NotReady): Effect.Effect<PassOutcome, never, Steps> =>
        Activity.make({
          name: "SuggestionPass.gaveUp",
          execute: Effect.logError("A suggestion pass gave up after its tries: the person can ask again").pipe(
            Effect.annotateLogs({
              "app.step": "SuggestionPass",
              "import.id": importId,
              "error.type": notReadyType(failed)
            })
          )
        }).pipe(Effect.as(PassOutcome.cases.Failed.make({})))
      const outcome = yield* worked.pipe(Effect.flatMap(scored), Effect.flatMap(kept), Effect.catch(gaveUp))
      yield* retriedStep({
        name: "SuggestionPass.ended",
        success: S.Void,
        schedule: passSchedule,
        gone: Effect.map(imports.get(Import.ref(importId)), ImportState.guards.Unstaged),
        why: "the pass could not record its outcome on the import",
        execute: PassOutcomeText.encodeEffect(outcome).pipe(
          ownValue("SuggestionPass.ended: the pass's outcome did not encode"),
          Effect.flatMap((text) =>
            imports.send(EndSuggestionPass.Command.make({ importId, pass, opening, outcome: text }), {
              commandId: `suggestion-pass-ended/${key}`
            })
          ),
          actingAs(actor),
          stepDefect({ step: "SuggestionPass.ended", why: "the import refused the end of its own pass" }),
          Effect.asVoid
        )
        // Nobody is left to tell once the import has gone.
      }).pipe(Effect.catchTag("ImportGone", () => Effect.void))
      return { outcome }
    })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))
