/**
 * Every package task and browser journey CI runs is held by exactly one partition of the partition table, and every
 * partition's names and profile rule exist.
 *
 * **Details**
 *
 * The law reads the workspaces, the laws and the journey commands, never the workflow. A unit of work is one
 * workspace's task among the full tier's (`CheckTier.tierTasks("full")`) that the workspace has a script for, each law
 * of the root half as turbo runs it (`lawTasks`), the documentation half of the laws, and each browser journey command
 * outside `localOnlyJourneys`. Each is held once: by
 * one partition whole, or by partitions that run every set of it (`SLOW_SET`), each set once. A package added to
 * the repository lands in the partition whose selection takes every other one; a partition that names a workspace
 * the repository does not have, a law that is not one of its half or a journey command that does not exist, a profile
 * rule that names one, or an id given twice is refused too.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { isDocLedgerTask } from "../../Turbo.schema.ts"
import { $I } from "../../internal/identity.ts"
import { workspacePackages } from "../Check/CheckChange.task.ts"
import { lawTasks } from "../Check/CheckLaws.command.ts"
import type { ProfileJob, ProfilePackage } from "../Check/CheckProfile.schema.ts"
import { JobRule, jobs } from "../Check/CheckProfile.schema.ts"
import { CheckTier } from "../Check/CheckTier.schema.ts"
import type { Partition, PartitionExtra, PartitionId } from "../Check/CiPartition.schema.ts"
import { PackageSelection, PartitionReach, PartitionWork, SlowSetName } from "../Check/CiPartition.schema.ts"
import { partitions } from "../Check/CiPartitions.data.ts"
import { lawNamesOf, lawsHeldBy, partitionWorkspaces } from "../Check/CiPlan.rules.ts"

const named = (held: ReadonlyArray<string>): string =>
  A.isReadonlyArrayNonEmpty(held) ? A.join(held, ", ") : "no partition"

const unit = S.NonEmptyString.pipe(
  S.annotateKey({
    description:
      "The unit of work: a workspace's task or a root law as `<package>#<task>`, the documentation laws, or a browser journey as `journey:<Name>`"
  })
)
const partitionList = (description: string) => S.Array(S.String).pipe(S.annotateKey({ description }))

/**
 * Every unit of CI's work held once by the partition table, or each way it is not
 *
 * @see {@link CiPartitionsFinding.Encoded} for the input alternatives including `Held.Encoded` and `Refused.Encoded`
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
    name: S.String.pipe(
      S.annotateKey({ description: "The workspace, law or browser journey name that does not exist" })
    )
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
          `  ${partition} names ${name}, which no workspace, law of its half or browser journey command is. Name a package as its package.json does, a law as turbo runs it, or a journey as its command module does`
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
   * @see {@link CiPartitionsFinding} for the schema that distinguishes the cases including `Held.Encoded` and `Refused.Encoded`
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

/** One partition's hold on a unit of work: the whole of it, or one named set of it. */
interface Holding {
  readonly unit: string
  readonly partition: PartitionId
  readonly part: O.Option<SlowSetName>
}

/**
 * Browser journey commands kept for local or manual verification and excluded from CI partition coverage.
 *
 * @category constants
 */
export const localOnlyJourneys: R.ReadonlyRecord<string, string> = {
  ImportSample: "local sample-import verification run by hand or by the qa agent",
  ItemEditor: "local item-editor verification run by hand or by the qa agent",
  OfflineImportDraft: "local offline draft verification run by hand or by the qa agent",
  TakeBack: "local take-back verification run by hand or by the qa agent",
  TakeBackKept: "local take-back kept-rows verification run by hand or by the qa agent"
}

/** The browser journey command stem run by each partition extra, if any. */
const extraJourneyName: R.ReadonlyRecord<PartitionExtra, O.Option<string>> = {
  Ripgrep: O.none(),
  StaticReference: O.none(),
  StartupCpu: O.none(),
  DataGrid: O.some("GridKeys"),
  UiVerification: O.some("UiVerification"),
  SystemChrome: O.none(),
  JavaFromPin: O.none()
}

const extraJourneyHoldings = ({
  partition,
  extras
}: {
  readonly partition: Partition
  readonly extras: ReadonlyArray<PartitionExtra>
}): ReadonlyArray<Holding> =>
  A.map(A.getSomes(A.map(extras, (extra) => extraJourneyName[extra])), (name): Holding => ({
    unit: `journey:${name}`,
    partition: partition.id,
    part: O.none()
  }))

/** The words the documentation half of the laws is held under. */
const documentationUnit = "laws --shard documentation"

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

const whole = () => () => O.none<SlowSetName>()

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
      Packages: ({ selection, extras }) =>
        A.appendAll(
          holdingsOfTasks({
            partition,
            packages: partitionWorkspaces({ packages, selection }),
            tasks: CheckTier.tierTasks("ci"),
            part: whole
          }),
          extraJourneyHoldings({ partition, extras })
        ),
      Turbo: ({ tasks, selection, slowSet, extras }) =>
        A.appendAll(
          holdingsOfTasks({
            partition,
            packages: partitionWorkspaces({ packages, selection }),
            tasks,
            part: (pkg) => (task) =>
              O.filter(slowSet, (entry) => entry.package === pkg.name && entry.task === task).pipe(
                O.map((entry) => entry.set)
              )
          }),
          extraJourneyHoldings({ partition, extras })
        ),
      Laws: ({ shard }) =>
        shard === "Documentation"
          ? A.of<Holding>({ unit: documentationUnit, partition: partition.id, part: O.none() })
          : A.map(lawsHeldBy({ table, laws, partition }), (law): Holding => ({
              unit: law,
              partition: partition.id,
              part: O.none()
            })),
      Journeys: ({ journeys, extras }) =>
        A.appendAll(
          A.map(journeys, (journey): Holding => ({
            unit: `journey:${journey}`,
            partition: partition.id,
            part: O.none()
          })),
          extraJourneyHoldings({ partition, extras })
        ),
      Started: () => A.empty<Holding>()
    })(partition.work)
  }

