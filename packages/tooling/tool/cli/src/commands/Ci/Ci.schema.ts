/**
 * What the `ci` steps read and decide, as schemas: a line a step hands the runner, a candidate for the bans' ledgers'
 * base and the base chosen, the shared cache's settings, the ontology's pin, fallow's security report, what git
 * says of the heads a deploy waits on, and what a passing push run of main does to the reference point.
 *
 * **Details**
 *
 * The one thing not to break: each finding is what the shell step it replaces decided, case for case, so the sentence
 * each prints (`Ci.rules.ts`) is the step's own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

const name = S.String.pipe(S.annotateKey({ description: "The variable's name, as the runner reads it" }))

/**
 * A name and a value a step hands the runner
 *
 * **Details**
 *
 * A line a step hands the runner (`name=value` in GITHUB_OUTPUT or GITHUB_ENV): a plain value, or a secret, which is
 * written as it is and never printed.
 *
 * @see {@link RunnerLine.Encoded} for the input alternatives `Plain.Encoded` and `Secret.Encoded`
 * @category models
 */
export const RunnerLine = S.TaggedUnion({
  Plain: {
    name,
    value: S.String.pipe(S.annotateKey({ description: "The value, written and printed as it is" }))
  },
  Secret: {
    name,
    value: S.Redacted(S.String).pipe(S.annotateKey({ description: "The value, written to the file and never printed" }))
  }
}).pipe($I.annotate("RunnerLine", { description: "A name and a value a step hands the runner" }))

export type RunnerLine = typeof RunnerLine.Type
export declare namespace RunnerLine {
  /**
   * Narrows `RunnerLine` to records whose `_tag` is `"Plain"`.
   *
   * @category models
   */
  export type Plain = Extract<RunnerLine, { readonly _tag: "Plain" }>
  /**
   * The wire representation of the `Plain` case of `RunnerLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Plain {
    /**
     * The `Plain` case of `RunnerLine` in its serialized form, with `name`, `value`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Plain"
      readonly name: string
      readonly value: string
    }
  }
  /**
   * Narrows `RunnerLine` to records whose `_tag` is `"Secret"`.
   *
   * @category models
   */
  export type Secret = Extract<RunnerLine, { readonly _tag: "Secret" }>
  /**
   * The wire representation of the `Secret` case of `RunnerLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Secret {
    /**
     * The `Secret` case of `RunnerLine` in its serialized form, with `name`, `value`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Secret"
      readonly name: string
      readonly value: Redacted.Redacted<string>
    }
  }
  /**
   * The encoded form accepted by the `RunnerLine` schema.
   *
   * @see {@link RunnerLine} for the schema that distinguishes the cases `Plain.Encoded` and `Secret.Encoded`
   * @category models
   */
  export type Encoded = Plain.Encoded | Secret.Encoded
}

/**
 * What git said of one candidate for the ledgers' base
 *
 * **Details**
 *
 * What git answered of one candidate for the bans' ledgers' base. `Missing`: it is not fetched, or does not hold every
 * ledger and the defaults' baseline. `InHistory`: it holds them and HEAD's history holds it. `Apart`: it holds them,
 * HEAD's history does not hold it, and where it and HEAD meet, when that commit holds the ledgers too.
 *
 * What git said of one candidate for the ledgers' base.
 *
 * @see {@link BaseCandidate.Encoded} for the input alternatives including `Missing.Encoded` and `InHistory.Encoded`
 * @category models
 */
export const BaseCandidate = S.TaggedUnion({
  Missing: {
    commit: S.String.pipe(S.annotateKey({ description: "The candidate, as the run or the push named it" }))
  },
  InHistory: {
    commit: S.String.pipe(S.annotateKey({ description: "The candidate, as the run or the push named it" }))
  },
  Apart: {
    commit: S.String.pipe(S.annotateKey({ description: "The candidate, as the run or the push named it" })),
    joined: S.String.pipe(
      S.annotateKey({ description: "Where it and HEAD meet, when that commit holds the ledgers too" }),
      S.OptionFromOptionalKey
    )
  }
}).pipe($I.annotate("BaseCandidate", { description: "What git said of one candidate for the ledgers' base" }))

export type BaseCandidate = typeof BaseCandidate.Type

