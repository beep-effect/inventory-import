/**
 * No class instance, iterable or string is spread where the spread loses what it copies: a class instance spread into
 * an object loses its class, an iterable spread into an object copies none of its items and a string spread into an
 * array splits a character made of two code units. The rule is oxlint's `typescript/no-misused-spread`, which reads
 * each file's types, in its own profile (`.oxlintrc.misused-spread.jsonc`): one rule, an error, on the engine the
 * deprecated-API law runs (`tsrs-lint`).
 *
 * **Details**
 *
 * What the law adds is that nothing is left unread and nothing is turned off, as for the deprecated-API law:
 *
 * - it refuses a profile that is anything but the one rule as an error, with no `allow` list (no `overrides`,
 *   `ignorePatterns` or `extends` either);
 * - it hands oxlint every code file git would commit, wherever it is, the scratchpad included, and fails when oxlint
 *   read fewer;
 * - it refuses a comment in one of them that turns the rule off, by name or by naming no rule.
 *
 * That each file is read with its package's types is the deprecated-API law's to hold: it refuses a file no tsconfig
 * includes, so this law does not ask again.
 *
 * One folder is left out, by name (`leftOut`): `.agents/`, the agent skills, vendored as they were published.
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
import type { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { CodeFile } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { silencedBy } from "./internal/directives.ts"
import { committedFiles } from "./internal/listed.ts"
import { loosenedProfile, typedRuleReport, typedRuleSilencings } from "./internal/typedRule.ts"

/** The profile, from the root. */
const profile = ".oxlintrc.misused-spread.jsonc"

/**
 * The folders that are not read, each from the root with its closing slash. `.agents/` holds the agent skills, copied
 * as they were published and never run by the app or its checks, left out as the deprecated-API law leaves it out.
 * The scratchpad is read: an experiment copies a class the way the package it graduates into will.
 */
const leftOut: ReadonlyArray<string> = [".agents/"]

/**
 * Whether a directive (`silencedBy`) turns this rule off: it names it, under any plugin's spelling, or
 * names no rule at all.
 */
const silences = silencedBy(/(?:^|\/)no-misused-spread$/)

/**
 * No spread loses what it copies, or each that does, or why that could not be told
 *
 * **Details**
 *
 * The decoded value of `MisusedSpreadFinding`.
 * The encoded value of `MisusedSpreadFinding`, written out, and each of its cases.
 *
 * @category models
 */
export const MisusedSpreadFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file, line and column, as file:line:column" })),
    note: S.String.pipe(S.annotateKey({ description: "What oxlint says the spread loses" }))
  },
  Unlisted: {
    why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" }))
  },
  Unread: {
    listed: S.Int.pipe(S.annotateKey({ description: "How many files git would commit" })),
    read: S.Int.pipe(S.annotateKey({ description: "How many of them oxlint read" }))
  },
  Loosened: {
    why: S.String.pipe(S.annotateKey({ description: "Where the profile is not the one rule as an error" }))
  },
  Silenced: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line of the comment, as file:line" })),
    directive: S.String.pipe(S.annotateKey({ description: "The comment's directive, as written" }))
  }
}).pipe(
  $I.annotate("MisusedSpreadFinding", {
    description: "No spread loses what it copies, or each that does, or why that could not be told"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    misusedSpreadSentence: schema.match({
      Clean: () => out("misused-spread:check OK  no spread loses what it copies (.agents/ is not read)"),
      Refused: () =>
        fail(
          "a spread loses what it copies. Copy a class instance with Struct.assign from effect/Struct, never a spread (docs/standards/misused-spread.md):"
        ),
      At: ({ note, place }) => err(`${place}  ${note}`),
      Unlisted: ({ why }) => fail(`git could not list the files, so none was checked: ${why}`),
      Unread: ({ listed, read }) =>
        fail(`oxlint read ${read} of the ${listed} files it was handed: none may be passed over`),
      Loosened: ({ why }) =>
        fail(
          `${profile} must be the one rule as an error and nothing else (no allow list, overrides, ignorePatterns or extends), so nothing was checked: ${why}`
        ),
      Silenced: ({ directive: written, place }) =>
        fail(`${place} turns the rule off (${written}): no comment does. Copy with Struct.assign instead`)
    })
  }))
)

export type MisusedSpreadFinding = typeof MisusedSpreadFinding.Type

