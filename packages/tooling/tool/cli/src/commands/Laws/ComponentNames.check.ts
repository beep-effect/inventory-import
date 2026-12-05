/**
 * A screen declares one component, named for its stem, and every component a component file exports starts with its
 * stem (`docs/standards/building-screens.md`): a screen file holds one component; a house compound component is
 * spelled flat; a lazyScreen constant, and a component declared inside a screen's component, is a second component;
 * every capitalised function at the top of a UI .tsx is a component; a skeleton is held by its name, not a slot, and
 * a screen's skeleton is a component file named for the screen. `ItemsPage.screen.tsx`
 * declares `ItemsPage` and nothing else, at any depth; `PageHeader.component.tsx` exports `PageHeader`,
 * `PageHeaderContent` and `PageHeaderSkeleton`. A component's skeleton is `<Component>Skeleton` in that component's
 * file; a screen's is `<Screen>Skeleton.component.tsx` in the screen's module, exporting `<Screen>Skeleton`.
 *
 * **Details**
 *
 * What is read: every `.screen.tsx` and `.component.tsx` git would commit in a UI package's `src/` and in an app's
 * `src/web/` (`internal/uiPackages.ts`, the one answer to which files are UI), `internal/` included; not a test
 * (`isTest`), and not the kit's vendored folders. A `.tsx` of no such ending (the app's entry, a file under
 * `internal/` with no ending) is not read: which ending a file takes is `laws block-files`'. Which components a
 * file declares is the one finder's answer (`internal/uiComponentsCode.ts`): at the top of the module, and in a screen
 * at every depth too, where only a declared function component counts; what one file breaks, and what that reading
 * does not see, is in `internal/componentNamesCode.ts`.
 *
 * `ledgers/component-names.json` in each package lists the files that broke the rule when the law came, each with how
 * many components, which only falls (`internal/ledger.ts`, compared with the ledger where the branch left main); a file
 * not listed is refused for its first place. A file's line comes off in the commit that moves or renames its last one.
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
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { LawRead, Unread } from "./internal/budget.ts"
import { ComponentNamesAt, NameFault, namedFileOf, readComponentNames } from "./internal/componentNamesCode.ts"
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
import type { UiPackage } from "./internal/uiPackages.ts"
import { isUiFile, sourceRootOf, uiPackages } from "./internal/uiPackages.ts"

/**
 * The ledger's file, from the root.
 *
 * @category constants
 */
export const componentNamesLedger = ledgerShard("component-names")

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/building-screens.md"

/**
 * Whether the law reads a file, from the root: a `.screen.tsx` or `.component.tsx` that is a UI file (`isUiFile`, the
 * vendored folders left out) in a package's `src/` or an app's `src/web/`, and not a test.
 *
 * **Example** (Checking the name of a catalog screen)
 *
 * ```ts
 * import { UiPackage } from "./internal/uiPackages.ts"
 * import { componentNamesRead } from "./ComponentNames.check.ts"
 *
 * const ui = UiPackage.make({ dir: "packages/catalog/web/", layer: "web", folder: "packages/catalog/web/" })
 * componentNamesRead([ui])("packages/catalog/web/src/ItemsPage.screen.tsx") // => true
 * ```
 *
 * @category predicates
 */
export const componentNamesRead =
  (packages: ReadonlyArray<UiPackage>) =>
  (file: string): boolean =>
    O.isSome(namedFileOf(file)) &&
    isUiFile(file, packages) &&
    !isTest(file) &&
    A.some(packages, (ui) => Str.startsWith(sourceRootOf(ui))(file))

/**
 * A screen declares one component named for its stem and a component file's exports start with its stem, or a refusal and each place
 *
 * **Details**
 *
 * What `laws component-names` finds: nothing; a refusal and each place, with its component and fault; a listed file
 * whose number moved; what the ledger says; and a file it could not read.
 *
 * @category models
 */
