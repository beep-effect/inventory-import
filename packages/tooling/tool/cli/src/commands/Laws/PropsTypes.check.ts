/**
 * Checks that each exported UI component taking props declares its own named props type in the same file.
 * For example, a generic `ListTable` can take `ListTableProps<Row>` declared as a type alias or interface.
 *
 * **Details**
 *
 * A component without parameters needs no props declaration. A default export taking props needs a component
 * name so the checker can match its props type. Inline, differently named and imported props types are refused.
 * The check reads TSX in UI packages and the app's browser code, including internal components. Tests and
 * vendored kit files are excluded. Each package's ledger counts outstanding components by file and permits
 * that count to fall as components adopt their own props types.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { collapsedLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import type { RewriteDraft } from "../Fix/Fix.schema.ts"
import { LawRead, Unread } from "./internal/budget.ts"
import { isTest } from "./internal/idiomsCode.ts"
import { Standing, ledgerAgainst, ledgerFiles, ledgerShard, readLedger } from "./internal/ledger.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import {
  codeFiles,
  heldFindings,
  ledgerFindingLines,
  ledgerLawCases,
  listedPlaces,
  standingFindingFields,
  unreadFindingCase
} from "./internal/listed.ts"
import { PropsFault, propsNameOf, propsTypesIn, readPropsTypes } from "./internal/propsTypesCode.ts"
import { propsTypesRewrites } from "./internal/propsTypesFix.ts"
import type { Node } from "./internal/tryCode.ts"
import { isScratchSource, isVendoredUi, sourceRootOf, uiPackages, vendoredFolders } from "./internal/uiPackages.ts"

/**
 * The ledger's file, from the root.
 *
 * @category constants
 */
export const propsTypesLedger = ledgerShard("props-types")

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/building-screens.md"

/**
 * Whether the law reads a `.tsx` in scratchpad experiment source or one of `sources`. The law excludes tests
 * and the kit's vendored folders.
 *
 * **Example** (Selecting a component for props analysis)
 *
 * ```ts
 * import { isPropsTypesFile } from "./PropsTypes.check.ts"
 *
 * isPropsTypesFile(["packages/review/src/"])("packages/review/src/Region/ReviewRegion.component.tsx") // => true
 * ```
 *
 * @category predicates
 */
export const isPropsTypesFile =
  (sources: ReadonlyArray<string>) =>
  (file: string): boolean =>
    Str.endsWith(".tsx")(file) &&
    (isScratchSource(file) || A.some(sources, (source) => Str.startsWith(source)(file))) &&
    !isTest(file) &&
    !isVendoredUi(file)

/** The offsets of the refused components' props types in a parsed module, by the law's own reading. */
const refusedTypes = (input: { readonly program: Node; readonly source: string }): ReadonlyArray<number> =>
  A.flatMap(propsTypesIn(input), (found) =>
    pipe(
      found.read.propsNode,
      O.toArray,
      A.map((type) => type.start)
    )
  )

/**
 * The law as the safe fixes read it: its places by offset, and its fix (`propsTypesRewrites`).
 *
 * **Details**
 *
 * Its run over the tree is `propsTypes`, which holds the places to the ledger; this spec is what the runner of the
 * safe fixes is given. Its files are the ones `isPropsTypesFile` takes, so `readsUi` is given the UI packages' source
 * roots (`scopedToUi`); until then it reads only scratchpad experiment source (`isScratchSource`).
 *
 * **Example** (Reading no UI package file until the UI packages are known)
 *
 * ```ts
 * import { propsTypesSpec } from "./PropsTypes.check.ts"
 * import { readsFileOf } from "./internal/listed.ts"
 *
 * readsFileOf(propsTypesSpec, { file: "packages/review/src/Region/Panel.component.tsx", hashedKit: [] }) // => false
 * ```
 *
 * @category constants
 */
export const propsTypesSpec: ListedSpec = {
  check: "props-types:check",
  rule: "every exported component takes <Component>Props, declared in its file",
  instead: `an exported component whose first parameter's type is not <Component>Props declared in its file: declare type <Component>Props = { ... } (or an interface) in this file, exported or not, and write it on its first parameter; see ${standard}`,
  ledger: O.some(propsTypesLedger),
  leftOut: vendoredFolders,
  leavesHashedKit: false,
  readsFile: isPropsTypesFile([]),
  readsUi: isPropsTypesFile,
  offsets: dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> =>
    refusedTypes({ program, source: read.source })
  ),
  fix: dual(2, (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
    propsTypesRewrites({ program, read })
  ),
  exceptions: []
}

/**
 * Every exported component takes <Component>Props declared in its file, or a refusal and each place
 *
 * **Details**
 *
 * What `laws props-types` finds: nothing; a refusal and each place, with its component and fault; a listed file whose
 * number moved; what the ledger says; and a file it could not read.
 *
 * @category models
 */
