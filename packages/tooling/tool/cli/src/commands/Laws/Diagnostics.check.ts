/**
 * No Effect diagnostic suppression comment is written.
 * Such a comment turns one of the Effect language service's rules off for a file or a line, so what
 * the type-check says of that code is no longer what it says of every other: the code is changed until the rule
 * holds. A layer is built at the entry point (`Layer.build`, then `Effect.provideContext`, or
 * `Effect.provideServiceEffect`), a file is read through the `FileSystem` service, a request through `HttpClient`.
 *
 * **Details**
 *
 * What is refused: the diagnostic directive, optionally with its next-line suffix, followed by a rule and a setting
 * (`strictEffectProvide:off`), in every code file git would commit. The text is matched, not parsed, because the
 * checker reads the directive in a string too: a test that needs one puts it together (`ScratchTemplates.data.ts`,
 * `diagnosticDirective`), so its file holds none.
 *
 * Not read, each by name: `.agents/`, `vendor/` and `docs/`, as the rule has it; and `scratchpad/`, whose own
 * check (`scratch:check`) refuses every directive.
 * `ledgers/diagnostics.json` names the files that hold one today, each with how many, which only falls, held against
 * the files there are and against main (`internal/ledger.ts`).
 * A listed file with none left is refused
 * until its line is taken off, and `test/Diagnostics.test.ts` holds the list at its length.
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
import { scratchpadFolder } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { diagnosticDirective } from "../Scratch/ScratchTemplates.data.ts"
import { Standing, ledgerAgainst, ledgerShard, standingOf, standingWords } from "./internal/ledger.ts"
import { linesOf } from "./internal/lines.ts"
import { readLedgerScope } from "./internal/listed.ts"

/**
 * What is not read, each from the root, a folder with its closing slash.
 *
 * @category constants
 */
export const diagnosticsLeftOut: ReadonlyArray<string> = [".agents/", "vendor/", "docs/", `${scratchpadFolder}/`]

const isLeftOut = (file: string): boolean => A.some(diagnosticsLeftOut, (path) => Str.startsWith(path)(file))

/** A directive the checker reads: the word, then a rule (or `*`) and a setting. */
const directive = new RegExp(
  `${diagnosticDirective}(?:-next-line)?\\s+[A-Za-z*]+:(?:off|error|warning|message|suggestion|skip-file)`,
  "g"
)

/**
 * The lines of `text` that hold a directive, from 1.
 *
 * **Example** (An ordinary declaration has no diagnostic directive)
 *
 * ```ts
 * import { directiveLines } from "./Diagnostics.check.ts"
 *
 * directiveLines("const a = 1") // => []
 * ```
 *
 * @category getters
 */
export const directiveLines = (text: string): ReadonlyArray<number> => {
  const lineAt = linesOf(text)
  // One line for each directive, so two on one line count as two: the ledger counts places, not lines.
  return A.map(A.fromIterable(Str.matchAll(directive)(text)), (found) =>
    lineAt(O.getOrElse(O.fromUndefinedOr(found.index), () => 0))
  )
}

/**
 * The ledger's file, from the root.
 *
 * @category constants
 */
export const diagnosticsLedger = ledgerShard("diagnostics")

/** The paths not read, as the output names them each time. */
const notRead = `${A.join(diagnosticsLeftOut, ", ")} are not read; the files in ${diagnosticsLedger} are listed`

/**
 * Whether a diagnostic directive was found, and each place it appears.
 *
 * **Details**
 *
 * A finding can also report a file that still has a ledger entry after its last directive was removed.
 *
 * @category models
 */
export const DiagnosticsFinding = S.TaggedUnion({
  Clean: {},
  Refused: {
    directive: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a directive is among what is refused, or only the ledger" })
    )
  },
  Unlisted: {
    why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" }))
  },
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of directives moved" })),
    grew: S.Boolean.pipe(
      S.annotateKey({ description: "Whether its number rose above the ledger's, which is code that breaks the rule" })
    ),
    words: S.String.pipe(S.annotateKey({ description: "How it moved, and what to do" }))
  },
  Ledger: {
    said: S.String.pipe(S.annotateKey({ description: "What the ledger says against the files and against main" }))
  }
}).pipe(
  $I.annotate("DiagnosticsFinding", {
    description: "Whether a diagnostic directive was found, and each place it appears."
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    diagnosticsSentence: schema.match({
      Clean: () => out(`diagnostics:check OK  no ${diagnosticDirective} directive is written (${notRead})`),
      Refused: ({ directive }) =>
        directive
          ? err(
              `diagnostics:check FAIL  an ${diagnosticDirective} directive turns a rule off. Change the code until it holds (${notRead}):`
            )
          : err(`diagnostics:check FAIL  its ledger does not hold (${notRead}):`),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      At: ({ place }) =>
        err(`${place}  an ${diagnosticDirective} directive: remove it and write the code the rule asks for`),
      Standing: ({ file, words }) => err(`${file}  ${words}`),
      Ledger: ({ said }) => err(said)
    })
  }))
)

