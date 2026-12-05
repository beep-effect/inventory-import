/**
 * No `try` statement is written: code that can fail is an Effect, or a `Result` or an `Option` outside one
 * (code that can fail with errors is written with Effect or `effect/Result`, repository wide). A `try` hides
 * what can fail from the type: its `catch` is handed `unknown`, and what it answers is a value no caller can tell
 * from a success. Inside an Effect, `Effect.try` or `Effect.tryPromise` with a `catch` that returns a typed error;
 * outside one, `Result.try` or `Option.liftThrowable`; for a `finally`, `Effect.ensuring` or
 * `Effect.acquireUseRelease`.
 *
 * **Details**
 *
 * What is refused: every `try` statement, with a `catch`, a `finally` or both, nested or not, in a function, a method
 * or an arrow, in every code file git would commit (TypeScript and JavaScript, sources, tests, scripts and the
 * vendored kit alike), and in the code examples of doc comments (an `@example`, or a fenced block of code): an example
 * is copied, so one that shows a `try` teaches it. What passes: `Effect.try`, `Result.try`, `Option.liftThrowable`, and
 * the word in a name, a key, a string or a comment.
 *
 * Nothing turns it off: it reads no configuration, no ledger and no comment that would except a file or a line, and
 * it refuses a comment that turns a linter's rule against `try` off (`oxlint-disable` or `eslint-disable`, naming
 * `no-restricted-syntax`, a rule named `no-try…`, or no rule at all), as the deprecated-API law refuses one for its
 * rule.
 *
 * Three paths are not read, each by name and each a named exception (`tryLeftOut`): `.agents/`, the agent skills, as
 * for the deprecated-API law; `scratchpad/`, where an idea is tried under the type-checker only and this law applies
 * when its code graduates into a package; and `apps/inventory/public/theme-init.js`,
 * which "runs before the app loads and cannot import Effect without loading the library before first paint".
 *
 * A file nested too deep (brackets, chained operators, or statements nested without braces), one too large, or one
 * the parser reads with errors (`internal/budget.ts`) is refused as a whole, once, at the line being read, in words
 * that say which: never handed to a parser that would die on it, never passed in silence. "Every file git would commit"
 * is git's answer to give, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { scratchpadFolder } from "../../Repo.schema.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { silencedBy } from "./internal/directives.ts"
import { notReadOf, statementFindings, statementLawOf } from "./internal/statementLaw.ts"
import { TryForm, formField, readTry } from "./internal/tryCode.ts"

/**
 * What is not read, each from the root: a folder with its closing slash, a file by its whole path. `.agents/` holds
 * the agent skills, copied as they were published and run by no part of the app or its checks, left out as for the
 * deprecated-API law. The scratchpad is where an experiment is tried, and this law applies to it when it graduates
 * into a package. `theme-init.js` "runs before the app loads and cannot import Effect without loading the library
 * before first paint" (explorations/ideal-architecture/DECISIONS.md, 2026-11-22): the one file allowed a `try`.
 * Anything else git would commit is read, a new folder included.
 *
 * @category constants
 */
export const tryLeftOut: ReadonlyArray<string> = [
  ".agents/",
  `${scratchpadFolder}/`,
  "apps/inventory/public/theme-init.js"
]

/** The paths not read, as the output names them each time. */
const notRead = notReadOf(tryLeftOut)

/** Whether a directive turns a rule against `try` off: it names one, under any plugin's spelling, or names none. */
const silences = silencedBy(/(?:^|\/)(?:no-restricted-syntax|no-try[\w-]*)$/)

/**
 * No `try` statement is written, or a refusal and each place one is, or why that could not be told
 *
 * **Details**
 *
 * What `laws try` finds: nothing, or a refusal and each `try` statement; and what keeps it from being sure.
 *
 * @category models
 */
