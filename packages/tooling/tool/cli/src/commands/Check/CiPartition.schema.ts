/**
 * Defines what a CI partition is and what a run's plan of them is: the job a partition is, the required name it
 * answers to, what it runs and on which runner settings, which change reaches it and what it weighs; then the plan a
 * run allocates from the table, with a reason for each partition it leaves out.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { jsonCollection } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { ProfileJob } from "./CheckProfile.schema.ts"

/**
 * A list of `item`, and the codec of its JSON text, as a workflow's expressions read a step's output.
 */
const jsonListOf = <Item extends S.Constraint>(item: Item) =>
  S.Array(item).pipe(
    withStatics((collection) => ({
      FromJson: S.fromJsonString(collection).pipe(withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) })))
    }))
  )

/**
 * One partition of CI, as a run's matrix and the plan command name it
 *
 * @see {@link PartitionId.Encoded} for the input alternatives including `"rest-longest"` and `"cli-tests-second"`
 * @category models
 */
// literal-case: typed on the command line (`beep ci plan --verify <partition>`) and read in the workflow's matrix
export const PartitionId = LiteralKit([
  "rest-longest",
  "rest-catalog-domain",
  "cli-tests-second",
  "cli-tests-third",
  "rest-drivers",
  "rest-modeling-heavy",
  "rest-modeling",
  "rest-others",
  "rest-short",
  "rest-docs",
  "rest-app",
  "app-tests-second",
  "rest-app-companions",
  "rest-agent-record",
  "laws-promises",
  "laws-ledgers",
  "laws-scratch",
  "laws-code",
  "laws-heavy",
  "laws-operations",
  "laws-configs",
  "laws-companions",
  "laws-root",
  "laws-documentation",
  "web",
  "slow-grid",
  "slow-cli-access",
  "slow-app-map-attack",
  "slow-others",
  "slow-app-first",
  "slow-app-third",
  "slow-app-fourth",
  "two-reviewers",
  "journeys-second",
  "journeys-third",
  "prove",
  "verify",
  "verify-access",
  "fold",
  "fold-second",
  "mutants",
  "mutants-catalog",
  "reason",
  "preview",
  "fallow-audit",
  "similar-code-review"
]).pipe(
  $I.annotate("PartitionId", { description: "One partition of CI, as a run's matrix and the plan command name it" }),
  withStatics((schema) => ({
    /**
     * A list of partitions, and its JSON text, as a workflow reads the list each required name waits for.
     */
    Collection: jsonListOf(schema)
  }))
)

export type PartitionId = typeof PartitionId.Type

export declare namespace PartitionId {
  /**
   * `PartitionId` as it is written.
   *
   * @see {@link PartitionId} for the schema that distinguishes the cases including `"rest-longest"` and `"cli-tests-second"`
   * @category models
   */
  export type Encoded =
    | "rest-longest"
    | "rest-catalog-domain"
    | "cli-tests-second"
    | "cli-tests-third"
    | "rest-drivers"
    | "rest-modeling-heavy"
    | "rest-modeling"
    | "rest-others"
    | "rest-short"
    | "rest-docs"
    | "rest-app"
    | "app-tests-second"
    | "rest-app-companions"
    | "rest-agent-record"
    | "laws-promises"
    | "laws-ledgers"
    | "laws-scratch"
    | "laws-code"
    | "laws-heavy"
    | "laws-operations"
    | "laws-configs"
    | "laws-companions"
    | "laws-root"
    | "laws-documentation"
    | "web"
    | "slow-grid"
    | "slow-cli-access"
    | "slow-app-map-attack"
    | "slow-others"
    | "slow-app-first"
    | "slow-app-third"
    | "slow-app-fourth"
    | "two-reviewers"
    | "journeys-second"
    | "journeys-third"
    | "prove"
    | "verify"
    | "verify-access"
    | "fold"
    | "fold-second"
    | "mutants"
    | "mutants-catalog"
    | "reason"
    | "preview"
    | "fallow-audit"
    | "similar-code-review"
}

/**
 * The required name a partition's result is held by
 *
 * **Details**
 *
 * `Check` is "Check, test and build" and `Proofs` is "Proofs and search of the model", two names the rule on main
 * requires; `Neither` is a partition no required name waits for.
 *
 * @see {@link RequiredName.Encoded} for the input alternatives including `"Check"` and `"Proofs"`
 * @category models
 */
export const RequiredName = LiteralKit(["Check", "Proofs", "Neither"]).pipe(
  $I.annotate("RequiredName", { description: "The required name a partition's result is held by" })
)

export type RequiredName = typeof RequiredName.Type

export declare namespace RequiredName {
  /**
   * `RequiredName` as it is written.
   *
   * @see {@link RequiredName} for the schema that distinguishes the cases including `"Check"` and `"Proofs"`
   * @category models
   */
  export type Encoded = "Check" | "Proofs" | "Neither"
}

const packageNames = (description: string) => S.Array(S.NonEmptyString).pipe(S.annotateKey({ description }))
const folderPrefixes = (description: string) => S.Array(S.NonEmptyString).pipe(S.annotateKey({ description }))

/**
 * Which workspaces a partition's turbo run takes
 *
 * **Details**
 *
 * `All` is a run with no filter; `Named` is one `--filter=<name>` for each name; `Under` is every workspace beneath
 * `folders` except `except`, plus any additional workspaces named in `packages`; `AllBut` is every other workspace,
 * leaving out `packages` and any workspace beneath `folders`.
 *
 * @see {@link PackageSelection.Encoded} for the input alternatives including `All.Encoded` and `Named.Encoded`
 * @category models
 */
export const PackageSelection = S.TaggedUnion({
  All: {},
  Named: { packages: packageNames("The workspaces taken, by package name") },
  Under: {
    folders: folderPrefixes("The workspace directories whose packages are taken"),
    except: packageNames("Workspaces under those folders left out, by package name"),
    packages: packageNames("Additional workspaces outside those folders taken, by package name").pipe(
      S.withConstructorDefault(Effect.succeed([]))
    )
  },
  AllBut: {
    packages: packageNames("The workspaces left out, by package name"),
    folders: folderPrefixes("The workspace directories left out")
  }
}).pipe($I.annotate("PackageSelection", { description: "Which workspaces a partition's turbo run takes" }))

