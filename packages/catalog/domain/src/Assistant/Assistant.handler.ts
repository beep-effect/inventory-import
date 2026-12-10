/**
 * THE TABLE ASSISTANT. A person types what they want to see; a model (or the fixed rules) answers with changes to
 * their own view of a table, each checked against the catalog the request carried. The one thing not to break: it
 * changes a view, never stored data, and an answer that names a column the table does not have is refused whole.
 * One call is taken from the organization's allowance before the model is asked.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { ViewAnswer, ViewOutcome, ViewRefusal } from "@inventory/catalog-contract/Assistant/View.read"
import { ViewCommand } from "@inventory/catalog-contract/Assistant/values/ViewCommand.value"
/** What an answer says when there is no key; the panel says once what the rules read (`rulesRead`). */
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { CurrentActor } from "@inventory/kernel/Actor"
import { asAgent } from "@inventory/kernel/Agent"
import { AgentRun } from "@inventory/kernel/AgentRun"
import { ActivityId } from "@inventory/kernel/Ids"
import { ownValue } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Answerer } from "../Answer/Answerer.port.ts"
import { ModelAllowance } from "../Answer/ModelAllowance.port.ts"
import { AllowanceAnswer } from "../Answer/values/AllowanceAnswer.value.ts"
import { ModelQuestion } from "../Answer/values/ModelQuestion.value.ts"
import { $I } from "../internal/identity.ts"
import { ModelAvailability } from "../values/ModelAvailability.value.ts"
import { AssistantLog } from "./AssistantLog.port.ts"
import { checkCommand, readByRules } from "./TableView.rules.ts"
/**
 * The explanation given when the rules answer because no model key is set.
 *
 * @category constants
 */
export const noKey = "No AI key is set, so the rules answered."

/**
 * What an answer says when AI is turned off, with a key set or not.
 *
 * @category constants
 */
export const turnedOff = "AI is turned off, so the rules answered."

/**
 * What an answer says when the table's columns and their values are too long to send to the model. The request is
 * refused before the day's allowance is touched, so it costs nothing.
 *
 * @category constants
 */
export const tooLarge =
  "This table's columns and their values are too long to send to the model, so the rules answered."

/**
 * What an answer says when the organization has used the day's model calls; the rules answer until some come back.
 *
 * @category formatting
 */
export const usedUpSentence = (words: string): string => `${words}, so the rules answered.`

/**
 * The fixed rules' answer to a request, checked against its catalog like a model's, with the sentence that says why
 * the rules answered. Pure: it needs no key and touches no table.
 */
/** The rules answered, and why no model did. */
const answeredByRules = (reason: string): AnsweredBy => AnsweredBy.cases.Rules.make({ reason })

/** What the assistant says when the model changed nothing and gave no words of its own for why. */
const nothingToChange = "The model found nothing in that request to change in the view."

/**
 * Read the request with the table rules and explain why the model did not answer.
 *
 * @category getters
 */
export const answerByRules = (input: { readonly request: ViewRequest; readonly why: string }): ViewOutcome => {
  const { request, why } = input
  const read = readByRules({ prompt: request.prompt, columns: request.columns, searchable: request.searchable })
  const checked = Result.isSuccess(read)
    ? checkCommand({ changes: read.success, columns: request.columns, searchable: request.searchable })
    : read
  return Result.isSuccess(checked)
    ? Result.succeed(ViewAnswer.make({ changes: checked.success, answeredBy: answeredByRules(why), note: O.none() }))
    : Result.fail(ViewRefusal.make({ reason: checked.failure, answeredBy: answeredByRules(why), note: O.none() }))
}

/**
 * The agent that reads table requests. It changes a person's view only, so it never acts above a viewer.
 *
 * @category constructors
 */
export const viewReader = AgentRun.make({ agent: "Table assistant", maxRole: "viewer" })

