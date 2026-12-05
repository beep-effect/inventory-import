/**
 * A prop named `on<X>` is a function, never an atom; a prop that takes an atom is named for the atom. A name that
 * starts `on` tells the caller the component calls it when something happens; a prop that hands the component an atom
 * to write is a value, and is named for that value.
 *
 * **Details**
 *
 * The law reads the source of every UI package (`internal/uiPackages.ts`): a package's `src/`, an app's `src/web/`;
 * its tests and the kit's vendored folders are left out. Which props it reads, which types pass, and what it cannot
 * see are in `internal/eventPropsCode.ts`. Each refused prop is one place.
 *
 * `ledgers/event-props.json`, in each package: the files that held places when the law came, each with how many, which
 * only falls (`internal/ledger.ts`, compared with the ledger where the branch left main); a file not listed is refused
 * for its first place. No package holds one now: the review region's `onState` and `onAct` became `keepState` and
 * `keepAct`. The law has no exception.
 *
 * "Every file git would commit" is git's answer, so this asks git, and fails when git does not answer.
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
import { EventPropKind, readEventProps } from "./internal/eventPropsCode.ts"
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
export const eventPropsLedger = ledgerShard("event-props")

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/building-screens.md"

/**
 * Whether the law reads a file, from the root: a UI file (`isUiFile`, the vendored folders left out) in a package's
 * `src/` or an app's `src/web/`, and not a test.
 *
 * **Example** (Checking the event props of a review component)
 *
 * ```ts
 * import { UiPackage } from "./internal/uiPackages.ts"
 * import { eventPropsRead } from "./EventProps.check.ts"
 *
 * const ui = UiPackage.make({ dir: "packages/review/", layer: "review", folder: "packages/review/" })
 * eventPropsRead([ui])("packages/review/src/Region/ReviewRegion.component.tsx") // => true
 * ```
 *
 * @category predicates
 */
export const eventPropsRead =
  (packages: ReadonlyArray<UiPackage>) =>
  (file: string): boolean =>
    isUiFile(file, packages) &&
    !isTest(file) &&
    !Str.endsWith(".d.ts")(file) &&
    A.some(packages, (ui) => Str.startsWith(sourceRootOf(ui))(file))

/**
 * Every prop named on<X> is a function, or a refusal and each one that is not
 *
 * **Details**
 *
 * What `laws event-props` finds: nothing; a refusal and each prop, with what it is; a listed file whose number moved;
 * what the ledger says; and a file it could not read.
 *
 * @category models
 */
export const EventPropsFinding = S.TaggedUnion({
  Clean: {
    listed: S.Int.pipe(
      S.annotateKey({ description: "How many files the ledger still lists, each holding its number of places" })
    )
  },
  ...ledgerLawCases,
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    prop: S.String.pipe(S.annotateKey({ description: "The prop's name, as written" })),
    kind: EventPropKind.pipe(S.annotateKey({ description: "What it is: an atom, or another type" })),
    written: S.String.pipe(S.annotateKey({ description: "Its declared type, as written, on one line" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of places moved" })),
    standing: Standing.pipe(S.annotateKey({ description: "How its number stands against the ledger's" })),
    ...standingFindingFields()
  },
  Unread: unreadFindingCase()
}).pipe(
  $I.annotate("EventPropsFinding", {
    description: "Every prop named on<X> is a function, or a refusal and each one that is not"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    eventPropsSentence: schema.match({
      // While the ledger lists a file, its places are still there: the sentence says how many files hold them.
      Clean: ({ listed }) =>
        out(
          listed === 0
            ? `event-props:check OK  every prop named on<X> is a function (${notRead})`
            : `event-props:check OK  no new prop named on<X> that is not a function: ${eventPropsLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
        ),
      Broken: () =>
        err(
          `event-props:check FAIL  a prop named on<X> is not a function. Write what each line says instead (${notRead}):`
        ),
      Unheld: () => err(`event-props:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      At: ({ kind, place, prop, written }) => err(`${place}  ${insteadOf({ prop, kind, written })}`),
      Standing: ({ file, words }) => err(`${file}  ${words}`),
      Ledger: ({ said }) => err(said),
      Unread: ({ place, why }) => err(`${place}  ${why}`)
    })
  }))
)

export type EventPropsFinding = typeof EventPropsFinding.Type

export declare namespace EventPropsFinding {
  /**
   * The encoded form accepted by the `EventPropsFinding` schema.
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
        readonly prop: string
        readonly kind: EventPropKind.Encoded
        readonly written: string
      }
    | { readonly _tag: "Standing"; readonly file: string; readonly standing: Standing.Encoded; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/** What each kind of prop is, and what to write instead. */
const insteadOf = (at: { readonly prop: string; readonly kind: EventPropKind; readonly written: string }): string =>
  EventPropKind.match(at.kind, {
    Atom: () =>
      `the prop ${at.prop} takes an atom (${at.written}), and a prop named on<X> is a function the component calls when something happens: name the prop for the atom it takes, or give it a function type; see ${standard}`,
    NotFunction: () =>
      `the prop ${at.prop} is not a function (${at.written}), and a prop named on<X> is a function the component calls when something happens: give it a function type ((…) => void), or name it for the value it holds; see ${standard}`
  })

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `the source of every UI package is read (a package's src/, an app's src/web/), its tests and the kit's vendored folders left out; the files in ${eventPropsLedger} are listed`

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<EventPropsFinding>
  readonly listed: number
}): ReadonlyArray<EventPropsFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        A.some(
          input.problems,
          (problem) =>
            EventPropsFinding.guards.At(problem) ||
            (EventPropsFinding.guards.Standing(problem) && Standing.guards.Grew(problem.standing))
        )
          ? EventPropsFinding.cases.Broken.make({})
          : EventPropsFinding.cases.Unheld.make({})
      )
    : A.of(EventPropsFinding.cases.Clean.make({ listed: input.listed }))

