/**
 * The type-aware oxlint rules this repository holds as errors find nothing in any code file, in one law with one
 * profile (`.oxlintrc.typed-lint.jsonc`) and one type-aware run, on the engine the other typed laws run (`tsrs-lint`):
 * building the type information is the cost, not the number of rules, so one run holds them all.
 *
 * **Details**
 *
 * Its rules (`typedLintRules`) today:
 *
 * - `typescript/no-base-to-string`: no value is written as its default string, which for an object is
 *   `[object Object]`: a message a person reads names the value's own text.
 * - `typescript/no-useless-default-assignment`: no default is given where the types say the value is always there:
 *   the code says only what can happen.
 * - `typescript/no-implied-eval`: no code is run from text (`new Function`, a string handed to `setTimeout`), which
 *   guards the Worker's code.
 *
 * What the law adds is that nothing is left unread and nothing is turned off, as for the other typed laws:
 *
 * - it refuses a profile that is anything but its rules as errors (no `overrides`, `ignorePatterns` or `extends`);
 * - it hands oxlint every code file git would commit, wherever it is, the scratchpad included, and fails when oxlint
 *   read fewer;
 * - it refuses a comment in one of them that turns one of its rules off, by name or by naming no rule.
 *
 * That each file is read with its package's types is the deprecated-API law's to hold: it refuses a file no tsconfig
 * includes, so this law does not ask again.
 *
 * One folder is left out, by name (`leftOut`): `.agents/`, the agent skills, vendored as they were published. One
 * file is left out for one rule, by name (`shapesTestRunsPrintedCode`): app-map's `Shapes.test.ts` for
 * `no-implied-eval`, after the run, so the other rules still read it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { CodeFile } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { silencedBy } from "./internal/directives.ts"
import { committedFiles } from "./internal/listed.ts"
import type { TypedRuleUse } from "./internal/typedRule.ts"
import { loosenedProfile, typedRuleReport, typedRuleSilencings } from "./internal/typedRule.ts"

/** The profile, from the root. */
const profile = ".oxlintrc.typed-lint.jsonc"

/**
 * The rules the profile holds, each an error, as oxlint names them: the law refuses a profile with any other set.
 *
 * @category constants
 */
export const typedLintRules: A.NonEmptyReadonlyArray<string> = [
  "typescript/no-base-to-string",
  "typescript/no-useless-default-assignment",
  "typescript/no-implied-eval"
]

/**
 * The folders that are not read, each from the root with its closing slash. `.agents/` holds the agent skills, copied
 * as they were published and never run by the app or its checks, left out as the other typed laws leave it out.
 * The scratchpad is read: an experiment writes a value the way the package it graduates into will.
 */
const leftOut: ReadonlyArray<string> = [".agents/"]

/**
 * The one file left out for one rule, from the root: it runs the Effect Schema source `map shapes` printed, to prove
 * each decodes what was captured ([Benjamin's
 * exemption](../../../../../../../explorations/ideal-architecture/decisions/2026-12-08-no-implied-eval-is-a-ci-law-with-app-map-shapes-test-exempt.md)).
 * Its findings of that rule are dropped after the run; the other rules' findings in it still count.
 */
const shapesTestRunsPrintedCode = {
  file: "packages/tooling/tool/app-map/test/Shapes.test.ts",
  rule: "typescript/no-implied-eval"
} as const

/** Whether a finding is the exempt file's, of the rule it is left out for. */
const exempt = (use: TypedRuleUse): boolean =>
  use.rule === shapesTestRunsPrintedCode.rule &&
  (use.place === shapesTestRunsPrintedCode.file || Str.startsWith(`${shapesTestRunsPrintedCode.file}:`)(use.place))

/** A rule's own name, its plugin's spelling taken off: `no-base-to-string`. */
const bareName = (rule: string): string => Str.replace(/^.*\//, "")(rule)

/**
 * Whether a directive (`silencedBy`) turns one of the rules off: it names one, under any plugin's spelling, or names no
 * rule at all.
 */
const silences = silencedBy(new RegExp(`(?:^|/)(?:${A.join(A.map(typedLintRules, bareName), "|")})$`))

/**
 * No typed rule finds a site, or each site it finds, or why that could not be told
 *
 * **Details**
 *
 * The decoded value of `TypedLintFinding`.
 * The encoded value of `TypedLintFinding`, written out, and each of its cases.
 *
 * @category models
 */
export const TypedLintFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  At: {
    rule: S.String.pipe(S.annotateKey({ description: "The rule that found it, as the profile names it" })),
    place: S.String.pipe(S.annotateKey({ description: "The file, line and column, as file:line:column" })),
    note: S.String.pipe(S.annotateKey({ description: "What oxlint says of it" }))
  },
  Unlisted: {
    why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" }))
  },
  Unread: {
    listed: S.Int.pipe(S.annotateKey({ description: "How many files git would commit" })),
    read: S.Int.pipe(S.annotateKey({ description: "How many of them oxlint read" }))
  },
  Loosened: {
    why: S.String.pipe(S.annotateKey({ description: "Where the profile is not the law's rules as errors" }))
  },
  Silenced: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line of the comment, as file:line" })),
    directive: S.String.pipe(S.annotateKey({ description: "The comment's directive, as written" }))
  }
}).pipe(
  $I.annotate("TypedLintFinding", {
    description: "No typed rule finds a site, or each site it finds, or why that could not be told"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    typedLintSentence: schema.match({
      Clean: () =>
        out(
          `typed-lint:check OK  ${A.join(typedLintRules, ", ")} found nothing (.agents/ is not read; ${shapesTestRunsPrintedCode.file} is not read for ${shapesTestRunsPrintedCode.rule})`
        ),
      Refused: () =>
        fail(
          "a typed lint rule found a site. Fix the code, never turn the rule off: a value is written by its own text, a field of it or JSON.stringify, never as [object Object]; a default is given only where a value can be missing; no code is run from text:"
        ),
      At: ({ note, place, rule }) => err(`${place}  ${rule}  ${note}`),
      Unlisted: ({ why }) => fail(`git could not list the files, so none was checked: ${why}`),
      Unread: ({ listed, read }) =>
        fail(`oxlint read ${read} of the ${listed} files it was handed: none may be passed over`),
      Loosened: ({ why }) =>
        fail(
          `${profile} must be its rules as errors and nothing else (no allow list, overrides, ignorePatterns or extends), so nothing was checked: ${why}`
        ),
      Silenced: ({ directive: written, place }) =>
        fail(`${place} turns a typed lint rule off (${written}): no comment does. Fix the code instead`)
    })
  }))
)

