/**
 * `infra plan-check <file>`: reads what `alchemy deploy --dry-run` printed for a stage and refuses a plan that would
 * leave the app on a database with none of its rows, or the models with none of their records: the model's Worker
 * holds them in its Durable Objects, which go with it when it is replaced, deleted or dropped from the state
 * (host-08). The deploy workflow runs it between the plan and the deploy.
 *
 * **Details**
 *
 * It also refuses a plan of the repository's stack that would replace, delete or forget the repository or one of its
 * environments. That stack is deployed from a workstation, so no workflow asks for this: a person runs it.
 *
 * Must not break: a plan it cannot read is refused, never passed. A deploy that goes ahead because the printed plan
 * changed its shape is the failure this file exists to stop.
 *
 * Alchemy’s plain renderer emits a summary beginning with `Plan:`, then a timestamped log line for each
 * resource and action. The parser fixtures follow the format emitted by the pinned Alchemy version.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Regex from "effect/RegExp"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { PositiveIntegerText } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * Identifies the inventory database in the deployment plan. The test compares this name with the stack
 * declaration so a resource rename also requires updating the guard.
 *
 * @category constants
 */
export const databaseResource = "Database"

/**
 * Identifies the Worker whose Durable Objects hold the hosted models’ events. Its name is checked against
 * the Worker declaration. Model backfills are separate resources and may change independently.
 *
 * @category constants
 */
export const modelWorkerResource = "ModelWorker"

/**
 * What the stacks keep on GitHub that must outlive a plan: the repository and its environments
 *
 * **Details**
 *
 * Each is the name its stack declares it by: the hosted trials' stack declares `AuthIntegration`, the repository's
 * the others. The test compares them with both stacks' source, so an environment added or renamed there also requires
 * updating the guard. No app stage's plan names any of them.
 *
 * @see {@link RepositoryResource.Encoded} for the encoded form
 * @category models
 */
export const RepositoryResource = LiteralKit([
  "Repository",
  "Production",
  "Preview",
  "Staging",
  "TurboCacheWrite",
  "AuthIntegration"
]).pipe(
  $I.annotate("RepositoryResource", {
    description: "What the stacks keep on GitHub that must outlive a plan: the repository and its environments"
  })
)

export type RepositoryResource = typeof RepositoryResource.Type

export declare namespace RepositoryResource {
  /**
   * The encoded form accepted by the `RepositoryResource` schema.
   *
   * @see {@link RepositoryResource} for the schema that accepts it
   * @category models
   */
  export type Encoded = "Repository" | "Production" | "Preview" | "Staging" | "TurboCacheWrite" | "AuthIntegration"
}

/**
 * What a plan does to one resource, in Alchemy's words
 *
 * @see {@link PlanAction.Encoded} for the input alternatives including `"create"` and `"update"`
 * @category models
 */
