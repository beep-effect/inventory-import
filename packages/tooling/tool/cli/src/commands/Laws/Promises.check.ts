/**
 * No Promise is written: code that waits is an Effect. A
 * Promise hides what can fail from the type, starts the moment it is made, and cannot be interrupted; an Effect says
 * what it needs and how it fails, and starts when it is run. A platform's Promise comes in at an edge through
 * `Effect.tryPromise` (with a `catch` that returns a typed error) or `Effect.promise`, and an Effect goes out as a
 * Promise only where a platform calls in (`promiseEntryPoints`).
 *
 * **Details**
 *
 * What is refused, in every code file git would commit: an `async` function or method, an `await` (`for await`
 * included), a `new Promise`, any call of `Promise.*`, a `Promise<…>` or `PromiseLike<…>` type, a `.then(`, `.catch(`
 * or `.finally(` call on anything but a name an import binds (`Effect.catch` and `Story.then` are a module's members,
 * not a promise's), an Effect run as a Promise (`runPromise`, `runPromiseExit`, `runPromiseWith`), and `Promise`
 * taken as a value (`const Q = Promise`). `Promise` is caught however it is reached: by its name, through
 * `globalThis`, `self` or `window`, or by a member in brackets (`Promise["all"]`).
 *
 * A law that reads names can be routed round (`globalThis["Prom" + "ise"]`, `const g = globalThis; g.Promise`, a
 * thenable imported from a module), so the law also reads types: every file it would refuse a use in is handed to
 * oxlint with the type-aware rules of `.oxlintrc.promises.jsonc`, on the engine the deprecated-API law runs
 * (`tsrs-lint`), and each finding is refused the same way:
 *
 * - `typescript/no-floating-promises` (with `void` not excusing one): a Promise-typed value made and left;
 * - `typescript/no-misused-promises`: a Promise where a condition, a spread or a callback that returns nothing is;
 * - `typescript/await-thenable`: an `await` of what is not one.
 *
 * `typescript/no-misused-promises` keeps its void-return checks whole, though React 19's `ReactNode` includes a
 * Promise, so a function typed to return one is refused where a callback returns nothing (`onClick={render}`). Turning
 * the attribute and argument checks off would let through what they catch today: every one of their 5 findings is a
 * handler that really returns a Promise (the stepper's handlers), and no
 * `ReactNode`-typed function stands in such a slot.
 *
 * `typescript/promise-function-async` is not run: it refuses the edge this law prescribes (`Effect.tryPromise({ try:
 * () => … })`, `Effect.promise(() => …)`, `lazy(() => import(…))`) and, since React 19's `ReactNode` includes a
 * Promise, every component that returns one; the name half refuses `async` already.
 *
 * The third half reads every expression's type with `tsrs`'s async checker (`promiseTypes`), three compilers at once
 * over project batches, and the three halves run side by side. A Promise no name says and nothing leaves floating is
 * refused too: one a function of ours returns, one bound to a name, passed as an argument, put in an object, or
 * returned by an arrow's `void` body (a `void requestAvailable(…).then(…)` arrow once passed both other halves). It
 * passes a Promise returned into a slot whose own type asks for one (`Effect.tryPromise`'s `try`, `Effect.promise`,
 * `React.lazy`, a library's callback). A use outside a slot that asks for one is refused wherever it occurs, except
 * where an entry point runs an Effect as a Promise. What stays open is said in that module: a slot a generic parameter
 * types, and a Promise a library names otherwise. A file needs a project and a successful checker read to pass. The law
 * requires the profile as written.
 *
 * Two lists govern what the law reads and what it allows. `promisesLeftOut` names the folders and files it leaves out.
 * `promiseEntryPoints` names where a platform calls in and takes a Promise. Only those files may run an Effect as a
 * Promise and name its type. All three halves read every code file in scope, including the components and hooks
 * of the kit, `@inventory/ui`.
 *
 * As for the `try` law, a file nested too deep, too large, or one the parser reads with errors is refused as a whole,
 * once, at the line being read; and "every file git would commit" is git's answer, so this asks git.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { Unread } from "./internal/budget.ts"
import { silencingsIn } from "./internal/directives.ts"
import { codeFiles, committedFiles, silencedCase, unlistedCase, unreadFindingCase } from "./internal/listed.ts"
import { oxlintReport } from "./internal/oxlintReport.ts"
import type { PromiseRead } from "./internal/promiseCode.ts"
import { PromiseUse, promiseReadIs, readPromises, useField } from "./internal/promiseCode.ts"
import type { CheckedPlace, CheckedRead } from "./internal/promiseTypes.ts"
import { checkedPromises } from "./internal/promiseTypes.ts"

/**
 * What is not read, each from the root, a folder with its closing slash or one file: the agent skills, copied as
 * published and run by nothing; the Alchemy packages kept as files, held byte for byte to their source by
 * `bun run beep vendor alchemy check` (`vendor/`); and the app map's Playwright Test files, written in the runner's
 * own language: its configurations (the one `map test` runs, and the slow test's unchecked one), whose default export
 * Playwright Test imports without awaiting, so each awaits its run at the top, and the specs, whose async tests the
 * spec check (`checkSpec`) holds to the fixture's names and Playwright's page methods.
 *
 * @category constants
 */
