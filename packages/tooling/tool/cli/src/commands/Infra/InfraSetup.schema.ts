/**
 * The shapes of `infra setup`: how much to set up, the accounts' roles, the steps, the options, what was found and
 * the stop. `InfraSetup.task.ts` runs them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * How much infra setup does: a test stage in one account, the repository's stack that lets the workflow deploy, or production itself
 *
 * **Details**
 *
 * How much to set up, smallest first.
 *
 * @see {@link SetupSize.Encoded} for the input alternatives including `"test-stage"` and `"staging"`
 * @category models
 */
// literal-case: typed on the command line as the flags --test-stage, --staging and --production
export const SetupSize = LiteralKit(["test-stage", "staging", "production"]).pipe(
  $I.annotate("SetupSize", {
    description:
      "How much infra setup does: a test stage in one account, the repository's stack that lets the workflow deploy, or production itself"
  })
)
export type SetupSize = typeof SetupSize.Type
export declare namespace SetupSize {
  /**
   * `SetupSize` encodes as `"test-stage"`, `"staging"`, or `"production"`.
   *
   * @see {@link SetupSize} for the schema that distinguishes the cases including `"test-stage"` and `"staging"`
   * @category models
   */
  export type Encoded = "test-stage" | "staging" | "production"
}

/**
 * The account that holds previews and test stages, or the one that holds production
 *
 * **Details**
 *
 * Which of the two Cloudflare accounts a step is about (decision I4).
 *
 * @see {@link Role.Encoded} for the input alternatives `"Preview"` and `"Production"`
 * @category models
 */
export const Role = LiteralKit(["Preview", "Production"]).pipe(
  $I.annotate("Role", {
    description: "The account that holds previews and test stages, or the one that holds production"
  }),
  withStatics((schema) => ({
    /** What a line says for an account's role. */
    roleWords: schema.match({
      Preview: () => "preview",
      Production: () => "production"
    })
  })),
  withStatics((schema) => ({
    whoseAccount: schema.match({
      Preview: () => "the previews'",
      Production: () => "production's"
    })
  }))
)
export type Role = typeof Role.Type
export declare namespace Role {
  /**
   * `Role` encodes as `"Preview"` or `"Production"`.
   *
   * @see {@link Role} for the schema that distinguishes the cases `"Preview"` and `"Production"`
   * @category models
   */
  export type Encoded = "Preview" | "Production"
}

/**
 * The owner's test stage, the repository's settings on GitHub, or the production stage
 *
 * **Details**
 *
 * What one deploy step deploys.
 *
 * @see {@link Target.Encoded} for the input alternatives including `"TestStage"` and `"Repository"`
 * @see {@link Step} for the setup action that uses the target
 * @category models
 */
export const Target = LiteralKit(["TestStage", "Repository", "Production"]).pipe(
  $I.annotate("Target", {
    description: "The owner's test stage, the repository's settings on GitHub, or the production stage"
  })
)
export type Target = typeof Target.Type
export declare namespace Target {
  /**
   * `Target` encodes as `"TestStage"`, `"Repository"`, or `"Production"`.
   *
   * @see {@link Target} for the schema that distinguishes the cases including `"TestStage"` and `"Repository"`
   * @category models
   */
  export type Encoded = "TestStage" | "Repository" | "Production"
}