// literal-case: Alchemy's plan writes these actions
export const PlanAction = LiteralKit(["create", "update", "adopted", "replace", "delete", "orphaned", "noop"]).pipe(
  $I.annotate("PlanAction", { description: "What a plan does to one resource, in Alchemy's words" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type PlanAction = typeof PlanAction.Type

export declare namespace PlanAction {
  /**
   * The encoded form accepted by the `PlanAction` schema.
   *
   * @see {@link PlanAction} for the schema that distinguishes the cases including `"create"` and `"update"`
   * @category models
   */
  export type Encoded = "create" | "update" | "adopted" | "replace" | "delete" | "orphaned" | "noop"
}

/**
 * The three that end with the Worker on a database that holds nothing: `delete` removes it, `replace` makes a new
 * empty one in its place, and `orphaned` drops it from the state, so the next deploy makes a new empty one. The same
 * three end with the model's Worker on Durable Objects that hold nothing: a Worker's objects are its own and go with
 * it. For the repository and its environments they put the live one at risk of a delete, or forget it.
 */
const losesResource = S.is(PlanAction.pick(["replace", "delete", "orphaned"]))

/**
 * Whether a printed plan keeps the database's rows, the models' records and the repository's settings
 *
 * **Details**
 *
 * What reading a printed plan found.
 *
 * @see {@link PlanFinding.Encoded} for the input alternatives including `Keeps.Encoded` and `LosesDatabase.Encoded`
 * @category models
 */
export const PlanFinding = S.TaggedUnion({
  Keeps: {
    resources: S.Int.pipe(S.annotateKey({ description: "How many resources the plan names" }))
  },
  LosesDatabase: {
    action: PlanAction.pipe(S.annotateKey({ description: "What the plan does to the database" }))
  },
  LosesModels: {
    action: PlanAction.pipe(S.annotateKey({ description: "What the plan does to the model's Worker" }))
  },
  LosesRepositorySettings: {
    resource: RepositoryResource.pipe(S.annotateKey({ description: "The repository or the environment it names" })),
    action: PlanAction.pipe(S.annotateKey({ description: "What the plan does to it" }))
  },
  Unreadable: {
    why: S.String.pipe(S.annotateKey({ description: "What the text lacks that a printed plan has" }))
  }
}).pipe(
  $I.annotate("PlanFinding", {
    description: "Whether a printed plan keeps the database's rows, the models' records and the repository's settings"
  }),
  withStatics((schema) => ({
    /**
     * What each finding prints.
     *
     * @category rendering
     */
    planSentence: schema.match({
      Keeps: ({ resources }) =>
        out(
          `infra plan-check OK  the plan names ${resources} resources and loses none this guards: the database, the model's Worker, GitHub's repository and its environments`
        ),
      LosesDatabase: ({ action }) =>
        err(
          PlanAction.is.create(action) || PlanAction.is.adopted(action)
            ? "infra plan-check REFUSED  the plan must keep the existing database in staging's Alchemy state. Verify the staged data and state before retrying. Nothing was deployed."
            : `infra plan-check REFUSED  the plan would ${action} the database, and the app would then hold none of its rows. Nothing was deployed. If this is meant, take a dump first (docs/operations.md, "A dump of a stage's database") and deploy from a workstation.`
        ),
      LosesModels: ({ action }) =>
        err(
          PlanAction.is.create(action) || PlanAction.is.adopted(action)
            ? "infra plan-check REFUSED  the plan must keep the existing model Worker in staging's Alchemy state. Verify its Durable Objects and state before retrying. Nothing was deployed."
            : `infra plan-check REFUSED  the plan would ${action} the model's Worker, and every record its models keep in its Durable Objects would go with it. Nothing was deployed. If this is meant, deploy from a workstation.`
        ),
      LosesRepositorySettings: ({ resource, action }) =>
        err(
          `infra plan-check REFUSED  the plan says [${resource}] ${action}, and GitHub's repository or an environment with its secrets must outlive a plan. Nothing was deployed. If this is meant, first look for a replacement that stopped half way (docs/operations.md, "The repository's own plan"), then deploy from a workstation.`
        ),
      Unreadable: ({ why }) =>
        err(
          `infra plan-check REFUSED  this is not a plan as \`alchemy deploy --dry-run\` prints one: ${why}. Nothing was deployed.`
        )
    })
  }))
)

export type PlanFinding = typeof PlanFinding.Type

export declare namespace PlanFinding {
  /**
   * Narrows `PlanFinding` to records whose `_tag` is `"Keeps"`. Read the decoded payload from `resources`.
   *
   * @category models
   */
  export type Keeps = Extract<PlanFinding, { readonly _tag: "Keeps" }>
  /**
   * The wire representation of the `Keeps` case of `PlanFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Keeps {
    /**
     * The `Keeps` case of `PlanFinding` in its serialized form, with `resources`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Keeps"
      readonly resources: number
    }
  }
  /**
   * Narrows `PlanFinding` to records whose `_tag` is `"LosesDatabase"`. Read the decoded payload from `action`.
   *
   * @category models
   */
  export type LosesDatabase = Extract<PlanFinding, { readonly _tag: "LosesDatabase" }>
  /**
   * The wire representation of the `LosesDatabase` case of `PlanFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LosesDatabase {
    /**
     * The `LosesDatabase` case of `PlanFinding` in its serialized form, with `action`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LosesDatabase"
      readonly action: PlanAction.Encoded
    }
  }
  /**
   * Narrows `PlanFinding` to records whose `_tag` is `"LosesModels"`. Read the decoded payload from `action`.
   *
   * @category models
   */
  export type LosesModels = Extract<PlanFinding, { readonly _tag: "LosesModels" }>
  /**
   * The wire representation of the `LosesModels` case of `PlanFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LosesModels {
    /**
     * The `LosesModels` case of `PlanFinding` in its serialized form, with `action`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LosesModels"
      readonly action: PlanAction.Encoded
    }
  }
  /**
   * Narrows `PlanFinding` to records whose `_tag` is `"LosesRepositorySettings"`. Read the decoded payload from
   * `resource` and `action`.
   *
   * @category models
   */
  export type LosesRepositorySettings = Extract<PlanFinding, { readonly _tag: "LosesRepositorySettings" }>
  /**
   * The wire representation of the `LosesRepositorySettings` case of `PlanFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LosesRepositorySettings {
    /**
     * The `LosesRepositorySettings` case of `PlanFinding` in its serialized form, with `resource` and `action`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LosesRepositorySettings"
      readonly resource: RepositoryResource.Encoded
      readonly action: PlanAction.Encoded
    }
  }
  /**
   * Narrows `PlanFinding` to records whose `_tag` is `"Unreadable"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unreadable = Extract<PlanFinding, { readonly _tag: "Unreadable" }>
  /**
   * The wire representation of the `Unreadable` case of `PlanFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unreadable {
    /**
     * The `Unreadable` case of `PlanFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unreadable"
      readonly why: string
    }
  }
  /**
   * The encoded form accepted by the `PlanFinding` schema.
   *
   * @see {@link PlanFinding} for the schema that distinguishes the cases including `Keeps.Encoded` and `LosesDatabase.Encoded`
   * @category models
   */
  export type Encoded =
    | Keeps.Encoded
    | LosesDatabase.Encoded
    | LosesModels.Encoded
    | LosesRepositorySettings.Encoded
    | Unreadable.Encoded
}

/** The escape character a terminal's colour code starts with. */
const escapeCharacter = String.fromCharCode(27)

/** A terminal's colour codes, which a log may carry: the escape character, then `[`, digits and `;`, then `m`. */
const colourCodes = new RegExp(String.raw`${escapeCharacter}\[[0-9;]*m`, "g")

/** One resource's line: `[<resource>] <action>`, after the time and level a log line starts with. */
const resourceLine = new RegExp(String.raw`\[([^\]\s]+)\] (${A.join(A.map(PlanAction.literals, Regex.escape), "|")})\b`)

/** The resource and the action a line names, when it is a resource's line. */
const named = (line: string) =>
  pipe(
    Str.match(resourceLine)(line),
    O.flatMap((found) =>
      O.all({ resource: O.fromUndefinedOr(found[1]), action: PlanAction.decodeUnknownOption(found[2]) })
    )
  )

const planPrefix = /^\[\d{2}:\d{2}:\d{2}\.\d{3}\] INFO: /
const changes = A.filter(PlanAction.literals, (action) => !PlanAction.is.noop(action))
const countLabel = new RegExp(String.raw`^([1-9]\d*) (to (?:${A.join(changes, "|")})|binding changes|tasks)$`)

const bareLine = (line: string): string => pipe(line, Str.replace(/\r$/, ""), Str.replace(planPrefix, ""))

const readSummary = (summary: string) => {
  if (!Str.startsWith("Plan: ")(summary)) return O.none()
  if (summary === "Plan: no changes" || summary === "Plan: no resources") return O.some(R.empty<string, number>())
  const parsed = A.map(Str.split(", ")(Str.slice(6)(summary)), (part) =>
    pipe(
      Str.match(countLabel)(part),
      O.flatMap((match) => O.all([O.fromUndefinedOr(match[2]), PositiveIntegerText.decodeUnknownOption(match[1])]))
    )
  )
  const counts = A.getSomes(parsed)
  const byLabel = R.fromEntries(counts)
  return counts.length === parsed.length && counts.length === R.size(byLabel) ? O.some(byLabel) : O.none()
}

// Slashes separate namespace segments and follow a binding's parent FQN. A mode or former-name note is
// rendered only on a resource, while a task has its own marker. Binding IDs can contain spaces (for example cron).
const fqn = String.raw`[^/\[\]\r\n]+(?:/[^/\[\]\r\n]+)*`
const resourceNotes = String.raw`( \((?:local|remote|local → live|live → local)\))?( \(renamed from ${fqn}\))?`
const strictResourceLine = new RegExp(
  String.raw`^\[(${fqn})\] (${A.join(PlanAction.literals, "|")}|unbind)${resourceNotes}$`
)
const strictTaskLine = new RegExp(String.raw`^\[(${fqn})\] (?:run|drop) \[action\]$`)

const strictRow = (line: string) =>
  O.orElse(
    pipe(
      Str.match(strictResourceLine)(line),
      O.flatMap((m) =>
        O.all({ resource: O.fromUndefinedOr(m[1]), action: O.fromUndefinedOr(m[2]) }).pipe(
          O.map((row) => ({ ...row, noted: m[3] !== undefined || m[4] !== undefined }))
        )
      )
    ),
    () =>
      Str.match(strictTaskLine)(line).pipe(
        O.flatMap((m) => O.fromUndefinedOr(m[1])),
        O.map((resource) => ({ resource, action: "task", noted: false }))
      )
  )

const unreadable = (why: string): PlanFinding => PlanFinding.cases.Unreadable.make({ why })

const parseStrictBody = (body: ReadonlyArray<string>) => {
  const planLines = A.filter(body, Str.isNonEmpty)
  const rows = A.filterMap(planLines, Filter.fromPredicateOption(strictRow))
  if (rows.length !== planLines.length) return Result.fail(unreadable("unfamiliar or incomplete plan row"))
  if (A.dedupe(A.map(rows, (row) => row.resource)).length !== rows.length) {
    return Result.fail(unreadable("duplicate name in the plan"))
  }

  const firstTask = A.findFirstIndex(rows, (row) => row.action === "task")
  if (O.exists(firstTask, (index) => A.some(A.drop(rows, index), (row) => row.action !== "task"))) {
    return Result.fail(unreadable("a resource row follows the plan's tasks"))
  }

  return Result.succeed(rows)
}

type StrictRow = O.Option.Value<ReturnType<typeof strictRow>>

// A row beneath a resource can be a binding or a namespaced resource. Bindings are printed immediately
// after their parent, beside other bindings of that parent. The summary reconciles the ambiguous counts.
const possibleBindings = (rows: ReadonlyArray<StrictRow>) =>
  A.map(
    rows,
    (row, index) =>
      !row.noted &&
      A.some(A.take(rows, index), (parent, parentIndex) => {
        const childOfParent = Str.startsWith(parent.resource + "/")
        return (
          parent.action !== "task" &&
          parent.action !== "unbind" &&
          childOfParent(row.resource) &&
          A.every(A.take(A.drop(rows, parentIndex + 1), index - parentIndex - 1), (sibling) =>
            childOfParent(sibling.resource)
          )
        )
      })
  )

const matchesSummaryCounts = ({
  rows,
  counts
}: {
  readonly rows: ReadonlyArray<StrictRow>
  readonly counts: R.ReadonlyRecord<string, number>
}) => {
  const canBeBinding = possibleBindings(rows)
  const terms = (label: string) => O.getOrElse(R.get(counts, label), () => 0)
  const unbound = A.countBy(rows, (row) => row.action === "unbind")
  const tasks = A.countBy(rows, (row) => row.action === "task")
  const countsByAction = A.map(changes, (action) => {
    const observed = A.countBy(rows, (row) => row.action === action)
    const bindings = observed - terms("to " + action)
    const possible =
      PlanAction.is.create(action) || PlanAction.is.update(action)
        ? A.filter(rows, (row, index) => row.action === action && canBeBinding[index] === true).length
        : 0
    return { bindings, possible }
  })
  const bindingChanges = unbound + A.reduce(countsByAction, 0, (total, item) => total + item.bindings)
  return (
    tasks === terms("tasks") &&
    bindingChanges === terms("binding changes") &&
    A.every(countsByAction, ({ bindings, possible }) => Num.between(bindings, { minimum: 0, maximum: possible })) &&
    !A.some(rows, (row, index) => row.action === "unbind" && canBeBinding[index] !== true)
  )
}

const matchesSummary = ({
  summary,
  rows,
  counts
}: {
  readonly summary: string | undefined
  readonly rows: ReadonlyArray<StrictRow>
  readonly counts: R.ReadonlyRecord<string, number>
}): boolean => {
  if (summary === "Plan: no resources") return A.isReadonlyArrayEmpty(rows)
  if (summary === "Plan: no changes" && A.isReadonlyArrayEmpty(rows)) return false
  return matchesSummaryCounts({ rows, counts })
}

const strictRows = (lines: ReadonlyArray<string>) => {
  const messages = A.map(lines, bareLine)
  const summaryAt = A.findFirstIndex(messages, Str.startsWith("Plan:"))
  if (O.isNone(summaryAt)) return Result.fail(unreadable('no line says "Plan:"'))
  const [summary, ...body] = A.drop(messages, summaryAt.value)
  const counts = O.flatMap(O.fromUndefinedOr(summary), readSummary)
  if (O.isNone(counts)) return Result.fail(unreadable("invalid plan summary"))

  const parsed = parseStrictBody(body)
  if (Result.isFailure(parsed)) return Result.fail(parsed.failure)
  const rows = parsed.success
  if (!matchesSummary({ summary, rows, counts: counts.value })) {
    return Result.fail(unreadable("plan rows disagree with the summary"))
  }

  return Result.succeed(
    A.filterMap(
      rows,
      Filter.fromPredicateOption(({ resource, action }) =>
        O.map(PlanAction.decodeUnknownOption(action), (decoded) => ({ resource, action: decoded }))
      )
    )
  )
}

type NamedRow = O.Option.Value<ReturnType<typeof named>>

/**
 * The rows read, when none that loses something went unread: for each such action the summary's count is the number of
 * its rows. A binding never prints one of these, so the counts are exact.
 */
const everyLoss = (input: { readonly summary: string; readonly rows: ReadonlyArray<NamedRow> }) =>
  O.match(readSummary(bareLine(input.summary)), {
    onNone: () => Result.fail(unreadable("invalid plan summary")),
    onSome: (counts) => {
      const isRead = (action: PlanAction) =>
        A.countBy(input.rows, (row) => row.action === action) === O.getOrElse(R.get(counts, `to ${action}`), () => 0)
      return A.every(A.filter(PlanAction.literals, losesResource), isRead)
        ? Result.succeed(input.rows)
        : Result.fail(unreadable("the summary counts a loss whose row was not read, or a row one it does not count"))
    }
  })

const planResources = (input: { readonly printed: string; readonly requireExistingData: boolean }) => {
  const lines = Str.split("\n")(Str.replace(colourCodes, "")(input.printed))
  const summary = A.findFirst(lines, Str.includes("Plan: "))
  if (O.isNone(summary)) {
    return Result.fail(unreadable('no line says "Plan:"'))
  }
  const parsed = input.requireExistingData
    ? strictRows(lines)
    : Result.succeed(A.filterMap(lines, Filter.fromPredicateOption(named)))
  const read = Result.flatMap(parsed, (rows) => everyLoss({ summary: summary.value, rows }))
  const empty = Str.includes("Plan: no resources")(summary.value)
  return Result.flatMap(parsed, (resources) =>
    A.isReadonlyArrayEmpty(resources) && !empty ? Result.fail(unreadable("the plan names no resource")) : read
  )
}

const repositoryLoss = (resources: ReadonlyArray<{ readonly resource: string; readonly action: PlanAction }>) =>
  A.findFirst(RepositoryResource.literals, (resource) =>
    pipe(
      A.findFirst(resources, (one) => one.resource === resource && losesResource(one.action)),
      O.map(({ action }): PlanFinding => PlanFinding.cases.LosesRepositorySettings.make({ resource, action }))
    )
  )

const inspectPlan = (input: { readonly printed: string; readonly requireExistingData: boolean }): PlanFinding => {
  const parsed = planResources(input)
  if (Result.isFailure(parsed)) return parsed.failure
  const resources = parsed.success
  if (input.requireExistingData) {
    for (const name of [databaseResource, modelWorkerResource]) {
      if (!A.some(resources, (one) => one.resource === name)) {
        return PlanFinding.cases.Unreadable.make({ why: `the plan does not show an existing ${name} resource` })
      }
    }
  }
  const loses = (name: string) =>
    A.findFirst(
      resources,
      (one) =>
        one.resource === name &&
        (losesResource(one.action) ||
          (input.requireExistingData && (PlanAction.is.create(one.action) || PlanAction.is.adopted(one.action))))
    )
  return pipe(
    loses(databaseResource),
    O.map(({ action }): PlanFinding => PlanFinding.cases.LosesDatabase.make({ action })),
    O.orElse(() => O.map(loses(modelWorkerResource), ({ action }) => PlanFinding.cases.LosesModels.make({ action }))),
    O.orElse(() => repositoryLoss(resources)),
    O.getOrElse(() => PlanFinding.cases.Keeps.make({ resources: A.length(resources) }))
  )
}

/**
 * Reads a printed plan. No `Plan:` line is not a plan (the command failed, or its output changed); a plan that says
 * it changes something and names no resource is not one this can judge, and nor is one whose summary counts more
 * resources replaced, deleted or orphaned than it names: the row that is missing may be the one guarded.
 *
 * **Example** (Refusing a plan that replaces the database)
 *
 * ```ts
 * import { PlanFinding } from "./PlanCheck.check.ts"
 * import { planFinding } from "./PlanCheck.check.ts"
 *
 * const plan = "[18:00:00.000] INFO: Plan: 1 to replace\n[18:00:00.000] INFO: [Database] replace"
 * planFinding(plan) // => PlanFinding.cases.LosesDatabase.make({ action: "replace" })
 * const workerPlan = "[18:00:00.000] INFO: Plan: 1 to delete\n[18:00:00.000] INFO: [ModelWorker] delete"
 * planFinding(workerPlan) // => PlanFinding.cases.LosesModels.make({ action: "delete" })
 * ```
 *
 * @category getters
 */
export const planFinding = (printed: string): PlanFinding => inspectPlan({ printed, requireExistingData: false })

/**
 * Reads the file a workflow step wrote the plan to.
 *
 * @category programs
 */
export const planCheck = Effect.fn("Infra.planCheck")(function* (input: {
  readonly file: string
  readonly requireExistingData: boolean
}): Effect.fn.Return<A.NonEmptyReadonlyArray<PlanFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const printed = yield* repo.text(repo.resolve(input.file))
  return A.of(inspectPlan({ printed, requireExistingData: input.requireExistingData }))
})