export const promisesLeftOut: ReadonlyArray<string> = [
  ".agents/",
  "vendor/",
  "packages/tooling/tool/app-map/playwright.config.ts",
  "packages/tooling/tool/app-map/test/fixtures/Unchecked.config.ts",
  "packages/tooling/tool/app-map/targets/specs/"
]

/**
 * Where a platform calls in and takes a Promise, with what calls it: the only files that may run an Effect as a
 * Promise and name its type. Every other use of a Promise there is refused as anywhere else.
 *
 * @category constants
 */
export const promiseEntryPoints: R.ReadonlyRecord<string, string> = {
  "packages/infra/src/internal/appLoader.ts":
    "the private preview loader fetch handler that Cloudflare calls and awaits",
  "packages/drivers/agent-record-ingest/src/internal/worker.ts":
    "the scheduled handler that Cloudflare calls and awaits",
  "apps/docs/vite.config.ts": "Vite awaits the static reference generator",
  "apps/inventory/vite.config.ts": "Vite's plugin hooks, which it calls and awaits",
  "apps/inventory/src/server/worker.main.ts": "the Worker's exported fetch, which Cloudflare calls and awaits",
  "packages/access/host/src/TrialPostgres.config.ts":
    "the trial directory's Better Auth database adapter, whose methods Better Auth calls and awaits",
  "apps/inventory/src/web/web.main.tsx": "the browser's root, which starts the app",
  "apps/inventory/src/web/Offline/Shell.main.ts":
    "the static service worker's FetchEvent, which takes a cache response through respondWith",
  "apps/inventory/test/server/fixtures/MemberSocketWorker.ts":
    "the slow test's stand-in site Worker, whose fetch Cloudflare calls and awaits",
  "apps/model/src/internal/rehearsalEntrypoints.ts":
    "the rehearsal's Durable Object methods, which Cloudflare calls over RPC and awaits",
  "apps/model/src/internal/rehearsalWorkflow.ts": "the rehearsal Workflow's run, which Cloudflare calls and awaits",
  "apps/model/test/fixtures/RehearsalSourceWorker.ts":
    "the slow test's stand-in source Worker, whose methods Cloudflare calls and awaits",
  "apps/model/test/fixtures/RehearsalStorageWorker.ts":
    "the slow test's stand-in storage Worker, whose methods Cloudflare calls and awaits",
  "packages/tooling/tool/app-map/test/Attack.slow.test.ts":
    "the test's Playwright route handlers, which Playwright calls and awaits",
  "packages/tooling/tool/app-map/test/Har.slow.test.ts":
    "the test's Playwright route handler, which Playwright calls and awaits",
  "packages/tooling/tool/app-map/test/RecordedStreams.slow.test.ts":
    "the test's Playwright route handler, which Playwright calls and awaits",
  "packages/tooling/tool/app-map/test/RecordedWrite.slow.test.ts":
    "the test's Playwright route handler, which Playwright calls and awaits",
  "packages/tooling/tool/app-map/test/SessionHandoff.slow.test.ts":
    "the test's Playwright route handler, which Playwright calls and awaits",
  "packages/tooling/tool/app-map/test/Streaming.slow.test.ts":
    "the test's Playwright route handler, which Playwright calls and awaits",
  "packages/tooling/tool/app-map/test/WorkerGuard.slow.test.ts":
    "the test's Playwright route handler, which Playwright calls and awaits",
  "packages/tooling/tool/app-map/test/fixtures/WarmChrome.fixture.ts":
    "the slow project's global setup, which Vitest calls and awaits",
  "packages/catalog/web/test/support/webLocks.adapter.ts":
    "the test's Web Locks stand-in, whose request and query the app's Web Locks edge calls and awaits",
  "packages/tooling/tool/app-map/src/Playwright.fixture.ts": "Playwright Test's fixtures, which it calls and awaits",
  "packages/tooling/tool/app-map/src/internal/locked.ts":
    "the guard's locked methods and context hooks, which Playwright's client and server call and await",
  "apps/inventory/cli/src/commands/Journey/AccessRoute.task.ts":
    "the journeys' Playwright route handlers for a preview's Access, which Playwright calls and awaits",
  "packages/tooling/tool/app-map/src/internal/routes.ts":
    "Playwright's route handlers, which it calls and awaits before it releases the request or opens the WebSocket",
  "packages/foundation/browser/browser/src/Locks.browser.ts":
    "Web Locks' granted callback, which the browser calls and holds the lock until the Promise it returns settles",
  "packages/client/test/support/Fetch.fixture.ts":
    "the test's fetch stand-in, which the browser HTTP client calls and awaits",
  "packages/drivers/better-auth/src/BetterAuth.hook.ts": "Better Auth's hooks, which it calls and awaits",
  "packages/drivers/m365/src/internal/msalCachePlugin.ts":
    "MSAL's token-cache plugin hooks, which MSAL calls and awaits",
  "packages/drivers/better-auth/test/support/Fetch.fixture.ts":
    "the test's fetch stand-in, which Better Auth's client calls and awaits"
}

