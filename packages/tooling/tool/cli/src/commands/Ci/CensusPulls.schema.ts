/**
 * What `ci census-pulls` reads and what it finds, as schemas: a pull request as GitHub's GraphQL API gives it, the
 * class of change its files make, the runs and billed job-minutes of each event over the pull requests merged, and the
 * time from a push to both required gates for each class.
 *
 * **Details**
 *
 * The GraphQL wire schemas keep GitHub's own keys (`headRefName`, `mergedAt`) and decode its times into
 * `DateTime.Utc`. A ratio over the merged pull requests is none when none merged; a time spread is `Option<Duration>`
 * at p50 and p90, none when nothing was measured; on the JSON side each is a number or `null`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { CensusSpan, CiEvent, count, percentileKey } from "./Census.schema.ts"
import { RunsWithJobs } from "./CensusQuota.schema.ts"

const repository = S.String.pipe(S.annotateKey({ description: "The repository, <owner>/<name>" }))

/**
 * What a pull request's files make it: code, documents only, or not known
 *
 * **Details**
 *
 * Code when any path is not a document; documents when every path is one and the list is whole; unread otherwise, and
 * for a run no one pull request could be found for.
 *
 * @see {@link PullChangeClass.Encoded} for the input alternatives including `"Code"` and `"Documents"`
 * @category models
 */
export const PullChangeClass = LiteralKit(["Code", "Documents", "Unread"]).pipe(
  $I.annotate("PullChangeClass", {
    description: "What a pull request's files make it: code, documents only, or not known"
  })
)

export type PullChangeClass = typeof PullChangeClass.Type

export declare namespace PullChangeClass {
  /**
   * `PullChangeClass` on the wire.
   *
   * @see {@link PullChangeClass} for the schema that distinguishes the cases including `"Code"` and `"Documents"`
   * @category models
   */
  export type Encoded = "Code" | "Documents" | "Unread"
}

/**
 * How far each pull request's file list is read
 *
 * **Details**
 *
 * `UntilCode` reads on only while every path is a document, which is all its class needs. `Every` reads the whole list.
 *
 * @see {@link FilesWanted.Encoded} for the input alternatives including `"UntilCode"` and `"Every"`
 * @category models
 */
export const FilesWanted = LiteralKit(["UntilCode", "Every"]).pipe(
  $I.annotate("FilesWanted", { description: "How far each pull request's file list is read" })
)

export type FilesWanted = typeof FilesWanted.Type

export declare namespace FilesWanted {
  /**
   * `FilesWanted` on the wire.
   *
   * @see {@link FilesWanted} for the schema that distinguishes the cases including `"UntilCode"` and `"Every"`
   * @category models
   */
  export type Encoded = "UntilCode" | "Every"
}

/**
 * The pull requests of a repository updated since an instant
 *
 * @see {@link PullsQuery.Encoded} for fields such as `repository` and `since`
 * @category models
 */
export class PullsQuery extends S.Opaque<PullsQuery, { readonly brand: unique symbol }>()(
  S.Struct({
    repository,
    since: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "The earliest update read" })),
    files: FilesWanted.pipe(S.annotateKey({ description: "How far each pull request's file list is read" }))
  }).pipe($I.annotate("PullsQuery", { description: "The pull requests of a repository updated since an instant" }))
) {}

