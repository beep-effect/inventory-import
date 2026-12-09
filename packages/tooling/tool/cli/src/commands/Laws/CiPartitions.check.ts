/**
 * Every package task CI runs is held by exactly one partition of the partition table, and every partition's names
 * and profile rule exist.
 *
 * **Details**
 *
 * The law reads the workspaces and the laws, never the workflow. A unit of work is one workspace's task among the full
 * tier's (`CheckTier.tierTasks("full")`) that the workspace has a script for, each law of the root half as turbo runs
 * it (`lawTasks`), and the documentation half of the laws. Each is held once: by
 * one partition whole, or by partitions that run every part of it (`SLOW_SHARD`), each part once. A package added to
 * the repository lands in the partition whose selection takes every other one; a partition that names a workspace
 * the repository does not have or a law that is not one of its half, a profile rule that names one, or an id given
 * twice is refused too.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { isDocLedgerTask } from "../../Turbo.schema.ts"
import { $I } from "../../internal/identity.ts"
import { workspacePackages } from "../Check/CheckChange.task.ts"
import { lawTasks } from "../Check/CheckLaws.command.ts"
import type { ProfileJob, ProfilePackage } from "../Check/CheckProfile.schema.ts"
import { JobRule, jobs } from "../Check/CheckProfile.schema.ts"
import { CheckTier } from "../Check/CheckTier.schema.ts"
import type { Partition, PartitionId } from "../Check/CiPartition.schema.ts"
import { LawSelection, PackageSelection, PartitionReach, PartitionWork } from "../Check/CiPartition.schema.ts"
import { partitions } from "../Check/CiPartitions.data.ts"
import { lawsHeldBy } from "../Check/CiPlan.rules.ts"

const named = (held: ReadonlyArray<string>): string =>
  A.isReadonlyArrayNonEmpty(held) ? A.join(held, ", ") : "no partition"

const unit = S.NonEmptyString.pipe(
  S.annotateKey({
    description: "The unit of work: a workspace's task or a root law as `<package>#<task>`, or the documentation laws"
  })
)
const partitionList = (description: string) => S.Array(S.String).pipe(S.annotateKey({ description }))

/**
 * Every unit of CI's work held once by the partition table, or each way it is not
 *
 * @category models
 */
export const CiPartitionsFinding = S.TaggedUnion({
  Held: {
    partitions: S.Int.pipe(S.annotateKey({ description: "How many partitions the table holds" })),
    units: S.Int.pipe(S.annotateKey({ description: "How many units of work they hold" }))
  },
  Refused: {},
  Missing: { unit, held: partitionList("The partitions that hold a part of it, none where no partition does") },
  Twice: { unit, held: partitionList("Every partition that holds it or a part of it") },
  UnknownName: {
    partition: S.String.pipe(S.annotateKey({ description: "The partition that names it" })),
    name: S.String.pipe(S.annotateKey({ description: "The workspace or law name no workspace or law has" }))
  },
  UnknownRule: {
    partition: S.String.pipe(S.annotateKey({ description: "The partition whose rule it is" })),
    why: S.String.pipe(S.annotateKey({ description: "What the rule names that does not exist" }))
  },
  SameId: { partition: S.String.pipe(S.annotateKey({ description: "The id two partitions share" })) }
}).pipe(
  $I.annotate("CiPartitionsFinding", {
    description: "Every unit of CI's work held once by the partition table, or each way it is not"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category formatting
     */
    ciPartitionsSentence: schema.match({
      Held: ({ partitions: count, units }) =>
        out(
          `ci-partitions:check OK  the ${count} partitions of CiPartitions.data.ts hold each of the ${units} units of CI's work once`
        ),
      Refused: () =>
        err("ci-partitions:check FAIL  the partition table (CiPartitions.data.ts) does not hold CI's work once:"),
      Missing: ({ unit: name, held }) =>
        err(`  ${name} is not held whole: held by ${named(held)}. Add it to a partition, or give every part of it one`),
      Twice: ({ unit: name, held }) =>
        err(`  ${name} is held more than once, by ${named(held)}. Leave it in one partition`),
      UnknownName: ({ partition, name }) =>
        err(
          `  ${partition} names ${name}, which no workspace or law of its half is. Name a package as its package.json does, a law as turbo runs it`
        ),
      UnknownRule: ({ partition, why }) => err(`  ${partition}'s profile rule does not exist: ${why}`),
      SameId: ({ partition }) => err(`  ${partition} is the id of more than one partition. Give each its own`)
    })
  }))
)