/**
 * One step of infra setup: what it looks for and what it may start
 *
 * **Details**
 *
 * One step of the setup, in the order `stepsFor` gives them.
 *
 * @see {@link Step.Encoded} for the cases tagged `PreviewPassword` and `Cloudflare` among others
 * @category models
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
}).pipe($I.annotate("Step", { description: "One step of infra setup: what it looks for and what it may start" }))
export type Step = typeof Step.Type
export declare namespace Step {
  /**
   * The Profile step: the account an Alchemy profile is for, and what else it must reach.
   *
   * @category models
   */
  export type Profile = Extract<Step, { readonly _tag: "Profile" }>
  /**
   * The encoded form accepted by the `Step` schema.
   *
   * @see {@link Step} for the schema that checks the cases tagged `PreviewPassword` and `Cloudflare` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "PreviewPassword" }
    | { readonly _tag: "Cloudflare"; readonly roles: ReadonlyArray<Role.Encoded> }
    | { readonly _tag: "Profile"; readonly role: Role.Encoded; readonly github: boolean; readonly onePassword: boolean }
    | { readonly _tag: "StateStore"; readonly role: Role.Encoded }
    | { readonly _tag: "GitHubLogin" }
    | { readonly _tag: "Deploy"; readonly target: Target.Encoded }
}

/**
 * A provider an Alchemy profile connects to
 *
 * **Details**
 *
 * A provider an Alchemy profile connects to, as `alchemy profile` names it.
 *
 * @see {@link Provider.Encoded} for the input alternatives including `"Cloudflare"` and `"GitHub"`
 * @category models
 */
// literal-case: Alchemy's names for a profile's providers (1Password begins with a digit)
export const Provider = LiteralKit(["Cloudflare", "GitHub", "1Password"]).pipe(
  $I.annotate("Provider", { description: "A provider an Alchemy profile connects to" })
)
export type Provider = typeof Provider.Type
export declare namespace Provider {
  /**
   * `Provider` encodes as `"Cloudflare"`, `"GitHub"`, or `"1Password"`.
   *
   * @see {@link Provider} for the schema that distinguishes the cases including `"Cloudflare"` and `"GitHub"`
   * @category models
   */
  export type Encoded = "Cloudflare" | "GitHub" | "1Password"
}

/** What the owner asked for on the command line. */
class SetupOptions extends S.Opaque<SetupOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    sizes: S.Array(SetupSize).pipe(S.annotateKey({ description: "The sizes selected on the command line" })),
    dryRun: S.Boolean.pipe(S.annotateKey({ description: "Whether to print the steps only" })),
    user: S.String.pipe(S.annotateKey({ description: "The name used in the test stage" })),
    vault: S.Option(S.String).pipe(S.annotateKey({ description: "The vault for the preview password when specified" })),
    previewAccount: S.Option(S.String).pipe(S.annotateKey({ description: "The named preview account when specified" })),
    productionAccount: S.Option(S.String).pipe(
      S.annotateKey({ description: "The named production account when specified" })
    ),
    previewProfile: S.String.pipe(S.annotateKey({ description: "The Alchemy profile for previews" })),
    productionProfile: S.String.pipe(S.annotateKey({ description: "The Alchemy profile for production" })),
    approver: S.Option(S.String).pipe(S.annotateKey({ description: "The specified GitHub approver when given" }))
  }).pipe($I.annotate("SetupOptions", { description: "The owner’s command-line options for infrastructure setup" }))
) {}

/**
 * An infra setup that stopped before finishing
 *
 * **Details**
 *
 * A setup that stopped, with the sentence that says why and what to do.
 *
 * @see {@link SetupStopped.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class SetupStopped extends S.TaggedError<SetupStopped, { readonly brand: unique symbol }>($I.id("SetupStopped"))(
  "SetupStopped",
  { message: S.String.pipe(S.annotateKey({ description: "Why the setup stopped and what the owner does next" })) },
  { description: "An infra setup that stopped before finishing" }
) {}
export declare namespace SetupStopped {
  /**
   * The encoded form accepted by the `SetupStopped` schema, with `message`.
   *
   * @see {@link SetupStopped} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SetupStopped"
    readonly message: string
  }
}

/** A tool and its arguments, as it is started. */
class Call extends S.Opaque<Call, { readonly brand: unique symbol }>()(
  S.Struct({
    command: S.String.pipe(S.annotateKey({ description: "The executable" })),
    args: S.Array(S.String).pipe(S.annotateKey({ description: "The arguments passed to it" }))
  }).pipe($I.annotate("Call", { description: "One tool and its arguments" }))
) {}