/** The uses an entry point may make: an Effect run as a Promise, and the Promise type it hands the platform. */
const atAnEntry: ReadonlyArray<PromiseUse> = [PromiseUse.Enum.Run, PromiseUse.Enum.Type]

/**
 * The type-aware profile, from the root.
 *
 * @category constants
 */
export const promisesProfile = ".oxlintrc.promises.jsonc"

/** The typed rules, each an error; no category, option or exception beside them. */
const typedRules = [
  "typescript/no-floating-promises",
  "typescript/await-thenable",
  "typescript/no-misused-promises"
] as const

/** The profile as it must be. */
// literal-case: oxlint's own configuration words (rule levels, options, plugins, globs), as its profile holds them
const Profile = S.fromJsonString(
  S.Struct({
    $schema: S.optionalKey(S.String).pipe(S.annotateKey({ description: "oxlint's own schema, for an editor" })),
    // literal-case: oxlint configuration value
    plugins: S.Tuple([S.Literal("typescript")]).pipe(S.annotateKey({ description: "The one plugin the rules are in" })),
    options: S.Struct({ typeAware: S.Literal(true) }).pipe(S.annotateKey({ description: "The rules read types" })),
    // literal-case: oxlint configuration value
    categories: S.Record(S.String, S.Literal("off")).pipe(
      S.annotateKey({ description: "Every category of other rules, off" })
    ),
    rules: S.Struct({
      // literal-case: oxlint configuration value
      "typescript/no-floating-promises": S.Tuple([S.Literal("error"), S.Struct({ ignoreVoid: S.Literal(false) })]),
      // literal-case: oxlint configuration value
      "typescript/await-thenable": S.Literal("error"),
      // literal-case: oxlint configuration value
      "typescript/no-misused-promises": S.Literal("error")
    }).pipe(S.annotateKey({ description: "The three typed rules, each an error" }))
  }).pipe($I.annotate("PromisesProfile", { description: "The typed half of the Promise ban, as it must be" }))
).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/** Whether a directive turns one of the typed rules off: it names one, under either plugin's spelling, or none. */
const silencesTyped = (rules: ReadonlyArray<string>) =>
  A.isReadonlyArrayEmpty(rules) ||
  A.some(rules, (name) => A.some(typedRules, (rule) => Str.endsWith(Str.replace(/^typescript\//, "")(rule))(name)))

const isLeftOut = (file: string): boolean => A.some(promisesLeftOut, (path) => Str.startsWith(path)(file))

/** The paths not read, as the output names them each time. */
const notRead = `${A.join(promisesLeftOut, ", ")} are left out`

/**
 * No Promise is written, or a refusal and each place one is, or why that could not be told
 *
 * **Details**
 *
 * What `laws promises` finds: nothing, or a refusal with each use and anything that keeps it from being sure.
 *
 * @see {@link PromiseFinding.Encoded} for the input alternatives including `Clean.Encoded` and `Broken.Encoded`
 * @category models
 */
export const PromiseFinding = S.TaggedUnion({
  Clean: {},
  // A Promise is written.
  Broken: {},
  // No Promise was found, but the law could not finish its checks.
  Unfinished: {},
  Unlisted: unlistedCase(),
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    ...useField
  },
  Typed: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    note: S.String.pipe(S.annotateKey({ description: "What the typed rule says, and which rule" }))
  },
  Checked: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    code: S.String.pipe(S.annotateKey({ description: "The code TypeScript's checker types as a Promise there" }))
  },
  Unchecked: {
    file: S.String.pipe(S.annotateKey({ description: "The file TypeScript's checker could not read, from the root" })),
    why: S.String.pipe(S.annotateKey({ description: "Why it could not" }))
  },
  Silenced: silencedCase(),
  Loosened: {
    why: S.String.pipe(S.annotateKey({ description: "How the typed profile differs from the one the law holds" }))
  },
  Skipped: {
    handed: S.Int.pipe(S.annotateKey({ description: "How many files oxlint was handed" })),
    read: S.Int.pipe(S.annotateKey({ description: "How many of them it read" }))
  },
  Unread: unreadFindingCase()
}).pipe(
  $I.annotate("PromiseFinding", {
    description: "No Promise is written, or a refusal and each place one is, or why that could not be told"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    promiseSentence: schema.match({
      Clean: () => out(`promises:check OK  no Promise is written (${notRead})`),
      Broken: () => err(`promises:check FAIL  a Promise is written. Write what each line says instead (${notRead}):`),
      Unfinished: () => err(`promises:check FAIL  the law could not finish its checks (${notRead}):`),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      At: ({ place, use }) => err(`${place}  ${PromiseUse.insteadOf(use)}`),
      Unread: ({ place, why }) => err(`${place}  ${why}`),
      Typed: ({ note, place }) =>
        err(`${place}  a value typed as a Promise: ${note}. Write the Effect that does the work`),
      Checked: ({ code, place }) =>
        err(
          `${place}  a value typed as a Promise that no slot asks for (${code}): write the Effect that does the work, with Effect.tryPromise where a platform hands the Promise`
        ),
      Unchecked: ({ file, why }) =>
        err(`${file}  TypeScript's checker could not read it, so its Promises are not known: ${why}`),
      Silenced: ({ directive, place }) =>
        err(`${place}  a comment that turns a typed Promise rule off (${directive}): no comment does. Remove it`),
      Loosened: ({ why }) => err(`  ${promisesProfile} is not the profile this law holds: ${why}`),
      Skipped: ({ handed, read }) =>
        err(`  oxlint read ${read} of the ${handed} files it was handed for the typed rules: none may be passed over`)
    })
  }))
)