export type PackageSelection = typeof PackageSelection.Type

export declare namespace PackageSelection {
  /**
   * Narrows `PackageSelection` to records whose `_tag` is `"All"`.
   *
   * @category models
   */
  export type All = Extract<PackageSelection, { readonly _tag: "All" }>
  /**
   * The wire representation of the `All` case of `PackageSelection` is available as `Encoded`.
   *
   * @category models
   */
  export namespace All {
    /**
     * The `All` case of `PackageSelection` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "All"
    }
  }
  /**
   * Narrows `PackageSelection` to records whose `_tag` is `"Named"`. Read the decoded payload from `packages`.
   *
   * @category models
   */
  export type Named = Extract<PackageSelection, { readonly _tag: "Named" }>
  /**
   * The wire representation of the `Named` case of `PackageSelection` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Named {
    /**
     * The `Named` case of `PackageSelection` in its serialized form, with `packages`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Named"
      readonly packages: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `PackageSelection` to records whose `_tag` is `"Under"`. Read the decoded payload from `folders`, `except`,
   * and `packages`.
   *
   * @category models
   */
  export type Under = Extract<PackageSelection, { readonly _tag: "Under" }>
  /**
   * The wire representation of the `Under` case of `PackageSelection` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Under {
    /**
     * The `Under` case of `PackageSelection` in its serialized form, with `folders`, `except`, and `packages`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Under"
      readonly folders: ReadonlyArray<string>
      readonly except: ReadonlyArray<string>
      readonly packages: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `PackageSelection` to records whose `_tag` is `"AllBut"`. Read the decoded payload from `packages` and
   * `folders`.
   *
   * @category models
   */
  export type AllBut = Extract<PackageSelection, { readonly _tag: "AllBut" }>
  /**
   * The wire representation of the `AllBut` case of `PackageSelection` is available as `Encoded`.
   *
   * @category models
   */
  export namespace AllBut {
    /**
     * The `AllBut` case of `PackageSelection` in its serialized form, with `packages` and `folders`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AllBut"
      readonly packages: ReadonlyArray<string>
      readonly folders: ReadonlyArray<string>
    }
  }
  /**
   * The encoded form accepted by the `PackageSelection` schema.
   *
   * @see {@link PackageSelection} for the schema that distinguishes the cases including `All.Encoded` and `Named.Encoded`
   * @category models
   */
  export type Encoded = All.Encoded | Named.Encoded | Under.Encoded | AllBut.Encoded
}

/**
 * Which set of a package task's slow tests a partition runs
 *
 * @see {@link SlowSetName.Encoded} for the input alternatives including `"first"` and `"second"`
 * @category models
 */
// literal-case: SLOW_SET environment values read by the app's slow Vitest config
export const SlowSetName = LiteralKit(["first", "second", "third", "fourth"]).pipe(
  $I.annotate("SlowSetName", { description: "Which set of a package task's slow tests a partition runs" })
)

export type SlowSetName = typeof SlowSetName.Type

export declare namespace SlowSetName {
  /**
   * `SlowSetName` as it is written.
   *
   * @see {@link SlowSetName} for the schema that distinguishes the cases including `"first"` and `"second"`
   * @category models
   */
  export type Encoded = "first" | "second" | "third" | "fourth"
}

/**
 * The named set of one package task a partition's SLOW_SET takes
 *
 * **Details**
 *
 * `SLOW_SET` names a set of files for the whole turbo run, and only the named package's task reads it: that task runs
 * one set of its files, every other task of the run runs whole.
 *
 * @see {@link SlowSet.Encoded} for fields such as `set` and `package`
 * @category models
 */
export class SlowSet extends S.Opaque<SlowSet, { readonly brand: unique symbol }>()(
  S.Struct({
    set: SlowSetName.pipe(S.annotateKey({ description: "Which named set of slow files this partition runs" })),
    package: S.NonEmptyString.pipe(S.annotateKey({ description: "The workspace whose task reads SLOW_SET" })),
    task: S.NonEmptyString.pipe(S.annotateKey({ description: "The task that reads it" }))
  }).pipe($I.annotate("SlowSet", { description: "The named set of one package task a partition's SLOW_SET takes" }))
) {}

export declare namespace SlowSet {
  /**
   * The encoded value of `SlowSet`, written out.
   *
   * @see {@link SlowSet} for the schema that checks fields such as `set` and `package`
   * @category models
   */
  export interface Encoded {
    readonly set: SlowSetName.Encoded
    readonly package: string
    readonly task: string
  }
}

/**
 * A step a partition runs beside its turbo run
 *
 * **Details**
 *
 * `Ripgrep` installs ripgrep for the CLI's published search test; `StaticReference` reads the docs site's static
 * reference in the runner's Chrome and keeps its screenshots; `StartupCpu` records the site's startup CPU and never fails the
 * job; `DataGrid` types on the grid and `UiVerification` checks kit and Result controls in Chrome; `SystemChrome` installs
 * system Chromium for tests that open the browser themselves; `JavaFromPin` sets up Java and the reasoner's jar from its pin and
 * keeps the jar.
 *
 * @see {@link PartitionExtra.Encoded} for the input alternatives including `"Ripgrep"` and `"StaticReference"`
 * @category models
 */
export const PartitionExtra = LiteralKit([
  "Ripgrep",
  "StaticReference",
  "StartupCpu",
  "DataGrid",
  "UiVerification",
  "SystemChrome",
  "JavaFromPin"
]).pipe($I.annotate("PartitionExtra", { description: "A step a partition runs beside its turbo run" }))

export type PartitionExtra = typeof PartitionExtra.Type

export declare namespace PartitionExtra {
  /**
   * `PartitionExtra` as it is written.
   *
   * @see {@link PartitionExtra} for the schema that distinguishes the cases including `"Ripgrep"` and `"StaticReference"`
   * @category models
   */
  export type Encoded =
    | "Ripgrep"
    | "StaticReference"
    | "StartupCpu"
    | "DataGrid"
    | "UiVerification"
    | "SystemChrome"
    | "JavaFromPin"
}

/**
 * Which half of the root laws a partition runs
 *
 * **Details**
 *
 * `Root` is `check laws --shard root`, with the scratchpad's install, and on the partition `laws-root`, on a push, the
 * bans' ledgers again against the last passing push; `Documentation` is `check laws --shard documentation`, with the
 * documentation ledgers again.
 *
 * @see {@link LawsShard.Encoded} for the input alternatives `"Root"` and `"Documentation"`
 * @category models
 */
export const LawsShard = LiteralKit(["Root", "Documentation"]).pipe(
  $I.annotate("LawsShard", { description: "Which half of the root laws a partition runs" })
)

export type LawsShard = typeof LawsShard.Type

export declare namespace LawsShard {
  /**
   * `LawsShard` as it is written.
   *
   * @see {@link LawsShard} for the schema that distinguishes the cases `"Root"` and `"Documentation"`
   * @category models
   */
  export type Encoded = "Root" | "Documentation"
}

const lawNames = S.Array(S.NonEmptyString).pipe(
  S.annotateKey({ description: "The laws taken, each as turbo runs it (`@beep/repo-cli#promises:check`)" })
)

/**
 * Which laws of its half a partition runs
 *
 * **Details**
 *
 * `Named` is the laws it lists, each as turbo runs it; `Rest` is every law of the half that no other partition of the
 * table names, so a law added to the repository lands in it. A runner runs them with `check laws --part <id>`.
 *
 * @see {@link LawSelection.Encoded} for the input alternatives `Named.Encoded` and `Rest.Encoded`
 * @see {@link LawsShard} for the half of the laws that the selection covers
 * @category models
 */
export const LawSelection = S.TaggedUnion({
  Named: { laws: lawNames },
  Rest: {}
}).pipe($I.annotate("LawSelection", { description: "Which laws of its half a partition runs" }))

export type LawSelection = typeof LawSelection.Type

export declare namespace LawSelection {
  /**
   * Narrows `LawSelection` to records whose `_tag` is `"Named"`. Read the decoded payload from `laws`.
   *
   * @category models
   */
  export type Named = Extract<LawSelection, { readonly _tag: "Named" }>
  /**
   * The wire representation of the `Named` case of `LawSelection` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Named {
    /**
     * The `Named` case of `LawSelection` in its serialized form, with `laws`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Named"
      readonly laws: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `LawSelection` to records whose `_tag` is `"Rest"`.
   *
   * @category models
   */
  export type Rest = Extract<LawSelection, { readonly _tag: "Rest" }>
  /**
   * The wire representation of the `Rest` case of `LawSelection` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Rest {
    /**
     * The `Rest` case of `LawSelection` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Rest"
    }
  }
  /**
   * The encoded form accepted by the `LawSelection` schema.
   *
   * @see {@link LawSelection} for the schema that distinguishes the cases `Named.Encoded` and `Rest.Encoded`
   * @category models
   */
  export type Encoded = Named.Encoded | Rest.Encoded
}

/**
 * A browser journey a partition runs
 *
 * **Details**
 *
 * `TwoReviewers` is two reviewers on one draft, expecting the chosen value; `BrowserAccounts` switches
 * and signs out two accounts on one browser; `Username` changes a sign-in username and checks both sign-in methods;
 * `BrowserHandoff` redeems a browser handoff and refuses its reuse. `ImportSeries` sends a read from each development
 * API reference document, then checks repeated uploads and take-back, all on one disposable site.
 *
 * @see {@link Journey.Encoded} for the input alternatives including `"TwoReviewers"` and `"BrowserAccounts"`
 * @category models
 */
export const Journey = LiteralKit([
  "TwoReviewers",
  "BrowserAccounts",
  "Username",
  "BrowserHandoff",
  "ImportSeries"
]).pipe($I.annotate("Journey", { description: "A browser journey a partition runs" }))

export type Journey = typeof Journey.Type

export declare namespace Journey {
  /**
   * `Journey` as it is written.
   *
   * @see {@link Journey} for the schema that distinguishes the cases including `"TwoReviewers"` and `"BrowserAccounts"`
   * @category models
   */
  export type Encoded = "TwoReviewers" | "BrowserAccounts" | "Username" | "BrowserHandoff" | "ImportSeries"
}

const extras = S.Array(PartitionExtra).pipe(S.annotateKey({ description: "The steps it runs beside turbo, in order" }))

/**
 * A job of its own that a pull request starts beside the check's matrices, by its id in its workflow
 *
 * **Details**
 *
 * `preview` is the pull request's preview deploy, `audit` the Fallow audit and `similar-code-review` the Fallow similar
 * code review, each a job of `ci.yml` that starts when the plan lists it. Each runs its own steps.
 *
 * @see {@link StartedJob.Encoded} for the input alternatives including `"preview"` and `"audit"`
 * @category models
 */
// literal-case: the job ids of the workflows, which their expressions name
export const StartedJob = LiteralKit(["preview", "audit", "similar-code-review"]).pipe(
  $I.annotate("StartedJob", {
    description: "A job of its own that a pull request starts beside the check's matrices, by its id in its workflow"
  }),
  withStatics((schema) => ({
    /**
     * A list of started jobs, and its JSON text, as the plan job publishes the ones it allocates.
     */
    Collection: jsonListOf(schema)
  }))
)

export type StartedJob = typeof StartedJob.Type

export declare namespace StartedJob {
  /**
   * `StartedJob` as it is written.
   *
   * @see {@link StartedJob} for the schema that distinguishes the cases including `"preview"` and `"audit"`
   * @category models
   */
  export type Encoded = "preview" | "audit" | "similar-code-review"
}

/**
 * What a partition runs
 *
 * **Details**
 *
 * `Packages` is `check packages`, the CI tier's package tasks, for the selected workspaces; `Turbo` is `turbo run`
 * of named tasks for the selected workspaces, with an optional `SLOW_SET`; `Laws` is the selected laws of one half of
 * the root laws; `Journeys` is browser journeys, one after another, with any extra steps run beside them; `Started` is
 * a job of its own that runs its own steps, which the plan starts or leaves out and no matrix holds. Each of the first
 * two carries the steps it runs beside its main one.
 *
 * @see {@link PartitionWork.Encoded} for the input alternatives including `Packages.Encoded` and `Turbo.Encoded`
 * @category models
 */
export const PartitionWork = S.TaggedUnion({
  Packages: { selection: PackageSelection, extras },
  Turbo: {
    tasks: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The turbo tasks, in the order turbo is given them" })
    ),
    selection: PackageSelection,
    slowSet: S.OptionFromNullOr(SlowSet),
    extras
  },
  Laws: { shard: LawsShard, laws: LawSelection },
  Journeys: {
    journeys: S.Array(Journey).pipe(S.annotateKey({ description: "The journeys, in the order they run" })),
    extras: extras.pipe(S.withConstructorDefault(Effect.succeed([])))
  },
  Started: { job: StartedJob }
}).pipe($I.annotate("PartitionWork", { description: "What a partition runs" }))

export type PartitionWork = typeof PartitionWork.Type

export declare namespace PartitionWork {
  /**
   * Narrows `PartitionWork` to records whose `_tag` is `"Packages"`.
   *
   * @category models
   */
  export type Packages = Extract<PartitionWork, { readonly _tag: "Packages" }>
  /**
   * The wire representation of the `Packages` case of `PartitionWork` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Packages {
    /**
     * The `Packages` case of `PartitionWork` in its serialized form, with `selection`, `extras`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Packages"
      readonly selection: PackageSelection.Encoded
      readonly extras: ReadonlyArray<PartitionExtra.Encoded>
    }
  }
  /**
   * Narrows `PartitionWork` to records whose `_tag` is `"Turbo"`.
   *
   * @category models
   */
  export type Turbo = Extract<PartitionWork, { readonly _tag: "Turbo" }>
  /**
   * The wire representation of the `Turbo` case of `PartitionWork` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Turbo {
    /**
     * The `Turbo` case of `PartitionWork` in its serialized form, with `tasks`, `selection`, `slowSet`, `extras`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Turbo"
      readonly tasks: ReadonlyArray<string>
      readonly selection: PackageSelection.Encoded
      readonly slowSet: SlowSet.Encoded | null
      readonly extras: ReadonlyArray<PartitionExtra.Encoded>
    }
  }
  /**
   * Narrows `PartitionWork` to records whose `_tag` is `"Laws"`. Read the decoded payload from `shard`, `laws`.
   *
   * @category models
   */
  export type Laws = Extract<PartitionWork, { readonly _tag: "Laws" }>
  /**
   * The wire representation of the `Laws` case of `PartitionWork` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Laws {
    /**
     * The `Laws` case of `PartitionWork` in its serialized form, with `shard`, `laws`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Laws"
      readonly shard: LawsShard.Encoded
      readonly laws: LawSelection.Encoded
    }
  }
  /**
   * Narrows `PartitionWork` to records whose `_tag` is `"Journeys"`. Read the decoded payload from `journeys` and
   * `extras`.
   *
   * @category models
   */
  export type Journeys = Extract<PartitionWork, { readonly _tag: "Journeys" }>
  /**
   * The wire representation of the `Journeys` case of `PartitionWork` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Journeys {
    /**
     * The `Journeys` case of `PartitionWork` in its serialized form, with `journeys` and `extras`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Journeys"
      readonly journeys: ReadonlyArray<Journey.Encoded>
      readonly extras: ReadonlyArray<PartitionExtra.Encoded>
    }
  }
  /**
   * Narrows `PartitionWork` to records whose `_tag` is `"Started"`. Read the decoded payload from `job`.
   *
   * @category models
   */
  export type Started = Extract<PartitionWork, { readonly _tag: "Started" }>
  /**
   * The wire representation of the `Started` case of `PartitionWork` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Started {
    /**
     * The `Started` case of `PartitionWork` in its serialized form, with `job`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Started"
      readonly job: StartedJob.Encoded
    }
  }
  /**
   * The encoded form accepted by the `PartitionWork` schema.
   *
   * @see {@link PartitionWork} for the schema that distinguishes the cases including `Packages.Encoded` and `Turbo.Encoded`
   * @category models
   */
  export type Encoded = Packages.Encoded | Turbo.Encoded | Laws.Encoded | Journeys.Encoded | Started.Encoded
}

/**
 * How many times a pull request runs the longest properties
 *
 * **Details**
 *
 * `Full` sets nothing; `ShortWhileNoCache` sets `PROPERTY_RUNS=short` on a pull request while no turbo cache is
 * shared.
 *
 * @see {@link PropertyRuns.Encoded} for the input alternatives `"Full"` and `"ShortWhileNoCache"`
 * @category models
 */
export const PropertyRuns = LiteralKit(["Full", "ShortWhileNoCache"]).pipe(
  $I.annotate("PropertyRuns", { description: "How many times a pull request runs the longest properties" })
)

export type PropertyRuns = typeof PropertyRuns.Type

export declare namespace PropertyRuns {
  /**
   * `PropertyRuns` as it is written.
   *
   * @see {@link PropertyRuns} for the schema that distinguishes the cases `"Full"` and `"ShortWhileNoCache"`
   * @category models
   */
  export type Encoded = "Full" | "ShortWhileNoCache"
}

const width = (description: string) =>
  S.OptionFromNullOr(S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description })))

