/**
 * A UI package exports one pattern key for each kind it opens (explorations/ideal-architecture, 2026-11-29, a UI
 * package exports one pattern key per kind; goals/ui-grammar, step 6). It reads the `exports` of every UI package
 * (`uiPackages`: a slice's web package, the client, the review region, the kit and the form package) but the app,
 * which exports nothing: each key is `./package.json`, the key the registry's maker writes for a kind whose
 * `exportedBy` names the package's layer (`"./*.component": "./src/*.component.tsx"`), a named exception
 * (`patternKeysExceptions`), a key into the kit's vendored folders, which `laws exports` holds, or a `null` that
 * closes an `internal/` folder (`"./internal/*": null`, goals/public-surface answer A1). A key that names
 * one file is refused unless the ledger lists it; a pattern of a kind the layer does not open, an opened kind's key
 * with another target and a target that is not one path are refused always. No source file is read.
 *
 * `ledgers/pattern-keys.json` in each package lists the file each of today's exact keys names, with how many keys name
 * it, which only falls, held against the files there are and against main (`internal/ledger.ts`): a line is keyed by
 * the file, so a `git mv` of it with its key re-pointed carries the line. The kit and the form package each open the
 * kinds other packages read of it, counted at step 8 of goals/ui-grammar: their layer, `library`, opens the union, and
 * each one's own row (`libraryOpens`, `internal/uiPackages.ts`) narrows it to its own; the client opens atoms,
 * runtime, rules, browser and schema, counted at step 9, the one package of its layer; the review region opens value,
 * rules, component, data, atoms, hook and browser, counted at step 10 (explorations/ideal-architecture, 2026-11-30),
 * the one package of its layer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import type { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { Layer } from "./Kinds.schema.ts"
import {
  Standing,
  ledgerAgainst,
  ledgerFiles,
  ledgerShard,
  readLedger,
  standingOf,
  standingWords
} from "./internal/ledger.ts"
import { KeyReading, exactAdvice, keyLine, openedIn, openerOf, readKey } from "./internal/patternKeysCode.ts"
import { uiPackages } from "./internal/uiPackages.ts"

const $I = $RepoCliId.create("commands/Laws/PatternKeys.check")

/** The ledger's file, in each package that has one. */
export const patternKeysLedger = ledgerShard("pattern-keys")

const place = S.String.pipe(S.annotateKey({ description: "The package.json and the key's line, as file:line" }))
const key = S.String.pipe(S.annotateKey({ description: "The export key, as package.json writes it" }))
const target = S.String.pipe(S.annotateKey({ description: "Its target, as package.json writes it" }))

/**
 * What `laws pattern-keys` finds.
 *
 * @category schemas
 */
export const PatternKeysFinding = S.TaggedUnion({
  Clean: {
    packages: S.Int.pipe(S.annotateKey({ description: "How many UI packages' exports were read" })),
    listed: S.Int.pipe(S.annotateKey({ description: "How many files the ledger lists" }))
  },
  // A key breaks the rule.
  Broken: {},
  // No key breaks it, but the ledger fails against main or the files.
  Unheld: {},
  OneFileKey: {
    place,
    key,
    target,
    advice: S.String.pipe(S.annotateKey({ description: "What to write instead" }))
  },
  WrongTarget: {
    place,
    key,
    target,
    wanted: S.String.pipe(S.annotateKey({ description: "The target the registry's maker writes for the key's kind" }))
  },
  NotOpened: {
    place,
    key,
    layer: Layer.pipe(S.annotateKey({ description: "The package's layer" })),
    opened: S.Array(S.String).pipe(S.annotateKey({ description: "The kinds the package opens" })),
    who: S.String.pipe(
      S.annotateKey({ description: "Who opens them, in words: the package, or every package of its layer" })
    ),
    source: S.String.pipe(S.annotateKey({ description: "Where the kinds it opens are written" }))
  },
  NotAPath: { place, key },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of exact keys moved" })),
    standing: Standing.pipe(S.annotateKey({ description: "How its number stands against the ledger's" })),
    words: S.String.pipe(S.annotateKey({ description: "How it moved, and what to do" }))
  },
  Ledger: {
    said: S.String.pipe(S.annotateKey({ description: "What the ledger says against the files and against main" }))
  }
}).pipe(
  $I.annoteSchema("PatternKeysFinding", {
    description:
      "Every UI package exports a pattern key for each kind it opens, or a refusal and each key that does not"
  })
)