export const ComponentNamesFinding = S.TaggedUnion({
  Clean: {
    listed: S.Int.pipe(
      S.annotateKey({ description: "How many files the ledger still lists, each holding its number of places" })
    )
  },
  ...ledgerLawCases,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    stem: S.String.pipe(S.annotateKey({ description: "The file's stem, the name its components are held to" })),
    component: S.String.pipe(
      S.annotateKey({ description: "The name at fault, as declared or exported; empty for a component with none" })
    ),
    fault: NameFault.pipe(S.annotateKey({ description: "What is wrong with its name, for its file" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of places moved" })),
    standing: Standing.pipe(S.annotateKey({ description: "How its number stands against the ledger's" })),
    ...standingFindingFields()
  },
  Unread: unreadFindingCase()
}).pipe(
  $I.annotate("ComponentNamesFinding", {
    description:
      "A screen declares one component named for its stem and a component file's exports start with its stem, or a refusal and each place"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    componentNamesSentence: schema.match({
      // While the ledger lists a file, its places are still there: the sentence says how many files hold them.
      Clean: ({ listed }) =>
        out(
          listed === 0
            ? `component-names:check OK  every screen declares one component, named for its file, and every component a component file exports starts with its stem (${notRead})`
            : `component-names:check OK  no new component is named against its file: ${componentNamesLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
        ),
      Broken: () =>
        err(
          `component-names:check FAIL  a screen declares a second component or one not named for its file, or a component file exports a component that does not start with its stem. Write what each line says (${notRead}):`
        ),
      Unheld: () => err(`component-names:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      At: (at) => err(`${at.place}  ${insteadOf(at)}`),
      Standing: ({ file, words }) => err(`${file}  ${words}`),
      Ledger: ({ said }) => err(said),
      Unread: ({ place, why }) => err(`${place}  ${why}`)
    })
  }))
)

export type ComponentNamesFinding = typeof ComponentNamesFinding.Type

export declare namespace ComponentNamesFinding {
  /**
   * The encoded form accepted by the `ComponentNamesFinding` schema.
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
        readonly stem: string
        readonly component: string
        readonly fault: NameFault.Encoded
      }
    | { readonly _tag: "Standing"; readonly file: string; readonly standing: Standing.Encoded; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/**
 * Where a skeleton goes, from its name: one named for the screen it sits in (`<stem>Skeleton` in `<stem>.screen.tsx`)
 * stands in for that screen; any other may stand in for a component or a screen, which its name alone does not say, so
 * both homes are given and the person chooses.
 */
const skeletonHome = ({ component, screen }: { readonly component: string; readonly screen: O.Option<string> }) =>
  O.exists(screen, (stem) => component === `${stem}Skeleton`)
    ? `${component} stands in for the screen, and a screen's skeleton is a component file of its own in the screen's module, named for the screen: move it to ${component}.component.tsx there, exporting ${component}`
    : `a skeleton that stands in for a component is <Component>Skeleton in that component's file (PageHeaderSkeleton in PageHeader.component.tsx), and one that stands in for a screen is a component file of its own in the screen's module, named for the screen (ReviewStepSkeleton.component.tsx exports ReviewStepSkeleton): move ${component} to the one it stands in for`

/** What a place breaks, and what to write instead. */
const insteadOf = ({
  component,
  fault,
  stem
}: {
  readonly component: string
  readonly fault: NameFault
  readonly stem: string
}): string => {
  const see = `see ${standard}`
  const isSkeleton = Str.endsWith("Skeleton")(component)
  return NameFault.match(fault, {
    Second: () =>
      isSkeleton
        ? `${component} is a skeleton, a second component in the screen: a .screen.tsx declares one component, ${stem}. ${skeletonHome({ component, screen: O.some(stem) })}; ${see}`
        : `${component} is a second component in the screen: a .screen.tsx declares one component, ${stem}, so move ${component} to a .component.tsx of its module and name it for that file's stem (a helper that is no component is named in lower case); ${see}`,
    Nested: () =>
      isSkeleton
        ? `${component} is a skeleton declared inside a function of the screen, so it is a second component, made anew on every draw: a .screen.tsx declares one component, ${stem}. ${skeletonHome({ component, screen: O.some(stem) })}; ${see}`
        : `${component} is a component declared inside a function of the screen, so it is a second component, made anew on every draw, which loses its state: a .screen.tsx declares one component, ${stem}, so move ${component} to the top of ${component}.component.tsx in the screen's module and import it from there (a helper that is no component is named in lower case); ${see}`,
    Constant: () =>
      `${component} is a constant the screen draws as JSX, so it is a second component: a .screen.tsx declares ${stem} alone, so draw a component by the name it is imported under, and one loaded lazily through a component that takes it as a prop (LazyScreen, goals/ui-grammar step 12), never through a constant of the screen's; ${see}`,
    Unnamed: () =>
      Str.isEmpty(component)
        ? `the screen's component is a default export with no name: name it ${stem}, for its file; ${see}`
        : `${component} is the screen's one component, but a screen's component is named for its file: name it ${stem}, and export it under that name alone, or name the file ${component}.screen.tsx; ${see}`,
    Missing: () => `the screen declares no component: a .screen.tsx declares one, named for its file, ${stem}; ${see}`,
    Prefix: () =>
      Str.isEmpty(component)
        ? `the default export is a component with no name: name it ${stem}, or a name that starts with ${stem}; ${see}`
        : isSkeleton
          ? `${component} is a skeleton exported from ${stem}.component.tsx, whose exported components each start with ${stem}: ${skeletonHome({ component, screen: O.none() })}; ${see}`
          : `${component} is exported from ${stem}.component.tsx, whose exported components are a compound spelled flat, each ${stem} or starting with it: name it ${stem}<Part>, or move it to a .component.tsx named for it; ${see}`
  })
}

const notRead = `every .screen.tsx and .component.tsx of a UI package's src/ and an app's src/web/ is read but tests and the kit's vendored folders; the files in ${componentNamesLedger} are listed`

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<ComponentNamesFinding>
  readonly listed: number
}): ReadonlyArray<ComponentNamesFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        A.some(
          input.problems,
          (problem) =>
            ComponentNamesFinding.guards.At(problem) ||
            (ComponentNamesFinding.guards.Standing(problem) && Standing.guards.Grew(problem.standing))
        )
          ? ComponentNamesFinding.cases.Broken.make({})
          : ComponentNamesFinding.cases.Unheld.make({})
      )
    : A.of(ComponentNamesFinding.cases.Clean.make({ listed: input.listed }))