export type PromiseFinding = typeof PromiseFinding.Type

export declare namespace PromiseFinding {
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<PromiseFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `PromiseFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"Broken"`.
   *
   * @category models
   */
  export type Broken = Extract<PromiseFinding, { readonly _tag: "Broken" }>
  /**
   * The wire representation of the `Broken` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Broken {
    /**
     * The `Broken` case of `PromiseFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Broken"
    }
  }
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"Unfinished"`.
   *
   * @category models
   */
  export type Unfinished = Extract<PromiseFinding, { readonly _tag: "Unfinished" }>
  /**
   * The wire representation of the `Unfinished` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unfinished {
    /**
     * The `Unfinished` case of `PromiseFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unfinished"
    }
  }
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unlisted = Extract<PromiseFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `PromiseFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"At"`.
   *
   * @category models
   */
  export type At = Extract<PromiseFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `PromiseFinding` in its serialized form, with `place`, `use`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
      readonly use: "Async" | "Await" | "New" | "Static" | "Type" | "Chain" | "Run" | "Value"
    }
  }
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"Typed"`.
   *
   * @category models
   */
  export type Typed = Extract<PromiseFinding, { readonly _tag: "Typed" }>
  /**
   * The wire representation of the `Typed` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Typed {
    /**
     * The `Typed` case of `PromiseFinding` in its serialized form, with `place`, `note`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Typed"
      readonly place: string
      readonly note: string
    }
  }
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"Checked"`.
   *
   * @category models
   */
  export type Checked = Extract<PromiseFinding, { readonly _tag: "Checked" }>
  /**
   * The wire representation of the `Checked` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Checked {
    /**
     * The `Checked` case of `PromiseFinding` in its serialized form, with `place`, `code`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Checked"
      readonly place: string
      readonly code: string
    }
  }
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"Unchecked"`.
   *
   * @category models
   */
  export type Unchecked = Extract<PromiseFinding, { readonly _tag: "Unchecked" }>
  /**
   * The wire representation of the `Unchecked` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unchecked {
    /**
     * The `Unchecked` case of `PromiseFinding` in its serialized form, with `file`, `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unchecked"
      readonly file: string
      readonly why: string
    }
  }
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"Silenced"`.
   *
   * @category models
   */
  export type Silenced = Extract<PromiseFinding, { readonly _tag: "Silenced" }>
  /**
   * The wire representation of the `Silenced` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Silenced {
    /**
     * The `Silenced` case of `PromiseFinding` in its serialized form, with `place`, `directive`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Silenced"
      readonly place: string
      readonly directive: string
    }
  }
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"Loosened"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Loosened = Extract<PromiseFinding, { readonly _tag: "Loosened" }>
  /**
   * The wire representation of the `Loosened` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Loosened {
    /**
     * The `Loosened` case of `PromiseFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Loosened"
      readonly why: string
    }
  }
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"Skipped"`.
   *
   * @category models
   */
  export type Skipped = Extract<PromiseFinding, { readonly _tag: "Skipped" }>
  /**
   * The wire representation of the `Skipped` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Skipped {
    /**
     * The `Skipped` case of `PromiseFinding` in its serialized form, with `handed`, `read`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Skipped"
      readonly handed: number
      readonly read: number
    }
  }
  /**
   * Narrows `PromiseFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<PromiseFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `PromiseFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `PromiseFinding` in its serialized form, with `place`, `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly place: string
      readonly why: string
    }
  }
  /**
   * The encoded form accepted by the `PromiseFinding` schema.
   *
   * @see {@link PromiseFinding} for the schema that distinguishes the cases including `Clean.Encoded` and `Broken.Encoded`
   * @category models
   */
  export type Encoded =
    | Clean.Encoded
    | Broken.Encoded
    | Unfinished.Encoded
    | Unlisted.Encoded
    | At.Encoded
    | Typed.Encoded
    | Checked.Encoded
    | Unchecked.Encoded
    | Silenced.Encoded
    | Loosened.Encoded
    | Skipped.Encoded
    | Unread.Encoded
}