/**
 * The settings a partition's runner is given
 *
 * **Details**
 *
 * The parts of a job that differ between partitions: its timeout, turbo's width (`--concurrency`) and the test
 * workers (`VITEST_MAX_WORKERS`), none where the job names none; whether it runs every task again with `--force` and
 * writes the shared cache on the forcing event; whether it reads the shared turbo cache at all; whether turbo goes on
 * after a failure (`--continue`); the property runs on a pull request; whether it reads the workflow runs (the
 * ledgers' base); and the name its turbo times are kept under, none where it keeps none.
 *
 * @see {@link RunnerSettings.Encoded} for fields such as `timeoutMinutes` and `concurrency`
 * @category models
 */
export class RunnerSettings extends S.Opaque<RunnerSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    timeoutMinutes: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The job's timeout, in minutes" })
    ),
    concurrency: width("How many tasks turbo starts at once"),
    vitestWorkers: width("How many workers each test run starts"),
    forced: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the forcing event runs every task again and writes" })
    ),
    sharedCache: S.Boolean.pipe(S.annotateKey({ description: "Whether the job reads turbo's shared cache" })),
    continueOnFailure: S.Boolean.pipe(S.annotateKey({ description: "Whether turbo goes on after a task fails" })),
    propertyRuns: PropertyRuns,
    readsRuns: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the job may read the repository's workflow runs" })
    ),
    times: S.OptionFromNullOr(
      S.NonEmptyString.pipe(S.annotateKey({ description: "The artifact turbo's times are kept under" }))
    )
  }).pipe($I.annotate("RunnerSettings", { description: "The settings a partition's runner is given" }))
) {}