class PromptCatalog extends S.Opaque<PromptCatalog, { readonly brand: unique symbol }>()(
  S.Struct({
    table: ViewRequest.fields.table,
    searchable: ViewRequest.fields.searchable,
    columns: ViewRequest.fields.columns
  }).pipe($I.annotate("PromptCatalog", { description: "The table and columns supplied to the assistant" }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
}

/** Whether a prompt is short enough for the model service to take. */

// What the model is told. The catalog travels as JSON in the prompt; the answer's Schema says the rest.
const system = A.join(
  [
    "You turn what a person wants to see in a table into changes to the table's view: sort, filter, search, show or hide a column, or clear.",
    "When the table is searchable and the person asks to find rows by words (part of a name, a code, a note), use one search change with just those words, without filler like 'the' or 'all'; its box finds every word in any order and forgives one wrong letter. Use a column filter only when they name the column.",
    'Use only the column ids, operators and values in the catalog you are given. Never invent a column. A select column\'s filter values must be copied from its values list; a boolean filter is eq with "true" or "false"; a number is compared in the units the person reads.',
    "You change only the view, never the data. Anything asked that these changes cannot do (a column the table does not have, grouping, totals, charts, editing rows) goes in cannot, in one plain sentence, and you do the rest."
  ],
  "\n"
)

/**
 * The audit line a model's answer leaves. The person's words stay out of the trail: the line says what kind of thing
 * happened and who answered.
 */
const recordAsked = Effect.fnUntraced(function* (asked: {
  readonly table: string
  readonly checked: ReturnType<typeof checkCommand>
  readonly model: string
}): Effect.fn.Return<void, StorageUnavailable, AssistantLog | CurrentActor | SecureRandom.SecureRandom> {
  const { table, checked, model } = asked
  const actor = yield* CurrentActor
  const log = yield* AssistantLog
  const random = yield* SecureRandom.SecureRandom
  const n = Result.isSuccess(checked) ? checked.success.length : 0
  const id = yield* random.uuidV4()
  const createdAt = yield* DateTime.now
  yield* log.record({
    line: Activity.make({
      id: ActivityId.make(id),
      organizationId: actor.organizationId,
      actorId: actor.id,
      actorName: actor.name,
      action: "AskedForAView",
      detail: `${table}: ${n} ${n === 1 ? "change" : "changes"} to the view, answered by ${model}`,
      agent: O.some(viewReader.agent),
      createdAt
    }),
    fact: ActivityFact.cases.AskedForView.make({ table, count: n, model })
  })
})

/** What a model's checked answer comes to: its changes, or a refusal when they failed the check or change nothing. */
const outcomeOf = (answer: {
  readonly checked: ReturnType<typeof checkCommand>
  readonly answeredBy: AnsweredBy
  readonly cannot: (typeof ViewCommand.Type)["cannot"]
}): ViewOutcome => {
  const { checked, answeredBy, cannot } = answer
  if (Result.isFailure(checked)) {
    return Result.fail(ViewRefusal.make({ reason: checked.failure, answeredBy, note: cannot }))
  }
  if (A.isReadonlyArrayEmpty(checked.success)) {
    return Result.fail(
      ViewRefusal.make({
        // The model's own words for what it could not do, when it gave any.
        reason: O.match(cannot, { onNone: () => nothingToChange, onSome: identity }),
        answeredBy,
        note: O.none()
      })
    )
  }
  return Result.succeed(ViewAnswer.make({ changes: checked.success, answeredBy, note: cannot }))
}

/**
 * Turns a request into changes checked against its catalog. A model answers when one can be asked and a call is left;
 * the rules answer otherwise and the answer says why. A model's answer leaves one audit line naming the model; an
 * answer from the rules is a read and leaves none. Answers are data (`ViewOutcome`), so a refusal is a sentence the
 * screen shows, never a request error.
 *
 * @category programs
 */
export const answerView = Effect.fn("TableAssistant.view")(function* (
  request: ViewRequest
): Effect.fn.Return<
  ViewOutcome,
  StorageUnavailable,
  Answerer | AssistantLog | CurrentActor | ModelAllowance | SecureRandom.SecureRandom
> {
  const answerer = yield* Answerer
  const allowance = yield* ModelAllowance
  if (!ModelAvailability.is.On(answerer.status)) {
    return answerByRules({ request, why: ModelAvailability.is.Off(answerer.status) ? turnedOff : noKey })
  }
  const catalog = yield* PromptCatalog.FromJson.encodeEffect(
    PromptCatalog.make({ table: request.table, searchable: request.searchable, columns: request.columns })
  ).pipe(ownValue("TableAssistant.view: the table's catalog did not encode"))
  const prompt = `The table and its columns:\n${catalog}\n\nThe person asks: ${request.prompt}`
  // A prompt the model service would refuse is refused here, before a call is taken from the day's allowance.
  if (!ModelQuestion.isPrompt(prompt)) {
    return answerByRules({ request, why: tooLarge })
  }
  // One call from the day's allowance, taken before the call is made, so a call that fails still counts.
  const call = yield* allowance.take("View")
  if (AllowanceAnswer.guards.UsedUp(call)) {
    return answerByRules({ request, why: usedUpSentence(call.reason) })
  }
  // The calls could not be counted: the model is not asked, and the rules answer with the sentence that says so.
  if (AllowanceAnswer.guards.Uncounted(call)) {
    return answerByRules({ request, why: call.reason })
  }
  const asked = yield* answerer
    .ask(
      ModelQuestion.make({
        name: "view",
        prompt,
        system: O.some(system),
        maxOutputTokens: O.some(1200)
      }),
      ViewCommand
    )
    .pipe(asAgent(viewReader), Effect.result)
  if (Result.isFailure(asked)) {
    return answerByRules({ request, why: `${asked.failure.reason} The rules answered instead.` })
  }
  const answeredBy = asked.success.answeredBy
  const model = answeredBy.model
  const command = asked.success.value
  const checked = checkCommand({
    changes: command.changes,
    columns: request.columns,
    searchable: request.searchable
  })
  yield* recordAsked({ table: request.table, checked, model })
  return outcomeOf({ checked, answeredBy, cannot: command.cannot })
})

/**
 * What the assistant group's one endpoint does. Any member may ask, because it changes only their own view.
 *
 * @category programs
 */
export const assistantEndpoints = Effect.gen(function* () {
  const ports = yield* Effect.context<Answerer | ModelAllowance | AssistantLog | SecureRandom.SecureRandom>().pipe(
    Effect.map(Context.pick(Answerer, ModelAllowance, AssistantLog, SecureRandom.SecureRandom))
  )
  const view = Effect.fn("assistant.view")(function* ({
    payload
  }: {
    readonly payload: ViewRequest
  }): Effect.fn.Return<ViewOutcome, StorageUnavailable, CurrentActor> {
    return yield* answerView(payload).pipe(Effect.provideContext(ports))
  })
  return { view }
})
