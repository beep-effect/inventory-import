/**
 * The shapes of `infra setup`: how much to set up, the accounts' roles, the steps, the options, what was found and
 * the stop. `InfraSetup.task.ts` runs them.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $RepoCliId.create("commands/Infra/InfraSetup.rules")

/**
 * How much to set up, smallest first.
 *
 * @category schemas
 */
export const SetupSize = LiteralKit(["test-stage", "staging", "production"]).pipe(
  $I.annoteSchema("SetupSize", {
    description:
      "How much infra setup does: a test stage in one account, the repository's stack that lets the workflow deploy, or production itself"
  })
)
export type SetupSize = typeof SetupSize.Type
export declare namespace SetupSize {
  export type Encoded = "test-stage" | "staging" | "production"
}

/**
 * Which of the two Cloudflare accounts a step is about (decision I4).
 *
 * @category schemas
 */
export const Role = LiteralKit(["preview", "production"]).pipe(
  $I.annoteSchema("Role", {
    description: "The account that holds previews, test stages and staging, or the one that holds production"
  })
)
export type Role = typeof Role.Type
export declare namespace Role {
  export type Encoded = "preview" | "production"
}

/**
 * What one deploy step deploys.
 *
 * @category schemas
 */
export const Target = LiteralKit(["test-stage", "repository", "production"]).pipe(
  $I.annoteSchema("Target", {
    description: "The owner's test stage, the repository's settings on GitHub, or the production stage"
  })
)
export type Target = typeof Target.Type
export declare namespace Target {
  export type Encoded = "test-stage" | "repository" | "production"
}

/**
 * One step of the setup, in the order `stepsFor` gives them.
 *
 * @category schemas
 */
export const Step = S.TaggedUnion({
  PreviewPassword: {},
  Cloudflare: {
    roles: S.Array(Role).pipe(S.annotateKey({ description: "The accounts this run needs an id for" }))
  },
  Profile: {
    role: Role.pipe(S.annotateKey({ description: "The account the Alchemy profile is for" })),
    github: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the profile must also reach GitHub: the repository's stack does" })
    ),
    onePassword: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether the profile must also reach 1Password: a stage whose plan reads a secret asks it through the profile"
      })
    )
  },
  StateStore: { role: Role.pipe(S.annotateKey({ description: "The account whose state store is made sure of" })) },
  GitHubLogin: {},
  Deploy: { target: Target.pipe(S.annotateKey({ description: "What is planned, shown, asked about and deployed" })) }
}).pipe($I.annoteSchema("Step", { description: "One step of infra setup: what it looks for and what it may start" }))
export type Step = typeof Step.Type
export declare namespace Step {
  export type Encoded =
    | { readonly _tag: "PreviewPassword" }
    | { readonly _tag: "Cloudflare"; readonly roles: ReadonlyArray<Role.Encoded> }
    | { readonly _tag: "Profile"; readonly role: Role.Encoded; readonly github: boolean; readonly onePassword: boolean }
    | { readonly _tag: "StateStore"; readonly role: Role.Encoded }
    | { readonly _tag: "GitHubLogin" }
    | { readonly _tag: "Deploy"; readonly target: Target.Encoded }
}

/** What the owner asked for on the command line. */
export interface SetupOptions {
  readonly sizes: ReadonlyArray<SetupSize>
  readonly dryRun: boolean
  /** The name in his test stage, `test_<user>`. */
  readonly user: string
  /** The 1Password vault for a new item, by name or id; asked when there are several and none is given. */
  readonly vault: O.Option<string>
  /** The Cloudflare account for each role, by name or id; asked when none is given. */
  readonly previewAccount: O.Option<string>
  readonly productionAccount: O.Option<string>
  /** The Alchemy profile for each role. */
  readonly previewProfile: string
  readonly productionProfile: string
  /** The GitHub login that approves a production deploy; his own when none is given. */
  readonly approver: O.Option<string>
}

/**
 * A setup that stopped, with the sentence that says why and what to do.
 *
 * @category errors
 */