export declare namespace RunnerSettings {
  /**
   * The encoded value of `RunnerSettings`, written out.
   *
   * @see {@link RunnerSettings} for the schema that checks fields such as `timeoutMinutes` and `concurrency`
   * @category models
   */
  export interface Encoded {
    readonly timeoutMinutes: number
    readonly concurrency: number | null
    readonly vitestWorkers: number | null
    readonly forced: boolean
    readonly sharedCache: boolean
    readonly continueOnFailure: boolean
    readonly propertyRuns: PropertyRuns.Encoded
    readonly readsRuns: boolean
    readonly times: string | null
  }
}

/**
 * Which change reaches a partition
 *
 * **Details**
 *
 * `Every` is every change, documents included: the root laws; `Profiled` is what the named job's profile rule says
 * (`check profile <job>`), the same rule the job asks today; `PullRequests` is that rule on a pull request and no
 * other event, as the preview and the Fallow audit start on a pull request alone; `Night` is the nightly run,
 * scheduled or asked for by hand, and no other event: the scan for similar functions, which reports and blocks nothing.
 *
 * @see {@link PartitionReach.Encoded} for the input alternatives including `Every.Encoded` and `Profiled.Encoded`
 * @category models
 */
export const PartitionReach = S.TaggedUnion({
  Every: {},
  Profiled: { job: ProfileJob },
  PullRequests: { job: ProfileJob },
  Night: {}
}).pipe($I.annotate("PartitionReach", { description: "Which change reaches a partition" }))