export declare namespace BaseCandidate {
  /**
   * Narrows `BaseCandidate` to records whose `_tag` is `"Missing"`. Read the decoded payload from `commit`.
   *
   * @category models
   */
  export type Missing = Extract<BaseCandidate, { readonly _tag: "Missing" }>
  /**
   * The wire representation of the `Missing` case of `BaseCandidate` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The `Missing` case of `BaseCandidate` in its serialized form, with `commit`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
      readonly commit: string
    }
  }
  /**
   * Narrows `BaseCandidate` to records whose `_tag` is `"InHistory"`. Read the decoded payload from `commit`.
   *
   * @category models
   */
  export type InHistory = Extract<BaseCandidate, { readonly _tag: "InHistory" }>
  /**
   * The wire representation of the `InHistory` case of `BaseCandidate` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InHistory {
    /**
     * The `InHistory` case of `BaseCandidate` in its serialized form, with `commit`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "InHistory"
      readonly commit: string
    }
  }
  /**
   * Narrows `BaseCandidate` to records whose `_tag` is `"Apart"`.
   *
   * @category models
   */
  export type Apart = Extract<BaseCandidate, { readonly _tag: "Apart" }>
  /**
   * The wire representation of the `Apart` case of `BaseCandidate` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Apart {
    /**
     * The `Apart` case of `BaseCandidate` in its serialized form, with `commit`, `joined`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Apart"
      readonly commit: string
      readonly joined?: string
    }
  }
  /**
   * The encoded form accepted by the `BaseCandidate` schema.
   *
   * @see {@link BaseCandidate} for the schema that distinguishes the cases including `Missing.Encoded` and `InHistory.Encoded`
   * @category models
   */
  export type Encoded = Missing.Encoded | InHistory.Encoded | Apart.Encoded
}

/**
 * What staging's step says, and whether it stops
 *
 * **Details**
 *
 * What staging's step says, and where: a sentence on standard output, or one on standard error that stops the job.
 *
 * What staging's step says, and whether it stops.
 *
 * @see {@link StagingSaid.Encoded} for the input alternatives `Says.Encoded` and `Stops.Encoded`
 * @category models
 */
export const StagingSaid = S.TaggedUnion({
  Says: { text: S.String.pipe(S.annotateKey({ description: "The sentence, on standard output" })) },
  Stops: { text: S.String.pipe(S.annotateKey({ description: "The sentence, on standard error; the job stops" })) }
}).pipe($I.annotate("StagingSaid", { description: "What staging's step says, and whether it stops" }))

export type StagingSaid = typeof StagingSaid.Type

export declare namespace StagingSaid {
  /**
   * Narrows `StagingSaid` to records whose `_tag` is `"Says"`. Read the decoded payload from `text`.
   *
   * @category models
   */
  export type Says = Extract<StagingSaid, { readonly _tag: "Says" }>
  /**
   * The wire representation of the `Says` case of `StagingSaid` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Says {
    /**
     * The `Says` case of `StagingSaid` in its serialized form, with `text`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Says"
      readonly text: string
    }
  }
  /**
   * Narrows `StagingSaid` to records whose `_tag` is `"Stops"`. Read the decoded payload from `text`.
   *
   * @category models
   */
  export type Stops = Extract<StagingSaid, { readonly _tag: "Stops" }>
  /**
   * The wire representation of the `Stops` case of `StagingSaid` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Stops {
    /**
     * The `Stops` case of `StagingSaid` in its serialized form, with `text`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Stops"
      readonly text: string
    }
  }
  /**
   * The encoded form accepted by the `StagingSaid` schema.
   *
   * @see {@link StagingSaid} for the schema that distinguishes the cases `Says.Encoded` and `Stops.Encoded`
   * @category models
   */
  export type Encoded = Says.Encoded | Stops.Encoded
}

/**
 * The commit the bans' ledgers are compared with on a push
 *
 * **Details**
 *
 * The base the bans' ledgers are compared with on a push: a candidate HEAD holds, where one HEAD does not hold meets
 * it, or none, and then the law takes its own.
 *
 * @see {@link LedgerBase.Encoded} for the input alternatives including `Candidate.Encoded` and `Joined.Encoded`
 * @category models
 */