/** What the typed rules say of one place: its file, its line, and their words. */
interface TypedPlace {
  readonly file: string
  readonly line: number
  readonly note: string
}

/**
 * What the typed rules find in `files`: each place, and what keeps the law from being sure (a profile not its own, a
 * report it cannot read, a file passed over, a comment that turns a rule off).
 */
const typedUses = Effect.fn("Promises.typedUses")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<
  { readonly places: ReadonlyArray<TypedPlace>; readonly problems: ReadonlyArray<PromiseFinding> },
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const written = yield* repo.text(repo.join(repo.root, promisesProfile))
  const profile = Profile.decodeOption(written, { onExcessProperty: "error" })
  const none = A.empty<TypedPlace>()
  if (O.isNone(profile)) {
    return {
      places: none,
      problems: A.of<PromiseFinding>(
        PromiseFinding.cases.Loosened.make({ why: "only the three typed rules, as errors, with void excusing nothing" })
      )
    }
  }
  const comments = yield* silencingsIn({
    files,
    silences: silencesTyped,
    silenced: (at): PromiseFinding => PromiseFinding.cases.Silenced.make(at)
  })
  if (A.isReadonlyArrayEmpty(files)) return { places: none, problems: comments }
  const tool = (name: string) => repo.join(repo.root, "node_modules", ".bin", name)
  const answer = yield* repo.run(
    tool("oxlint"),
    ["--config", repo.join(repo.root, promisesProfile), "--disable-nested-config", "--format", "json", ...files],
    { env: { OXLINT_TSGOLINT_PATH: tool("tsrs-lint"), TSRS_FAST: "0" } }
  )
  const report = S.decodeOption(oxlintReport(repo.root))(answer.stdout)
  if (O.isNone(report)) {
    return {
      places: none,
      problems: A.of<PromiseFinding>(
        PromiseFinding.cases.Loosened.make({
          why: `oxlint gave no report (exit ${answer.code}): ${Str.takeLeft(400)(Str.trim(`${answer.stdout}${answer.stderr}`))}`
        })
      )
    }
  }
  const skipped =
    report.value.number_of_files === A.length(files)
      ? []
      : [PromiseFinding.cases.Skipped.make({ handed: A.length(files), read: report.value.number_of_files })]
  const places = A.map(report.value.diagnostics, (diagnostic): TypedPlace => ({
    file: diagnostic.filename,
    line: A.match(diagnostic.labels, { onEmpty: () => 0, onNonEmpty: ([first]) => first.span.line }),
    note: `${Str.trim(diagnostic.message)}${O.match(diagnostic.code, { onNone: () => "", onSome: (code) => ` (${code})` })}`
  }))
  return { places, problems: A.appendAll(skipped, comments) }
})

