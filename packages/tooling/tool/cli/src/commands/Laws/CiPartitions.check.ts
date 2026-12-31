/**
 * Every package task and browser journey CI runs is held by exactly one partition of the partition table, every
 * partition's names and profile rule exist, and every source file the nightly mutates is in exactly one of its groups.
 *
 * **Details**
 *
 * The law reads the workspaces, the laws and the journey commands, never the workflow. A unit of work is one
 * workspace's task among the full tier's (`CheckTier.tierTasks("full")`) that the workspace has a script for, each law
 * of the root half as turbo runs it (`lawTasks`), the documentation half of the laws, and each browser journey command
 * outside `localOnlyJourneys`. A journey that runs another one first (`journeysWithin`) holds both. Each is held once: by
 * one partition whole, or by partitions that run every set of it (`SLOW_SET`), each set once. A package added to
 * the repository lands in the partition whose selection takes every other one; a partition that names a workspace
 * the repository does not have, a law that is not one of its half or a journey command that does not exist, a profile
 * rule that names one, or an id given twice is refused too.
 *
 * The mutation groups (`FallowGroups.data.ts`) are held to the same rule by file: each TypeScript source of their
 * packages is in one group, and each file a group names exists.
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
import { journeysOf, lawNamesOf, lawsHeldBy, partitionExtrasFor, partitionWorkspaces } from "../Check/CiPlan.rules.ts"
import type { FallowGroup } from "../Ci/FallowGroup.schema.ts"
import { fallowGroups, mutationRoots } from "../Ci/FallowGroups.data.ts"

const named = (held: ReadonlyArray<string>): string =>
  A.isReadonlyArrayNonEmpty(held) ? A.join(held, ", ") : "no partition"

const unit = S.NonEmptyString.pipe(
  S.annotateKey({
    description:
      "The unit of work: a workspace's task or a root law as `<package>#<task>`, the documentation laws, or a browser journey as `journey:<Name>`"
  })
)
const sourceFile = S.NonEmptyString.pipe(
  S.annotateKey({ description: "A source file the nightly mutates, from the repository's root" })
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
  SameId: { partition: S.String.pipe(S.annotateKey({ description: "The id two partitions share" })) },
  Grouped: {
    groups: S.Int.pipe(S.annotateKey({ description: "How many mutation groups there are" })),
    files: S.Int.pipe(S.annotateKey({ description: "How many source files they hold" }))
  },
  Ungrouped: { file: sourceFile },
  GroupedTwice: { file: sourceFile, held: partitionList("Each mutation group that names it, once for each time") },
  GroupedGone: {
    file: sourceFile,
    group: S.String.pipe(S.annotateKey({ description: "The mutation group that names it" }))
  }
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
      SameId: ({ partition }) => err(`  ${partition} is the id of more than one partition. Give each its own`),
      Grouped: ({ groups, files }) =>
        out(
          `ci-partitions:check OK  the ${groups} groups of FallowGroups.data.ts hold each of ${files} source files once`
        ),
      Ungrouped: ({ file }) =>
        err(
          `ci-partitions:check FAIL  ${file} is in no mutation group. Add it to one of its package's in FallowGroups.data.ts`
        ),
      GroupedTwice: ({ file, held }) =>
        err(
          `ci-partitions:check FAIL  ${file} is named more than once, by ${named(held)}. Leave it in one mutation group`
        ),
      GroupedGone: ({ file, group }) =>
        err(
          `ci-partitions:check FAIL  ${group} names ${file}, which is no source file. Take it out of FallowGroups.data.ts`
        )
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
   * The `Grouped` case.
   *
   * @category models
   */
  export type Grouped = Extract<CiPartitionsFinding, { readonly _tag: "Grouped" }>
  /**
   * The `Grouped` case, encoded.
   *
   * @category models
   */
  export namespace Grouped {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Grouped"
      readonly groups: number
      readonly files: number
    }
  }
  /**
   * The `Ungrouped` case.
   *
   * @category models
   */
  export type Ungrouped = Extract<CiPartitionsFinding, { readonly _tag: "Ungrouped" }>
  /**
   * The `Ungrouped` case, encoded.
   *
   * @category models
   */
  export namespace Ungrouped {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ungrouped"
      readonly file: string
    }
  }
  /**
   * The `GroupedTwice` case.
   *
   * @category models
   */
  export type GroupedTwice = Extract<CiPartitionsFinding, { readonly _tag: "GroupedTwice" }>
  /**
   * The `GroupedTwice` case, encoded.
   *
   * @category models
   */
  export namespace GroupedTwice {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "GroupedTwice"
      readonly file: string
      readonly held: ReadonlyArray<string>
    }
  }
  /**
   * The `GroupedGone` case.
   *
   * @category models
   */
  export type GroupedGone = Extract<CiPartitionsFinding, { readonly _tag: "GroupedGone" }>
  /**
   * The `GroupedGone` case, encoded.
   *
   * @category models
   */
  export namespace GroupedGone {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "GroupedGone"
      readonly file: string
      readonly group: string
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
    | Grouped.Encoded
    | Ungrouped.Encoded
    | GroupedTwice.Encoded
    | GroupedGone.Encoded
}