export declare namespace PullsQuery {
  /**
   * `PullsQuery` on the wire.
   *
   * @see {@link PullsQuery} for the schema that checks fields such as `repository` and `since`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly since: string
    readonly files: FilesWanted.Encoded
  }
}

// The keys of a pull request that its read and GitHub's node share, in the order each schema keeps them: when it
// was opened and from which branch, then when it closed and whether it merged.
const opened = {
  number: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "The pull request's number" })),
  headRefName: S.String.pipe(S.annotateKey({ description: "The branch it merges from" })),
  baseRefName: S.String.pipe(S.annotateKey({ description: "The branch it merges into" })),
  createdAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When it was opened" }))
}

const closing = {
  closedAt: S.DateTimeUtcFromString.pipe(
    S.annotateKey({ description: "When it was closed or merged; null while open" }),
    S.OptionFromNullOr
  ),
  mergedAt: S.DateTimeUtcFromString.pipe(
    S.annotateKey({ description: "When it was merged; null when it was not" }),
    S.OptionFromNullOr
  )
}

/**
 * A pull request with its file paths
 *
 * **Details**
 *
 * Its life runs from `createdAt` to `closedAt`, open-ended while it is open. `paths` are the files read, which may be
 * fewer than `fileCount`: unless every file was asked for, the paths stop at the first page with one that is not a document. `fileCount` is none
 * when GitHub gave no file list.
 *
 * @see {@link PullRequestRead.Encoded} for fields such as `number` and `headRefName`
 * @category models
 */
export class PullRequestRead extends S.Opaque<PullRequestRead, { readonly brand: unique symbol }>()(
  S.Struct({
    ...opened,
    ...closing,
    mergeCommit: S.String.pipe(
      S.annotateKey({ description: "The commit its merge made on the base branch; null when it was not merged" }),
      S.OptionFromNullOr
    ),
    paths: S.Array(S.String).pipe(S.annotateKey({ description: "The file paths read" })),
    fileCount: S.OptionFromNullOr(S.Int.check(S.isGreaterThanOrEqualTo(0))).pipe(
      S.annotateKey({ description: "How many files GitHub says it changes; null when it gave no file list" })
    )
  }).pipe($I.annotate("PullRequestRead", { description: "A pull request with its file paths" }))
) {}

export declare namespace PullRequestRead {
  /**
   * `PullRequestRead` on the wire.
   *
   * @see {@link PullRequestRead} for the schema that checks fields such as `number` and `headRefName`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly headRefName: string
    readonly baseRefName: string
    readonly createdAt: string
    readonly closedAt: string | null
    readonly mergedAt: string | null
    readonly mergeCommit: string | null
    readonly paths: ReadonlyArray<string>
    readonly fileCount: number | null
  }
}

/**
 * Where a GraphQL connection's next page starts
 *
 * @see {@link PageInfo.Encoded} for the `hasNextPage` and `endCursor` fields
 * @category models
 */
export class PageInfo extends S.Opaque<PageInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    hasNextPage: S.Boolean.pipe(S.annotateKey({ description: "Whether another page follows" })),
    endCursor: S.String.pipe(
      S.annotateKey({ description: "The cursor after this page; null on an empty page" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("PageInfo", { description: "Where a GraphQL connection's next page starts" }))
) {}

export declare namespace PageInfo {
  /**
   * `PageInfo` on the wire.
   *
   * @see {@link PageInfo} for the schema that checks the `hasNextPage` and `endCursor` fields
   * @category models
   */
  export interface Encoded {
    readonly hasNextPage: boolean
    readonly endCursor: string | null
  }
}

/**
 * A changed file of a pull request
 *
 * @see {@link ChangedFile.Encoded} for the `path` field
 * @category models
 */
export class ChangedFile extends S.Opaque<ChangedFile, { readonly brand: unique symbol }>()(
  S.Struct({ path: S.String.pipe(S.annotateKey({ description: "The file's path from the repository's root" })) }).pipe(
    $I.annotate("ChangedFile", { description: "A changed file of a pull request" })
  )
) {}

export declare namespace ChangedFile {
  /**
   * `ChangedFile` on the wire.
   *
   * @see {@link ChangedFile} for the schema that checks the `path` field
   * @category models
   */
  export interface Encoded {
    readonly path: string
  }
}

/**
 * A page of a pull request's changed files
 *
 * @see {@link FilesPage.Encoded} for fields such as `totalCount` and `pageInfo`
 * @category models
 */
export class FilesPage extends S.Opaque<FilesPage, { readonly brand: unique symbol }>()(
  S.Struct({
    totalCount: count("How many files the pull request changes"),
    pageInfo: PageInfo,
    nodes: S.Array(ChangedFile).pipe(S.annotateKey({ description: "The files on this page" }))
  }).pipe($I.annotate("FilesPage", { description: "A page of a pull request's changed files" }))
) {}

export declare namespace FilesPage {
  /**
   * `FilesPage` on the wire.
   *
   * @see {@link FilesPage} for the schema that checks fields such as `totalCount` and `pageInfo`
   * @category models
   */
  export interface Encoded {
    readonly totalCount: number
    readonly pageInfo: PageInfo.Encoded
    readonly nodes: ReadonlyArray<ChangedFile.Encoded>
  }
}

/**
 * A pull request as GitHub's GraphQL API lists it
 *
 * @see {@link PullRequestNode.Encoded} for fields such as `number` and `headRefName`
 * @category models
 */
export class PullRequestNode extends S.Opaque<PullRequestNode, { readonly brand: unique symbol }>()(
  S.Struct({
    ...opened,
    updatedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When it was last updated" })),
    ...closing,
    mergeCommit: S.Struct({
      oid: S.String.pipe(S.annotateKey({ description: "The commit's name" }))
    }).pipe(
      S.annotateKey({ description: "The commit its merge made; null when it was not merged" }),
      S.OptionFromNullOr
    ),
    files: S.OptionFromNullOr(FilesPage).pipe(
      S.annotateKey({ description: "Its first page of changed files; null when GitHub gives none" })
    )
  }).pipe($I.annotate("PullRequestNode", { description: "A pull request as GitHub's GraphQL API lists it" }))
) {}

export declare namespace PullRequestNode {
  /**
   * `PullRequestNode` on the wire.
   *
   * @see {@link PullRequestNode} for the schema that checks fields such as `number` and `headRefName`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly headRefName: string
    readonly baseRefName: string
    readonly createdAt: string
    readonly updatedAt: string
    readonly closedAt: string | null
    readonly mergedAt: string | null
    readonly mergeCommit: { readonly oid: string } | null
    readonly files: FilesPage.Encoded | null
  }
}

// What a GraphQL query of one repository answers: its `data`, holding the repository, holding what was asked.
const answered = <const Fields extends S.Struct.Fields>(asked: Fields) =>
  S.Struct({
    repository: S.Struct(asked).pipe(S.annotateKey({ description: "The repository asked about" }))
  }).pipe(S.annotateKey({ description: "What the query answered" }))

/**
 * A page of a repository's pull requests, as the GraphQL answer holds it
 *
 * @see {@link PullsAnswer.Encoded} for the `data` field
 * @category models
 */
export class PullsAnswer extends S.Opaque<PullsAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    data: answered({
      pullRequests: S.Struct({
        pageInfo: PageInfo,
        nodes: S.Array(PullRequestNode).pipe(S.annotateKey({ description: "The pull requests on this page" }))
      }).pipe(S.annotateKey({ description: "The page, most recently updated first" }))
    })
  }).pipe(
    $I.annotate("PullsAnswer", {
      description: "A page of a repository's pull requests, as the GraphQL answer holds it"
    })
  )
) {}

export declare namespace PullsAnswer {
  /**
   * `PullsAnswer` on the wire.
   *
   * @see {@link PullsAnswer} for the schema that checks the `data` field
   * @category models
   */
  export interface Encoded {
    readonly data: {
      readonly repository: {
        readonly pullRequests: {
          readonly pageInfo: PageInfo.Encoded
          readonly nodes: ReadonlyArray<PullRequestNode.Encoded>
        }
      }
    }
  }
}

/**
 * A further page of one pull request's files, as the GraphQL answer holds it
 *
 * @see {@link FilesAnswer.Encoded} for the `data` field
 * @category models
 */
export class FilesAnswer extends S.Opaque<FilesAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    data: answered({
      pullRequest: S.Struct({
        files: S.OptionFromNullOr(FilesPage).pipe(
          S.annotateKey({ description: "The page of files; null when GitHub gives none" })
        )
      }).pipe(S.annotateKey({ description: "The pull request asked about" }))
    })
  }).pipe(
    $I.annotate("FilesAnswer", {
      description: "A further page of one pull request's files, as the GraphQL answer holds it"
    })
  )
) {}

