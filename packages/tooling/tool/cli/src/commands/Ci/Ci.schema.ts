/**
 * What the `ci` steps read and decide, as schemas: a line a step hands the runner, a candidate for the bans' ledgers'
 * base and the base chosen, the shared cache's settings, the ontology's pin, fallow's security report, what git
 * says of the heads a deploy waits on, and what a passing push run of main does to the reference point.
 *
 * The one thing not to break: each finding is what the shell step it replaces decided, case for case, so the sentence
 * each prints (`Ci.rules.ts`) is the step's own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

const name = S.String.pipe(S.annotateKey({ description: "The variable's name, as the runner reads it" }))

/**
 * A line a step hands the runner (`name=value` in GITHUB_OUTPUT or GITHUB_ENV): a plain value, or a secret, which is
 * written as it is and never printed.
 *
 * @category schemas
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

/**
 * The decoded value of `RunnerLine`.
 *
 * @category models
 */
export type RunnerLine = typeof RunnerLine.Type
/** `RunnerLine` on the wire. */
export declare namespace RunnerLine {
  export type Plain = Extract<RunnerLine, { readonly _tag: "Plain" }>
  export namespace Plain {
    export interface Encoded {
      readonly _tag: "Plain"
      readonly name: string
      readonly value: string
    }
  }
  export type Secret = Extract<RunnerLine, { readonly _tag: "Secret" }>
  export namespace Secret {
    export interface Encoded {
      readonly _tag: "Secret"
      readonly name: string
      readonly value: Redacted.Redacted<string>
    }
  }
  export type Encoded = Plain.Encoded | Secret.Encoded
}

/**
 * What git answered of one candidate for the bans' ledgers' base. `Missing`: it is not fetched, or does not hold every
 * ledger and the defaults' baseline. `InHistory`: it holds them and HEAD's history holds it. `Apart`: it holds them,
 * HEAD's history does not hold it, and where it and HEAD meet, when that commit holds the ledgers too.
 *
 * @category schemas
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

/** What git said of one candidate for the ledgers' base. */
export type BaseCandidate = typeof BaseCandidate.Type

/** `BaseCandidate` on the wire. */
export declare namespace BaseCandidate {
  export type Missing = Extract<BaseCandidate, { readonly _tag: "Missing" }>
  export namespace Missing {
    export interface Encoded {
      readonly _tag: "Missing"
      readonly commit: string
    }
  }
  export type InHistory = Extract<BaseCandidate, { readonly _tag: "InHistory" }>
  export namespace InHistory {
    export interface Encoded {
      readonly _tag: "InHistory"
      readonly commit: string
    }
  }
  export type Apart = Extract<BaseCandidate, { readonly _tag: "Apart" }>
  export namespace Apart {
    export interface Encoded {
      readonly _tag: "Apart"
      readonly commit: string
      readonly joined?: string
    }
  }
  export type Encoded = Missing.Encoded | InHistory.Encoded | Apart.Encoded
}

/**
 * What staging's step says, and where: a sentence on standard output, or one on standard error that stops the job.
 *
 * @category schemas
 */
export const StagingSaid = S.TaggedUnion({
  Says: { text: S.String.pipe(S.annotateKey({ description: "The sentence, on standard output" })) },
  Stops: { text: S.String.pipe(S.annotateKey({ description: "The sentence, on standard error; the job stops" })) }
}).pipe($I.annotate("StagingSaid", { description: "What staging's step says, and whether it stops" }))

/** What staging's step says, and whether it stops. */
export type StagingSaid = typeof StagingSaid.Type

/** `StagingSaid` on the wire. */
export declare namespace StagingSaid {
  export type Says = Extract<StagingSaid, { readonly _tag: "Says" }>
  export namespace Says {
    export interface Encoded {
      readonly _tag: "Says"
      readonly text: string
    }
  }
  export type Stops = Extract<StagingSaid, { readonly _tag: "Stops" }>
  export namespace Stops {
    export interface Encoded {
      readonly _tag: "Stops"
      readonly text: string
    }
  }
  export type Encoded = Says.Encoded | Stops.Encoded
}