export const LedgerBase = S.TaggedUnion({
  Candidate: {
    commit: S.String.pipe(S.annotateKey({ description: "The candidate, which HEAD holds" }))
  },
  Joined: {
    commit: S.String.pipe(S.annotateKey({ description: "Where the candidate and HEAD meet" })),
    candidate: S.String.pipe(S.annotateKey({ description: "The candidate HEAD does not hold" }))
  },
  LawsOwn: {}
}).pipe(
  $I.annotate("LedgerBase", { description: "The commit the bans' ledgers are compared with on a push" }),
  withStatics((schema) => ({
    /**
     * What the base step says, on standard output.
     *
     * @category rendering
     */
    ledgerBaseSentence: schema.match({
      Candidate: ({ commit }) => `The bans' ledgers are compared with ${commit}`,
      Joined: ({ candidate, commit }) =>
        `The bans' ledgers are compared with ${commit}, where ${candidate} and this push meet`,
      LawsOwn: () =>
        "No candidate holds the ledgers: the law takes its own base (the merge base with main; on main, HEAD^1)"
    })
  }))
)

export type LedgerBase = typeof LedgerBase.Type
export declare namespace LedgerBase {
  /**
   * Narrows `LedgerBase` to records whose `_tag` is `"Candidate"`. Read the decoded payload from `commit`.
   *
   * @category models
   */
  export type Candidate = Extract<LedgerBase, { readonly _tag: "Candidate" }>
  /**
   * The wire representation of the `Candidate` case of `LedgerBase` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Candidate {
    /**
     * The `Candidate` case of `LedgerBase` in its serialized form, with `commit`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Candidate"
      readonly commit: string
    }
  }
  /**
   * Narrows `LedgerBase` to records whose `_tag` is `"Joined"`.
   *
   * @category models
   */
  export type Joined = Extract<LedgerBase, { readonly _tag: "Joined" }>
  /**
   * The wire representation of the `Joined` case of `LedgerBase` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Joined {
    /**
     * The `Joined` case of `LedgerBase` in its serialized form, with `commit`, `candidate`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Joined"
      readonly commit: string
      readonly candidate: string
    }
  }
  /**
   * Narrows `LedgerBase` to records whose `_tag` is `"LawsOwn"`.
   *
   * @category models
   */
  export type LawsOwn = Extract<LedgerBase, { readonly _tag: "LawsOwn" }>
  /**
   * The wire representation of the `LawsOwn` case of `LedgerBase` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LawsOwn {
    /**
     * The `LawsOwn` case of `LedgerBase` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LawsOwn"
    }
  }
  /**
   * The encoded form accepted by the `LedgerBase` schema.
   *
   * @see {@link LedgerBase} for the schema that distinguishes the cases including `Candidate.Encoded` and `Joined.Encoded`
   * @category models
   */
  export type Encoded = Candidate.Encoded | Joined.Encoded | LawsOwn.Encoded
}

/**
 * The shared turbo cache's settings for one run
 *
 * **Details**
 *
 * The shared turbo cache's settings as the step is given them; an empty one is one not given.
 *
 * @see {@link CacheSettings.Encoded} for fields such as `api` and `team`
 * @category models
 */
export class CacheSettings extends S.Opaque<CacheSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    api: S.NonEmptyString.pipe(S.annotateKey({ description: "The cache's address (TURBO_CACHE_API)" })),
    team: S.NonEmptyString.pipe(S.annotateKey({ description: "The cache's team (TURBO_CACHE_TEAM)" })),
    token: S.Redacted(S.NonEmptyString).pipe(S.annotateKey({ description: "The read or write token for this run" })),
    mode: S.String.pipe(S.annotateKey({ description: "TURBO_CACHE: what this run may read and write" }))
  }).pipe($I.annotate("CacheSettings", { description: "The shared turbo cache's settings for one run" }))
) {}

export declare namespace CacheSettings {
  /**
   * `CacheSettings` on the wire.
   *
   * @see {@link CacheSettings} for the schema that checks fields such as `api` and `team`
   * @category models
   */
  export interface Encoded {
    readonly api: string
    readonly team: string
    readonly token: Redacted.Redacted<string>
    readonly mode: string
  }
}

