/**
 * What the laws that refuse one kind of statement in every code file share (`laws try`, `laws throw`): the paths they
 * leave out, the findings they have in common, and the walk over the files git would commit, which reads each file's
 * silencing comments and statements and says each as a finding. A law gives its words and what it looks for
 * (`StatementLaw`); the reading is `tryCode.ts`'s.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { RepoError } from "../../../Cli.errors.ts"
import { Repo } from "../../../Repo.service.ts"
import { isCoveredBy } from "../../../Text.schema.ts"
import { $I } from "../../../internal/identity.ts"
import { LawRead, Unread } from "./budget.ts"
import { silencings } from "./directives.ts"
import { codeFiles } from "./listed.ts"
import type { Finder, StatementAt, StatementsRead } from "./tryCode.ts"
import { readStatements } from "./tryCode.ts"

/**
 * Whether `file`, from the root, is one of `leftOut`: a folder by its closing slash, a file by its whole path.
 *
 * **Example** (Matching an excluded directory and an exact file)
 *
 * ```ts
 * import { isLeftOutBy } from "./statementLaw.ts"
 *
 * isLeftOutBy([".agents/", "a/b.ts"])("a/b.ts") // => true
 * ```
 *
 * @category predicates
 */
export const isLeftOutBy =
  (leftOut: ReadonlyArray<string>) =>
  (file: string): boolean =>
    A.some(leftOut, (path) => isCoveredBy(path)(file))

/**
 * The paths not read, as a law's output names them each time.
 *
 * **Example** (Naming several paths)
 *
 * ```ts
 * import { notReadOf } from "./statementLaw.ts"
 *
 * notReadOf([".agents/", "a/b.ts"]) // => ".agents/ and a/b.ts are not read"
 * ```
 *
 * @category formatting
 */
export const notReadOf = (leftOut: ReadonlyArray<string>): string =>
  leftOut.length === 1
    ? `${A.join(leftOut, "")} is not read`
    : `${A.join(A.dropRight(leftOut, 1), ", ")} and ${A.join(A.takeRight(leftOut, 1), "")} are not read`

/**
 * The fields of the findings every law of this shape has beside its own: nothing found, the refusal that heads the
 * lines, a listing git could not give, a comment that would turn the law off, and a file it did not read.
 *
 * @category constants
 */
export const statementFindings = {
  Clean: {},
  Refused: {},
  Unlisted: {
    why: S.String.pipe(
      $I.annotate("StatementListingWhy", { description: "What git said when it could not list the files" }),
      S.annotateKey({ description: "What git said when it could not list the files" })
    )
  },
  Silenced: {
    place: S.String.pipe(
      $I.annotate("SilencingPlace", { description: "The file and line of the comment, as file:line" }),
      S.annotateKey({ description: "The file and line of the comment, as file:line" })
    ),
    directive: S.String.pipe(
      $I.annotate("Directive", { description: "The comment's directive, as written" }),
      S.annotateKey({ description: "The comment's directive, as written" })
    )
  },
  Unread: {
    place: S.String.pipe(
      $I.annotate("UnreadPlace", { description: "The file and line the law stopped at, as file:line" }),
      S.annotateKey({ description: "The file and line the law stopped at, as file:line" })
    ),
    why: S.String.pipe(
      $I.annotate("StatementUnreadWhy", { description: "Why the law did not read the file, in words" }),
      S.annotateKey({ description: "Why the law did not read the file, in words" })
    )
  }
}

/**
 * One law of this shape: its span's name, what it leaves out, how it reads a file, and how it says each finding.
 *
 * @category models
 */
export interface StatementLaw<Finding, Form> {
  readonly name: string
  /** What is not read, each from the root: a folder with its closing slash, a file by its whole path. */
  readonly leftOut: ReadonlyArray<string>
  /** Whether a comment's directive, naming these rules (none for every rule), turns the law's rule off. */
  readonly silences: (rules: ReadonlyArray<string>) => boolean
  readonly read: (input: { readonly file: string; readonly source: string }) => StatementsRead<Form>
  /** What one statement found in `file` is said as: nothing when the law allows it there. */
  readonly found: (input: { readonly file: string; readonly statement: StatementAt<Form> }) => ReadonlyArray<Finding>
  readonly make: {
    readonly clean: () => Finding
    readonly refused: () => Finding
    readonly unlisted: (why: string) => Finding
    readonly silenced: (input: { readonly place: string; readonly directive: string }) => Finding
    readonly unread: (input: { readonly place: string; readonly why: string }) => Finding
  }
}