/**
 * The decoded value of `PatternKeysFinding`.
 *
 * @category models
 */
export type PatternKeysFinding = typeof PatternKeysFinding.Type

/** The ledger's standing, named apart from the `Standing` case inside the finding's namespace. */
type LedgerStandingEncoded = Standing.Encoded

/** The encoded value of `PatternKeysFinding`, written out, and each of its cases. */
export declare namespace PatternKeysFinding {
  export type Clean = Extract<PatternKeysFinding, { readonly _tag: "Clean" }>
  export namespace Clean {
    export interface Encoded {
      readonly _tag: "Clean"
      readonly packages: number
      readonly listed: number
    }
  }
  export type Broken = Extract<PatternKeysFinding, { readonly _tag: "Broken" }>
  export namespace Broken {
    export interface Encoded {
      readonly _tag: "Broken"
    }
  }
  export type Unheld = Extract<PatternKeysFinding, { readonly _tag: "Unheld" }>
  export namespace Unheld {
    export interface Encoded {
      readonly _tag: "Unheld"
    }
  }
  export type OneFileKey = Extract<PatternKeysFinding, { readonly _tag: "OneFileKey" }>
  export namespace OneFileKey {
    export interface Encoded {
      readonly _tag: "OneFileKey"
      readonly place: string
      readonly key: string
      readonly target: string
      readonly advice: string
    }
  }
  export type WrongTarget = Extract<PatternKeysFinding, { readonly _tag: "WrongTarget" }>
  export namespace WrongTarget {
    export interface Encoded {
      readonly _tag: "WrongTarget"
      readonly place: string
      readonly key: string
      readonly target: string
      readonly wanted: string
    }
  }
  export type NotOpened = Extract<PatternKeysFinding, { readonly _tag: "NotOpened" }>
  export namespace NotOpened {
    export interface Encoded {
      readonly _tag: "NotOpened"
      readonly place: string
      readonly key: string
      readonly layer: Layer.Encoded
      readonly opened: ReadonlyArray<string>
      readonly who: string
      readonly source: string
    }
  }
  export type NotAPath = Extract<PatternKeysFinding, { readonly _tag: "NotAPath" }>
  export namespace NotAPath {
    export interface Encoded {
      readonly _tag: "NotAPath"
      readonly place: string
      readonly key: string
    }
  }
  export type Standing = Extract<PatternKeysFinding, { readonly _tag: "Standing" }>
  export namespace Standing {
    export interface Encoded {
      readonly _tag: "Standing"
      readonly file: string
      readonly standing: LedgerStandingEncoded
      readonly words: string
    }
  }
  export type Ledger = Extract<PatternKeysFinding, { readonly _tag: "Ledger" }>
  export namespace Ledger {
    export interface Encoded {
      readonly _tag: "Ledger"
      readonly said: string
    }
  }
  export type Encoded =
    | Clean.Encoded
    | Broken.Encoded
    | Unheld.Encoded
    | OneFileKey.Encoded
    | WrongTarget.Encoded
    | NotOpened.Encoded
    | NotAPath.Encoded
    | Standing.Encoded
    | Ledger.Encoded
}

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const patternKeysSentence: (finding: PatternKeysFinding) => Line = PatternKeysFinding.match({
  Clean: ({ listed, packages }) =>
    out(
      `pattern-keys:check OK  every export key of the ${packages} UI packages is a pattern key of a kind its layer opens or a named exception, but the files the ${listed} lines of ${patternKeysLedger} list`
    ),
  Broken: () =>
    err(
      "pattern-keys:check FAIL  a UI package exports a key that is not the pattern key of a kind its layer opens. Write what each line says:"
    ),
  Unheld: () => err(`pattern-keys:check FAIL  its ledger (${patternKeysLedger} in each package) does not hold:`),
  OneFileKey: ({ advice, key, place, target }) =>
    err(
      `${place}  "${key}": "${target}" names one file: a UI package exports one pattern key for each kind it opens. Instead, ${advice}`
    ),
  WrongTarget: ({ key, place, target, wanted }) =>
    err(
      `${place}  "${key}": "${target}" is not the target the registry writes for that kind: write "${key}": "${wanted}" (patternKey, Kinds.schema.ts)`
    ),
  NotOpened: ({ key, layer, opened, place, source, who }) =>
    err(
      A.isReadonlyArrayEmpty(opened)
        ? `${place}  "${key}" opens no kind: the ${layer} layer opens none (Kinds.schema.ts, exportedBy). Take the key out`
        : `${place}  "${key}" is not the pattern key of a kind ${who} opens (${A.join(opened, ", ")}; ${source}): write "./*.<kind>" for one of them, or take the key out`
    ),
  NotAPath: ({ key, place }) =>
    err(
      `${place}  "${key}" has a target that is not one path (a conditional export): a UI package's key names its kind's files, as "./*.component": "./src/*.component.tsx"`
    ),
  Standing: ({ file, words }) => err(`${file}  ${words}`),
  Ledger: ({ said }) => err(said)
})