export class SetupStopped extends S.TaggedError<SetupStopped, { readonly brand: unique symbol }>($I`SetupStopped`)(
  "SetupStopped",
  { message: S.String.pipe(S.annotateKey({ description: "Why the setup stopped and what the owner does next" })) },
  $I.annoteError<SetupStopped>("SetupStopped", { description: "An infra setup that stopped before finishing" })
) {}
export declare namespace SetupStopped {
  export interface Encoded {
    readonly _tag: "SetupStopped"
    readonly message: string
  }
}

/** A tool and its arguments, as it is started. */
export interface Call {
  readonly command: string
  readonly args: ReadonlyArray<string>
}

/**
 * Whether a variable of `op.env` is given, without ever handing back what its line holds.
 *
 * @category schemas
 */
export const ReferenceState = LiteralKit(["missing", "reference", "not-a-reference"]).pipe(
  $I.annoteSchema("ReferenceState", {
    description:
      "A variable of op.env: no line that is not a comment, a line that is an op:// reference, or a line that is something else"
  })
)
export type ReferenceState = typeof ReferenceState.Type
export declare namespace ReferenceState {
  export type Encoded = "missing" | "reference" | "not-a-reference"
}

/**
 * An id Cloudflare gives an account or a token: 32 lower-case hexadecimal digits. Read from cf's answers and written
 * into `op.env` lines and GitHub variables, so nothing but those digits may pass: a newline, a `/` or a quote in one
 * would add a line or redirect a reference.
 *
 * @category schemas
 */
export const CloudflareId = S.String.check(S.isPattern(/^[0-9a-f]{32}$/)).pipe(
  $I.annoteSchema("CloudflareId", { description: "A Cloudflare account's or token's id: 32 lower-case hex digits" })
)
export type CloudflareId = typeof CloudflareId.Type
export declare namespace CloudflareId {
  export type Encoded = string
}

/**
 * An id 1Password gives a vault or an item: 26 lower-case letters and digits. A reference this command writes is
 * built from two of them (`op://<vault>/<item>/password`), so nothing else may pass.
 *
 * @category schemas
 */
export const OnePasswordId = S.String.check(S.isPattern(/^[a-z0-9]{26}$/)).pipe(
  $I.annoteSchema("OnePasswordId", {
    description: "A 1Password vault's or item's id: 26 lower-case letters and digits"
  })
)
export type OnePasswordId = typeof OnePasswordId.Type
export declare namespace OnePasswordId {
  export type Encoded = string
}

/**
 * A Cloudflare account as `cf auth whoami` names it.
 *
 * @category schemas
 */
export class Account extends S.Class<Account, { readonly brand: unique symbol }>($I`Account`)(
  {
    id: CloudflareId.pipe(S.annotateKey({ description: "The account's id, which a stack and a token name it by" })),
    name: S.String.pipe(S.annotateKey({ description: "The account's name, as its owner reads it" }))
  },
  $I.annote("Account", { description: "One Cloudflare account the logged-in person can use" })
) {}
export declare namespace Account {
  export interface Encoded {
    readonly id: string
    readonly name: string
  }
}

/** How a failure of op reads: the app never reached, the app reached and not letting the call through, a reference
 * it refused, or words that settle none of them. */
export const OnePasswordFailure = LiteralKit(["unreachable", "held", "refused", "unclear"]).pipe(
  $I.annoteSchema("OnePasswordFailure", {
    description:
      "How a failure of op reads: the app never reached, the app not letting the call through, a reference refused, or none of these said"
  })
)
export type OnePasswordFailure = typeof OnePasswordFailure.Type
export declare namespace OnePasswordFailure {
  export type Encoded = "unreachable" | "held" | "refused" | "unclear"
}

/** What the steps before one found, for the steps after it. */
export interface Found {
  readonly preview: O.Option<Account>
  readonly production: O.Option<Account>
  readonly approver: O.Option<string>
  /** Whether `op.env.local` names a token and an id for the previews' account: no login to it is then needed. */
  readonly previewByToken: boolean
  /** The account that holds production's zone, when cf could tell: production's, whoever is asked. */
  readonly zoneHolder: O.Option<Account>
  /** The previews' workers.dev subdomain, when Cloudflare gave it: the name that account goes by when cf gives none. */
  readonly previewSubdomain: O.Option<string>
  /** The id of the account each role's profile deploys into, once read from the profile itself. */
  readonly held: { readonly preview: O.Option<string>; readonly production: O.Option<string> }
}