export type CiPartitionsFinding = typeof CiPartitionsFinding.Type

export declare namespace CiPartitionsFinding {
  /**
   * The `Held` case.
   *
   * @category models
   */
  export type Held = Extract<CiPartitionsFinding, { readonly _tag: "Held" }>
  /**
   * The `Held` case, encoded.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly partitions: number
      readonly units: number
    }
  }
  /**
   * The `Refused` case.
   *
   * @category models
   */
  export type Refused = Extract<CiPartitionsFinding, { readonly _tag: "Refused" }>
  /**
   * The `Refused` case, encoded.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * The `Missing` case.
   *
   * @category models
   */
  export type Missing = Extract<CiPartitionsFinding, { readonly _tag: "Missing" }>
  /**
   * The `Missing` case, encoded.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
      readonly unit: string
      readonly held: ReadonlyArray<string>
    }
  }
  /**
   * The `Twice` case.
   *
   * @category models
   */
  export type Twice = Extract<CiPartitionsFinding, { readonly _tag: "Twice" }>
  /**
   * The `Twice` case, encoded.
   *
   * @category models
   */
  export namespace Twice {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Twice"
      readonly unit: string
      readonly held: ReadonlyArray<string>
    }
  }
  /**
   * The `UnknownName` case.
   *
   * @category models
   */
  export type UnknownName = Extract<CiPartitionsFinding, { readonly _tag: "UnknownName" }>
  /**
   * The `UnknownName` case, encoded.
   *
   * @category models
   */
  export namespace UnknownName {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnknownName"
      readonly partition: string
      readonly name: string
    }
  }
  /**
   * The `UnknownRule` case.
   *
   * @category models
   */
  export type UnknownRule = Extract<CiPartitionsFinding, { readonly _tag: "UnknownRule" }>
  /**
   * The `UnknownRule` case, encoded.
   *
   * @category models
   */
  export namespace UnknownRule {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnknownRule"
      readonly partition: string
      readonly why: string
    }
  }
  /**
   * The `SameId` case.
   *
   * @category models
   */
  export type SameId = Extract<CiPartitionsFinding, { readonly _tag: "SameId" }>
  /**
   * The `SameId` case, encoded.
   *
   * @category models
   */
  export namespace SameId {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SameId"
      readonly partition: string
    }
  }
  /**
   * The value as it is written, encoded.
   *
   * @category models
   */
  export type Encoded =
    | Held.Encoded
    | Refused.Encoded
    | Missing.Encoded
    | Twice.Encoded
    | UnknownName.Encoded
    | UnknownRule.Encoded
    | SameId.Encoded
}

/** One partition's hold on a unit of work: the whole of it, or one part of so many. */
interface Holding {
  readonly unit: string
  readonly partition: PartitionId
  readonly part: O.Option<{ readonly index: number; readonly count: number }>
}

/** The words the documentation half of the laws is held under. */
const documentationUnit = "laws --shard documentation"

/** The workspaces a selection takes. */
const selected =
  (packages: ReadonlyArray<ProfilePackage>) =>
  (selection: PackageSelection): ReadonlyArray<ProfilePackage> =>
    PackageSelection.match({
      All: () => packages,
      Named: ({ packages: names }) => A.filter(packages, (pkg) => A.contains(names, pkg.name)),
      AllBut: ({ packages: names }) => A.filter(packages, (pkg) => !A.contains(names, pkg.name))
    })(selection)

/** Each task of `tasks` a selected workspace has a script for, as a hold of the partition's. */
const holdingsOfTasks = (input: {
  readonly partition: Partition
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly tasks: ReadonlyArray<string>
  readonly part: (pkg: ProfilePackage) => (task: string) => Holding["part"]
}): ReadonlyArray<Holding> =>
  A.flatMap(input.packages, (pkg) =>
    A.map(
      A.filter(input.tasks, (task) => A.contains(pkg.scripts, task)),
      (task): Holding => ({ unit: `${pkg.name}#${task}`, partition: input.partition.id, part: input.part(pkg)(task) })
    )
  )