export type PartitionReach = typeof PartitionReach.Type

export declare namespace PartitionReach {
  /**
   * Narrows `PartitionReach` to records whose `_tag` is `"Every"`.
   *
   * @category models
   */
  export type Every = Extract<PartitionReach, { readonly _tag: "Every" }>
  /**
   * The wire representation of the `Every` case of `PartitionReach` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Every {
    /**
     * The `Every` case of `PartitionReach` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Every"
    }
  }
  /**
   * Narrows `PartitionReach` to records whose `_tag` is `"Profiled"`. Read the decoded payload from `job`.
   *
   * @category models
   */
  export type Profiled = Extract<PartitionReach, { readonly _tag: "Profiled" }>
  /**
   * The wire representation of the `Profiled` case of `PartitionReach` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Profiled {
    /**
     * The `Profiled` case of `PartitionReach` in its serialized form, with `job`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Profiled"
      readonly job: ProfileJob.Encoded
    }
  }
  /**
   * Narrows `PartitionReach` to records whose `_tag` is `"PullRequests"`. Read the decoded payload from `job`.
   *
   * @category models
   */
  export type PullRequests = Extract<PartitionReach, { readonly _tag: "PullRequests" }>
  /**
   * The wire representation of the `PullRequests` case of `PartitionReach` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PullRequests {
    /**
     * The `PullRequests` case of `PartitionReach` in its serialized form, with `job`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PullRequests"
      readonly job: ProfileJob.Encoded
    }
  }
  /**
   * Narrows `PartitionReach` to records whose `_tag` is `"Night"`.
   *
   * @category models
   */
  export type Night = Extract<PartitionReach, { readonly _tag: "Night" }>
  /**
   * The wire representation of the `Night` case of `PartitionReach` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Night {
    /**
     * The `Night` case of `PartitionReach` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Night"
    }
  }
  /**
   * The encoded form accepted by the `PartitionReach` schema.
   *
   * @see {@link PartitionReach} for the schema that distinguishes the cases including `Every.Encoded` and `Profiled.Encoded`
   * @category models
   */
  export type Encoded = Every.Encoded | Profiled.Encoded | PullRequests.Encoded | Night.Encoded
}

/**
 * One job of CI: what it runs, on which settings, which change reaches it and what it weighs
 *
 * **Details**
 *
 * `name` is the job's name in the checks list. `weight` is its work in seconds, which packing reads; `alone` is the
 * recorded reason it keeps a runner to itself, none where it may share one. `replay` is what is left of its work when
 * turbo's shared cache holds every result: such partitions share runners on the merge queue's push to `main`, one with
 * a reason to run alone too, since a runner works its partitions one after another. None where it never shares so.
 *
 * @see {@link Partition.Encoded} for fields such as `id` and `name`
 * @see {@link PartitionBin} for how the planner groups weighted partitions
 * @category models
 */
export class Partition extends S.Opaque<Partition, { readonly brand: unique symbol }>()(
  S.Struct({
    id: PartitionId,
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The job's name in the checks list" })),
    required: RequiredName,
    work: PartitionWork,
    runner: RunnerSettings,
    reach: PartitionReach,
    weight: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description: "Its work, in seconds" })),
    alone: S.OptionFromNullOr(S.NonEmptyString.pipe(S.annotateKey({ description: "Why it keeps a runner to itself" }))),
    replay: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "Its seconds where the shared cache holds every result, its extra steps included" }),
      S.OptionFromNullOr,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("Partition", {
      description: "One job of CI: what it runs, on which settings, which change reaches it and what it weighs"
    })
  )
) {}

export declare namespace Partition {
  /**
   * The encoded value of `Partition`, written out.
   *
   * @see {@link Partition} for the schema that checks fields such as `id` and `name`
   * @category models
   */
  export interface Encoded {
    readonly id: PartitionId.Encoded
    readonly name: string
    readonly required: RequiredName.Encoded
    readonly work: PartitionWork.Encoded
    readonly runner: RunnerSettings.Encoded
    readonly reach: PartitionReach.Encoded
    readonly weight: number
    readonly alone: string | null
    readonly replay: number | null
  }
}

