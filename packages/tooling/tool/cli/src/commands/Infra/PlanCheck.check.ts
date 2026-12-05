/**
 * `infra plan-check <file>`: reads what `alchemy deploy --dry-run` printed for a stage and refuses a plan that would
 * leave the app on a database with none of its rows, or the models with none of their records: the model's Worker
 * holds them in its Durable Objects, which go with it when it is replaced, deleted or dropped from the state
 * (host-08). The deploy workflow runs it between the plan and the deploy.
 *
 * **Details**
 *
 * Must not break: a plan it cannot read is refused, never passed. A deploy that goes ahead because the printed plan
 * changed its shape is the failure this file exists to stop.
 *
 * The lines are Alchemy's plain renderer's (`Cli/LoggingCli.ts`, `formatPlanLines`): a summary that starts `Plan:`,
 * then one `[<resource>] <action>` for each resource, each behind a time and a level. The test holds them as that
 * function printed them at the commit `vendor/alchemy` keeps.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Regex from "effect/RegExp"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The stack's name for the app's one database (`Cloudflare.D1.Database("Database", ...)` in
 * `packages/infra/src/Inventory.stack.ts`). The test reads that file, so a rename there fails here.
 *
 * @category constants
 */
export const databaseResource = "Database"

/**
 * The stack's name for the model's Worker (`Cloudflare.Worker<ModelWorker>()("ModelWorker", ...)` in
 * `apps/model/src/ModelWorker.main.ts`, which the stack yields): the Worker whose Durable Objects hold every hosted model's
 * events. The test reads that file, so a rename there fails here. A model's backfill run
 * (`<Model>.DomainBackfillRun`) is a resource of its own, and the guard lets a plan do anything to it.
 *
 * @category constants
 */
export const modelWorkerResource = "ModelWorker"

/**
 * What a plan does to one resource, in Alchemy's words
 *
 * @category models
 */
// literal-case: Alchemy's plan writes these actions
export const PlanAction = LiteralKit(["create", "update", "adopted", "replace", "delete", "orphaned", "noop"]).pipe(
  $I.annotate("PlanAction", { description: "What a plan does to one resource, in Alchemy's words" })
)

export type PlanAction = typeof PlanAction.Type

export declare namespace PlanAction {
  /**
   * The encoded form accepted by the `PlanAction` schema.
   *
   * @category models
   */
  export type Encoded = "create" | "update" | "adopted" | "replace" | "delete" | "orphaned" | "noop"
}

/**
 * The three that end with the Worker on a database that holds nothing: `delete` removes it, `replace` makes a new
 * empty one in its place, and `orphaned` drops it from the state, so the next deploy makes a new empty one. The same
 * three end with the model's Worker on Durable Objects that hold nothing: a Worker's objects are its own and go with
 * it.
 */
const losesRows = S.is(PlanAction.pick(["replace", "delete", "orphaned"]))

/**
 * Whether a printed plan keeps the database's rows and the models' records
 *
 * **Details**
 *
 * What reading a printed plan found.
 *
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
  Unreadable: {
    why: S.String.pipe(S.annotateKey({ description: "What the text lacks that a printed plan has" }))
  }
}).pipe(
  $I.annotate("PlanFinding", {
    description: "Whether a printed plan keeps the database's rows and the models' records"
  })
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
   * @category models
   */
  export type Encoded = Keeps.Encoded | LosesDatabase.Encoded | LosesModels.Encoded | Unreadable.Encoded
}

/** The escape character a terminal's colour code starts with. */
const escapeCharacter = String.fromCharCode(27)

/** A terminal's colour codes, which a log may carry: the escape character, then `[`, digits and `;`, then `m`. */
const colourCodes = new RegExp(String.raw`${escapeCharacter}\[[0-9;]*m`, "g")

/** One resource's line: `[<resource>] <action>`, after the time and level a log line starts with. */
const resourceLine = new RegExp(String.raw`\[([^\]\s]+)\] (${A.join(A.map(PlanAction.literals, Regex.escape), "|")})\b`)

const decodeAction = S.decodeUnknownOption(PlanAction)

/** The resource and the action a line names, when it is a resource's line. */
const named = (line: string) =>
  pipe(
    Str.match(resourceLine)(line),
    O.flatMap((found) => O.all({ resource: O.fromUndefinedOr(found[1]), action: decodeAction(found[2]) }))
  )

/**
 * Reads a printed plan. No `Plan:` line is not a plan (the command failed, or its output changed); a plan that says
 * it changes something and names no resource is not one this can judge.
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
export const planFinding = (printed: string): PlanFinding => {
  const lines = Str.split("\n")(Str.replace(colourCodes, "")(printed))
  const summary = A.findFirst(lines, Str.includes("Plan: "))
  if (O.isNone(summary)) {
    return PlanFinding.cases.Unreadable.make({ why: 'no line says "Plan:"' })
  }
  const resources = A.filterMap(lines, Filter.fromPredicateOption(named))
  const empty = Str.includes("Plan: no resources")(summary.value)
  if (A.isReadonlyArrayEmpty(resources) && !empty) {
    return PlanFinding.cases.Unreadable.make({ why: "the plan names no resource" })
  }
  const loses = (name: string) => A.findFirst(resources, (one) => one.resource === name && losesRows(one.action))
  return pipe(
    loses(databaseResource),
    O.map(({ action }): PlanFinding => PlanFinding.cases.LosesDatabase.make({ action })),
    O.orElse(() => O.map(loses(modelWorkerResource), ({ action }) => PlanFinding.cases.LosesModels.make({ action }))),
    O.match({
      onNone: () => PlanFinding.cases.Keeps.make({ resources: A.length(resources) }),
      onSome: (lost) => lost
    })
  )
}

/**
 * What each finding prints.
 *
 * @category formatting
 */
export const planSentence: (finding: PlanFinding) => Line = PlanFinding.match({
  Keeps: ({ resources }) =>
    out(`infra plan-check OK  the plan names ${resources} resources and keeps the database's rows`),
  LosesDatabase: ({ action }) =>
    err(
      `infra plan-check REFUSED  the plan would ${action} the database, and the app would then hold none of its rows. Nothing was deployed. If this is meant, take a dump first (docs/operations.md, "A dump of a stage's database") and deploy from a workstation.`
    ),
  LosesModels: ({ action }) =>
    err(
      `infra plan-check REFUSED  the plan would ${action} the model's Worker, and every record its models keep in its Durable Objects would go with it. Nothing was deployed. If this is meant, deploy from a workstation.`
    ),
  Unreadable: ({ why }) =>
    err(
      `infra plan-check REFUSED  this is not a plan as \`alchemy deploy --dry-run\` prints one: ${why}. Nothing was deployed.`
    )
})

/**
 * Reads the file a workflow step wrote the plan to.
 *
 * @category programs
 */
export const planCheck = Effect.fn("Infra.planCheck")(function* (
  file: string
): Effect.fn.Return<A.NonEmptyReadonlyArray<PlanFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const printed = yield* repo.text(repo.resolve(file))
  return A.of(planFinding(printed))
})