/** One exact key of a package, with where it is written. */
interface ExactKey {
  readonly place: string
  readonly key: string
  readonly target: string
  readonly file: string
  readonly advice: string
}

/**
 * Reads every UI package's `exports` from the repository's root, and holds its exact keys to the ledger.
 *
 * @category rules
 */
export const patternKeys = Effect.fn("PatternKeys.patternKeys")(function* (): Effect.fn.Return<
  ReadonlyArray<PatternKeysFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const refused = (problems: ReadonlyArray<PatternKeysFinding>) =>
    A.prepend<PatternKeysFinding, PatternKeysFinding>(
      problems,
      A.some(
        problems,
        (problem) =>
          !PatternKeysFinding.guards.Ledger(problem) &&
          !(PatternKeysFinding.guards.Standing(problem) && !Standing.guards.Grew(problem.standing))
      )
        ? PatternKeysFinding.cases.Broken.make({})
        : PatternKeysFinding.cases.Unheld.make({})
    )
  const ledger = yield* readLedger(patternKeysLedger)
  if (Result.isFailure(ledger)) return refused([PatternKeysFinding.cases.Ledger.make({ said: ledger.failure })])
  // The app exports nothing: its UI is read by path, never through a key (IM-4).
  const found = yield* uiPackages()
  const packages = A.filter(found, (one) => one.layer !== "app")
  const read = yield* Effect.forEach(
    packages,
    Effect.fnUntraced(function* (ui): Effect.fn.Return<
      { readonly exact: ReadonlyArray<ExactKey>; readonly refused: ReadonlyArray<PatternKeysFinding> },
      RepoError
    > {
      const where = `${ui.dir}package.json`
      const text = yield* repo.text(repo.join(repo.root, where))
      const manifest = yield* repo.json(Manifest)(repo.join(repo.root, where))
      const placeOf = (key: string) => `${where}:${keyLine(text, key)}`
      const readings = A.map(R.toEntries(manifest.exports), ([key, target]) => ({
        key,
        reading: readKey({ dir: ui.dir, layer: ui.layer, key, target })
      }))
      return {
        exact: A.flatMap(readings, ({ key, reading }) =>
          KeyReading.guards.Exact(reading)
            ? [
                {
                  place: placeOf(key),
                  key,
                  target: reading.target,
                  file: reading.file,
                  advice: exactAdvice({ target: reading.target, dir: ui.dir, layer: ui.layer })
                }
              ]
            : []
        ),
        refused: A.flatMap(readings, ({ key, reading }): ReadonlyArray<PatternKeysFinding> =>
          KeyReading.match(reading, {
            Kept: () => [],
            Exact: () => [],
            WrongTarget: ({ target: written, wanted }) => [
              PatternKeysFinding.cases.WrongTarget.make({ place: placeOf(key), key, target: written, wanted })
            ],
            NotOpened: () => [
              PatternKeysFinding.cases.NotOpened.make({
                place: placeOf(key),
                key,
                layer: ui.layer,
                opened: openedIn({ dir: ui.dir, layer: ui.layer }),
                ...openerOf({ dir: ui.dir, layer: ui.layer })
              })
            ],
            NotAPath: () => [PatternKeysFinding.cases.NotAPath.make({ place: placeOf(key), key })]
          })
        )
      }
    }),
    { concurrency: 1 }
  )
  const exact = A.flatMap(read, (one) => one.exact)
  // The part of the ledger a file's line is in: its package's.
  const partOf = (file: string): string =>
    O.match(
      A.findFirst(packages, (ui) => Str.startsWith(ui.dir)(file)),
      { onNone: () => patternKeysLedger, onSome: (ui) => `${ui.dir}${patternKeysLedger}` }
    )
  const named = A.dedupe(A.map(exact, ({ file }) => file))
  const standingOrUnlisted = A.flatMap(named, (file): ReadonlyArray<PatternKeysFinding> => {
    const here = A.filter(exact, (one) => one.file === file)
    const keys = A.map(here, ({ advice, key, place: at, target: written }) =>
      PatternKeysFinding.cases.OneFileKey.make({ place: at, key, target: written, advice })
    )
    return O.match(standingOf(ledger.success, { file, now: A.length(here) }), {
      onNone: () => keys,
      onSome: (standing) =>
        O.match(standingWords(standing, partOf(file)), {
          onNone: () => [],
          // A file that gained a key shows each key that names it, at its line, so the new one is found among them.
          onSome: (words) => {
            const said = PatternKeysFinding.cases.Standing.make({ file, words, standing })
            return Standing.guards.Grew(standing) ? A.prepend(keys, said) : A.of<PatternKeysFinding>(said)
          }
        })
    })
  })
  // A listed file no exact key names any more, but still there: its line comes off.
  const listedStill = yield* Effect.filter(
    A.filter(ledgerFiles(ledger.success), (file) => !A.contains(named, file)),
    (file) => repo.exists(repo.join(repo.root, file)),
    { concurrency: 1 }
  )
  const cleared = A.flatMap(listedStill, (file): ReadonlyArray<PatternKeysFinding> =>
    A.flatMap(O.toArray(standingOf(ledger.success, { file, now: 0 })), (standing) =>
      A.map(O.toArray(standingWords(standing, partOf(file))), (words) =>
        PatternKeysFinding.cases.Standing.make({ file, words, standing })
      )
    )
  )
  const against = yield* ledgerAgainst({
    path: patternKeysLedger,
    now: ledger.success,
    files: A.appendAll(named, listedStill)
  })
  const problems = A.flatten<ReadonlyArray<ReadonlyArray<PatternKeysFinding>>>([
    A.map(against, (said) => PatternKeysFinding.cases.Ledger.make({ said })),
    A.flatMap(read, (one) => one.refused),
    standingOrUnlisted,
    cleared
  ])
  return A.isReadonlyArrayNonEmpty(problems)
    ? refused(problems)
    : A.of<PatternKeysFinding>(
        PatternKeysFinding.cases.Clean.make({
          packages: A.length(packages),
          listed: A.length(ledgerFiles(ledger.success))
        })
      )
})