const whole = () => () => O.none<{ readonly index: number; readonly count: number }>()

/** Every unit of work a partition holds, among the workspaces and the laws given. */
const holdingsOf =
  (input: {
    readonly packages: ReadonlyArray<ProfilePackage>
    readonly laws: ReadonlyArray<string>
    readonly table: ReadonlyArray<Partition>
  }) =>
  (partition: Partition): ReadonlyArray<Holding> => {
    const { packages, laws, table } = input
    return PartitionWork.match({
      Packages: ({ selection }) =>
        holdingsOfTasks({
          partition,
          packages: selected(packages)(selection),
          tasks: CheckTier.tierTasks("ci"),
          part: whole
        }),
      Turbo: ({ tasks, selection, slowShard }) =>
        holdingsOfTasks({
          partition,
          packages: selected(packages)(selection),
          tasks,
          part: (pkg) => (task) =>
            O.filter(slowShard, (shard) => shard.package === pkg.name && shard.task === task).pipe(
              O.map((shard) => ({ index: shard.index, count: shard.count }))
            )
        }),
      Laws: ({ shard }) =>
        shard === "Documentation"
          ? A.of<Holding>({ unit: documentationUnit, partition: partition.id, part: O.none() })
          : A.map(lawsHeldBy({ table, laws, partition }), (law): Holding => ({
              unit: law,
              partition: partition.id,
              part: O.none()
            })),
      Journeys: () => A.empty<Holding>(),
      Started: () => A.empty<Holding>()
    })(partition.work)
  }

/** Whether the parts of a unit are each of one count, each index from 1 to it once. */
const partsComplete = (parts: ReadonlyArray<{ readonly index: number; readonly count: number }>): boolean =>
  A.every(parts, (part) => part.count === parts.length) &&
  A.every(A.makeBy(parts.length, Num.increment), (index) => A.some(parts, (part) => part.index === index))

/** What one unit of work's holds come to: nothing when it is held once, else the finding. */
const verdict = (input: {
  readonly unit: string
  readonly holdings: ReadonlyArray<Holding>
}): O.Option<CiPartitionsFinding> => {
  const { unit: name, holdings } = input
  const held = A.map(holdings, (holding) => holding.partition)
  if (!A.isReadonlyArrayNonEmpty(holdings)) return O.some(CiPartitionsFinding.cases.Missing.make({ unit: name, held }))
  const parts = A.flatMap(holdings, (holding) => O.toArray(holding.part))
  if (parts.length < holdings.length)
    return holdings.length === 1 ? O.none() : O.some(CiPartitionsFinding.cases.Twice.make({ unit: name, held }))
  const indices = A.map(parts, (part) => part.index)
  if (A.dedupe(indices).length < indices.length)
    return O.some(CiPartitionsFinding.cases.Twice.make({ unit: name, held }))
  return partsComplete(parts) ? O.none() : O.some(CiPartitionsFinding.cases.Missing.make({ unit: name, held }))
}

/** The workspace names a partition gives, in its selection and its shard. */
const namesOf = (partition: Partition): ReadonlyArray<string> => {
  const ofSelection = PackageSelection.match({
    All: () => A.empty<string>(),
    Named: ({ packages }) => packages,
    AllBut: ({ packages }) => packages
  })
  return PartitionWork.match({
    Packages: ({ selection }) => ofSelection(selection),
    Turbo: ({ selection, slowShard }) =>
      A.appendAll(
        ofSelection(selection),
        slowShard.pipe(
          O.map((shard) => shard.package),
          O.toArray
        )
      ),
    Laws: () => A.empty<string>(),
    Journeys: () => A.empty<string>(),
    Started: () => A.empty<string>()
  })(partition.work)
}

/** The laws a partition names, none where it takes the rest of its half or runs no laws. */
const lawNamesOf = (partition: Partition): ReadonlyArray<string> =>
  PartitionWork.guards.Laws(partition.work) && LawSelection.guards.Named(partition.work.laws)
    ? partition.work.laws.laws
    : A.empty<string>()