export declare namespace FilesAnswer {
  /**
   * `FilesAnswer` on the wire.
   *
   * @see {@link FilesAnswer} for the schema that checks the `data` field
   * @category models
   */
  export interface Encoded {
    readonly data: {
      readonly repository: { readonly pullRequest: { readonly files: FilesPage.Encoded | null } }
    }
  }
}

/** A ratio over the merged pull requests: finite and not negative. */
const ratio = (description: string) => S.Finite.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))

/**
 * Runs and billed job-minutes, each over the pull requests merged
 *
 * @see {@link PerMerged.Encoded} for fields such as `runs` and `cancelled`
 * @category models
 */
export class PerMerged extends S.Opaque<PerMerged, { readonly brand: unique symbol }>()(
  S.Struct({
    runs: ratio("Runs started, over the pull requests merged"),
    cancelled: ratio("Runs cancelled, over the pull requests merged"),
    billedMinutes: ratio("Billed job-minutes, over the pull requests merged"),
    cancelledMinutes: ratio("Billed job-minutes inside cancelled runs, over the pull requests merged")
  }).pipe($I.annotate("PerMerged", { description: "Runs and billed job-minutes, each over the pull requests merged" }))
) {}

export declare namespace PerMerged {
  /**
   * `PerMerged` on the wire.
   *
   * @see {@link PerMerged} for the schema that checks fields such as `runs` and `cancelled`
   * @category models
   */
  export interface Encoded {
    readonly runs: number
    readonly cancelled: number
    readonly billedMinutes: number
    readonly cancelledMinutes: number
  }
}