/** What one file's places say against the ledger: its places when it is not listed, else how its number moved. */
const againstLedger =
  (ledger: Ledger) => (at: { readonly file: string; readonly found: ReadonlyArray<EventPropsFinding> }) =>
    O.match(standingOf(ledger, { file: at.file, now: A.length(at.found) }), {
      onNone: () => at.found,
      onSome: (standing) =>
        O.match(standingWords(standing, eventPropsLedger), {
          onNone: () => A.empty<EventPropsFinding>(),
          // A file that gained a place shows them all, so the new one is found among them.
          onSome: (words) => {
            const said = EventPropsFinding.cases.Standing.make({ file: at.file, words, standing })
            return Standing.guards.Grew(standing) ? A.prepend(at.found, said) : A.of<EventPropsFinding>(said)
          }
        })
    })

/** The places in one file, each as a finding at its line, or why it was not read. */
const placesIn = Effect.fn("EventProps.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<EventPropsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const read = readEventProps({ file, source: yield* repo.text(repo.join(repo.root, file)) })
  return LawRead.$match(read, {
    Read: ({ found }) =>
      A.map(found, ({ kind, line, prop, written }) =>
        EventPropsFinding.cases.At.make({ place: `${file}:${line}`, prop, kind, written })
      ),
    Stopped: ({ line, unread }) =>
      A.of<EventPropsFinding>(
        EventPropsFinding.cases.Unread.make({ place: `${file}:${line}`, why: Unread.unreadSentence(unread) })
      )
  })
})

/**
 * Reads the source of every UI package, from the repository's root, and holds what it finds to the ledger.
 *
 * @category programs
 */
export const eventProps = Effect.fn("EventProps.eventProps")(function* (): Effect.fn.Return<
  ReadonlyArray<EventPropsFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(eventPropsLedger)
  if (Result.isFailure(ledger)) {
    return A.make(
      EventPropsFinding.cases.Unheld.make({}),
      EventPropsFinding.cases.Ledger.make({ said: ledger.failure })
    )
  }
  const packages = yield* uiPackages()
  const listed = yield* codeFiles(eventPropsRead(packages))
  if (Result.isFailure(listed)) {
    return A.make(
      EventPropsFinding.cases.Unheld.make({}),
      EventPropsFinding.cases.Unlisted.make({ why: listed.failure })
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
    A.some(places, EventPropsFinding.guards.Unread) ? places : againstLedger(ledger.success)({ file, found: places })
  )
  const against = yield* ledgerAgainst({ path: eventPropsLedger, now: ledger.success, files })
  return answered({
    problems: A.appendAll(
      A.map(against, (said) => EventPropsFinding.cases.Ledger.make({ said })),
      held
    ),
    listed: A.length(ledgerFiles(ledger.success))
  })
})