export type DiagnosticsFinding = typeof DiagnosticsFinding.Type

export declare namespace DiagnosticsFinding {
  /**
   * Narrows `DiagnosticsFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<DiagnosticsFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `DiagnosticsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `DiagnosticsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `DiagnosticsFinding` to records whose `_tag` is `"Refused"`. Read the decoded payload from `directive`.
   *
   * @category models
   */
  export type Refused = Extract<DiagnosticsFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `DiagnosticsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `DiagnosticsFinding` in its serialized form, with `directive`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly directive: boolean
    }
  }
  /**
   * Narrows `DiagnosticsFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unlisted = Extract<DiagnosticsFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `DiagnosticsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `DiagnosticsFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  /**
   * Narrows `DiagnosticsFinding` to records whose `_tag` is `"At"`. Read the decoded payload from `place`.
   *
   * @category models
   */
  export type At = Extract<DiagnosticsFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `DiagnosticsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `DiagnosticsFinding` in its serialized form, with `place`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
    }
  }
  /**
   * Narrows `DiagnosticsFinding` to records whose `_tag` is `"Standing"`.
   *
   * @category models
   */
  export type Standing = Extract<DiagnosticsFinding, { readonly _tag: "Standing" }>
  /**
   * The wire representation of the `Standing` case of `DiagnosticsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Standing {
    /**
     * The `Standing` case of `DiagnosticsFinding` in its serialized form, with `file`, `grew`, `words`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Standing"
      readonly file: string
      readonly grew: boolean
      readonly words: string
    }
  }
  /**
   * Narrows `DiagnosticsFinding` to records whose `_tag` is `"Ledger"`. Read the decoded payload from `said`.
   *
   * @category models
   */
  export type Ledger = Extract<DiagnosticsFinding, { readonly _tag: "Ledger" }>
  /**
   * The wire representation of the `Ledger` case of `DiagnosticsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Ledger {
    /**
     * The `Ledger` case of `DiagnosticsFinding` in its serialized form, with `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ledger"
      readonly said: string
    }
  }
  /**
   * The encoded form accepted by the `DiagnosticsFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | Clean.Encoded
    | Refused.Encoded
    | Unlisted.Encoded
    | At.Encoded
    | Standing.Encoded
    | Ledger.Encoded
}

/**
 * Reads every code file git would commit, from the repository's root, but what `diagnosticsLeftOut` names.
 *
 * @category programs
 */
export const diagnostics = Effect.fn("Diagnostics.diagnostics")(function* (): Effect.fn.Return<
  ReadonlyArray<DiagnosticsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const scope = yield* readLedgerScope(diagnosticsLedger, (file) => !isLeftOut(file))
  if (Result.isFailure(scope)) {
    return A.make(DiagnosticsFinding.cases.Refused.make({ directive: false }), scope.failure)
  }
  const { ledger, files } = scope.success
  const found = yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (text): ReadonlyArray<DiagnosticsFinding> => {
        const lines = directiveLines(text)
        const standing = standingOf(ledger, { file, now: A.length(lines) })
        if (O.isSome(standing)) {
          return O.match(standingWords(standing.value, diagnosticsLedger), {
            onNone: () => [],
            onSome: (words) =>
              A.of(DiagnosticsFinding.cases.Standing.make({ file, words, grew: Standing.guards.Grew(standing.value) }))
          })
        }
        return A.map(A.dedupe(lines), (line) => DiagnosticsFinding.cases.At.make({ place: `${file}:${line}` }))
      }),
    { concurrency: 1 }
  )
  const against = yield* ledgerAgainst({ path: diagnosticsLedger, now: ledger, files })
  const problems = A.appendAll(
    A.map(against, (said) => DiagnosticsFinding.cases.Ledger.make({ said })),
    A.flatten(found)
  )
  return A.isArrayNonEmpty(problems)
    ? A.prepend<DiagnosticsFinding, DiagnosticsFinding>(
        problems,
        DiagnosticsFinding.cases.Refused.make({
          directive: A.some(
            problems,
            (problem) =>
              DiagnosticsFinding.guards.At(problem) || (DiagnosticsFinding.guards.Standing(problem) && problem.grew)
          )
        })
      )
    : A.of<DiagnosticsFinding>(DiagnosticsFinding.cases.Clean.make({}))
})