export const PropsTypesFinding = S.TaggedUnion({
  Clean: listedPlaces,
  ...ledgerLawCases,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    component: S.String.pipe(
      S.annotateKey({ description: "The exported component, by the name it is declared under" })
    ),
    fault: PropsFault.pipe(S.annotateKey({ description: "What is wrong with its props type" })),
    written: S.String.pipe(S.annotateKey({ description: "Its props type, as written" }))
  },
  Standing: standingFindingFields(),
  Unread: unreadFindingCase()
}).pipe(
  $I.annotate("PropsTypesFinding", {
    description: "Every exported component takes <Component>Props declared in its file, or a refusal and each place"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    propsTypesSentence: schema.match({
      // While the ledger lists a file, its places are still there: the sentence says how many files hold them.
      Clean: ({ listed }) =>
        out(
          listed === 0
            ? `props-types:check OK  every exported component takes <Component>Props, declared in its file (${notRead})`
            : `props-types:check OK  no new exported component takes props of another type: ${propsTypesLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
        ),
      Broken: () =>
        err(
          `props-types:check FAIL  an exported component takes props that are not <Component>Props declared in its file. Write what each line says (${notRead}):`
        ),
      Unheld: () => err(`props-types:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      At: (at) => err(`${at.place}  ${insteadOf(at)}`),
      ...ledgerFindingLines
    })
  }))
)

export type PropsTypesFinding = typeof PropsTypesFinding.Type

export declare namespace PropsTypesFinding {
  /**
   * The encoded form accepted by the `PropsTypesFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Clean"; readonly listed: number }
    | { readonly _tag: "Broken" }
    | { readonly _tag: "Unheld" }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | {
        readonly _tag: "At"
        readonly place: string
        readonly component: string
        readonly fault: PropsFault.Encoded
        readonly written: string
      }
    | { readonly _tag: "Standing"; readonly file: string; readonly standing: Standing.Encoded; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/** A type as written, on one line and cut at 60 characters, as a sentence quotes it. */
const quoted = (written: string): string => {
  const one = collapsedLine(written)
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
  return PropsFault.match(fault, {
    Inline: () =>
      `${component} takes its props as an inline type: declare type ${name} = { ... } (or interface ${name}) in this file, exported or not, ${write}`,
    Written: () =>
      mentions({ name, written })
        ? folded
        : `${component} takes its props as ${quoted(written)}: declare type ${name} = ${quoted(written)} in this file, exported or not, ${write}`,
    Misnamed: () =>
      mentions({ name, written })
        ? folded
        : `${component} takes ${quoted(written)}, a type of another name: its props type is named for it, ${name}, declared in this file (type ${name} = ${quoted(written)} where a type is shared), ${write}`,
    Elsewhere: () =>
      `${component} takes ${name}, which another file declares: declare ${name} in this file, exported or not, and import nothing for it; see ${standard}`,
    Anonymous: () =>
      `the default export is a component with no name, so its props type ${quoted(written)} has none to take: name it and its props (export default function Panel(props: PanelProps), with type PanelProps declared in this file); see ${standard}`
  })
}

const notRead = `.tsx files in UI package source and scratchpad experiment source are read but tests and the kit's vendored folders; the files in ${propsTypesLedger} are listed`

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<PropsTypesFinding>
  readonly listed: number
}): ReadonlyArray<PropsTypesFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        A.some(
          input.problems,
          (problem) =>
            PropsTypesFinding.guards.At(problem) ||
            (PropsTypesFinding.guards.Standing(problem) && Standing.guards.Grew(problem.standing))
        )
          ? PropsTypesFinding.cases.Broken.make({})
          : PropsTypesFinding.cases.Unheld.make({})
      )
    : A.of(PropsTypesFinding.cases.Clean.make({ listed: input.listed }))

/** The places in one file, each as a finding at its line, or why it was not read. */
const placesIn = Effect.fn("PropsTypes.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<PropsTypesFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(repo.join(repo.root, file))
  const read = readPropsTypes({ file, source })
  return LawRead.$match(read, {
    Read: ({ found }) =>
      A.map(found, ({ component, fault, line, written }) =>
        PropsTypesFinding.cases.At.make({ place: `${file}:${line}`, component, fault, written })
      ),
    Stopped: ({ line, unread }) =>
      A.of<PropsTypesFinding>(
        PropsTypesFinding.cases.Unread.make({ place: `${file}:${line}`, why: Unread.unreadSentence(unread) })
      )
  })
})

/**
 * Reads every `.tsx` file of the UI packages' source git would commit, from the repository's root, and holds what it
 * finds to the ledger.
 *
 * @category programs
 */
export const propsTypes = Effect.fn("PropsTypes.propsTypes")(function* (): Effect.fn.Return<
  ReadonlyArray<PropsTypesFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(propsTypesLedger)
  if (Result.isFailure(ledger)) {
    return A.make(
      PropsTypesFinding.cases.Unheld.make({}),
      PropsTypesFinding.cases.Ledger.make({ said: ledger.failure })
    )
  }
  const ui = yield* uiPackages()
  const sources = A.map(ui, sourceRootOf)
  const listed = yield* codeFiles(isPropsTypesFile(sources))
  if (Result.isFailure(listed)) {
    return A.make(
      PropsTypesFinding.cases.Unheld.make({}),
      PropsTypesFinding.cases.Unlisted.make({ why: listed.failure })
    )
  }
  const files = listed.success
  const held = yield* heldFindings({
    files,
    ledger: ledger.success,
    path: propsTypesLedger,
    read: placesIn,
    isUnread: PropsTypesFinding.guards.Unread,
    report: (at) => PropsTypesFinding.cases.Standing.make(at)
  })
  const against = yield* ledgerAgainst({ path: propsTypesLedger, now: ledger.success, files })
  return answered({
    problems: A.appendAll(
      A.map(against, (said) => PropsTypesFinding.cases.Ledger.make({ said })),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success))
  })
})
