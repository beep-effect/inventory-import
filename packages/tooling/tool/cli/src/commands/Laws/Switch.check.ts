/**
 * Rejects switch statements in JavaScript and TypeScript, including JSDoc examples. Run the same reader for
 * the hard law and the advisory edit hook so both point to the statement and suggest the same match APIs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { silencedBy } from "./internal/directives.ts"
import { isLeftOutBy, notReadOf, statementFindings, statementLawOf } from "./internal/statementLaw.ts"
import type { StatementsRead } from "./internal/tryCode.ts"
import { nodesIn, readStatements, wordsOf } from "./internal/tryCode.ts"

const leftOut = [".agents/"]
const notRead = notReadOf(leftOut)

/**
 * Whether the switch law covers a code file given its path from the repository root.
 *
 * @category predicates
 */
export const readsSwitches = (file: string): boolean => !isLeftOutBy(leftOut)(file)

/**
 * Finds each switch in code and JSDoc, or identifies where the reader could not continue.
 *
 * @category converting
 */
export const readSwitches = (input: { readonly file: string; readonly source: string }): StatementsRead<true> =>
  readStatements({
    ...input,
    find: {
      inTree: (program) =>
        nodesIn({ program, pick: (node) => (node.type === "SwitchStatement" ? O.some(true) : O.none()) }),
      inScan: (code) =>
        A.fromIterable(
          Iterable.flatMap(wordsOf(code), ({ at, after, before, word }) =>
            word === "switch" &&
            before !== "." &&
            O.isSome(
              Str.match(/^\s*(?:(?:\/\*[^*]*(?:\*(?!\/)[^*]*)*\*\/|\/\/[^\r\n\u2028\u2029]*)\s*)*\(/)(
                Str.slice(after)(code)
              )
            )
              ? [{ at, form: true as const }]
              : []
          )
        )
    }
  })

/**
 * A finding from the switch statement law
 *
 * @see {@link SwitchFinding.Encoded} for the cases tagged `Clean` and `Refused` among others
 * @category models
 */
export const SwitchFinding = S.TaggedUnion({
  ...statementFindings,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line of the switch statement" })),
    inExample: S.Boolean.pipe(S.annotateKey({ description: "Whether the switch is in a JSDoc example" }))
  }
}).pipe(
  $I.annotate("SwitchFinding", { description: "A finding from the switch statement law" }),
  withStatics((schema) => ({
    /**
     * Renders the switch law's findings as the command's output and errors.
     *
     * @category formatting
     */
    switchFindingSentence: schema.match({
      Clean: () => out(`switch:check OK  no switch statement is written (${notRead})`),
      Refused: () =>
        err(`switch:check FAIL  a switch statement is written or a file could not be checked (${notRead})`),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      At: ({ place, inExample }) => {
        const example = inExample ? " in a JSDoc example" : ""
        return err(
          `${place}  a switch statement${example}. Use effect/Match for open values or predicates, the schema union's .match or .matchOrElse (S.TaggedUnion or S.toTaggedUnion), or the Data.TaggedEnum's $match (or $matchOrElse if the union provides it).`
        )
      },
      Silenced: ({ place, directive }) =>
        err(`${place}  remove the directive that disables the switch rule (${directive})`),
      Unread: ({ place, why }) => err(`${place}  ${why}`)
    })
  }))
)

export type SwitchFinding = typeof SwitchFinding.Type

export declare namespace SwitchFinding {
  /**
   * The switch law findings as they are encoded.
   *
   * @see {@link SwitchFinding} for the schema that checks the cases tagged `Clean` and `Refused` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Clean" }
    | { readonly _tag: "Refused" }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | { readonly _tag: "At"; readonly place: string; readonly inExample: boolean }
    | { readonly _tag: "Silenced"; readonly place: string; readonly directive: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/**
 * Rejects every switch statement in the code files Git would commit and their JSDoc examples.
 *
 * @category programs
 */
export const switchStatements = statementLawOf<SwitchFinding, true>({
  name: "Switch.statements",
  leftOut,
  silences: silencedBy(/(?:^|\/)(?:no-restricted-syntax|no-switch[\w-]*)$/),
  read: readSwitches,
  found: ({ file, statement: { line, inExample } }) =>
    A.of(SwitchFinding.cases.At.make({ place: `${file}:${line}`, inExample })),
  make: {
    clean: () => SwitchFinding.cases.Clean.make({}),
    refused: () => SwitchFinding.cases.Refused.make({}),
    unlisted: (why) => SwitchFinding.cases.Unlisted.make({ why }),
    silenced: (input) => SwitchFinding.cases.Silenced.make(input),
    unread: (input) => SwitchFinding.cases.Unread.make(input)
  }
})