export const TryFinding = S.TaggedUnion({
  ...statementFindings,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    ...formField,
    inExample: S.Boolean.pipe(
      S.annotateKey({ description: "Whether it is in the code example of a doc comment, not in the code" })
    )
  }
}).pipe(
  $I.annotate("TryFinding", {
    description: "No `try` statement is written, or a refusal and each place one is, or why that could not be told"
  })
)

export type TryFinding = typeof TryFinding.Type

export declare namespace TryFinding {
  /**
   * Narrows `TryFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<TryFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `TryFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `TryFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `TryFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<TryFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `TryFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `TryFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `TryFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unlisted = Extract<TryFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `TryFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `TryFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  /**
   * Narrows `TryFinding` to records whose `_tag` is `"At"`.
   *
   * @category models
   */
  export type At = Extract<TryFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `TryFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `TryFinding` in its serialized form, with `place`, `form`, `inExample`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
      readonly form: "Catch" | "Finally" | "Both"
      readonly inExample: boolean
    }
  }
  /**
   * Narrows `TryFinding` to records whose `_tag` is `"Silenced"`.
   *
   * @category models
   */
  export type Silenced = Extract<TryFinding, { readonly _tag: "Silenced" }>
  /**
   * The wire representation of the `Silenced` case of `TryFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Silenced {
    /**
     * The `Silenced` case of `TryFinding` in its serialized form, with `place`, `directive`.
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
   * Narrows `TryFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<TryFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `TryFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `TryFinding` in its serialized form, with `place`, `why`.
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
   * The encoded form accepted by the `TryFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | Clean.Encoded
    | Refused.Encoded
    | Unlisted.Encoded
    | At.Encoded
    | Silenced.Encoded
    | Unread.Encoded
}

const forCatch =
  "Effect.try or Effect.tryPromise with a catch that returns a typed error inside an Effect, Result.try or Option.liftThrowable outside one"
const forFinally = "Effect.ensuring or Effect.acquireUseRelease for the finally"

/** What to write instead of a `try` statement of each form. */
const insteadOf: (form: TryForm) => string = TryForm.match({
  Catch: () => forCatch,
  Finally: () => forFinally,
  Both: () => `${forCatch}; ${forFinally}`
})

const formWords: (form: TryForm) => string = TryForm.match({
  Catch: () => "with a catch",
  Finally: () => "with a finally",
  Both: () => "with a catch and a finally"
})

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const trySentence: (finding: TryFinding) => Line = TryFinding.match({
  Clean: () => out(`try:check OK  no try statement is written (${notRead})`),
  Refused: () => err(`try:check FAIL  a try statement is written. Write what each line says instead (${notRead}):`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  At: ({ form, inExample, place }) =>
    err(
      inExample
        ? `${place}  a try statement ${formWords(form)} in a doc comment's example: show ${insteadOf(form)}`
        : `${place}  a try statement ${formWords(form)}: write ${insteadOf(form)}`
    ),
  Silenced: ({ directive, place }) =>
    err(`${place}  a comment that turns a rule against try off (${directive}): no comment does. Remove it`),
  Unread: ({ place, why }) => err(`${place}  ${why}`)
})

/**
 * Reads every code file git would commit, from the repository's root, but what `tryLeftOut` names.
 *
 * @category getters
 */
export const tryStatements = statementLawOf<TryFinding, TryForm>({
  name: "Try.tryStatements",
  leftOut: tryLeftOut,
  silences,
  read: readTry,
  found: ({ file, statement: { form, inExample, line } }) =>
    A.of(TryFinding.cases.At.make({ place: `${file}:${line}`, form, inExample })),
  make: {
    clean: () => TryFinding.cases.Clean.make({}),
    refused: () => TryFinding.cases.Refused.make({}),
    unlisted: (why) => TryFinding.cases.Unlisted.make({ why }),
    silenced: (input) => TryFinding.cases.Silenced.make(input),
    unread: (input) => TryFinding.cases.Unread.make(input)
  }
})
