/**
 * No check is turned off in code of ours.
 * The law refuses, in every code file git would commit under `apps/` and `packages/`, tests included, each comment
 * that turns a check off: a linter's rule (`oxlint-disable` or `eslint-disable`, for a line, the next one or the
 * file, naming a rule or none: `directives.ts`), or the compiler's (`@ts-ignore`, which hides the next
 * line's error, and `@ts-nocheck`, which turns the whole file's checks off; read as the scratchpad reads them,
 * `ScratchDirectives.rules.ts`). `@ts-expect-error` passes: it says the next line must not compile, and fails
 * as soon as it does, so it is a test of the types, not a check turned off.
 *
 * **Details**
 *
 * A rule that has an exception says so where the rule is set, not on the line it lets through: an `overrides` entry
 * of the package's `.oxlintrc.json`, as `@inventory/form` and `@inventory/review` do (the form reads
 * TanStack's store by an override).
 *
 * The one exception, by name (`silencedLeftOut`): the components and hooks copied from a registry into
 * the kit's `components` folder, which are kept as their registry wrote them so the next copy
 * lands as a plain diff (`.oxlintrc.assertions.jsonc` names them one by one for the assertion ban). A cast
 * (`as unknown as`) is not this law's: oxlint's assertion ban refuses one everywhere but the kit, the copied
 * components and the one helper (`Assertions.check.ts`), and the kit's eight are listed for beep-effect
 * (the note to beep-effect, "The kit's casts").
 *
 * The linter's directive is matched as text, so the same words after `//` in a string are refused too: build them
 * there, as the laws' tests do. "Every file git would commit" is git's answer, so this asks git, and fails when git
 * does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { ignore, ignoredLines, noCheck, uncheckedLines } from "../Scratch/ScratchDirectives.rules.ts"
import type { Silencing } from "./internal/directives.ts"
import { silencings } from "./internal/directives.ts"
import { codeFiles, unlistedCase } from "./internal/listed.ts"

/**
 * The folders the law reads, from the root, each with its closing slash.
 *
 * @category constants
 */
export const silencedRead: ReadonlyArray<string> = ["apps/", "packages/", "scratchpad/"]

/**
 * The one folder left out, from the root: the components copied from a registry, kept as it wrote them.
 *
 * @category constants
 */
export const silencedLeftOut = "packages/foundation/ui-system/ui/src/components/"

/**
 * No comment turns a check off in code of ours, or a refusal and each place
 *
 * **Details**
 *
 * What `laws silenced` finds: nothing, with how many files it read; a refusal and each place; or that git could not
 * list the files.
 *
 * @see {@link SilencedFinding.Encoded} for the cases tagged `Clean` and `Refused` among others
 * @category models
 */
export const SilencedFinding = S.TaggedUnion({
  Clean: {
    read: S.Int.pipe(S.annotateKey({ description: "How many files the law read" }))
  },
  Refused: {},
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    directive: S.String.pipe(S.annotateKey({ description: "The comment's directive, as written" }))
  },
  Unlisted: unlistedCase()
}).pipe(
  $I.annotate("SilencedFinding", {
    description: "No comment turns a check off in code of ours, or a refusal and each place"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    silencedSentence: schema.match({
      Clean: ({ read }) =>
        out(
          `silenced:check OK  no comment turns a check off in the ${read === 1 ? "1 file" : `${read} files`} read (${notRead})`
        ),
      Refused: () =>
        err(`silenced:check FAIL  a comment turns a check off. Write what each line says instead (${notRead}):`),
      At: ({ directive, place }) => err(`${place}  ${directive} ${instead}`),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`)
    })
  }))
)

export type SilencedFinding = typeof SilencedFinding.Type

export declare namespace SilencedFinding {
  /**
   * The encoded form accepted by the `SilencedFinding` schema.
   *
   * @see {@link SilencedFinding} for the schema that checks the cases tagged `Clean` and `Refused` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Clean"; readonly read: number }
    | { readonly _tag: "Refused" }
    | { readonly _tag: "At"; readonly place: string; readonly directive: string }
    | { readonly _tag: "Unlisted"; readonly why: string }
}

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `${A.join(silencedRead, " and ")} are read, tests included, but ${silencedLeftOut}`

/** What a place is, and what to write instead. */
const instead =
  "turns a check off: make the line pass the check, or, for a rule with an exception, write the exception where the rule is set (an overrides entry of the package's .oxlintrc.json, as @inventory/form does); a test of the types writes @ts-expect-error"

const byLine: Order.Order<Silencing> = Order.mapInput(Order.Number, (place: Silencing) => place.line)

/**
 * Each comment in a file that turns a check off, in the order of its lines: a linter's directive naming any rule or
 * none, `@ts-ignore` and `@ts-nocheck`.
 *
 * **Example** (Recognizing a module with no violations)
 *
 * ```ts
 * import { placesOf } from "./Silenced.check.ts"
 *
 * placesOf({ file: "a.ts", text: "export const a = 1\n" }) // => []
 * ```
 *
 * @category getters
 */
export const placesOf = (input: { readonly file: string; readonly text: string }): ReadonlyArray<Silencing> =>
  A.sort(
    A.appendAll(
      silencings({ text: input.text, silences: () => true }),
      A.appendAll(
        A.map(ignoredLines(input.file)(input.text), (line): Silencing => ({ line, directive: ignore })),
        A.map(uncheckedLines(input.file)(input.text), (line): Silencing => ({ line, directive: noCheck }))
      )
    ),
    byLine
  )

/** The places in one file, each as a finding at its line. */
const placesIn = Effect.fn("Silenced.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<SilencedFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const text = yield* repo.text(repo.join(repo.root, file))
  return A.map(placesOf({ file, text }), ({ directive, line }) =>
    SilencedFinding.cases.At.make({ place: `${file}:${line}`, directive })
  )
})

/**
 * Reads every code file git would commit under `apps/` and `packages/`, tests included, but the copied components.
 *
 * @category programs
 */
export const silenced = Effect.fn("Silenced.silenced")(function* (): Effect.fn.Return<
  ReadonlyArray<SilencedFinding>,
  RepoError,
  Repo
> {
  const listed = yield* codeFiles(
    (file) => A.some(silencedRead, (folder) => Str.startsWith(folder)(file)) && !Str.startsWith(silencedLeftOut)(file)
  )
  if (Result.isFailure(listed)) {
    return A.make(SilencedFinding.cases.Refused.make({}), SilencedFinding.cases.Unlisted.make({ why: listed.failure }))
  }
  const perFile = yield* Effect.forEach(listed.success, placesIn, { concurrency: 16 })
  const found = A.flatten(perFile)
  return A.isReadonlyArrayNonEmpty(found)
    ? A.prepend(found, SilencedFinding.cases.Refused.make({}))
    : A.of(SilencedFinding.cases.Clean.make({ read: A.length(listed.success) }))
})