/** What one file's places say against the ledger: its places when it is not listed, else how its number moved. */
const againstLedger =
  (ledger: Ledger) => (at: { readonly file: string; readonly found: ReadonlyArray<ComponentNamesFinding> }) =>
    O.match(standingOf(ledger, { file: at.file, now: A.length(at.found) }), {
      onNone: () => at.found,
      onSome: (standing) =>
        O.match(standingWords(standing, componentNamesLedger), {
          onNone: () => A.empty<ComponentNamesFinding>(),
          // A file that gained a place shows them all, so the new one is found among them.
          onSome: (words) => {
            const said = ComponentNamesFinding.cases.Standing.make({ file: at.file, words, standing })
            return Standing.guards.Grew(standing) ? A.prepend(at.found, said) : A.of<ComponentNamesFinding>(said)
          }
        })
    })

/** The places in one file, each as a finding at its line, or why it was not read. */
const placesIn = Effect.fn("ComponentNames.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<ComponentNamesFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(repo.join(repo.root, file))
  const read = readComponentNames({ file, source })
  return LawRead.$match(read, {
    // Only a screen or a component file is read, so its stem is there.
    Read: ({ found }) =>
      A.flatMap(O.toArray(namedFileOf(file)), ({ stem }) =>
        A.map(
          found,
          ComponentNamesAt.$match({
            // A screen with no component names none: the sentence says the stem it should declare.
            Missing: ({ line }) =>
              ComponentNamesFinding.cases.At.make({
                place: `${file}:${line}`,
                stem,
                component: "",
                fault: NameFault.Enum.Missing
              }),
            Named: ({ component, fault, line }) =>
              ComponentNamesFinding.cases.At.make({ place: `${file}:${line}`, stem, component, fault })
          })
        )
      ),
    Stopped: ({ line, unread }) =>
      A.of<ComponentNamesFinding>(
        ComponentNamesFinding.cases.Unread.make({ place: `${file}:${line}`, why: Unread.unreadSentence(unread) })
      )
  })
})

/**
 * Reads every `.screen.tsx` and `.component.tsx` of the UI packages' source git would commit, from the repository's
 * root, and holds what it finds to the ledger.
 *
 * @category programs
 */
export const componentNames = Effect.fn("ComponentNames.componentNames")(function* (): Effect.fn.Return<
  ReadonlyArray<ComponentNamesFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(componentNamesLedger)
  if (Result.isFailure(ledger)) {
    return A.make(
      ComponentNamesFinding.cases.Unheld.make({}),
      ComponentNamesFinding.cases.Ledger.make({ said: ledger.failure })
    )
  }
  const ui = yield* uiPackages()
  const listed = yield* codeFiles(componentNamesRead(ui))
  if (Result.isFailure(listed)) {
    return A.make(
      ComponentNamesFinding.cases.Unheld.make({}),
      ComponentNamesFinding.cases.Unlisted.make({ why: listed.failure })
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
    A.some(places, ComponentNamesFinding.guards.Unread)
      ? places
      : againstLedger(ledger.success)({ file, found: places })
  )
  const against = yield* ledgerAgainst({ path: componentNamesLedger, now: ledger.success, files })
  return answered({
    problems: A.appendAll(
      A.map(against, (said) => ComponentNamesFinding.cases.Ledger.make({ said })),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success))
  })
})