/**
 * Some runs and their billed job-minutes
 *
 * **Details**
 *
 * A job's billed minutes are its length rounded up to a whole minute, when it started, ended and was not skipped.
 * `perMerged` divides each count by the pull requests merged in the window, none when none merged.
 *
 * @see {@link RunCost.Encoded} for fields such as `runs` and `cancelled`
 * @category models
 */
export class RunCost extends S.Opaque<RunCost, { readonly brand: unique symbol }>()(
  S.Struct({
    runs: count("The runs"),
    cancelled: count("Of those, how many were cancelled"),
    billedMinutes: count("Their jobs' billed minutes"),
    cancelledMinutes: count("Of those, the minutes billed inside cancelled runs"),
    perMerged: S.OptionFromNullOr(PerMerged).pipe(
      S.annotateKey({ description: "Each count over the pull requests merged; null when none merged" })
    )
  }).pipe($I.annotate("RunCost", { description: "Some runs and their billed job-minutes" }))
) {}

export declare namespace RunCost {
  /**
   * `RunCost` on the wire.
   *
   * @see {@link RunCost} for the schema that checks fields such as `runs` and `cancelled`
   * @category models
   */
  export interface Encoded {
    readonly runs: number
    readonly cancelled: number
    readonly billedMinutes: number
    readonly cancelledMinutes: number
    readonly perMerged: PerMerged.Encoded | null
  }
}

/**
 * One event's runs and billed job-minutes
 *
 * @see {@link EventCost.Encoded} for the `event` and `cost` fields
 * @category models
 */
export class EventCost extends S.Opaque<EventCost, { readonly brand: unique symbol }>()(
  S.Struct({
    event: CiEvent.pipe(S.annotateKey({ description: "The event" })),
    cost: RunCost
  }).pipe($I.annotate("EventCost", { description: "One event's runs and billed job-minutes" }))
) {}

export declare namespace EventCost {
  /**
   * `EventCost` on the wire.
   *
   * @see {@link EventCost} for the schema that checks the `event` and `cost` fields
   * @category models
   */
  export interface Encoded {
    readonly event: CiEvent.Encoded
    readonly cost: RunCost.Encoded
  }
}

/**
 * A p50 and a p90
 *
 * **Details**
 *
 * Two nearest-rank percentiles of some times, none when none was measured; whole milliseconds or `null` in JSON.
 *
 * @see {@link Spread90.Encoded} for the `p50` and `p90` fields
 * @category models
 */
export class Spread90 extends S.Opaque<Spread90, { readonly brand: unique symbol }>()(
  S.Struct({
    p50: percentileKey("The median, nearest rank"),
    p90: percentileKey("The 90th percentile, nearest rank")
  }).pipe($I.annotate("Spread90", { description: "A p50 and a p90" }))
) {}

export declare namespace Spread90 {
  /**
   * `Spread90` on the wire: milliseconds, or `null` for none measured.
   *
   * @see {@link Spread90} for the schema that checks the `p50` and `p90` fields
   * @category models
   */
  export interface Encoded {
    readonly p50: number | null
    readonly p90: number | null
  }
}

/**
 * The time from a push to both required gates
 *
 * **Details**
 *
 * Over first attempts of pull request runs: from the run being made to the later of the two required names' ends.
 * `answered` counts the runs in which both concluded success or failure, `green` those in which both concluded
 * success, each with its own spread.
 *
 * @see {@link GateTimes.Encoded} for fields such as `runs` and `answered`
 * @category models
 */
export class GateTimes extends S.Opaque<GateTimes, { readonly brand: unique symbol }>()(
  S.Struct({
    runs: count("The first attempts of pull request runs"),
    answered: count("Of those, how many were not cancelled and both required names answered, success or failure"),
    green: count("Of those, how many both required names passed"),
    answeredTime: Spread90,
    greenTime: Spread90
  }).pipe($I.annotate("GateTimes", { description: "The time from a push to both required gates" }))
) {}

