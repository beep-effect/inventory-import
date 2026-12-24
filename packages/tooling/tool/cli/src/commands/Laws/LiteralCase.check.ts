/**
 * A member of a literal union and a tag are PascalCase (the schema-first standard, SF-12), so a member reads as
 * a property (`ShownForm.Enum.SignIn`) and never as a quoted key. The law refuses each string member that is not
 * PascalCase in a schema's literal call (`LiteralKit`, `S.Literals`, `S.Literal`, `S.tag`, a `Tagged*` tag) and each
 * key of an `S.TaggedUnion` or a `Data.TaggedEnum`, in every code file git would commit under `apps/` and `packages/`,
 * tests included, with the PascalCase word to write: an acronym as one word, so `CSV` is refused too. Each member is 1.
 *
 * **Details**
 *
 * A word a third party defines or reads as written keeps its spelling, and so does a member kept by a decision (one
 * that mirrors a name, a word people write by hand in our documents, a word in an address): the call carries the mark
 * `// literal-case: <why>` on the line above it, so the exception is said where it is made. A mark with no why is
 * refused. How a file is read, what holds a call for its mark, and what the law does not see (a plain TypeScript
 * union, a computed member, a member spread from another kit's `.literals`, a `Data.TaggedEnum` built through a type
 * alias elsewhere: the trait `literals-are-pascal-case` judges those, and whether a marked member really is a third
 * party's) are in `readLiteralCase`'s file. Not read: the vendored ui components and hooks (`uiPackages.ts`), a
 * package with a `vendor.json`, and the files of beep-effect's kit that `vendor:check` holds by their hashes
 * (`kit.ts`).
 *
 * The law has no ledger: every member it reads is held from the day it is on.
 *
 * "Every file git would commit" is git's answer, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { Unread } from "./internal/budget.ts"
import { hashedKitFiles } from "./internal/kit.ts"
import { codeFiles, committedFiles, ownListedFiles, unlistedCase, unreadFindingCase } from "./internal/listed.ts"
import { isPascalWord, quoted, readLiteralCase } from "./internal/literalCaseCode.ts"
import { isVendoredUi } from "./internal/uiPackages.ts"

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/schema-first.md"

/**
 * The folders the law reads, from the root, each with its closing slash.
 *
 * @category constants
 */
export const literalCaseRead: ReadonlyArray<string> = ["apps/", "packages/", "scratchpad/"]

/**
 * Every literal member and tag is PascalCase or marked with why, or a refusal and each place
 *
 * **Details**
 *
 * What `laws literal-case` finds: nothing; a refusal and each member; a mark with no why; that git could not list
 * the files; and a file it could not read.
 *
 * @see {@link LiteralCaseFinding.Encoded} for the cases tagged `Clean` and `Broken` among others
 * @category models
 */
export const LiteralCaseFinding = S.TaggedUnion({
  Clean: {},
  Broken: {},
  Unlisted: unlistedCase(),
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line of the member, as file:line" })),
    member: S.String.pipe(S.annotateKey({ description: "The member as it is written" })),
    word: S.String.pipe(S.annotateKey({ description: "The PascalCase word to write instead" }))
  },
  Unworded: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line of the member, as file:line" })),
    member: S.String.pipe(S.annotateKey({ description: "The member as it is written, with no PascalCase word in it" }))
  },
  EmptyMark: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line of the mark, as file:line" }))
  },
  Unread: unreadFindingCase()
}).pipe(
  $I.annotate("LiteralCaseFinding", {
    description: "Every literal member and tag is PascalCase or marked with why, or a refusal and each place"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    literalCaseSentence: schema.match({
      Clean: () =>
        out(`literal-case:check OK  every literal member and tag is PascalCase or marked with why (${notRead})`),
      Broken: () =>
        err(
          `literal-case:check FAIL  a literal member or a tag is not PascalCase. Write what each line says instead (${notRead}):`
        ),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      At: ({ place, member, word }) =>
        err(
          `${place}  ${quoted(member)} is not PascalCase: write ${word} (an acronym as one word), and rename every place that reads it; a word a third party defines or reads as written, or one a decision keeps, keeps its spelling with // literal-case: <why> on the line above the call; see ${standard}, SF-12`
        ),
      Unworded: ({ place, member }) =>
        err(
          `${place}  ${quoted(member)} is not PascalCase, and its letters and digits make no PascalCase word: a word a third party defines or reads as written, or one a decision keeps, keeps its spelling with // literal-case: <why> on the line above the call; otherwise name what it means; see ${standard}, SF-12`
        ),
      EmptyMark: ({ place }) =>
        err(
          `${place}  a literal-case mark says no why: write why the words keep their spelling after "literal-case:" (whose word it is, or the decision that keeps it), or rename them; see ${standard}, SF-12`
        ),
      Unread: ({ place, why }) => err(`${place}  ${why}`)
    })
  }))
)