/**
 * A variable of op.env: no line that is not a comment, a line that is an op:// reference, or a line that is something else
 *
 * **Details**
 *
 * Whether a variable of `op.env` is given, without ever handing back what its line holds.
 *
 * @see {@link ReferenceState.Encoded} for the input alternatives including `"Missing"` and `"Reference"`
 * @category models
 */
export const ReferenceState = LiteralKit(["Missing", "Reference", "NotAReference"]).pipe(
  $I.annotate("ReferenceState", {
    description:
      "A variable of op.env: no line that is not a comment, a line that is an op:// reference, or a line that is something else"
  })
)
export type ReferenceState = typeof ReferenceState.Type
export declare namespace ReferenceState {
  /**
   * `ReferenceState` encodes as `"Missing"`, `"Reference"`, or `"NotAReference"`.
   *
   * @see {@link ReferenceState} for the schema that distinguishes the cases including `"Missing"` and `"Reference"`
   * @category models
   */
  export type Encoded = "Missing" | "Reference" | "NotAReference"
}

const takenFrom = S.String.pipe(S.annotateKey({ description: "The file the stack takes the line from" }))

/**
 * The line a stack takes for a variable, and its file
 *
 * **Details**
 *
 * The line a stack takes for a variable of `op.env` and `op.env.local`, without what it holds: none, an `op://`
 * reference, or a line that is something else, the last two with the file the line is in.
 *
 * @see {@link TakenLine.Encoded} for the input alternatives including `Missing.Encoded` and `Reference.Encoded`
 * @see {@link ReferenceState} for the possible states of a reference
 * @category models
 */
export const TakenLine = S.TaggedUnion({
  Missing: {},
  Reference: { file: takenFrom },
  NotAReference: { file: takenFrom }
}).pipe(
  $I.annotate("TakenLine", { description: "The line a stack takes for a variable, and its file" }),
  withStatics((schema) => ({
    /**
     * What a taken line says of its variable, as `ReferenceState` words it.
     *
     * @category models
     */
    takenState: schema.match({
      Missing: (): ReferenceState => "Missing",
      Reference: (): ReferenceState => "Reference",
      NotAReference: (): ReferenceState => "NotAReference"
    })
  }))
)

export type TakenLine = typeof TakenLine.Type

export declare namespace TakenLine {
  /**
   * Narrows `TakenLine` to records whose `_tag` is `"Missing"`.
   *
   * @category models
   */
  export type Missing = Extract<TakenLine, { readonly _tag: "Missing" }>
  /**
   * The wire representation of the `Missing` case of `TakenLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The `Missing` case of `TakenLine` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
    }
  }
  /**
   * Narrows `TakenLine` to records whose `_tag` is `"Reference"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type Reference = Extract<TakenLine, { readonly _tag: "Reference" }>
  /**
   * The wire representation of the `Reference` case of `TakenLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Reference {
    /**
     * The `Reference` case of `TakenLine` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Reference"
      readonly file: string
    }
  }
  /**
   * Narrows `TakenLine` to records whose `_tag` is `"NotAReference"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type NotAReference = Extract<TakenLine, { readonly _tag: "NotAReference" }>
  /**
   * The wire representation of the `NotAReference` case of `TakenLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotAReference {
    /**
     * The `NotAReference` case of `TakenLine` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAReference"
      readonly file: string
    }
  }
  /**
   * The encoded form accepted by the `TakenLine` schema.
   *
   * @see {@link TakenLine} for the schema that distinguishes the cases including `Missing.Encoded` and `Reference.Encoded`
   * @category models
   */
  export type Encoded = Missing.Encoded | Reference.Encoded | NotAReference.Encoded
}

const development = "development"

/**
 * NODE_ENV as Bun reads it
 *
 * **Details**
 *
 * The environment's say in which files Bun loads: `NODE_ENV`, development when it is unset or empty, as Bun reads it.
 *
 * @see {@link BunEnv.Encoded} for the `NODE_ENV` field
 * @category models
 */