/** What is wrong with a partition's names and rule, among the workspace names and the root laws given. */
const namingFindings =
  (input: { readonly names: ReadonlyArray<string>; readonly rootLaws: ReadonlyArray<string> }) =>
  (partition: Partition): ReadonlyArray<CiPartitionsFinding> => {
    const { names, rootLaws } = input
    const unknown = A.map(
      A.appendAll(
        A.filter(namesOf(partition), (name) => !A.contains(names, name)),
        A.filter(lawNamesOf(partition), (name) => !A.contains(rootLaws, name))
      ),
      (name): CiPartitionsFinding => CiPartitionsFinding.cases.UnknownName.make({ partition: partition.id, name })
    )
    const ruleFindings = (job: ProfileJob): ReadonlyArray<CiPartitionsFinding> =>
      O.match(R.get(jobs, job), {
        onNone: () =>
          A.of<CiPartitionsFinding>(
            CiPartitionsFinding.cases.UnknownRule.make({
              partition: partition.id,
              why: `no profile rule is named ${job}`
            })
          ),
        onSome: (found) =>
          A.map(
            A.filter(
              JobRule.guards.Reaches(found) ? found.subjects : A.empty<string>(),
              (subject) => !A.contains(names, subject)
            ),
            (subject): CiPartitionsFinding =>
              CiPartitionsFinding.cases.UnknownRule.make({
                partition: partition.id,
                why: `the ${job} rule names ${subject}, which no workspace is`
              })
          )
      })
    const rule = PartitionReach.match({
      Every: () => A.empty<CiPartitionsFinding>(),
      Profiled: ({ job }) => ruleFindings(job),
      PullRequests: ({ job }) => ruleFindings(job),
      GroupChange: ({ job }) => ruleFindings(job)
    })(partition.reach)
    return A.appendAll(unknown, rule)
  }

/**
 * What the law finds of a partition table among the workspaces given: each unit of work held other than once, each
 * name or rule that does not exist, each id given twice; or, when there is none, how many partitions hold how many
 * units.
 *
 * @category getters
 */
export const partitionFindings = (input: {
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly laws: ReadonlyArray<string>
  readonly table: ReadonlyArray<Partition>
}): ReadonlyArray<CiPartitionsFinding> => {
  const { packages, laws, table } = input
  const rootLaws = A.filter(laws, (law) => !isDocLedgerTask(law))
  const holdings = A.flatMap(table, holdingsOf({ packages, laws, table }))
  const units = [
    ...A.flatMap(packages, (pkg) =>
      A.map(
        A.filter(CheckTier.tierTasks("full"), (task) => A.contains(pkg.scripts, task)),
        (task) => `${pkg.name}#${task}`
      )
    ),
    ...rootLaws,
    documentationUnit
  ]
  const coverage = A.flatMap(units, (name) =>
    O.toArray(verdict({ unit: name, holdings: A.filter(holdings, (holding) => holding.unit === name) }))
  )
  const ids = A.map(table, (partition) => partition.id)
  const sameIds = A.map(
    A.dedupe(
      A.filter(ids, (id, at) => A.findFirstIndex(ids, (other) => other === id).pipe(O.exists((first) => first !== at)))
    ),
    (partition): CiPartitionsFinding => CiPartitionsFinding.cases.SameId.make({ partition })
  )
  const naming = A.flatMap(table, namingFindings({ names: A.map(packages, (pkg) => pkg.name), rootLaws }))
  const wrong = [...sameIds, ...naming, ...coverage]
  return A.isReadonlyArrayNonEmpty(wrong)
    ? A.prepend<CiPartitionsFinding, CiPartitionsFinding>(wrong, CiPartitionsFinding.cases.Refused.make({}))
    : A.of<CiPartitionsFinding>(CiPartitionsFinding.cases.Held.make({ partitions: table.length, units: units.length }))
}

/**
 * Reads the workspaces and judges the partition table against them.
 *
 * @category programs
 */
export const ciPartitions = Effect.fn("CiPartitions.ciPartitions")(function* (): Effect.fn.Return<
  ReadonlyArray<CiPartitionsFinding>,
  RepoError,
  Repo
> {
  const packages = yield* workspacePackages()
  const laws = yield* lawTasks()
  return partitionFindings({ packages, laws, table: partitions })
})