const pinValue = (key: string) =>
  S.Union([S.String, S.Finite]).pipe(
    S.annotateKey({ description: `The pin's ${key}, a text or a number` }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  )

/**
 * The reasoner's pin, as far as CI reads it
 *
 * **Details**
 *
 * The reasoner reads the release, JAR checksum and Java major version from the ontology package’s JSON lockfile.
 *
 * @see {@link RobotPin.Encoded} for fields such as `release` and `sha256`
 * @category models
 */
export class RobotPin extends S.Opaque<RobotPin, { readonly brand: unique symbol }>()(
  S.Struct({
    release: pinValue("release"),
    sha256: pinValue("sha256"),
    javaMajor: pinValue("javaMajor")
  }).pipe($I.annotate("RobotPin", { description: "The reasoner's pin, as far as CI reads it" }))
) {}

export declare namespace RobotPin {
  /**
   * `RobotPin` on the wire.
   *
   * @see {@link RobotPin} for the schema that checks fields such as `release` and `sha256`
   * @category models
   */
  export interface Encoded {
    readonly release?: string | number
    readonly sha256?: string | number
    readonly javaMajor?: string | number
  }
}

class SecurityCandidate extends S.Opaque<SecurityCandidate, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.String.pipe(S.annotateKey({ description: "How bad it would be, as fallow says" })),
    path: S.String.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line in that file" })),
    evidence: S.String.pipe(S.annotateKey({ description: "What fallow saw, in its words" }))
  }).pipe($I.annotate("SecurityCandidate", { description: "What fallow says of one security candidate" }))
) {}

/**
 * One security candidate on a changed line
 *
 * **Details**
 *
 * One security candidate fallow reports, as far as the comment shows it.
 *
 * @see {@link SecurityFinding.Encoded} for the `rule` and `details` fields
 * @category models
 */
export class SecurityFinding extends S.Opaque<SecurityFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    rule: S.String.pipe(S.annotateKey({ description: "What kind of candidate it is, as fallow's rule id" })),
    details: SecurityCandidate.pipe(S.annotateKey({ description: "Where the candidate is and what fallow saw" }))
  }).pipe($I.annotate("SecurityFinding", { description: "One security candidate on a changed line" }))
) {}

export declare namespace SecurityFinding {
  /**
   * `SecurityFinding` on the wire.
   *
   * @see {@link SecurityFinding} for the schema that checks the `rule` and `details` fields
   * @category models
   */
  export interface Encoded {
    readonly rule: string
    readonly details: {
      readonly severity: string
      readonly path: string
      readonly line: number
      readonly evidence: string
    }
  }
}

/**
 * fallow's security report, as the comment reads it
 *
 * **Details**
 *
 * `bunx fallow security --format json`, as far as the comment reads it. The list is required: fallow writes an empty
 * one when it finds nothing, so a report without it is one this step cannot read, never "None.".
 *
 * @see {@link SecurityReport.Encoded} for the `kind` and `findings` fields
 * @see {@link SecurityFinding} for the contents of each entry
 * @category models
 */