export declare namespace MisusedSpreadFinding {
  /**
   * Narrows `MisusedSpreadFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<MisusedSpreadFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `MisusedSpreadFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `MisusedSpreadFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `MisusedSpreadFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<MisusedSpreadFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `MisusedSpreadFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `MisusedSpreadFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `MisusedSpreadFinding` to records whose `_tag` is `"At"`.
   *
   * @category models
   */
  export type At = Extract<MisusedSpreadFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `MisusedSpreadFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `MisusedSpreadFinding` in its serialized form, with `place`, `note`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
      readonly note: string
    }
  }
  /**
   * Narrows `MisusedSpreadFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unlisted = Extract<MisusedSpreadFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `MisusedSpreadFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `MisusedSpreadFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  /**
   * Narrows `MisusedSpreadFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<MisusedSpreadFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `MisusedSpreadFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `MisusedSpreadFinding` in its serialized form, with `listed`, `read`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly listed: number
      readonly read: number
    }
  }
  /**
   * Narrows `MisusedSpreadFinding` to records whose `_tag` is `"Loosened"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Loosened = Extract<MisusedSpreadFinding, { readonly _tag: "Loosened" }>
  /**
   * The wire representation of the `Loosened` case of `MisusedSpreadFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Loosened {
    /**
     * The `Loosened` case of `MisusedSpreadFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Loosened"
      readonly why: string
    }
  }
  /**
   * Narrows `MisusedSpreadFinding` to records whose `_tag` is `"Silenced"`.
   *
   * @category models
   */
  export type Silenced = Extract<MisusedSpreadFinding, { readonly _tag: "Silenced" }>
  /**
   * The wire representation of the `Silenced` case of `MisusedSpreadFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Silenced {
    /**
     * The `Silenced` case of `MisusedSpreadFinding` in its serialized form, with `place`, `directive`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Silenced"
      readonly place: string
      readonly directive: string
    }
  }
  /**
   * The encoded form accepted by the `MisusedSpreadFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | Clean.Encoded
    | Refused.Encoded
    | At.Encoded
    | Unlisted.Encoded
    | Unread.Encoded
    | Loosened.Encoded
    | Silenced.Encoded
}

const fail = (message: string): Line => err(`misused-spread:check FAIL  ${message}`)

/**
 * Reads every code file git would commit, from the repository's root.
 *
 * @category programs
 */
export const misusedSpread = Effect.fn("MisusedSpread.misusedSpread")(function* (): Effect.fn.Return<
  ReadonlyArray<MisusedSpreadFinding>,
  RepoError,
  Repo
> {
  // The profile first: one that leaves a file out or turns the rule off answers nothing about the files.
  const loosened = yield* loosenedProfile({ profile, rules: ["typescript/no-misused-spread"] })
  if (O.isSome(loosened)) {
    return A.of<MisusedSpreadFinding>(MisusedSpreadFinding.cases.Loosened.make({ why: loosened.value }))
  }
  const listed = yield* committedFiles(
    (file) => CodeFile.is(file) && !A.some(leftOut, (folder) => Str.startsWith(folder)(file))
  )
  if (Result.isFailure(listed)) {
    return A.of<MisusedSpreadFinding>(MisusedSpreadFinding.cases.Unlisted.make({ why: listed.failure }))
  }
  const files = listed.success
  const [report, comments] = yield* Effect.all(
    [typedRuleReport({ profile, files }), typedRuleSilencings({ files, silences })],
    { concurrency: "unbounded" }
  )
  const unread =
    report.read === A.length(files)
      ? A.empty<MisusedSpreadFinding>()
      : A.of<MisusedSpreadFinding>(
          MisusedSpreadFinding.cases.Unread.make({ listed: A.length(files), read: report.read })
        )
  const uses = A.map(report.uses, (use) => MisusedSpreadFinding.cases.At.make({ place: use.place, note: use.note }))
  const problems = A.flatten<ReadonlyArray<ReadonlyArray<MisusedSpreadFinding>>>([
    unread,
    A.map(comments, (comment) => MisusedSpreadFinding.cases.Silenced.make(comment)),
    A.isReadonlyArrayNonEmpty(uses) ? [MisusedSpreadFinding.cases.Refused.make({}), ...uses] : []
  ])
  return A.isReadonlyArrayNonEmpty(problems)
    ? problems
    : A.of<MisusedSpreadFinding>(MisusedSpreadFinding.cases.Clean.make({}))
})
