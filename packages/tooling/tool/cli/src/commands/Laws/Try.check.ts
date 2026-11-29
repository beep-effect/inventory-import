/**
 * No `try` statement is written: code that can fail is an Effect, or a `Result` or an `Option` outside one
 * (Benjamin's rule, 2026-11-22: "In beep-effect I've banned try/catch blocks as my preference is either using
 * Effect(s) or effect/Result for code which can fail with errors. I want this enforced repo wide."). A `try` hides
 * what can fail from the type: its `catch` is handed `unknown`, and what it answers is a value no caller can tell
 * from a success. Inside an Effect, `Effect.try` or `Effect.tryPromise` with a `catch` that returns a typed error;
 * outside one, `Result.try` or `Option.liftThrowable`; for a `finally`, `Effect.ensuring` or `Effect.acquireUseRelease`.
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
 * Three paths are not read, each by name and by Benjamin's decision (`tryLeftOut`): `.agents/`, the agent skills, as for
 * the deprecated-API law; `scratchpad/`, where an idea is tried under the type-checker only and this law applies when
 * its code graduates into a package (decision "the scratchpad", 2026-11-22); and `apps/inventory/public/theme-init.js`,
 * which "runs before the app loads and cannot import Effect without loading the library before first paint"
 * (explorations/ideal-architecture/DECISIONS.md, "2026-11-22 — no `try` statement, repository wide").
 *
 * A file nested too deep (brackets, chained operators, or statements nested without braces), one too large, or one
 * the parser reads with errors (`internal/budget.ts`) is refused as a whole, once, at the line being read, in words
 * that say which: never handed to a parser that would die on it, never passed in silence. "Every file git would commit" is git's answer to give, so this
 * asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"

import { scratchpadFolder } from "../../Repo.schema.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { silencedBy } from "./internal/directives.ts"
import { notReadOf, statementFindings, statementLawOf } from "./internal/statementLaw.ts"
import type { TryForm } from "./internal/tryCode.ts"
import { readTry } from "./internal/tryCode.ts"

const $I = $RepoCliId.create("commands/Laws/Try.rules")

/**
 * What is not read, each from the root: a folder with its closing slash, a file by its whole path. `.agents/` holds
 * the agent skills, copied as they were published and run by no part of the app or its checks, left out as for the
 * deprecated-API law. The scratchpad is where an experiment is tried, and this law applies to it when it graduates
 * into a package. `theme-init.js` "runs before the app loads and cannot import Effect without loading the library
 * before first paint" (explorations/ideal-architecture/DECISIONS.md, 2026-11-22): the one file allowed a `try`.
 * Anything else git would commit is read, a new folder included.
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
 * What `laws try` finds: nothing, or a refusal and each `try` statement; and what keeps it from being sure.
 *
 * @category schemas
 */
export const TryFinding = S.TaggedUnion({
  ...statementFindings,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    form: S.Literals(["catch", "finally", "both"]).pipe(
      S.annotateKey({ description: "What the statement has beside its block: a catch, a finally, or both" })
    ),
    inExample: S.Boolean.pipe(
      S.annotateKey({ description: "Whether it is in the code example of a doc comment, not in the code" })
    )
  }
}).pipe(
  $I.annoteSchema("TryFinding", {
    description: "No `try` statement is written, or a refusal and each place one is, or why that could not be told"
  })
)

/**
 * The decoded value of `TryFinding`.
 *
 * @category models
 */
export type TryFinding = typeof TryFinding.Type

/** The encoded value of `TryFinding`, written out, and each of its cases. */
export declare namespace TryFinding {
  export type Clean = Extract<TryFinding, { readonly _tag: "Clean" }>
  export namespace Clean {
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  export type Refused = Extract<TryFinding, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  export type Unlisted = Extract<TryFinding, { readonly _tag: "Unlisted" }>
  export namespace Unlisted {
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  export type At = Extract<TryFinding, { readonly _tag: "At" }>
  export namespace At {
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
      readonly form: "catch" | "finally" | "both"
      readonly inExample: boolean
    }
  }
  export type Silenced = Extract<TryFinding, { readonly _tag: "Silenced" }>
  export namespace Silenced {
    export interface Encoded {
      readonly _tag: "Silenced"
      readonly place: string
      readonly directive: string
    }
  }
  export type Unread = Extract<TryFinding, { readonly _tag: "Unread" }>
  export namespace Unread {
    export interface Encoded {
      readonly _tag: "Unread"
      readonly place: string
      readonly why: string
    }
  }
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
const insteadOf = (form: TryForm): string =>
  form === "catch" ? forCatch : form === "finally" ? forFinally : `${forCatch}; ${forFinally}`

const formWords = (form: TryForm): string =>
  form === "catch" ? "with a catch" : form === "finally" ? "with a finally" : "with a catch and a finally"

/**
 * The line each finding prints.
 *
 * @category rendering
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
 * @category rules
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