/** Whether the named sets held for a unit cover every set name in `SlowSetName`. */
const setsComplete = (parts: ReadonlyArray<SlowSetName>): boolean =>
  A.every(SlowSetName.literals, (name) => A.contains(parts, name))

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
  if (A.dedupe(parts).length < parts.length) return O.some(CiPartitionsFinding.cases.Twice.make({ unit: name, held }))
  return setsComplete(parts) ? O.none() : O.some(CiPartitionsFinding.cases.Missing.make({ unit: name, held }))
}

/** The workspace names a partition gives, in its selection and its slow set. */
const namesOf = (partition: Partition): ReadonlyArray<string> => {
  const ofSelection = PackageSelection.match({
    All: () => A.empty<string>(),
    Named: ({ packages }) => packages,
    Under: ({ except, packages }) => A.appendAll(except, packages),
    AllBut: ({ packages }) => packages
  })
  return PartitionWork.match({
    Packages: ({ selection }) => ofSelection(selection),
    Turbo: ({ selection, slowSet }) =>
      A.appendAll(
        ofSelection(selection),
        slowSet.pipe(
          O.map((entry) => entry.package),
          O.toArray
        )
      ),
    Laws: () => A.empty<string>(),
    Journeys: () => A.empty<string>(),
    Started: () => A.empty<string>()
  })(partition.work)
}

/** The browser journey command stems referenced by a partition's journeys and extras. */
const journeyNamesOf = (partition: Partition): ReadonlyArray<string> =>
  PartitionWork.match({
    Packages: ({ extras }) => A.getSomes(A.map(extras, (extra) => extraJourneyName[extra])),
    Turbo: ({ extras }) => A.getSomes(A.map(extras, (extra) => extraJourneyName[extra])),
    Laws: () => A.empty<string>(),
    Journeys: ({ journeys, extras }) =>
      A.appendAll(journeys, A.getSomes(A.map(extras, (extra) => extraJourneyName[extra]))),
    Started: () => A.empty<string>()
  })(partition.work)

/** What is wrong with a partition's names and rule, among the workspace names, root laws, and journeys given. */
const namingFindings =
  (input: {
    readonly names: ReadonlyArray<string>
    readonly rootLaws: ReadonlyArray<string>
    readonly journeys: ReadonlyArray<string>
  }) =>
  (partition: Partition): ReadonlyArray<CiPartitionsFinding> => {
    const { names, rootLaws, journeys } = input
    const unknown = A.map(
      A.appendAll(
        A.appendAll(
          A.filter(namesOf(partition), (name) => !A.contains(names, name)),
          A.filter(lawNamesOf(partition), (name) => !A.contains(rootLaws, name))
        ),
        A.filter(journeyNamesOf(partition), (name) => !A.contains(journeys, name))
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
  readonly journeys: ReadonlyArray<string>
  readonly table: ReadonlyArray<Partition>
}): ReadonlyArray<CiPartitionsFinding> => {
  const { packages, laws, journeys, table } = input
  const rootLaws = A.filter(laws, (law) => !isDocLedgerTask(law))
  const ciJourneys = A.filter(journeys, (name) => !R.has(localOnlyJourneys, name))
  const holdings = A.flatMap(table, holdingsOf({ packages, laws, table }))
  const units = [
    ...A.flatMap(packages, (pkg) =>
      A.map(
        A.filter(CheckTier.tierTasks("full"), (task) => A.contains(pkg.scripts, task)),
        (task) => `${pkg.name}#${task}`
      )
    ),
    ...rootLaws,
    documentationUnit,
    ...A.map(ciJourneys, (name) => `journey:${name}`)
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
  const naming = A.flatMap(table, namingFindings({ names: A.map(packages, (pkg) => pkg.name), rootLaws, journeys }))
  const wrong = [...sameIds, ...naming, ...coverage]
  return A.isReadonlyArrayNonEmpty(wrong)
    ? A.prepend<CiPartitionsFinding, CiPartitionsFinding>(wrong, CiPartitionsFinding.cases.Refused.make({}))
    : A.of<CiPartitionsFinding>(CiPartitionsFinding.cases.Held.make({ partitions: table.length, units: units.length }))
}

const commandSuffix = ".command.ts"

/**
 * Reads the workspaces, laws and browser journey commands and judges the partition table against them.
 *
 * @category programs
 */
export const ciPartitions = Effect.fn("CiPartitions.ciPartitions")(function* (): Effect.fn.Return<
  ReadonlyArray<CiPartitionsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const packages = yield* workspacePackages()
  const laws = yield* lawTasks()
  const journeyDir = repo.join(repo.root, "apps/inventory/cli/src/commands/Journey")
  const journeyEntries = yield* repo.entries(journeyDir)
  const journeys = A.map(
    A.filter(
      journeyEntries,
      (entry) => !entry.directory && Str.endsWith(commandSuffix)(entry.name) && entry.name !== "Journey.command.ts"
    ),
    (entry) => Str.slice(0, entry.name.length - commandSuffix.length)(entry.name)
  )
  return partitionFindings({ packages, laws, journeys, table: partitions })
})
