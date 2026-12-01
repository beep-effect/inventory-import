/**
 * An exported component takes its props as a type named `<Component>Props`, declared in its own file (Benjamin,
 * 2026-11-29, explorations/module-taxonomy/decisions/2026-11-29-four-smaller-conventions-join-the-ui-grammar.md: "an
 * exported component's props are a named type `<Component>Props` in the same file"; goals/ui-grammar, step 6;
 * `docs/standards/building-screens.md`). A type alias or an interface, exported or not, generics allowed
 * (`ListTableProps<Row>`); a component with no parameter passes. An inline type literal, another type written in its
 * place, a type of another name and a `<Component>Props` another file declares are each refused, with what to write;
 * so is a default export with no name that takes props, which is asked for a name.
 *
 * What is read: every `.tsx` file of a UI package's `src/` and of an app's `src/web/` (`internal/uiPackages.ts`, the
 * one answer to which files are UI), `internal/` included; not a test (`isTest`), and not the kit's vendored folders.
 * Which components a file declares is the one finder's answer (`internal/uiComponentsCode.ts`); what one file breaks,
 * and what that reading does not see, is in `internal/propsTypesCode.ts`.
 *
 * `ledgers/props-types.json` in each package lists the files that broke the rule on 2026-11-30, each with how many
 * components, which only falls (`internal/ledger.ts`, compared with the ledger where the branch left main); a file not
 * listed is refused for its first place. A file's line comes off in the commit that names its props.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { unreadSentence } from "./internal/budget.ts"
import { isTest } from "./internal/idiomsCode.ts"
import type { Ledger } from "./internal/ledger.ts"
import {
  Standing,
  ledgerAgainst,
  ledgerFiles,
  ledgerShard,
  readLedger,
  standingOf,
  standingWords
} from "./internal/ledger.ts"
import { codeFiles, ledgerLawCases, standingFindingFields, unreadFindingCase } from "./internal/listed.ts"
import { PropsFault, propsNameOf, readPropsTypes } from "./internal/propsTypesCode.ts"
import type { UiPackage } from "./internal/uiPackages.ts"
import { isVendoredUi, uiPackages } from "./internal/uiPackages.ts"

const $I = $RepoCliId.create("commands/Laws/PropsTypes.rules")

/** The ledger's file, from the root. */
export const propsTypesLedger = ledgerShard("props-types")

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/building-screens.md"

/**
 * Where a UI package's source is, from the root: an app's `src/web/` (its UI folder already), a package's `src/`.
 *
 * @example sourceOf(UiPackage.make({ dir: "packages/review/", layer: "review", folder: "packages/review/" })) // "packages/review/src/"
 */
export const sourceOf = (ui: UiPackage): string => (ui.layer === "app" ? ui.folder : `${ui.folder}src/`)

/**
 * Whether the law reads a file, from the root: a `.tsx` in one of `sources`, not a test, not vendored.
 *
 * @example isPropsTypesFile(["packages/review/src/"])("packages/review/src/Region/ReviewRegion.component.tsx") // true
 */
export const isPropsTypesFile =
  (sources: ReadonlyArray<string>) =>
  (file: string): boolean =>
    Str.endsWith(".tsx")(file) &&
    A.some(sources, (source) => Str.startsWith(source)(file)) &&
    !isTest(file) &&
    !isVendoredUi(file)

/**
 * What `laws props-types` finds: nothing; a refusal and each place, with its component and fault; a listed file whose
 * number moved; what the ledger says; and a file it could not read.
 *
 * @category schemas
 */