/**
 * An event a plan of ci.yml is made for: a pull request, a merge group, a push or the nightly run
 *
 * **Details**
 *
 * The census's three events, and the nightly forced run of everything on `main`: `schedule` when the night starts
 * it, `workflow_dispatch` when a person asks for it again (`gh workflow run ci.yml --ref main`). A pull
 * request, a merge group and the merge queue's push to `main` allocate what the change reaches; any other push and the
 * night allocate every partition, but those that start on a pull request alone.
 *
 * @see {@link PlanEvent.Encoded} for the input alternatives including `"pull_request"` and `"merge_group"`
 * @category models
 */
// literal-case: GitHub's event names, as `GITHUB_EVENT_NAME` gives them
export const PlanEvent = LiteralKit(["pull_request", "merge_group", "push", "schedule", "workflow_dispatch"]).pipe(
  $I.annotate("PlanEvent", {
    description: "An event a plan of ci.yml is made for: a pull request, a merge group, a push or the nightly run"
  })
)

export type PlanEvent = typeof PlanEvent.Type

export declare namespace PlanEvent {
  /**
   * `PlanEvent` as GitHub writes it.
   *
   * @see {@link PlanEvent} for the schema that distinguishes the cases including `"pull_request"` and `"merge_group"`
   * @category models
   */
  export type Encoded = "pull_request" | "merge_group" | "push" | "schedule" | "workflow_dispatch"
}

/**
 * Why a run's plan leaves a partition out
 *
 * **Details**
 *
 * `DocumentsOnly`: the change is documents only, which reaches no package task; `NotReached`: the partition's profile
 * rule says no changed file reaches it, in the profile's own sentence, or no change does, as the partition starts at
 * night alone; `PullRequestsOnly`: the event is not a pull request, and the partition starts on a pull request alone.
 *
 * @see {@link LeftOutReason.Encoded} for the input alternatives including `DocumentsOnly.Encoded` and `NotReached.Encoded`
 * @category models
 */
export const LeftOutReason = S.TaggedUnion({
  DocumentsOnly: {
    files: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description: "How many files changed" }))
  },
  NotReached: {
    sentence: S.NonEmptyString.pipe(S.annotateKey({ description: "The profile's sentence for the partition" }))
  },
  PullRequestsOnly: { event: PlanEvent }
}).pipe(
  $I.annotate("LeftOutReason", { description: "Why a run's plan leaves a partition out" }),
  withStatics((schema) => ({
    /**
     * Why a partition was left out, as a person reads it.
     *
     * @category formatting
     */
    leftOutSentence: schema.match({
      DocumentsOnly: ({ files }) =>
        `documents only (${files} changed file${files === 1 ? "" : "s"}), which reach no package task`,
      NotReached: ({ sentence }) => sentence,
      PullRequestsOnly: ({ event }) => `a ${event} event does not start it: it starts on a pull request alone`
    })
  }))
)

export type LeftOutReason = typeof LeftOutReason.Type

export declare namespace LeftOutReason {
  /**
   * Narrows `LeftOutReason` to records whose `_tag` is `"DocumentsOnly"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type DocumentsOnly = Extract<LeftOutReason, { readonly _tag: "DocumentsOnly" }>
  /**
   * The wire representation of the `DocumentsOnly` case of `LeftOutReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DocumentsOnly {
    /**
     * The `DocumentsOnly` case of `LeftOutReason` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DocumentsOnly"
      readonly files: number
    }
  }
  /**
   * Narrows `LeftOutReason` to records whose `_tag` is `"NotReached"`. Read the decoded payload from `sentence`.
   *
   * @category models
   */
  export type NotReached = Extract<LeftOutReason, { readonly _tag: "NotReached" }>
  /**
   * The wire representation of the `NotReached` case of `LeftOutReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotReached {
    /**
     * The `NotReached` case of `LeftOutReason` in its serialized form, with `sentence`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotReached"
      readonly sentence: string
    }
  }
  /**
   * Narrows `LeftOutReason` to records whose `_tag` is `"PullRequestsOnly"`. Read the decoded payload from `event`.
   *
   * @category models
   */
  export type PullRequestsOnly = Extract<LeftOutReason, { readonly _tag: "PullRequestsOnly" }>
  /**
   * The wire representation of the `PullRequestsOnly` case of `LeftOutReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PullRequestsOnly {
    /**
     * The `PullRequestsOnly` case of `LeftOutReason` in its serialized form, with `event`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PullRequestsOnly"
      readonly event: PlanEvent.Encoded
    }
  }
  /**
   * The encoded form accepted by the `LeftOutReason` schema.
   *
   * @see {@link LeftOutReason} for the schema that distinguishes the cases including `DocumentsOnly.Encoded` and `NotReached.Encoded`
   * @category models
   */
  export type Encoded = DocumentsOnly.Encoded | NotReached.Encoded | PullRequestsOnly.Encoded
}

/**
 * A partition a run allocates, and why
 *
 * @see {@link Allocation.Encoded} for fields such as `partition` and `why`
 * @category models
 */