export type TypedLintFinding = typeof TypedLintFinding.Type

export declare namespace TypedLintFinding {
  /**
   * Narrows `TypedLintFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<TypedLintFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `TypedLintFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `TypedLintFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `TypedLintFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<TypedLintFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `TypedLintFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `TypedLintFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `TypedLintFinding` to records whose `_tag` is `"At"`.
   *
   * @category models
   */
  export type At = Extract<TypedLintFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `TypedLintFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `TypedLintFinding` in its serialized form, with `rule`, `place`, `note`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly rule: string
      readonly place: string
      readonly note: string
    }
  }
  /**
   * Narrows `TypedLintFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unlisted = Extract<TypedLintFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `TypedLintFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `TypedLintFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  /**
   * Narrows `TypedLintFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<TypedLintFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `TypedLintFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `TypedLintFinding` in its serialized form, with `listed`, `read`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly listed: number
      readonly read: number
    }
  }
  /**
   * Narrows `TypedLintFinding` to records whose `_tag` is `"Loosened"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Loosened = Extract<TypedLintFinding, { readonly _tag: "Loosened" }>
  /**
   * The wire representation of the `Loosened` case of `TypedLintFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Loosened {
    /**
     * The `Loosened` case of `TypedLintFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Loosened"
      readonly why: string
    }
  }
  /**
   * Narrows `TypedLintFinding` to records whose `_tag` is `"Silenced"`.
   *
   * @category models
   */
  export type Silenced = Extract<TypedLintFinding, { readonly _tag: "Silenced" }>
  /**
   * The wire representation of the `Silenced` case of `TypedLintFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Silenced {
    /**
     * The `Silenced` case of `TypedLintFinding` in its serialized form, with `place`, `directive`.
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
   * The encoded form accepted by the `TypedLintFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | Clean.Encoded
    | Refused.Encoded
    | At.Encoded
    | Unlisted.Encoded
    | Unread.Encoded
    | Loosened.Encoded
    | Silenced.Encoded
}

const fail = (message: string): Line => err(`typed-lint:check FAIL  ${message}`)

/**
 * Reads every code file git would commit, from the repository's root.
 *
 * @category programs
 */
export const typedLint = Effect.fn("TypedLint.typedLint")(function* (): Effect.fn.Return<
  ReadonlyArray<TypedLintFinding>,
  RepoError,
  Repo
> {
  // The profile first: one that leaves a file out or turns a rule off answers nothing about the files.
  const loosened = yield* loosenedProfile({ profile, rules: typedLintRules })
  if (O.isSome(loosened)) {
    return A.of<TypedLintFinding>(TypedLintFinding.cases.Loosened.make({ why: loosened.value }))
  }
  const listed = yield* committedFiles(
    (file) => CodeFile.is(file) && !A.some(leftOut, (folder) => Str.startsWith(folder)(file))
  )
  if (Result.isFailure(listed)) {
    return A.of<TypedLintFinding>(TypedLintFinding.cases.Unlisted.make({ why: listed.failure }))
  }
  const files = listed.success
  const [report, comments] = yield* Effect.all(
    [typedRuleReport({ profile, files }), typedRuleSilencings({ files, silences })],
    { concurrency: "unbounded" }
  )
  const unread =
    report.read === A.length(files)
      ? A.empty<TypedLintFinding>()
      : A.of<TypedLintFinding>(TypedLintFinding.cases.Unread.make({ listed: A.length(files), read: report.read }))
  const uses = A.map(
    A.filter(report.uses, (use) => !exempt(use)),
    (use) => TypedLintFinding.cases.At.make(use)
  )
  const problems = A.flatten<ReadonlyArray<ReadonlyArray<TypedLintFinding>>>([
    unread,
    A.map(comments, (comment) => TypedLintFinding.cases.Silenced.make(comment)),
    A.isReadonlyArrayNonEmpty(uses) ? [TypedLintFinding.cases.Refused.make({}), ...uses] : []
  ])
  return A.isReadonlyArrayNonEmpty(problems) ? problems : A.of<TypedLintFinding>(TypedLintFinding.cases.Clean.make({}))
})