const tsconfigFile = /(?:^|\/)tsconfig(?:\.[^/]+)?\.json$/

const checkedUses = Effect.fn("Promises.checkedUses")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<CheckedRead, RepoError, Repo> {
  const repo = yield* Repo
  const listed = yield* committedFiles((file) => tsconfigFile.test(file) && file !== "tsconfig.base.json")
  const configs = Result.match(listed, {
    onFailure: () => A.empty<string>(),
    onSuccess: (found) => found
  })
  const projects = A.map(A.filter(configs, Str.endsWith("/tsconfig.json")), Str.replace(/tsconfig\.json$/, ""))
  return yield* checkedPromises({
    projects,
    configs,
    root: repo.root,
    files
  }).pipe(
    Effect.catch((error) =>
      Effect.succeed<CheckedRead>({ places: [], unread: [{ file: error.path, why: error.message }] })
    )
  )
})

const namedUses = Effect.fn("Promises.namedUses")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<{ readonly file: string; readonly read: PromiseRead }>, RepoError, Repo> {
  const repo = yield* Repo
  return yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (source) => ({ file, read: readPromises({ file, source }) })),
    { concurrency: 1 }
  )
})

const findingsForFile = (input: {
  readonly file: string
  readonly read: PromiseRead
  readonly typedPlaces: ReadonlyArray<TypedPlace>
  readonly checkedPlaces: ReadonlyArray<CheckedPlace>
}): ReadonlyArray<PromiseFinding> => {
  const { file, read } = input
  if (promiseReadIs.Unread(read)) {
    return A.of(
      PromiseFinding.cases.Unread.make({
        place: `${file}:${read.line}`,
        why: Unread.unreadSentence(read.unread)
      })
    )
  }
  const entry = R.has(promiseEntryPoints, file)
  const allowed = entry ? atAnEntry : []
  const uses = A.filter(read.found, ({ use }) => !A.contains(allowed, use))
  // At an entry point, the line that runs an Effect as a Promise leaves that Promise to the platform: only
  // no-floating-promises is passed over there, and every other typed finding on it still counts.
  const runLines = A.map(
    A.filter(read.found, ({ use }) => entry && PromiseUse.is.Run(use)),
    ({ line }) => line
  )
  const typedHere = A.filter(
    input.typedPlaces,
    (place) =>
      place.file === file && !(A.contains(runLines, place.line) && Str.includes("no-floating-promises")(place.note))
  )
  // The checker reports each line once. Keep the findings the other halves have not already reported.
  const seen = A.appendAll(
    A.map(uses, ({ line }) => line),
    A.map(typedHere, ({ line }) => line)
  )
  // The runner line in an entry point can hand its Promise to the platform.
  const checkedHere = A.filter(
    input.checkedPlaces,
    (place) => place.file === file && !A.contains(seen, place.line) && !A.contains(runLines, place.line)
  )
  return A.appendAll(
    A.map(uses, ({ line, use }) => PromiseFinding.cases.At.make({ place: `${file}:${line}`, use })),
    A.appendAll(
      A.map(typedHere, ({ line, note }) => PromiseFinding.cases.Typed.make({ place: `${file}:${line}`, note })),
      A.map(checkedHere, ({ line, code }) => PromiseFinding.cases.Checked.make({ place: `${file}:${line}`, code }))
    )
  )
}