export declare namespace GateTimes {
  /**
   * `GateTimes` on the wire.
   *
   * @see {@link GateTimes} for the schema that checks fields such as `runs` and `answered`
   * @category models
   */
  export interface Encoded {
    readonly runs: number
    readonly answered: number
    readonly green: number
    readonly answeredTime: Spread90.Encoded
    readonly greenTime: Spread90.Encoded
  }
}

/**
 * The time to both required gates for one class of change
 *
 * @see {@link ClassGates.Encoded} for the `changeClass` and `gates` fields
 * @category models
 */
export class ClassGates extends S.Opaque<ClassGates, { readonly brand: unique symbol }>()(
  S.Struct({
    changeClass: PullChangeClass.pipe(S.annotateKey({ description: "The class of change" })),
    gates: GateTimes
  }).pipe($I.annotate("ClassGates", { description: "The time to both required gates for one class of change" }))
) {}

export declare namespace ClassGates {
  /**
   * `ClassGates` on the wire.
   *
   * @see {@link ClassGates} for the schema that checks the `changeClass` and `gates` fields
   * @category models
   */
  export interface Encoded {
    readonly changeClass: PullChangeClass.Encoded
    readonly gates: GateTimes.Encoded
  }
}

/**
 * A census of CI's cost for each merged pull request
 *
 * **Details**
 *
 * What `ci census-pulls` found in a window: the runs read (every event, each run's latest attempt) and the earlier
 * attempts not read, the pull requests merged, each event's runs and billed job-minutes with their ratios over the
 * merged, and the time from a push to both required gates for each class of change.
 *
 * @see {@link PullsCensus.Encoded} for fields such as `span` and `runsRead`
 * @category models
 */
export class PullsCensus extends S.Opaque<PullsCensus, { readonly brand: unique symbol }>()(
  S.Struct({
    span: CensusSpan,
    runsRead: count("The completed runs the listing gave, each once"),
    earlierAttemptsUnread: count("The attempts before each run's latest, whose jobs were not read"),
    pullRequestsRead: count("The pull requests updated in or after the window"),
    merged: count("The pull requests merged in the window"),
    events: S.Array(EventCost).pipe(S.annotateKey({ description: "Each event's runs and billed job-minutes" })),
    otherEvents: RunCost,
    total: RunCost,
    gateRerunsLeftOut: count("Pull request runs started again (run_attempt above 1), left out of the gate times"),
    gates: S.Array(ClassGates).pipe(S.annotateKey({ description: "The time to both gates, each class of change" })),
    allGates: GateTimes
  }).pipe($I.annotate("PullsCensus", { description: "A census of CI's cost for each merged pull request" }))
) {}

export declare namespace PullsCensus {
  /**
   * `PullsCensus` on the wire, as `--json` prints it.
   *
   * @see {@link PullsCensus} for the schema that checks fields such as `span` and `runsRead`
   * @category models
   */
  export interface Encoded {
    readonly span: CensusSpan.Encoded
    readonly runsRead: number
    readonly earlierAttemptsUnread: number
    readonly pullRequestsRead: number
    readonly merged: number
    readonly events: ReadonlyArray<EventCost.Encoded>
    readonly otherEvents: RunCost.Encoded
    readonly total: RunCost.Encoded
    readonly gateRerunsLeftOut: number
    readonly gates: ReadonlyArray<ClassGates.Encoded>
    readonly allGates: GateTimes.Encoded
  }
}

/**
 * A census of each merged pull request's cost and the read it came from
 *
 * **Details**
 *
 * The census is none while the read left runs for the next census: a table of part of the runs would read as the
 * whole, and the pull requests are not read until every run is.
 *
 * @see {@link PullsCensusTake.Encoded} for the `census` and `read` fields
 * @see {@link RunsWithJobs} for the runs left for the next census
 * @category models
 */
export class PullsCensusTake extends S.Opaque<PullsCensusTake, { readonly brand: unique symbol }>()(
  S.Struct({
    census: S.OptionFromNullOr(PullsCensus),
    read: RunsWithJobs
  }).pipe(
    $I.annotate("PullsCensusTake", {
      description: "A census of each merged pull request's cost and the read it came from"
    })
  )
) {}

export declare namespace PullsCensusTake {
  /**
   * `PullsCensusTake` on the wire.
   *
   * @see {@link PullsCensusTake} for the schema that checks the `census` and `read` fields
   * @category models
   */
  export interface Encoded {
    readonly census: PullsCensus.Encoded | null
    readonly read: RunsWithJobs.Encoded
  }
}
