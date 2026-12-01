/**
 * A prop named `on<X>` is a function, never an atom (Benjamin, 2026-11-29, explorations/module-taxonomy "four smaller
 * conventions join the ui-grammar goal": "a prop named `on<X>` is always a function; a prop that takes an atom is
 * named for the atom"; goals/ui-grammar, step 6). A name that starts `on` tells the caller the component calls it when
 * something happens; a prop that hands the component an atom to write is a value, and is named for that value.
 *
 * The law reads the source of every UI package (`internal/uiPackages.ts`): a package's `src/`, an app's `src/web/`;
 * its tests and the kit's vendored folders are left out. Which props it reads, which types pass, and what it cannot
 * see are in `internal/eventPropsCode.ts`. Each refused prop is one place.
 *
 * `ledgers/event-props.json`, in each package: the files that held places on 2026-11-30, each with how many, which only
 * falls (`internal/ledger.ts`, compared with the ledger where the branch left main); a file not listed is refused for
 * its first place. Step 10 of goals/ui-grammar renamed the review region's `onState` and `onAct` to `keepState` and
 * `keepAct` and took its line off: no package holds one now. The law has no exception.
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

import { $RepoCliId } from "@beep/identity/packages"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { unreadSentence } from "./internal/budget.ts"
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
import { isUiFile, uiPackages } from "./internal/uiPackages.ts"

const $I = $RepoCliId.create("commands/Laws/EventProps.rules")

/** The ledger's file, from the root. */
export const eventPropsLedger = ledgerShard("event-props")

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/building-screens.md"

/**
 * Whether the law reads a file, from the root: a UI file (`isUiFile`, the vendored folders left out) in a package's
 * `src/` or an app's `src/web/`, and not a test.
 *
 * @example eventPropsRead(packages)("packages/review/src/Region/ReviewRegion.component.tsx") // true
 */
export const eventPropsRead =
  (packages: ReadonlyArray<UiPackage>) =>
  (file: string): boolean =>
    isUiFile(file, packages) &&
    !isTest(file) &&
    !Str.endsWith(".d.ts")(file) &&
    A.some(packages, (ui) => Str.startsWith(ui.layer === "app" ? ui.folder : `${ui.dir}src/`)(file))

/**
 * What `laws event-props` finds: nothing; a refusal and each prop, with what it is; a listed file whose number moved;
 * what the ledger says; and a file it could not read.
 *
 * @category schemas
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
    grew: S.Boolean.pipe(
      S.annotateKey({ description: "Whether its number rose above the ledger's, which is a new place" })
    ),
    ...standingFindingFields()
  },
  Unread: unreadFindingCase()
}).pipe(
  $I.annoteSchema("EventPropsFinding", {
    description: "Every prop named on<X> is a function, or a refusal and each one that is not"
  })
)

/**
 * The decoded value of `EventPropsFinding`.
 *
 * @category models
 */
export type EventPropsFinding = typeof EventPropsFinding.Type

/**
 * The encoded value of `EventPropsFinding`, written out.
 *
 * @category models
 */
export declare namespace EventPropsFinding {
  export type Encoded =
    | { readonly _tag: "Clean"; readonly listed: number }
    | { readonly _tag: "Refused"; readonly broken: boolean }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | {
        readonly _tag: "At"
        readonly place: string
        readonly prop: string
        readonly kind: EventPropKind.Encoded
        readonly written: string
      }
    | { readonly _tag: "Standing"; readonly file: string; readonly grew: boolean; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

/** What each kind of prop is, and what to write instead. */
const insteadOf = (at: { readonly prop: string; readonly kind: EventPropKind; readonly written: string }): string => {
  switch (at.kind) {
    case "atom":
      return `the prop ${at.prop} takes an atom (${at.written}), and a prop named on<X> is a function the component calls when something happens: name the prop for the atom it takes, or give it a function type; see ${standard}`
    case "not-function":
      return `the prop ${at.prop} is not a function (${at.written}), and a prop named on<X> is a function the component calls when something happens: give it a function type ((…) => void), or name it for the value it holds; see ${standard}`
  }
}

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `the source of every UI package is read (a package's src/, an app's src/web/), its tests and the kit's vendored folders left out; the files in ${eventPropsLedger} are listed`

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const eventPropsSentence: (finding: EventPropsFinding) => Line = EventPropsFinding.match({
  // While the ledger lists a file, its places are still there: the sentence says how many files hold them.
  Clean: ({ listed }) =>
    out(
      listed === 0
        ? `event-props:check OK  every prop named on<X> is a function (${notRead})`
        : `event-props:check OK  no new prop named on<X> that is not a function: ${eventPropsLedger} still lists ${listed === 1 ? "1 file that holds one" : `${listed} files that hold one`}, each at its number (${notRead})`
    ),
  Refused: ({ broken }) =>
    broken
      ? err(
          `event-props:check FAIL  a prop named on<X> is not a function. Write what each line says instead (${notRead}):`
        )
      : err(`event-props:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  At: ({ kind, place, prop, written }) => err(`${place}  ${insteadOf({ prop, kind, written })}`),
  Standing: ({ file, words }) => err(`${file}  ${words}`),
  Ledger: ({ said }) => err(said),
  Unread: ({ place, why }) => err(`${place}  ${why}`)
})

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<EventPropsFinding>
  readonly listed: number
}): ReadonlyArray<EventPropsFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        EventPropsFinding.cases.Refused.make({
          broken: A.some(
            input.problems,
            (problem) =>
              EventPropsFinding.guards.At(problem) || (EventPropsFinding.guards.Standing(problem) && problem.grew)
          )
        })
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
            const grew = Standing.$is("Grew")(standing)
            const said = EventPropsFinding.cases.Standing.make({ file: at.file, words, grew })
            return grew ? A.prepend(at.found, said) : A.of<EventPropsFinding>(said)
          }
        })
    })

/** The places in one file, each as a finding at its line, or why it was not read. */
const placesIn = Effect.fn("EventProps.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<EventPropsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const read = readEventProps({ file, source: yield* repo.text(repo.join(repo.root, file)) })
  return O.match(read.unread, {
    onNone: () =>
      A.map(read.found, ({ kind, line, prop, written }) =>
        EventPropsFinding.cases.At.make({ place: `${file}:${line}`, prop, kind, written })
      ),
    onSome: ({ line, unread }) =>
      A.of<EventPropsFinding>(
        EventPropsFinding.cases.Unread.make({ place: `${file}:${line}`, why: unreadSentence(unread) })
      )
  })
})

/**
 * Reads the source of every UI package, from the repository's root, and holds what it finds to the ledger.
 *
 * @category rules
 */
export const eventProps = Effect.fn("EventProps.eventProps")(function* (): Effect.fn.Return<
  ReadonlyArray<EventPropsFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(eventPropsLedger)
  if (Result.isFailure(ledger)) {
    return A.make(
      EventPropsFinding.cases.Refused.make({ broken: false }),
      EventPropsFinding.cases.Ledger.make({ said: ledger.failure })
    )
  }
  const packages = yield* uiPackages()
  const listed = yield* codeFiles(eventPropsRead(packages))
  if (Result.isFailure(listed)) {
    return A.make(
      EventPropsFinding.cases.Refused.make({ broken: false }),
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