/**
 * Reads every code file git would commit, from the repository's root, but what `promisesLeftOut` names.
 *
 * @category programs
 */
export const promises = Effect.fn("Promises.promises")(function* (): Effect.fn.Return<
  ReadonlyArray<PromiseFinding>,
  RepoError,
  Repo
> {
  const listed = yield* codeFiles((file) => !isLeftOut(file))
  if (Result.isFailure(listed)) {
    return A.make(PromiseFinding.cases.Unfinished.make({}), PromiseFinding.cases.Unlisted.make({ why: listed.failure }))
  }
  const files = listed.success
  const [typed, checked, named] = yield* Effect.all([typedUses(files), checkedUses(files), namedUses(files)], {
    concurrency: 3
  })
  const found = A.flatMap(named, ({ file, read }) =>
    findingsForFile({ file, read, typedPlaces: typed.places, checkedPlaces: checked.places })
  )
  const unchecked = A.map(checked.unread, ({ file, why }) => PromiseFinding.cases.Unchecked.make({ file, why }))
  const problems = A.appendAll(A.appendAll(typed.problems, unchecked), found)
  return A.isArrayNonEmpty(problems)
    ? A.prepend<PromiseFinding, PromiseFinding>(
        problems,
        A.some(
          problems,
          (problem) =>
            PromiseFinding.guards.At(problem) ||
            PromiseFinding.guards.Typed(problem) ||
            PromiseFinding.guards.Checked(problem) ||
            PromiseFinding.guards.Silenced(problem)
        )
          ? PromiseFinding.cases.Broken.make({})
          : PromiseFinding.cases.Unfinished.make({})
      )
    : A.of<PromiseFinding>(PromiseFinding.cases.Clean.make({}))
})