/**
 * The base the bans' ledgers are compared with on a push: a candidate HEAD holds, where one HEAD does not hold meets
 * it, or none, and then the law takes its own.
 *
 * @category schemas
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

/**
 * The decoded value of `LedgerBase`.
 *
 * @category models
 */
export type LedgerBase = typeof LedgerBase.Type
/** `LedgerBase` on the wire. */
export declare namespace LedgerBase {
  export type Candidate = Extract<LedgerBase, { readonly _tag: "Candidate" }>
  export namespace Candidate {
    export interface Encoded {
      readonly _tag: "Candidate"
      readonly commit: string
    }
  }
  export type Joined = Extract<LedgerBase, { readonly _tag: "Joined" }>
  export namespace Joined {
    export interface Encoded {
      readonly _tag: "Joined"
      readonly commit: string
      readonly candidate: string
    }
  }
  export type LawsOwn = Extract<LedgerBase, { readonly _tag: "LawsOwn" }>
  export namespace LawsOwn {
    export interface Encoded {
      readonly _tag: "LawsOwn"
    }
  }
  export type Encoded = Candidate.Encoded | Joined.Encoded | LawsOwn.Encoded
}

/**
 * The shared turbo cache's settings as the step is given them; an empty one is one not given.
 *
 * @category schemas
 */
export class CacheSettings extends S.Opaque<CacheSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    api: S.NonEmptyString.pipe(S.annotateKey({ description: "The cache's address (TURBO_CACHE_API)" })),
    team: S.NonEmptyString.pipe(S.annotateKey({ description: "The cache's team (TURBO_CACHE_TEAM)" })),
    token: S.Redacted(S.NonEmptyString).pipe(S.annotateKey({ description: "The read or write token for this run" })),
    mode: S.String.pipe(S.annotateKey({ description: "TURBO_CACHE: what this run may read and write" }))
  }).pipe($I.annotate("CacheSettings", { description: "The shared turbo cache's settings for one run" }))
) {}

/** `CacheSettings` on the wire. */
export declare namespace CacheSettings {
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
 * The parts of `packages/ontology/robot.lock.json` the reasoner's job reads: the release, the jar's hash and Java's
 * major version. The file is the ontology package's; this reads it as JSON, and imports nothing of that package.
 *
 * @category schemas
 */
export class RobotPin extends S.Opaque<RobotPin, { readonly brand: unique symbol }>()(
  S.Struct({
    release: pinValue("release"),
    sha256: pinValue("sha256"),
    javaMajor: pinValue("javaMajor")
  }).pipe($I.annotate("RobotPin", { description: "The reasoner's pin, as far as CI reads it" }))
) {}

/** `RobotPin` on the wire. */
export declare namespace RobotPin {
  export interface Encoded {
    readonly release?: string | number
    readonly sha256?: string | number
    readonly javaMajor?: string | number
  }
}

/**
 * One security candidate fallow reports, as far as the comment shows it.
 *
 * @category schemas
 */
export class SecurityFinding extends S.Opaque<SecurityFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.String.pipe(S.annotateKey({ description: "How bad it would be, as fallow says" })),
    category: S.String.pipe(S.annotateKey({ description: "What kind of candidate it is" })),
    path: S.String.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line in that file" })),
    evidence: S.String.pipe(S.annotateKey({ description: "What fallow saw, in its words" }))
  }).pipe($I.annotate("SecurityFinding", { description: "One security candidate on a changed line" }))
) {}

/** `SecurityFinding` on the wire. */
export declare namespace SecurityFinding {
  export interface Encoded {
    readonly severity: string
    readonly category: string
    readonly path: string
    readonly line: number
    readonly evidence: string
  }
}

/**
 * `bunx fallow security --format json`, as far as the comment reads it: a list left out or `null` is none, as jq's
 * `.security_findings // []` read it.
 *
 * @category schemas
 */