/** One partition's hold on a unit of work: the whole of it, or one named set of it. */
interface Holding {
  readonly unit: string
  readonly partition: PartitionId
  readonly part: O.Option<SlowSetName>
}

/** Browser journey commands kept for local or manual verification and excluded from CI partition coverage. */
const localOnlyJourneys: R.ReadonlyRecord<string, string> = {
  ImportSample: "local sample-import verification run by hand or by the qa agent",
  InventoryComparisonFeed: "local inventory feed verification in Docker run by hand or by the qa agent",
  ItemEditor: "local item-editor verification run by hand or by the qa agent",
  OfflineImportDraft: "local offline draft verification run by hand or by the qa agent",
  OfflineImportReadiness: "local offline readiness verification run by hand or by the qa agent",
  OfflineImportSharing: "local draft-sharing verification run by hand or by the qa agent",
  TakeBack: "local take-back verification run by hand or by the qa agent",
  TakeBackKept: "local take-back kept-rows verification run by hand or by the qa agent"
}

/** The journeys a CI journey runs on its own site before its own, each by the name of its command's file. */
const journeysWithin: R.ReadonlyRecord<string, ReadonlyArray<string>> = {
  ImportSeries: ["ApiReference"]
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

/** The browser journeys that extras run, by their command's stem. */
const journeysOfExtras = (extras: ReadonlyArray<PartitionExtra>): ReadonlyArray<string> =>
  A.getSomes(A.map(extras, (extra) => extraJourneyName[extra]))

const extraJourneyHoldings = ({
  partition,
  extras
}: {
  readonly partition: Partition
  readonly extras: ReadonlyArray<PartitionExtra>
}): ReadonlyArray<Holding> =>
  A.map(journeysOfExtras(extras), (name): Holding => ({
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
          A.map(
            A.flatMap(journeys, (journey) => [
              journey,
              ...O.getOrElse(R.get(journeysWithin, journey), A.empty<string>)
            ]),
            (journey): Holding => ({
              unit: `journey:${journey}`,
              partition: partition.id,
              part: O.none()
            })
          ),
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
  A.appendAll(journeysOf(partition), journeysOfExtras(partitionExtrasFor({ partition, tasks: O.none() })))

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
      Night: () => A.empty<CiPartitionsFinding>()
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

/**
 * What the law finds of the mutation groups among the source files given, each from the repository's root: a file in no
 * group or named twice, a named file that does not exist; or, when there is none, how many groups hold how many files.
 *
 * @category getters
 */
export const groupFindings = (input: {
  readonly groups: ReadonlyArray<FallowGroup>
  readonly sources: ReadonlyArray<string>
}): ReadonlyArray<CiPartitionsFinding> => {
  const { groups, sources } = input
  const entries = A.flatMap(groups, ({ files, id, root }) =>
    A.map(files, (file) => ({ file: `${root}/${file}`, group: id }))
  )
  const gone = A.map(
    A.filter(entries, ({ file }) => !A.contains(sources, file)),
    (entry): CiPartitionsFinding => CiPartitionsFinding.cases.GroupedGone.make(entry)
  )
  const heldOtherwise = A.flatMap(sources, (file): ReadonlyArray<CiPartitionsFinding> => {
    const held = A.map(
      A.filter(entries, (entry) => entry.file === file),
      ({ group }) => group
    )
    if (held.length === 1) return []
    return A.isReadonlyArrayNonEmpty(held)
      ? [CiPartitionsFinding.cases.GroupedTwice.make({ file, held })]
      : [CiPartitionsFinding.cases.Ungrouped.make({ file })]
  })
  const wrong = A.appendAll(gone, heldOtherwise)
  return A.isReadonlyArrayNonEmpty(wrong)
    ? wrong
    : [CiPartitionsFinding.cases.Grouped.make({ groups: groups.length, files: sources.length })]
}

/** The source files of the packages the nightly mutates, from the repository's root. */
const mutationSources = Effect.fn("CiPartitions.mutationSources")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const files = yield* Effect.forEach(mutationRoots, (root) => repo.files(repo.join(repo.root, root, "src")), {
    concurrency: 1
  })
  return A.filter(
    A.map(A.flatten(files), (file) => repo.relative(file, repo.root)),
    (file) => /\.tsx?$/.test(file) && !Str.endsWith(".d.ts")(file)
  )
})

const commandSuffix = ".command.ts"

/**
 * Reads the workspaces, laws and browser journey commands and judges the partition table against them, then the source
 * files the nightly mutates and judges their groups.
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
  const sources = yield* mutationSources()
  return A.appendAll(
    partitionFindings({ packages, laws, journeys, table: partitions }),
    groupFindings({ groups: fallowGroups, sources })
  )
})