export class BunEnv extends S.Opaque<BunEnv, { readonly brand: unique symbol }>()(
  S.Struct({
    NODE_ENV: S.String.pipe(
      S.decodeTo(S.NonEmptyString, {
        decode: SchemaGetter.transform((mode: string) => (Str.isEmpty(mode) ? development : mode)),
        encode: SchemaGetter.passthrough()
      }),
      S.withDecodingDefaultKey(Effect.succeed(development)),
      S.annotateKey({ description: "The mode Bun loads its files for" })
    )
  }).pipe($I.annotate("BunEnv", { description: "NODE_ENV as Bun reads it" }))
) {}

export declare namespace BunEnv {
  /**
   * The encoded value of `BunEnv`, written out.
   *
   * @see {@link BunEnv} for the schema that checks the `NODE_ENV` field
   * @category models
   */
  export interface Encoded {
    readonly NODE_ENV?: string
  }
}

/**
 * NODE_ENV=test
 *
 * **Details**
 *
 * The one mode Bun loads no `.env.local` for.
 *
 * @see {@link TestMode.Encoded} for the `"test"` input for TestMode
 * @category models
 */
// literal-case: Node's NODE_ENV value
export const TestMode = S.Literal("test").pipe(
  $I.annotate("TestMode", { description: "NODE_ENV=test" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type TestMode = typeof TestMode.Type

export declare namespace TestMode {
  /**
   * `TestMode` encodes as `"test"`.
   *
   * @see {@link TestMode} for the schema that checks the `"test"` input for TestMode
   * @category models
   */
  export type Encoded = "test"
}

/**
 * One line of an env file
 *
 * **Details**
 *
 * One line of an env file (`op.env`, `op.env.local`): a variable given (`NAME=value`), a variable commented out
 * (`# NAME=…`, the template's line for a reference not filled), or any other line, kept as written.
 *
 * @see {@link EnvLine.Encoded} for the input alternatives including `Assignment.Encoded` and `Commented.Encoded`
 * @category models
 */
export const EnvLine = S.TaggedUnion({
  Assignment: {
    name: S.String.pipe(S.annotateKey({ description: "The variable's name" })),
    value: S.RedactedFromValue(S.String).pipe(S.annotateKey({ description: "What it is given, as written" }))
  },
  Commented: {
    name: S.String.pipe(S.annotateKey({ description: "The variable's name" })),
    text: S.RedactedFromValue(S.String).pipe(S.annotateKey({ description: "The line as written" }))
  },
  Other: { text: S.RedactedFromValue(S.String).pipe(S.annotateKey({ description: "The line as written" })) }
}).pipe(
  $I.annotate("EnvLine", { description: "One line of an env file" }),
  withStatics((schema) => ({
    Collection: S.Array(schema).pipe(withStatics((collection) => ({ encodeOption: S.encodeOption(collection) })))
  }))
)

export type EnvLine = typeof EnvLine.Type

export declare namespace EnvLine {
  /**
   * Narrows `EnvLine` to records whose `_tag` is `"Assignment"`.
   *
   * @category models
   */
  export type Assignment = Extract<EnvLine, { readonly _tag: "Assignment" }>
  /**
   * The wire representation of the `Assignment` case of `EnvLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Assignment {
    /**
     * The `Assignment` case of `EnvLine` in its serialized form, with `name`, `value`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Assignment"
      readonly name: string
      readonly value: string
    }
  }
  /**
   * Narrows `EnvLine` to records whose `_tag` is `"Commented"`.
   *
   * @category models
   */
  export type Commented = Extract<EnvLine, { readonly _tag: "Commented" }>
  /**
   * The wire representation of the `Commented` case of `EnvLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Commented {
    /**
     * The `Commented` case of `EnvLine` in its serialized form, with `name`, `text`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Commented"
      readonly name: string
      readonly text: string
    }
  }
  /**
   * Narrows `EnvLine` to records whose `_tag` is `"Other"`. Read the decoded payload from `text`.
   *
   * @category models
   */
  export type Other = Extract<EnvLine, { readonly _tag: "Other" }>
  /**
   * The wire representation of the `Other` case of `EnvLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Other {
    /**
     * The `Other` case of `EnvLine` in its serialized form, with `text`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Other"
      readonly text: string
    }
  }
  /**
   * The encoded form accepted by the `EnvLine` schema.
   *
   * @see {@link EnvLine} for the schema that distinguishes the cases including `Assignment.Encoded` and `Commented.Encoded`
   * @category models
   */
  export type Encoded = Assignment.Encoded | Commented.Encoded | Other.Encoded
}

/** One line read: a variable given, one commented out (`#`, spaces allowed around), or another line. */
const envLineOf = (text: string): EnvLine =>
  Match.value(text).pipe(
    Match.whenFilter(Filter.fromPredicateOption(Str.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/s)), ([, name, value]) =>
      EnvLine.cases.Assignment.make({ name: name ?? "", value: Redacted.make(value ?? "") })
    ),
    Match.whenFilter(
      Filter.fromPredicateOption((line: string) => Str.match(/^#\s*([A-Za-z_][A-Za-z0-9_]*)=/)(Str.trim(line))),
      ([, name]) => EnvLine.cases.Commented.make({ name: name ?? "", text: Redacted.make(text) })
    ),
    Match.orElse((line) => EnvLine.cases.Other.make({ text: Redacted.make(line) }))
  )

/**
 * An env file's text as its lines, each read; the inverse of `envTextOf`, so a file read and written back is the same
 * text. `EnvFile` decodes through it.
 *
 * **Example** (Preserving the trailing empty line in an environment file)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { envLinesOf } from "./InfraSetup.schema.ts"
 *
 * const lines = envLinesOf("A=1\n")
 * A.map(lines, (line) => line._tag) // => ["Assignment", "Other"]
 * ```
 *
 * @category converting
 */
export const envLinesOf = (text: string): ReadonlyArray<EnvLine> => A.map(Str.split("\n")(text), envLineOf)

/**
 * Env file lines as the file's text: each as written, one a line. `EnvFile` encodes through it.
 *
 * **Example** (Env file lines as the file's text: each as written, one a line)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 * import { EnvLine } from "./InfraSetup.schema.ts"
 * import { envTextOf } from "./InfraSetup.schema.ts"
 *
 * envTextOf([EnvLine.cases.Assignment.make({ name: "A", value: Redacted.make("1") })]) // => "A=1"
 * ```
 *
 * @category converting
 */
export const envTextOf = (lines: ReadonlyArray<EnvLine>): string =>
  A.join(
    A.map(
      lines,
      EnvLine.match({
        Assignment: ({ name, value }) => name + "=" + Redacted.value(value),
        Commented: ({ text }) => Redacted.value(text),
        Other: ({ text }) => Redacted.value(text)
      })
    ),
    "\n"
  )

/**
 * An env file, line by line
 *
 * **Details**
 *
 * An env file read as its lines and written back the same: read with `envLinesOf`, written with `envTextOf`.
 *
 * @see {@link EnvFile.Encoded} for the env file supplied as a string
 * @see {@link EnvLine} for how to read a single line
 * @category models
 */
export const EnvFile = S.String.pipe(
  S.decodeTo(EnvLine.pipe(S.toType, S.Array), {
    decode: SchemaGetter.transform(envLinesOf),
    encode: SchemaGetter.transform(envTextOf)
  }),
  $I.annotate("EnvFile", { description: "An env file, line by line" })
)

export type EnvFile = typeof EnvFile.Type

export declare namespace EnvFile {
  /**
   * The encoded value of `EnvFile`, written out.
   *
   * @see {@link EnvFile} for the schema that checks the env file supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A Cloudflare account's or token's id: 32 lower-case hex digits
 *
 * **Details**
 *
 * Read from Cloudflare CLI answers and written to `op.env` and GitHub variables. The check excludes characters that could add a line or redirect a reference.
 *
 * @see {@link CloudflareId.Encoded} for the cloudflare id supplied as a string
 * @category models
 */
export const CloudflareId = S.String.check(S.isPattern(/^[0-9a-f]{32}$/)).pipe(
  $I.annotate("CloudflareId", { description: "A Cloudflare account's or token's id: 32 lower-case hex digits" })
)
export type CloudflareId = typeof CloudflareId.Type
export declare namespace CloudflareId {
  /**
   * The encoded form accepted by the `CloudflareId` schema.
   *
   * @see {@link CloudflareId} for the schema that checks the cloudflare id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A stage's name, as the stack takes it
 *
 * **Details**
 *
 * A stage's name, as the stack takes it: lower-case letters, digits, `-` and `_`, starting with a letter or a digit.
 * `infra setup`'s test stage and `infra dump` both take it.
 *
 * @see {@link StageName.Encoded} for the stage name supplied as a string
 * @category models
 */
export const StageName = S.String.check(S.isPattern(/^[a-z0-9][-_a-z0-9]*$/)).pipe(
  $I.annotate("StageName", { description: "A stage's name, as the stack takes it" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type StageName = typeof StageName.Type
export declare namespace StageName {
  /**
   * The encoded form accepted by the `StageName` schema.
   *
   * @see {@link StageName} for the schema that checks the stage name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A 1Password vault's or item's id: 26 lower-case letters and digits
 *
 * **Details**
 *
 * An id 1Password gives a vault or an item: 26 lower-case letters and digits. A reference this command writes is
 * built from two of them (`op://<vault>/<item>/password`), so nothing else may pass.
 *
 * @see {@link OnePasswordId.Encoded} for the one password id supplied as a string
 * @category models
 */
export const OnePasswordId = S.String.check(S.isPattern(/^[a-z0-9]{26}$/)).pipe(
  $I.annotate("OnePasswordId", {
    description: "A 1Password vault's or item's id: 26 lower-case letters and digits"
  })
)
export type OnePasswordId = typeof OnePasswordId.Type
export declare namespace OnePasswordId {
  /**
   * The encoded form accepted by the `OnePasswordId` schema.
   *
   * @see {@link OnePasswordId} for the schema that checks the one password id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * One Cloudflare account the logged-in person can use
 *
 * **Details**
 *
 * A Cloudflare account as `cf auth whoami` names it.
 *
 * @see {@link Account.Encoded} for the `id` and `name` fields
 * @category models
 */
export class Account extends S.Class<Account, { readonly brand: unique symbol }>($I.id("Account"))(
  {
    id: CloudflareId.pipe(S.annotateKey({ description: "The account's id, which a stack and a token name it by" })),
    name: S.String.pipe(S.annotateKey({ description: "The account's name, as its owner reads it" }))
  },
  { description: "One Cloudflare account the logged-in person can use" }
) {}
export declare namespace Account {
  /**
   * The encoded form accepted by the `Account` schema, with `id`, `name`.
   *
   * @see {@link Account} for the schema that checks the `id` and `name` fields
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly name: string
  }
}

/**
 * How a failure of op reads: the app never reached, the app not letting the call through, a reference refused, or none of these said
 *
 * **Details**
 *
 * How a failure of op reads: the app never reached, the app reached and not letting the call through, a reference
 * it refused, or words that settle none of them.
 *
 * @see {@link OnePasswordFailure.Encoded} for the input alternatives including `"Unreachable"` and `"Held"`
 * @category models
 */
export const OnePasswordFailure = LiteralKit(["Unreachable", "Held", "Refused", "Unclear"]).pipe(
  $I.annotate("OnePasswordFailure", {
    description:
      "How a failure of op reads: the app never reached, the app not letting the call through, a reference refused, or none of these said"
  })
)
export type OnePasswordFailure = typeof OnePasswordFailure.Type
export declare namespace OnePasswordFailure {
  /**
   * `OnePasswordFailure` encodes as `"Unreachable"`, `"Held"`, `"Refused"`, or `"Unclear"`.
   *
   * @see {@link OnePasswordFailure} for the schema that distinguishes the cases including `"Unreachable"` and `"Held"`
   * @category models
   */
  export type Encoded = "Unreachable" | "Held" | "Refused" | "Unclear"
}

/** What the steps before one found, for the steps after it. */
class HeldAccounts extends S.Opaque<HeldAccounts, { readonly brand: unique symbol }>()(
  S.Struct({
    preview: S.Option(S.String).pipe(
      S.annotateKey({ description: "The account held by the preview profile" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    production: S.Option(S.String).pipe(
      S.annotateKey({ description: "The account held by the production profile" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("HeldAccounts", { description: "Account ids found in existing profiles" }))
) {}

/**
 * How the previews' account is known, if it is
 *
 * **Details**
 *
 * The previews' account, as the steps know it: named by a token and an id in the person's own file (no login to it is
 * needed, and cf may have said its workers.dev subdomain), chosen among cf's accounts, or not chosen yet.
 *
 * @see {@link PreviewAccount.Encoded} for the input alternatives including `ByToken.Encoded` and `Chosen.Encoded`
 * @see {@link Account} for the account used for a preview
 * @category models
 */
export const PreviewAccount = S.TaggedUnion({
  ByToken: {
    subdomain: S.Option(S.String).pipe(S.annotateKey({ description: "The previews' workers.dev subdomain when known" }))
  },
  Chosen: {
    account: Account.pipe(S.annotateKey({ description: "The chosen preview account" }))
  },
  Unchosen: {}
}).pipe(
  $I.annotate("PreviewAccount", { description: "How the previews' account is known, if it is" }),
  withStatics((schema) => ({
    /** The previews' account when one was chosen; one named by a token is not among cf's, so it is none here. */
    previewChosen: schema.match({
      ByToken: () => O.none(),
      Chosen: ({ account }) => O.some(account),
      Unchosen: () => O.none()
    }),
    /** The previews' workers.dev subdomain, when cf said it for an account named by a token. */
    previewSubdomain: schema.match({
      ByToken: ({ subdomain }) => subdomain,
      Chosen: () => O.none(),
      Unchosen: () => O.none()
    })
  }))
)

export type PreviewAccount = typeof PreviewAccount.Type

export declare namespace PreviewAccount {
  /**
   * Narrows `PreviewAccount` to records whose `_tag` is `"ByToken"`. Read the decoded payload from `subdomain`.
   *
   * @category models
   */
  export type ByToken = Extract<PreviewAccount, { readonly _tag: "ByToken" }>
  /**
   * The wire representation of the `ByToken` case of `PreviewAccount` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ByToken {
    /**
     * The `ByToken` case of `PreviewAccount` in its serialized form, with `subdomain`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ByToken"
      readonly subdomain: O.Option<string>
    }
  }
  /**
   * Narrows `PreviewAccount` to records whose `_tag` is `"Chosen"`. Read the decoded payload from `account`.
   *
   * @category models
   */
  export type Chosen = Extract<PreviewAccount, { readonly _tag: "Chosen" }>
  /**
   * The wire representation of the `Chosen` case of `PreviewAccount` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Chosen {
    /**
     * The `Chosen` case of `PreviewAccount` in its serialized form, with `account`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Chosen"
      readonly account: Account.Encoded
    }
  }
  /**
   * Narrows `PreviewAccount` to records whose `_tag` is `"Unchosen"`.
   *
   * @category models
   */
  export type Unchosen = Extract<PreviewAccount, { readonly _tag: "Unchosen" }>
  /**
   * The wire representation of the `Unchosen` case of `PreviewAccount` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unchosen {
    /**
     * The `Unchosen` case of `PreviewAccount` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unchosen"
    }
  }
  /**
   * The encoded form accepted by the `PreviewAccount` schema.
   *
   * @see {@link PreviewAccount} for the schema that distinguishes the cases including `ByToken.Encoded` and `Chosen.Encoded`
   * @category models
   */
  export type Encoded = ByToken.Encoded | Chosen.Encoded | Unchosen.Encoded
}

/**
 * The state discovered by the setup steps
 *
 * **Details**
 *
 * A selected preview account can come from a Cloudflare login or a token. The state also records the accounts and options confirmed by earlier steps.
 *
 * @see {@link Found.Encoded} for fields such as `preview` and `production`
 * @category models
 */
export class Found extends S.Opaque<Found, { readonly brand: unique symbol }>()(
  S.Struct({
    preview: PreviewAccount.pipe(
      S.annotateKey({ description: "How the previews' account is known, if it is" }),
      S.withConstructorDefault(Effect.sync(() => PreviewAccount.cases.Unchosen.make({})))
    ),
    production: S.Option(Account).pipe(
      S.annotateKey({ description: "The chosen production account" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    approver: S.Option(S.String).pipe(
      S.annotateKey({ description: "The login who approves production" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    zoneHolder: S.Option(Account).pipe(
      S.annotateKey({ description: "The account holding the production zone" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    held: HeldAccounts.pipe(
      S.annotateKey({ description: "The account discovered in each profile" }),
      S.withConstructorDefault(Effect.sync(() => HeldAccounts.make({})))
    )
  }).pipe($I.annotate("SetupFound", { description: "The state discovered by the setup steps" }))
) {
  /** The state before the first step, including an account already read using a token. */
  static readonly initial = (input: Pick<Found, "preview">): Found => Found.make(input)

  /**
   * Reconstructs the discovered state after one setup step.
   *
   * @category combinators
   */
  static readonly update: {
    /**
     * Data-last applies changes to a state supplied later.
     *
     * **Example** (Applying one set of changes to a state)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { Found } from "./InfraSetup.schema.ts"
     *
     * const withApprover = Found.update({ approver: O.some("operator") })
     * withApprover(Found.make({}))
     * ```
     */
    (changes: Partial<Found>): (found: Found) => Found
    /**
     * Data-first applies changes to the given state.
     *
     * **Example** (Adding the approving login)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { Found } from "./InfraSetup.schema.ts"
     *
     * Found.update(Found.make({}), { approver: O.some("operator") })
     * ```
     */
    (found: Found, changes: Partial<Found>): Found
  } = dual(2, (found: Found, changes: Partial<Found>): Found => Found.make(Struct.assign(found, changes)))
}

export declare namespace Found {
  /**
   * The encoded setup state and the accounts already held by each profile.
   *
   * @see {@link Found} for the schema that checks fields such as `preview` and `production`
   * @category models
   */
  export interface Encoded {
    readonly preview: PreviewAccount.Encoded
    readonly production: O.Option<Account.Encoded>
    readonly approver: O.Option<string>
    readonly zoneHolder: O.Option<Account.Encoded>
    readonly held: {
      readonly preview: O.Option<string>
      readonly production: O.Option<string>
    }
  }
}

/**
 * One tool and its arguments
 *
 * @category models
 */
export type { Call }

/**
 * The owner’s command-line options for infrastructure setup
 *
 * @category models
 */
export type { SetupOptions }

/**
 * Constructs the setup request accepted at the CLI boundary.
 *
 * @category constructors
 */
export const setupOptions = (input: Pick<SetupOptions, Exclude<keyof SetupOptions, "brand">>) =>
  SetupOptions.make(input)

/**
 * Constructs a call at the tool boundary.
 *
 * @category constructors
 */
export const toolCall = (input: Pick<Call, "command" | "args">) => Call.make(input)