export class SecurityReport extends S.Opaque<SecurityReport, { readonly brand: unique symbol }>()(
  S.Struct({
    security_findings: SecurityFinding.pipe(
      S.Array,
      S.NullOr,
      S.annotateKey({ description: "The candidates on the changed lines; none when left out or null" }),
      S.optionalKey,
      S.decodeTo(
        SecurityFinding.pipe(S.toType, S.Array),
        SchemaTransformation.transformOptional<ReadonlyArray<SecurityFinding>, ReadonlyArray<SecurityFinding> | null>({
          decode: (present) => O.some(O.getOrElse(O.filter(present, P.isNotNull), () => [])),
          encode: (findings) => findings
        })
      )
    )
  }).pipe($I.annotate("SecurityReport", { description: "fallow's security report, as the comment reads it" }))
) {
  static readonly FromJson = S.fromJsonString(SecurityReport).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

/** `SecurityReport` on the wire. */
export declare namespace SecurityReport {
  export interface Encoded {
    readonly security_findings?: ReadonlyArray<SecurityFinding.Encoded> | null
  }
}

/** What names a release in the production job: its branch, its tag and the commit CI checked. */
const release = {
  branch: S.String.pipe(S.annotateKey({ description: "The release branch, release/<major>.<minor>" })),
  tag: S.String.pipe(S.annotateKey({ description: "The release's tag, v<major>.<minor>.<patch>" }))
}

/**
 * Whether production may deploy a release after its approval: git could not say where its branch and tag are, both
 * are still at the commit CI checked, or a later release took its place.
 *
 * @category schemas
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

/**
 * The decoded value of `ReleaseHead`.
 *
 * @category models
 */
export type ReleaseHead = typeof ReleaseHead.Type
/** `ReleaseHead` on the wire. */
export declare namespace ReleaseHead {
  export type Unknown = Extract<ReleaseHead, { readonly _tag: "Unknown" }>
  export namespace Unknown {
    export interface Encoded {
      readonly _tag: "Unknown"
      readonly branch: string
      readonly tag: string
    }
  }
  export type Current = Extract<ReleaseHead, { readonly _tag: "Current" }>
  export namespace Current {
    export interface Encoded {
      readonly _tag: "Current"
    }
  }
  export type Replaced = Extract<ReleaseHead, { readonly _tag: "Replaced" }>
  export namespace Replaced {
    export interface Encoded {
      readonly _tag: "Replaced"
      readonly branch: string
      readonly tag: string
      readonly checked: string
      readonly head: string
      readonly tagged: string
    }
  }
  export type Encoded = Unknown.Encoded | Current.Encoded | Replaced.Encoded
}

/**
 * One open item GitHub lists for a label: its number, and whether it is a pull request, which the list holds too.
 *
 * @category schemas
 */
export class OpenIssue extends S.Opaque<OpenIssue, { readonly brand: unique symbol }>()(
  S.Struct({
    number: S.Int.pipe(S.annotateKey({ description: "The issue's or pull request's number" })),
    pullRequest: S.Boolean.pipe(S.annotateKey({ description: "Whether it is a pull request" }))
  }).pipe($I.annotate("OpenIssue", { description: "An open issue or pull request with a label" }))
) {}

/** `OpenIssue` on the wire. */
export declare namespace OpenIssue {
  export interface Encoded {
    readonly number: number
    readonly pullRequest: boolean
  }
}

/**
 * One comment on an issue or a pull request: its id and its body.
 *
 * @category schemas
 */
export class IssueComment extends S.Opaque<IssueComment, { readonly brand: unique symbol }>()(
  S.Struct({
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

/** `IssueComment` on the wire. */
export declare namespace IssueComment {
  export interface Encoded {
    readonly id: number
    readonly body: string
  }
}

const commitKey = (description: string) => S.String.pipe(S.annotateKey({ description }))

const optionalCommit = (description: string) =>
  S.String.pipe(S.annotateKey({ description }), S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))

/**
 * What git said for the reference point's move: the commit a passing push run of main checked, where main and the
 * reference point are on `origin` (none when git listed no such branch), and which of the three histories holds which.
 *
 * @category schemas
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

/** `ReferenceFacts` on the wire. */
export declare namespace ReferenceFacts {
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
 * What staging's guard was told of the commit CI checked: the head of main's last passing push run (none when GitHub
 * listed none), and which of the two histories holds the other.
 *
 * @category schemas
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

/** `StagingFacts` on the wire. */
export declare namespace StagingFacts {
  export interface Encoded {
    readonly checked: string
    readonly passed?: string
    readonly behind: boolean
    readonly ahead: boolean
  }
}

/**
 * Whether staging deploys the commit CI checked: GitHub listed no passing run, the commit is the newest that passed,
 * a newer commit of main passed already, or the two histories went apart.
 *
 * @category schemas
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

/**
 * The decoded value of `StagingTurn`.
 *
 * @category models
 */
export type StagingTurn = typeof StagingTurn.Type
/** `StagingTurn` on the wire. */
export declare namespace StagingTurn {
  export type Unknown = Extract<StagingTurn, { readonly _tag: "Unknown" }>
  export namespace Unknown {
    export interface Encoded {
      readonly _tag: "Unknown"
    }
  }
  export type Newest = Extract<StagingTurn, { readonly _tag: "Newest" }>
  export namespace Newest {
    export interface Encoded {
      readonly _tag: "Newest"
    }
  }
  export type Passed = Extract<StagingTurn, { readonly _tag: "Passed" }>
  export namespace Passed {
    export interface Encoded {
      readonly _tag: "Passed"
      readonly checked: string
      readonly newer: string
    }
  }
  export type Apart = Extract<StagingTurn, { readonly _tag: "Apart" }>
  export namespace Apart {
    export interface Encoded {
      readonly _tag: "Apart"
      readonly checked: string
      readonly passed: string
    }
  }
  export type Encoded = Unknown.Encoded | Newest.Encoded | Passed.Encoded | Apart.Encoded
}

/**
 * What a passing push run of main does to the reference point: nothing when git could not say where main is, when
 * main's history does not hold the commit, when the point already holds it, or when the two histories went apart;
 * otherwise the point is made at the commit, or moved forward to it.
 *
 * @category schemas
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

/**
 * The decoded value of `ReferenceMove`.
 *
 * @category models
 */
export type ReferenceMove = typeof ReferenceMove.Type
/** `ReferenceMove` on the wire. */
export declare namespace ReferenceMove {
  export type Unknown = Extract<ReferenceMove, { readonly _tag: "Unknown" }>
  export namespace Unknown {
    export interface Encoded {
      readonly _tag: "Unknown"
      readonly checked: string
    }
  }
  export type NotOnMain = Extract<ReferenceMove, { readonly _tag: "NotOnMain" }>
  export namespace NotOnMain {
    export interface Encoded {
      readonly _tag: "NotOnMain"
      readonly checked: string
      readonly main: string
    }
  }
  export type Start = Extract<ReferenceMove, { readonly _tag: "Start" }>
  export namespace Start {
    export interface Encoded {
      readonly _tag: "Start"
      readonly checked: string
    }
  }
  export type Forward = Extract<ReferenceMove, { readonly _tag: "Forward" }>
  export namespace Forward {
    export interface Encoded {
      readonly _tag: "Forward"
      readonly from: string
      readonly checked: string
    }
  }
  export type Kept = Extract<ReferenceMove, { readonly _tag: "Kept" }>
  export namespace Kept {
    export interface Encoded {
      readonly _tag: "Kept"
      readonly reference: string
      readonly checked: string
    }
  }
  export type Apart = Extract<ReferenceMove, { readonly _tag: "Apart" }>
  export namespace Apart {
    export interface Encoded {
      readonly _tag: "Apart"
      readonly reference: string
      readonly checked: string
    }
  }
  export type Encoded =
    | Unknown.Encoded
    | NotOnMain.Encoded
    | Start.Encoded
    | Forward.Encoded
    | Kept.Encoded
    | Apart.Encoded
}