export type LiteralCaseFinding = typeof LiteralCaseFinding.Type

export declare namespace LiteralCaseFinding {
  /**
   * The encoded form accepted by the `LiteralCaseFinding` schema.
   *
   * @see {@link LiteralCaseFinding} for the schema that checks the cases tagged `Clean` and `Broken` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Clean" }
    | { readonly _tag: "Broken" }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | { readonly _tag: "At"; readonly place: string; readonly member: string; readonly word: string }
    | { readonly _tag: "Unworded"; readonly place: string; readonly member: string }
    | { readonly _tag: "EmptyMark"; readonly place: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `${A.join(literalCaseRead, " and ")} are read, tests included, but the vendored ui components and hooks, the packages with a vendor.json and the kit's hashed files`

const byLine: Order.Order<{ readonly line: number }> = Order.mapInput(
  Order.Number,
  (at: { readonly line: number }) => at.line
)

/** One file's members and empty marks as findings, or why it was not read. */
const placesIn = Effect.fn("LiteralCase.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<LiteralCaseFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(repo.join(repo.root, file))
  const read = readLiteralCase({ file, source })
  return O.match(read.unread, {
    onNone: () =>
      // In order of line, a mark with no why among the members.
      A.map(
        A.sort(
          A.appendAll(
            A.map(read.emptyMarks, (line) => ({
              line,
              finding: LiteralCaseFinding.cases.EmptyMark.make({ place: `${file}:${line}` })
            })),
            A.map(read.found, ({ line, member, word }) => ({
              line,
              finding: isPascalWord(word)
                ? LiteralCaseFinding.cases.At.make({ place: `${file}:${line}`, member, word })
                : LiteralCaseFinding.cases.Unworded.make({ place: `${file}:${line}`, member })
            }))
          ),
          byLine
        ),
        ({ finding }) => finding
      ),
    onSome: ({ line, unread }) =>
      A.of<LiteralCaseFinding>(
        LiteralCaseFinding.cases.Unread.make({ place: `${file}:${line}`, why: Unread.unreadSentence(unread) })
      )
  })
})

/**
 * Reads every code file git would commit under `apps/` and `packages/`, tests included, from the repository's root,
 * but the vendored ui components and hooks, a package with a `vendor.json` and the kit's hashed files.
 *
 * @category programs
 */
export const literalCase = Effect.fn("LiteralCase.literalCase")(function* (): Effect.fn.Return<
  ReadonlyArray<LiteralCaseFinding>,
  RepoError,
  Repo
> {
  const hashed = yield* hashedKitFiles()
  const listed = yield* codeFiles(
    (file) =>
      A.some(literalCaseRead, (folder) => Str.startsWith(folder)(file)) &&
      !A.contains(hashed, file) &&
      !isVendoredUi(file)
  )
  const vendored = yield* committedFiles(
    (file) => Str.startsWith("packages/")(file) && Str.endsWith("/vendor.json")(file)
  )
  const both = Result.all([listed, vendored])
  if (Result.isFailure(both)) {
    return A.make(
      LiteralCaseFinding.cases.Broken.make({}),
      LiteralCaseFinding.cases.Unlisted.make({ why: both.failure })
    )
  }
  // A package with a vendor.json is left out whole, and a declaration file with it (`ownListedFiles`).
  const read = ownListedFiles(...both.success)
  const each = yield* Effect.forEach(read, placesIn, { concurrency: 16 })
  const found = A.flatten(each)
  return A.isReadonlyArrayNonEmpty(found)
    ? A.prepend(found, LiteralCaseFinding.cases.Broken.make({}))
    : A.of(LiteralCaseFinding.cases.Clean.make({}))
})