export const PropsTypesFinding = S.TaggedUnion({
  Clean: {
    listed: S.Int.pipe(
      S.annotateKey({ description: "How many files the ledger still lists, each holding its number of places" })
    )
  },
  ...ledgerLawCases,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    component: S.String.pipe(
      S.annotateKey({ description: "The exported component, by the name it is declared under" })
    ),
    fault: PropsFault.pipe(S.annotateKey({ description: "What is wrong with its props type" })),
    written: S.String.pipe(S.annotateKey({ description: "Its props type, as written" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of places moved" })),
    grew: S.Boolean.pipe(
      S.annotateKey({ description: "Whether its number rose above the ledger's, which is a new place" })
    ),
    ...standingFindingFields()
  },
  Unread: unreadFindingCase()
}).pipe(
  $I.annoteSchema("PropsTypesFinding", {
    description: "Every exported component takes <Component>Props declared in its file, or a refusal and each place"
  })
)

/**
 * The decoded value of `PropsTypesFinding`.
 *
 * @category models
 */
export type PropsTypesFinding = typeof PropsTypesFinding.Type

/**
 * The encoded value of `PropsTypesFinding`, written out.
 *
 * @category models
 */
export declare namespace PropsTypesFinding {
  export type Encoded =
    | { readonly _tag: "Clean"; readonly listed: number }
    | { readonly _tag: "Refused"; readonly broken: boolean }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | {
        readonly _tag: "At"
        readonly place: string
        readonly component: string
        readonly fault: PropsFault.Encoded
        readonly written: string
      }
    | { readonly _tag: "Standing"; readonly file: string; readonly grew: boolean; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/** A type as written, on one line and cut at 60 characters, as a sentence quotes it. */
const quoted = (written: string): string => {
  const one = Str.trim(Str.replaceAll(/\s+/g, " ")(written))
  return Str.length(one) > 60 ? `${Str.takeLeft(one, 57)}...` : one
}

/** Whether a type as written names `name` itself (`PanelProps & { … }`, `Readonly<PanelProps>`): an alias of it would refer to itself. */
const mentions = ({ name, written }: { readonly name: string; readonly written: string }): boolean =>
  A.contains(Str.split(/[^A-Za-z0-9_$]+/)(written), name)

/** What a place breaks, and what to write instead. */
const insteadOf = ({
  component,
  fault,
  written
}: {
  readonly component: string
  readonly fault: PropsFault
  readonly written: string
}): string => {
  const name = propsNameOf(component)
  const write = `and write ${name} on its first parameter; see ${standard}`
  // A type built on <Component>Props cannot be aliased as <Component>Props: the alias would refer to itself.
  const folded = `${component} takes ${quoted(written)}, a type built on ${name}: write what it adds in the declaration of ${name} in this file (or give the base type another name), so its first parameter is ${name} alone; see ${standard}`
  switch (fault) {
    case "inline":
      return `${component} takes its props as an inline type: declare type ${name} = { ... } (or interface ${name}) in this file, exported or not, ${write}`
    case "written":
      return mentions({ name, written })
        ? folded
        : `${component} takes its props as ${quoted(written)}: declare type ${name} = ${quoted(written)} in this file, exported or not, ${write}`
    case "misnamed":
      return mentions({ name, written })
        ? folded
        : `${component} takes ${quoted(written)}, a type of another name: its props type is named for it, ${name}, declared in this file (type ${name} = ${quoted(written)} where a type is shared), ${write}`
    case "elsewhere":
      return `${component} takes ${name}, which another file declares: declare ${name} in this file, exported or not, and import nothing for it; see ${standard}`
    case "anonymous":
      return `the default export is a component with no name, so its props type ${quoted(written)} has none to take: name it and its props (export default function Panel(props: PanelProps), with type PanelProps declared in this file); see ${standard}`
  }
}

const notRead = `every .tsx of a UI package's src/ and an app's src/web/ is read but tests and the kit's vendored folders; the files in ${propsTypesLedger} are listed`

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const propsTypesSentence: (finding: PropsTypesFinding) => Line = PropsTypesFinding.match({
  // While the ledger lists a file, its places are still there: the sentence says how many files hold them.
  Clean: ({ listed }) =>
    out(
      listed === 0
        ? `props-types:check OK  every exported component takes <Component>Props, declared in its file (${notRead})`
        : `props-types:check OK  no new exported component takes props of another type: ${propsTypesLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
    ),
  Refused: ({ broken }) =>
    broken
      ? err(
          `props-types:check FAIL  an exported component takes props that are not <Component>Props declared in its file. Write what each line says (${notRead}):`
        )
      : err(`props-types:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  At: (at) => err(`${at.place}  ${insteadOf(at)}`),
  Standing: ({ file, words }) => err(`${file}  ${words}`),
  Ledger: ({ said }) => err(said),
  Unread: ({ place, why }) => err(`${place}  ${why}`)
})

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<PropsTypesFinding>
  readonly listed: number
}): ReadonlyArray<PropsTypesFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        PropsTypesFinding.cases.Refused.make({
          broken: A.some(
            input.problems,
            (problem) =>
              PropsTypesFinding.guards.At(problem) || (PropsTypesFinding.guards.Standing(problem) && problem.grew)
          )
        })
      )
    : A.of(PropsTypesFinding.cases.Clean.make({ listed: input.listed }))

/** What one file's places say against the ledger: its places when it is not listed, else how its number moved. */
const againstLedger =
  (ledger: Ledger) => (at: { readonly file: string; readonly found: ReadonlyArray<PropsTypesFinding> }) =>
    O.match(standingOf(ledger, { file: at.file, now: A.length(at.found) }), {
      onNone: () => at.found,
      onSome: (standing) =>
        O.match(standingWords(standing, propsTypesLedger), {
          onNone: () => A.empty<PropsTypesFinding>(),
          // A file that gained a place shows them all, so the new one is found among them.
          onSome: (words) => {
            const grew = Standing.$is("Grew")(standing)
            const said = PropsTypesFinding.cases.Standing.make({ file: at.file, words, grew })
            return grew ? A.prepend(at.found, said) : A.of<PropsTypesFinding>(said)
          }
        })
    })

/** The places in one file, each as a finding at its line, or why it was not read. */
const placesIn = Effect.fn("PropsTypes.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<PropsTypesFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(repo.join(repo.root, file))
  const read = readPropsTypes({ file, source })
  return O.match(read.unread, {
    onNone: () =>
      A.map(read.found, ({ component, fault, line, written }) =>
        PropsTypesFinding.cases.At.make({ place: `${file}:${line}`, component, fault, written })
      ),
    onSome: ({ line, unread }) =>
      A.of<PropsTypesFinding>(
        PropsTypesFinding.cases.Unread.make({ place: `${file}:${line}`, why: unreadSentence(unread) })
      )
  })
})

/**
 * Reads every `.tsx` file of the UI packages' source git would commit, from the repository's root, and holds what it
 * finds to the ledger.
 *
 * @category rules
 */
export const propsTypes = Effect.fn("PropsTypes.propsTypes")(function* (): Effect.fn.Return<
  ReadonlyArray<PropsTypesFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(propsTypesLedger)
  if (Result.isFailure(ledger)) {
    return A.make(
      PropsTypesFinding.cases.Refused.make({ broken: false }),
      PropsTypesFinding.cases.Ledger.make({ said: ledger.failure })
    )
  }
  const ui = yield* uiPackages()
  const sources = A.map(ui, sourceOf)
  const listed = yield* codeFiles(isPropsTypesFile(sources))
  if (Result.isFailure(listed)) {
    return A.make(
      PropsTypesFinding.cases.Refused.make({ broken: false }),
      PropsTypesFinding.cases.Unlisted.make({ why: listed.failure })
    )
  }
  const files = listed.success
  const found = yield* Effect.forEach(
    files,
    (file) => Effect.map(placesIn(file), (places) => ({ file, found: places })),
    { concurrency: 16 }
  )
  // A file the law could not read says only that: its places are unknown, so it is never held to the ledger, where it
  // would read as clean and be told to take its line off, which the ledger cannot give back.
  const held = A.flatMap(found, ({ file, found: places }) =>
    A.some(places, PropsTypesFinding.guards.Unread) ? places : againstLedger(ledger.success)({ file, found: places })
  )
  const against = yield* ledgerAgainst({ path: propsTypesLedger, now: ledger.success, files })
  return answered({
    problems: A.appendAll(
      A.map(against, (said) => PropsTypesFinding.cases.Ledger.make({ said })),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success))
  })
})