export class Allocation extends S.Opaque<Allocation, { readonly brand: unique symbol }>()(
  S.Struct({
    partition: PartitionId,
    why: S.NonEmptyString.pipe(S.annotateKey({ description: "Why it runs, as a person reads it" })),
    tasks: S.NonEmptyString.pipe(
      S.Array,
      S.OptionFromNullOr,
      S.annotateKey({
        description: "The turbo tasks this partition runs; null runs every task and extra of the partition"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    workspaces: S.NonEmptyString.pipe(
      S.Array,
      S.annotateKey({
        description:
          "The workspaces of the partition its tasks run for; without it they run for each, and an empty list starts no turbo run and leaves the extras"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("Allocation", { description: "A partition a run allocates, and why" }))
) {}

export declare namespace Allocation {
  /**
   * The encoded value of `Allocation`, written out.
   *
   * @see {@link Allocation} for the schema that checks fields such as `partition` and `why`
   * @category models
   */
  export interface Encoded {
    readonly partition: PartitionId.Encoded
    readonly why: string
    readonly tasks: ReadonlyArray<string> | null
    readonly workspaces?: ReadonlyArray<string>
  }
}

/**
 * A partition a run leaves out, and why
 *
 * @see {@link LeftOut.Encoded} for the `partition` and `reason` fields
 * @category models
 */
export class LeftOut extends S.Opaque<LeftOut, { readonly brand: unique symbol }>()(
  S.Struct({ partition: PartitionId, reason: LeftOutReason }).pipe(
    $I.annotate("LeftOut", { description: "A partition a run leaves out, and why" })
  )
) {}

export declare namespace LeftOut {
  /**
   * The encoded value of `LeftOut`, written out.
   *
   * @see {@link LeftOut} for the schema that checks the `partition` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly partition: PartitionId.Encoded
    readonly reason: LeftOutReason.Encoded
  }
}

/**
 * The partitions one run of CI allocates, and each it leaves out with its reason
 *
 * **Details**
 *
 * Every partition of the table is in exactly one of the two lists, in the table's order.
 *
 * @see {@link CiPlan.Encoded} for fields such as `event` and `allocated`
 * @category models
 */
export class CiPlan extends S.Opaque<CiPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    event: PlanEvent,
    allocated: S.Array(Allocation).pipe(S.annotateKey({ description: "The partitions the run allocates" })),
    leftOut: S.Array(LeftOut).pipe(S.annotateKey({ description: "The partitions it leaves out" }))
  }).pipe(
    $I.annotate("CiPlan", {
      description: "The partitions one run of CI allocates, and each it leaves out with its reason"
    })
  )
) {
  static readonly FromJson = S.fromJsonString(CiPlan).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace CiPlan {
  /**
   * The encoded value of `CiPlan`, written out.
   *
   * @see {@link CiPlan} for the schema that checks fields such as `event` and `allocated`
   * @category models
   */
  export interface Encoded {
    readonly event: PlanEvent.Encoded
    readonly allocated: ReadonlyArray<Allocation.Encoded>
    readonly leftOut: ReadonlyArray<LeftOut.Encoded>
  }
}

/**
 * What a published plan gets wrong for one partition's job
 *
 * **Details**
 *
 * `NotHeld`: the plan does not allocate the partition whose job asks; `LeftOutWithWork`: the plan, derived again from
 * the same event and change, allocates a partition the published plan does not; `LeftOutTask`: the plan allocates
 * the partition with fewer tasks than the derived plan gives it; `LeftOutWorkspace`: with fewer workspaces.
 *
 * @see {@link PlanGap.Encoded} for the input alternatives including `NotHeld.Encoded` and `LeftOutWithWork.Encoded`
 * @see {@link CiPlan} for the plan being checked for gaps
 * @category models
 */
export const PlanGap = S.TaggedUnion({
  NotHeld: { partition: PartitionId },
  LeftOutWithWork: { partition: PartitionId },
  LeftOutTask: {
    partition: PartitionId,
    task: S.NonEmptyString.pipe(S.annotateKey({ description: "The task left out of the partition" }))
  },
  LeftOutWorkspace: {
    partition: PartitionId,
    workspace: S.NonEmptyString.pipe(
      S.OptionFromNullOr,
      S.annotateKey({ description: "The workspace left out of the partition; null when it needs each of its own" })
    )
  }
}).pipe(
  $I.annotate("PlanGap", { description: "What a published plan gets wrong for one partition's job" }),
  withStatics((schema) => ({
    /**
     * The words a job prints for a gap in its plan.
     *
     * @category formatting
     */
    gapSentence: schema.match({
      NotHeld: ({ partition }) => `the plan this run was given does not hold ${partition}, the partition this job runs`,
      LeftOutWithWork: ({ partition }) =>
        `the plan this run was given leaves out ${partition}, which the same event and change give work: a check that would not run`,
      LeftOutTask: ({ partition, task }) =>
        `the plan this run was given leaves out task ${task} of ${partition}, which the same event and change give work: a check that would not run`,
      LeftOutWorkspace: ({ partition, workspace }) =>
        `the plan this run was given leaves out ${O.getOrElse(workspace, () => "some workspaces")} of ${partition}, which the same event and change give work: a check that would not run`
    })
  }))
)

export type PlanGap = typeof PlanGap.Type

export declare namespace PlanGap {
  /**
   * Narrows `PlanGap` to records whose `_tag` is `"NotHeld"`. Read the decoded payload from `partition`.
   *
   * @category models
   */
  export type NotHeld = Extract<PlanGap, { readonly _tag: "NotHeld" }>
  /**
   * The wire representation of the `NotHeld` case of `PlanGap` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotHeld {
    /**
     * The `NotHeld` case of `PlanGap` in its serialized form, with `partition`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotHeld"
      readonly partition: PartitionId.Encoded
    }
  }
  /**
   * Narrows `PlanGap` to records whose `_tag` is `"LeftOutWithWork"`. Read the decoded payload from `partition`.
   *
   * @category models
   */
  export type LeftOutWithWork = Extract<PlanGap, { readonly _tag: "LeftOutWithWork" }>
  /**
   * The wire representation of the `LeftOutWithWork` case of `PlanGap` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LeftOutWithWork {
    /**
     * The `LeftOutWithWork` case of `PlanGap` in its serialized form, with `partition`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LeftOutWithWork"
      readonly partition: PartitionId.Encoded
    }
  }
  /**
   * Narrows `PlanGap` to records whose `_tag` is `"LeftOutTask"`. Read the decoded payload from `partition` and
   * `task`.
   *
   * @category models
   */
  export type LeftOutTask = Extract<PlanGap, { readonly _tag: "LeftOutTask" }>
  /**
   * The wire representation of the `LeftOutTask` case of `PlanGap` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LeftOutTask {
    /**
     * The `LeftOutTask` case of `PlanGap` in its serialized form, with `partition` and `task`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LeftOutTask"
      readonly partition: PartitionId.Encoded
      readonly task: string
    }
  }
  /**
   * Narrows `PlanGap` to records whose `_tag` is `"LeftOutWorkspace"`. Read the decoded payload from `partition` and
   * `workspace`.
   *
   * @category models
   */
  export type LeftOutWorkspace = Extract<PlanGap, { readonly _tag: "LeftOutWorkspace" }>
  /**
   * The wire representation of the `LeftOutWorkspace` case of `PlanGap` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LeftOutWorkspace {
    /**
     * The `LeftOutWorkspace` case of `PlanGap` in its serialized form, with `partition` and `workspace`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LeftOutWorkspace"
      readonly partition: PartitionId.Encoded
      readonly workspace: string | null
    }
  }
  /**
   * The encoded form accepted by the `PlanGap` schema.
   *
   * @see {@link PlanGap} for the schema that distinguishes the cases including `NotHeld.Encoded` and `LeftOutWithWork.Encoded`
   * @category models
   */
  export type Encoded = NotHeld.Encoded | LeftOutWithWork.Encoded | LeftOutTask.Encoded | LeftOutWorkspace.Encoded
}

/**
 * Partitions packed onto one runner, and their weight together
 *
 * @see {@link PartitionBin.Encoded} for the `partitions` and `weight` fields
 * @category models
 */
export class PartitionBin extends S.Opaque<PartitionBin, { readonly brand: unique symbol }>()(
  S.Struct({
    partitions: S.Array(PartitionId).pipe(S.annotateKey({ description: "The partitions, heaviest first" })),
    weight: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Their weights added, in seconds" })
    )
  }).pipe($I.annotate("PartitionBin", { description: "Partitions packed onto one runner, and their weight together" }))
) {}

export declare namespace PartitionBin {
  /**
   * The encoded value of `PartitionBin`, written out.
   *
   * @see {@link PartitionBin} for the schema that checks the `partitions` and `weight` fields
   * @category models
   */
  export interface Encoded {
    readonly partitions: ReadonlyArray<PartitionId.Encoded>
    readonly weight: number
  }
}

/**
 * The job of ci.yml whose matrix holds a partition
 *
 * **Details**
 *
 * `laws` runs the root laws' partitions and alone may read the workflow runs; `parts` runs every other partition the
 * required name "Check, test and build" waits for; `model` runs those "Proofs and search of the model" waits for;
 * `reason` runs the partitions no required name waits for. Partitions are packed onto runners within one job only, so
 * a job's result is never shared by two required names.
 *
 * @see {@link MatrixJob.Encoded} for the input alternatives including `"laws"` and `"parts"`
 * @category models
 */
// literal-case: the job ids of `ci.yml`, which its expressions name
export const MatrixJob = LiteralKit(["laws", "parts", "model", "reason"]).pipe(
  $I.annotate("MatrixJob", { description: "The job of ci.yml whose matrix holds a partition" }),
  withStatics((schema) => ({
    /**
     * A list of jobs, and its JSON text, as the plan job publishes the jobs it allocates.
     */
    Collection: jsonListOf(schema)
  }))
)

export type MatrixJob = typeof MatrixJob.Type

export declare namespace MatrixJob {
  /**
   * `MatrixJob` as it is written.
   *
   * @see {@link MatrixJob} for the schema that distinguishes the cases including `"laws"` and `"parts"`
   * @category models
   */
  export type Encoded = "laws" | "parts" | "model" | "reason"
}

/**
 * One row of a job's matrix: the partitions one runner runs, its name in the checks list, its timeout and the artifact
 * its turbo times are kept under
 *
 * **Details**
 *
 * A row of one partition carries that partition's name, timeout and artifact, as the job had them before the plan; a
 * row of several, packed by weight, names them all, joined by " + ", and adds their timeouts.
 *
 * @see {@link MatrixRow.Encoded} for fields such as `partitions` and `name`
 * @category models
 */
export class MatrixRow extends S.Opaque<MatrixRow, { readonly brand: unique symbol }>()(
  S.Struct({
    partitions: S.Array(PartitionId).pipe(
      S.annotateKey({ description: "The partitions the runner runs, one after another" })
    ),
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The job's name in the checks list" })),
    timeoutMinutes: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The job's timeout, in minutes: its partitions' timeouts added" })
    ),
    times: S.NonEmptyString.pipe(S.annotateKey({ description: "The artifact its turbo times are kept under" })),
    extras: S.Array(PartitionExtra).pipe(
      S.annotateKey({ description: "The extra steps this runner runs beside turbo" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    journeys: S.Array(Journey).pipe(
      S.annotateKey({ description: "The browser journeys this runner runs, each a step of the workflow" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    rootLaws: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether this runner runs laws of the root half, which read the scratchpad's own install"
      }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    webTasks: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The space-separated turbo tasks for the catalog web step" }),
      S.withConstructorDefault(Effect.succeed("check lint test"))
    )
  }).pipe(
    $I.annotate("MatrixRow", {
      description:
        "One row of a job's matrix: the partitions one runner runs, its name in the checks list, its timeout and the artifact its turbo times are kept under"
    })
  )
) {
  static readonly Collection = jsonCollection(MatrixRow)
}

/**
 * Check-run name prefix added by GitHub Actions reusable workflow caller jobs (`jobs.fleet.name`).
 *
 * @category constants
 */
export const FLEET_JOB_PREFIX = "Fleet / "

/**
 * Strips the reusable-caller `"Fleet / "` prefix from a check or job name when present so pre-cutover and post-cutover
 * runs share the same logical name.
 *
 * @category converting
 */
export const bareJobName = (name: string): string =>
  Str.startsWith(FLEET_JOB_PREFIX)(name) ? Str.slice(FLEET_JOB_PREFIX.length)(name) : name

/**
 * The checks one job's name holds: one, or several joined by " + " where CI's plan packed them onto one runner.
 *
 * @category converting
 */
export const checksInJob = (name: string): ReadonlyArray<string> => Str.split(" + ")(bareJobName(name))

export declare namespace MatrixRow {
  /**
   * The encoded value of `MatrixRow`, written out.
   *
   * @see {@link MatrixRow} for the schema that checks fields such as `partitions` and `name`
   * @category models
   */
  export interface Encoded {
    readonly partitions: ReadonlyArray<PartitionId.Encoded>
    readonly name: string
    readonly timeoutMinutes: number
    readonly times: string
    readonly extras: ReadonlyArray<PartitionExtra.Encoded>
    readonly journeys: ReadonlyArray<Journey.Encoded>
    readonly rootLaws: boolean
    readonly webTasks: string
  }
}