export class SecurityReport extends S.Opaque<SecurityReport, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Fallow writes its native report kind as the lowercase string "security".
    kind: S.Literal("security").pipe(S.annotateKey({ description: "A native Fallow security report" })),
    findings: S.Array(SecurityFinding).pipe(S.annotateKey({ description: "The candidates on the changed lines" }))
  }).pipe($I.annotate("SecurityReport", { description: "fallow's security report, as the comment reads it" }))
) {
  static readonly FromJson = S.fromJsonString(SecurityReport).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

export declare namespace SecurityReport {
  /**
   * `SecurityReport` on the wire.
   *
   * @see {@link SecurityReport} for the schema that checks the `kind` and `findings` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "security"
    readonly findings: ReadonlyArray<SecurityFinding.Encoded>
  }
}

/** What names a release in the production job: its branch, its tag and the commit CI checked. */
const release = {
  branch: S.String.pipe(S.annotateKey({ description: "The release branch, release/<major>.<minor>" })),
  tag: S.String.pipe(S.annotateKey({ description: "The release's tag, v<major>.<minor>.<patch>" }))
}

/**
 * Whether a release is still its branch's head and tag
 *
 * **Details**
 *
 * Whether production may deploy a release after its approval: git could not say where its branch and tag are, both
 * are still at the commit CI checked, or a later release took its place.
 *
 * @see {@link ReleaseHead.Encoded} for the input alternatives including `Unknown.Encoded` and `Current.Encoded`
 * @category models
 */
export const ReleaseHead = S.TaggedUnion({
  Unknown: release,
  Current: {},
  Replaced: {
    ...release,
    checked: S.String.pipe(S.annotateKey({ description: "The commit CI checked" })),
    head: S.String.pipe(S.annotateKey({ description: "Where the branch is now" })),
    tagged: S.String.pipe(S.annotateKey({ description: "The commit the tag is on now" }))
  }
}).pipe(
  $I.annotate("ReleaseHead", { description: "Whether a release is still its branch's head and tag" }),
  withStatics((schema) => ({
    /**
     * What production's step says on standard error when it refuses; nothing when the release may deploy.
     *
     * @category rendering
     */
    releaseHeadRefusal: schema.match({
      Unknown: ({ branch, tag }) => O.some(`git could not say where ${branch} and ${tag} are, so nothing is deployed.`),
      Current: () => O.none(),
      Replaced: ({ branch, checked, head, tag, tagged }) =>
        O.some(
          `Not deploying ${tag} at ${checked}: ${branch} is at ${head} and ${tag} at ${tagged} now. A later release of this line took its place.`
        )
    })
  }))
)

export type ReleaseHead = typeof ReleaseHead.Type
export declare namespace ReleaseHead {
  /**
   * Narrows `ReleaseHead` to records whose `_tag` is `"Unknown"`.
   *
   * @category models
   */
  export type Unknown = Extract<ReleaseHead, { readonly _tag: "Unknown" }>
  /**
   * The wire representation of the `Unknown` case of `ReleaseHead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unknown {
    /**
     * The `Unknown` case of `ReleaseHead` in its serialized form, with `branch`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unknown"
      readonly branch: string
      readonly tag: string
    }
  }
  /**
   * Narrows `ReleaseHead` to records whose `_tag` is `"Current"`.
   *
   * @category models
   */
  export type Current = Extract<ReleaseHead, { readonly _tag: "Current" }>
  /**
   * The wire representation of the `Current` case of `ReleaseHead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Current {
    /**
     * The `Current` case of `ReleaseHead` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Current"
    }
  }
  /**
   * Narrows `ReleaseHead` to records whose `_tag` is `"Replaced"`.
   *
   * @category models
   */
  export type Replaced = Extract<ReleaseHead, { readonly _tag: "Replaced" }>
  /**
   * The wire representation of the `Replaced` case of `ReleaseHead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Replaced {
    /**
     * The `Replaced` case of `ReleaseHead` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Replaced"
      readonly branch: string
      readonly tag: string
      readonly checked: string
      readonly head: string
      readonly tagged: string
    }
  }
  /**
   * The encoded form accepted by the `ReleaseHead` schema.
   *
   * @see {@link ReleaseHead} for the schema that distinguishes the cases including `Unknown.Encoded` and `Current.Encoded`
   * @category models
   */
  export type Encoded = Unknown.Encoded | Current.Encoded | Replaced.Encoded
}

/**
 * The account GitHub identifies as the writer of an issue or comment
 *
 * @see {@link IssueAuthor.Encoded} for the GitHub login to supply when decoding an author
 * @category models
 */
export class IssueAuthor extends S.Opaque<IssueAuthor, { readonly brand: unique symbol }>()(
  S.Struct({
    login: S.String.pipe(S.annotateKey({ description: "The account's GitHub login" }))
  }).pipe(
    $I.annotate("IssueAuthor", { description: "The account GitHub identifies as the writer of an issue or comment" })
  )
) {}

export declare namespace IssueAuthor {
  /**
   * The author fields returned by GitHub.
   *
   * @see {@link IssueAuthor} for the schema that checks the login
   * @category models
   */
  export interface Encoded {
    readonly login: string
  }
}

const writer = IssueAuthor.pipe(
  S.annotateKey({ description: "The writer, absent for a deleted account" }),
  S.OptionFromOptionalNullOr,
  S.withConstructorDefault(Effect.succeedNone)
)

/**
 * An open issue or pull request with a label
 *
 * **Details**
 *
 * One open item GitHub lists for a label: its number, and whether it is a pull request, which the list holds too.
 *
 * @see {@link OpenIssue.Encoded} for the `number` and `pullRequest` fields
 * @category models
 */
export class OpenIssue extends S.Opaque<OpenIssue, { readonly brand: unique symbol }>()(
  S.Struct({
    number: S.Int.pipe(S.annotateKey({ description: "The issue's or pull request's number" })),
    body: S.String.pipe(
      S.annotateKey({ description: "The first report, if the issue has a body" }),
      S.OptionFromOptionalNullOr,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    user: writer,
    pullRequest: S.Boolean.pipe(S.annotateKey({ description: "Whether it is a pull request" }))
  }).pipe($I.annotate("OpenIssue", { description: "An open issue or pull request with a label" }))
) {}

export declare namespace OpenIssue {
  /**
   * `OpenIssue` on the wire.
   *
   * @see {@link OpenIssue} for the schema that checks the `number` and `pullRequest` fields
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly body?: string | null | undefined
    readonly user?: IssueAuthor.Encoded | null | undefined
    readonly pullRequest: boolean
  }
}

/**
 * A comment on an issue or a pull request
 *
 * **Details**
 *
 * The body is Markdown. `PagesFromJson` decodes the JSON array of pages that GitHub's slurped pagination returns.
 *
 * @see {@link IssueComment.Encoded} for the `id` and `body` fields
 * @category models
 */
export class IssueComment extends S.Opaque<IssueComment, { readonly brand: unique symbol }>()(
  S.Struct({
    user: writer,
    id: S.Int.pipe(S.annotateKey({ description: "The comment's id" })),
    body: S.String.pipe(S.annotateKey({ description: "The comment's Markdown" }))
  }).pipe($I.annotate("IssueComment", { description: "A comment on an issue or a pull request" }))
) {
  /** The JSON array of pages returned by GitHub's slurped pagination. */
  static readonly PagesFromJson = IssueComment.pipe(
    S.Array,
    S.Array,
    S.fromJsonString,
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

export declare namespace IssueComment {
  /**
   * `IssueComment` on the wire.
   *
   * @see {@link IssueComment} for the schema that checks the `id` and `body` fields
   * @category models
   */
  export interface Encoded {
    readonly user?: IssueAuthor.Encoded | null | undefined
    readonly id: number
    readonly body: string
  }
}

const commitKey = (description: string) => S.String.pipe(S.annotateKey({ description }))

const optionalCommit = (description: string) =>
  S.String.pipe(S.annotateKey({ description }), S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))

/**
 * What git said for one move of the reference point
 *
 * **Details**
 *
 * What git said for the reference point's move: the commit a passing push run of main checked, where main and the
 * reference point are on `origin` (none when git listed no such branch), and which of the three histories holds which.
 *
 * @see {@link ReferenceFacts.Encoded} for fields such as `checked` and `main`
 * @category models
 */
export class ReferenceFacts extends S.Opaque<ReferenceFacts, { readonly brand: unique symbol }>()(
  S.Struct({
    checked: commitKey("The commit the passing push run of main checked"),
    main: optionalCommit("Where main is on origin; none when git could not say"),
    reference: optionalCommit("Where the reference point is on origin; none before its first move"),
    onMain: S.Boolean.pipe(S.annotateKey({ description: "Whether main's history holds the checked commit" })),
    behind: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the checked commit's history holds the reference point" })
    ),
    holds: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the reference point's history holds the checked commit" })
    )
  }).pipe($I.annotate("ReferenceFacts", { description: "What git said for one move of the reference point" }))
) {}

export declare namespace ReferenceFacts {
  /**
   * `ReferenceFacts` on the wire.
   *
   * @see {@link ReferenceFacts} for the schema that checks fields such as `checked` and `main`
   * @category models
   */
  export interface Encoded {
    readonly checked: string
    readonly main?: string
    readonly reference?: string
    readonly onMain: boolean
    readonly behind: boolean
    readonly holds: boolean
  }
}

/**
 * What GitHub and git said for one turn of staging
 *
 * **Details**
 *
 * What staging's guard was told of the commit CI checked: the head of main's last passing push run (none when GitHub
 * listed none), and which of the two histories holds the other.
 *
 * @see {@link StagingFacts.Encoded} for fields such as `checked` and `passed`
 * @category models
 */
export class StagingFacts extends S.Opaque<StagingFacts, { readonly brand: unique symbol }>()(
  S.Struct({
    checked: commitKey("The commit the passing push run of main checked"),
    passed: optionalCommit("The head of main's last passing push run; none when GitHub listed none"),
    behind: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the checked commit's history holds the last passing one, itself included" })
    ),
    ahead: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the last passing commit's history holds the checked one" })
    )
  }).pipe($I.annotate("StagingFacts", { description: "What GitHub and git said for one turn of staging" }))
) {}

export declare namespace StagingFacts {
  /**
   * `StagingFacts` on the wire.
   *
   * @see {@link StagingFacts} for the schema that checks fields such as `checked` and `passed`
   * @category models
   */
  export interface Encoded {
    readonly checked: string
    readonly passed?: string
    readonly behind: boolean
    readonly ahead: boolean
  }
}

/**
 * Whether the commit CI checked is the newest of main that passed
 *
 * **Details**
 *
 * Whether staging deploys the commit CI checked: GitHub listed no passing run, the commit is the newest that passed,
 * a newer commit of main passed already, or the two histories went apart.
 *
 * @see {@link StagingTurn.Encoded} for the input alternatives including `Unknown.Encoded` and `Newest.Encoded`
 * @category models
 */
export const StagingTurn = S.TaggedUnion({
  Unknown: {},
  Newest: {},
  Passed: {
    checked: S.String.pipe(S.annotateKey({ description: "The commit CI checked" })),
    newer: S.String.pipe(S.annotateKey({ description: "The newer commit of main whose CI passed" }))
  },
  Apart: {
    checked: S.String.pipe(S.annotateKey({ description: "The commit CI checked" })),
    passed: S.String.pipe(S.annotateKey({ description: "The head of main's last passing push run" }))
  }
}).pipe($I.annotate("StagingTurn", { description: "Whether the commit CI checked is the newest of main that passed" }))

export type StagingTurn = typeof StagingTurn.Type
export declare namespace StagingTurn {
  /**
   * Narrows `StagingTurn` to records whose `_tag` is `"Unknown"`.
   *
   * @category models
   */
  export type Unknown = Extract<StagingTurn, { readonly _tag: "Unknown" }>
  /**
   * The wire representation of the `Unknown` case of `StagingTurn` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unknown {
    /**
     * The `Unknown` case of `StagingTurn` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unknown"
    }
  }
  /**
   * Narrows `StagingTurn` to records whose `_tag` is `"Newest"`.
   *
   * @category models
   */
  export type Newest = Extract<StagingTurn, { readonly _tag: "Newest" }>
  /**
   * The wire representation of the `Newest` case of `StagingTurn` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Newest {
    /**
     * The `Newest` case of `StagingTurn` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Newest"
    }
  }
  /**
   * Narrows `StagingTurn` to records whose `_tag` is `"Passed"`.
   *
   * @category models
   */
  export type Passed = Extract<StagingTurn, { readonly _tag: "Passed" }>
  /**
   * The wire representation of the `Passed` case of `StagingTurn` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Passed {
    /**
     * The `Passed` case of `StagingTurn` in its serialized form, with `checked`, `newer`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Passed"
      readonly checked: string
      readonly newer: string
    }
  }
  /**
   * Narrows `StagingTurn` to records whose `_tag` is `"Apart"`.
   *
   * @category models
   */
  export type Apart = Extract<StagingTurn, { readonly _tag: "Apart" }>
  /**
   * The wire representation of the `Apart` case of `StagingTurn` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Apart {
    /**
     * The `Apart` case of `StagingTurn` in its serialized form, with `checked`, `passed`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Apart"
      readonly checked: string
      readonly passed: string
    }
  }
  /**
   * The encoded form accepted by the `StagingTurn` schema.
   *
   * @see {@link StagingTurn} for the schema that distinguishes the cases including `Unknown.Encoded` and `Newest.Encoded`
   * @category models
   */
  export type Encoded = Unknown.Encoded | Newest.Encoded | Passed.Encoded | Apart.Encoded
}

/**
 * What one passing push run of main does to the reference point
 *
 * **Details**
 *
 * What a passing push run of main does to the reference point: nothing when git could not say where main is, when
 * main's history does not hold the commit, when the point already holds it, or when the two histories went apart;
 * otherwise the point is made at the commit, or moved forward to it.
 *
 * @see {@link ReferenceMove.Encoded} for the input alternatives including `Unknown.Encoded` and `NotOnMain.Encoded`
 * @category models
 */
export const ReferenceMove = S.TaggedUnion({
  Unknown: {
    checked: commitKey("The commit the run checked")
  },
  NotOnMain: {
    checked: commitKey("The commit the run checked"),
    main: commitKey("Where main is, whose history does not hold it")
  },
  Start: {
    checked: commitKey("The commit the point is made at")
  },
  Forward: {
    from: commitKey("Where the point was"),
    checked: commitKey("The commit it moves to")
  },
  Kept: {
    reference: commitKey("Where the point is, whose history holds the commit"),
    checked: commitKey("The commit the run checked")
  },
  Apart: {
    reference: commitKey("Where the point is"),
    checked: commitKey("The commit the run checked, which neither holds nor is held by it")
  }
}).pipe(
  $I.annotate("ReferenceMove", { description: "What one passing push run of main does to the reference point" }),
  withStatics((schema) => ({
    /**
     * The commit the step pushes the reference point to, for a move that makes or moves it; none otherwise.
     *
     * @category rules
     */
    referencePush: schema.match({
      Unknown: () => O.none(),
      NotOnMain: () => O.none(),
      Start: ({ checked }) => O.some(checked),
      Forward: ({ checked }) => O.some(checked),
      Kept: () => O.none(),
      Apart: () => O.none()
    })
  }))
)

export type ReferenceMove = typeof ReferenceMove.Type
export declare namespace ReferenceMove {
  /**
   * Narrows `ReferenceMove` to records whose `_tag` is `"Unknown"`. Read the decoded payload from `checked`.
   *
   * @category models
   */
  export type Unknown = Extract<ReferenceMove, { readonly _tag: "Unknown" }>
  /**
   * The wire representation of the `Unknown` case of `ReferenceMove` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unknown {
    /**
     * The `Unknown` case of `ReferenceMove` in its serialized form, with `checked`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unknown"
      readonly checked: string
    }
  }
  /**
   * Narrows `ReferenceMove` to records whose `_tag` is `"NotOnMain"`.
   *
   * @category models
   */
  export type NotOnMain = Extract<ReferenceMove, { readonly _tag: "NotOnMain" }>
  /**
   * The wire representation of the `NotOnMain` case of `ReferenceMove` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotOnMain {
    /**
     * The `NotOnMain` case of `ReferenceMove` in its serialized form, with `checked`, `main`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotOnMain"
      readonly checked: string
      readonly main: string
    }
  }
  /**
   * Narrows `ReferenceMove` to records whose `_tag` is `"Start"`. Read the decoded payload from `checked`.
   *
   * @category models
   */
  export type Start = Extract<ReferenceMove, { readonly _tag: "Start" }>
  /**
   * The wire representation of the `Start` case of `ReferenceMove` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Start {
    /**
     * The `Start` case of `ReferenceMove` in its serialized form, with `checked`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Start"
      readonly checked: string
    }
  }
  /**
   * Narrows `ReferenceMove` to records whose `_tag` is `"Forward"`.
   *
   * @category models
   */
  export type Forward = Extract<ReferenceMove, { readonly _tag: "Forward" }>
  /**
   * The wire representation of the `Forward` case of `ReferenceMove` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Forward {
    /**
     * The `Forward` case of `ReferenceMove` in its serialized form, with `from`, `checked`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Forward"
      readonly from: string
      readonly checked: string
    }
  }
  /**
   * Narrows `ReferenceMove` to records whose `_tag` is `"Kept"`.
   *
   * @category models
   */
  export type Kept = Extract<ReferenceMove, { readonly _tag: "Kept" }>
  /**
   * The wire representation of the `Kept` case of `ReferenceMove` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Kept {
    /**
     * The `Kept` case of `ReferenceMove` in its serialized form, with `reference`, `checked`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Kept"
      readonly reference: string
      readonly checked: string
    }
  }
  /**
   * Narrows `ReferenceMove` to records whose `_tag` is `"Apart"`.
   *
   * @category models
   */
  export type Apart = Extract<ReferenceMove, { readonly _tag: "Apart" }>
  /**
   * The wire representation of the `Apart` case of `ReferenceMove` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Apart {
    /**
     * The `Apart` case of `ReferenceMove` in its serialized form, with `reference`, `checked`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Apart"
      readonly reference: string
      readonly checked: string
    }
  }
  /**
   * The encoded form accepted by the `ReferenceMove` schema.
   *
   * @see {@link ReferenceMove} for the schema that distinguishes the cases including `Unknown.Encoded` and `NotOnMain.Encoded`
   * @category models
   */
  export type Encoded =
    | Unknown.Encoded
    | NotOnMain.Encoded
    | Start.Encoded
    | Forward.Encoded
    | Kept.Encoded
    | Apart.Encoded
}