/**
 * What a file's text must hold for a law to find anything in it, by the law's name. A law with no entry walks every
 * file; a law with one reads its files with `readStatements`.
 *
 * A keyword touches no other letter, and only a `\u` escape could write it another way. The throw law also finds its
 * helper's package by a name that ends in the keyword. That name is a string, so an escape for any of the keyword's
 * letters, or a line that ends in a backslash, could hide the word there.
 */
const neededText: R.ReadonlyRecord<string, RegExp> = {
  "Switch.statements": /\bswitch\b|\\u/,
  "Throw.throwStatements": /\bthrow\b|\\[uxhow0-7\r\n\u2028\u2029]/,
  "Try.tryStatements": /\btry\b|\\u/
}

/** Looks for no statement: it leaves out a file's walks and nothing else. */
const findsNothing: Finder<never> = { inTree: A.empty, inScan: A.empty }

/** What one file gives `law`: each comment that would turn it off, then each statement, or where it stopped. */
const findingsIn: {
  (read: {
    readonly file: string
    readonly source: string
  }): <Finding, Form>(law: StatementLaw<Finding, Form>) => ReadonlyArray<Finding>
  <Finding, Form>(
    law: StatementLaw<Finding, Form>,
    read: { readonly file: string; readonly source: string }
  ): ReadonlyArray<Finding>
} = dual(
  2,
  <Finding, Form>(
    law: StatementLaw<Finding, Form>,
    read: { readonly file: string; readonly source: string }
  ): ReadonlyArray<Finding> => {
    const { file, source } = read
    const comments = A.map(silencings({ text: source, silences: law.silences }), ({ directive, line }) =>
      law.make.silenced({ place: `${file}:${line}`, directive })
    )
    const mayHold = O.match(R.get(neededText, law.name), {
      onNone: () => true,
      onSome: (needed) => needed.test(source)
    })
    // A file with nothing to find is still scanned and parsed, and so are its examples: one that cannot be read is
    // refused.
    const statements: StatementsRead<Form> = mayHold
      ? law.read(read)
      : readStatements<Form>({ ...read, find: findsNothing })
    // A file the law did not read is refused once, where it stopped, in words that say why.
    const said = LawRead.$match(statements, {
      Read: ({ found }): ReadonlyArray<Finding> => A.flatMap(found, (statement) => law.found({ file, statement })),
      Stopped: ({ line, unread }): ReadonlyArray<Finding> =>
        A.of(law.make.unread({ place: `${file}:${line}`, why: Unread.unreadSentence(unread) }))
    })
    return A.appendAll(comments, said)
  }
)

/**
 * The run of `law` over every code file git would commit, from the repository's root, but what it leaves out: a
 * refusal and each finding, or that nothing was found. A list git could not give is not an empty list: nothing was
 * checked, and the law says so.
 *
 * @category programs
 */
export const statementLawOf = <Finding, Form>(law: StatementLaw<Finding, Form>) =>
  Effect.fn(law.name)(function* (): Effect.fn.Return<ReadonlyArray<Finding>, RepoError, Repo> {
    const repo = yield* Repo
    const isLeftOut = isLeftOutBy(law.leftOut)
    const listed = yield* codeFiles((file) => !isLeftOut(file))
    if (Result.isFailure(listed)) return A.make(law.make.refused(), law.make.unlisted(listed.failure))
    const found = yield* Effect.forEach(
      listed.success,
      (file) => Effect.map(repo.text(repo.join(repo.root, file)), (source) => findingsIn(law, { file, source })),
      { concurrency: 1 }
    )
    const problems = A.flatten(found)
    return A.isArrayNonEmpty(problems) ? A.prepend(problems, law.make.refused()) : A.of(law.make.clean())
  })
