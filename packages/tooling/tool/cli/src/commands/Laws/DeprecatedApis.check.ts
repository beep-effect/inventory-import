/**
 * No deprecated API is used: not one of a library's, not one of this repository's own packages', not a deprecated
 * overload, property or prop. The rule is oxlint's `typescript/no-deprecated`, which reads each file's types, in the
 * profile beep-effect runs it in (`.oxlintrc.deprecated-apis.jsonc`): one rule, an error, on the same engine
 * (`tsrs-lint`).
 *
 * **Details**
 *
 * What the law adds is that nothing is left unread and nothing is turned off. oxlint passes over a file its config
 * ignores, drops a finding a comment or an `overrides` entry turns off, and reads a file no tsconfig includes without
 * its package's types (no Node types, so a deprecated `node:url` function passes), each without a word. So the law:
 *
 * - refuses a profile that is anything but the one rule as an error (no `overrides`, `ignorePatterns` or `extends`);
 * - hands oxlint every code file git would commit, wherever it is, and fails when oxlint read fewer;
 * - refuses a comment in one of them that turns the rule off, by name or by naming no rule;
 * - asks `tsgolint` (the linter `tsrs-lint` is a port of, and the one that says it) which project each file has, and
 *   fails on a file that has none, JavaScript included.
 *
 * Two folders are left out, each by name and each a named exception (`leftOut`): `.agents/`, the agent skills,
 * vendored as they were published, most from other people and some from beep-effect; and `scratchpad/`,
 * where an idea is tried under the type-checker only and this law applies when its code graduates into a package.
 *
 * "Every file git would commit" is git's answer to give, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { RepoError, Unencodable } from "../../Cli.errors.ts"
import { scratchpadFolder } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { CodeFile, readerOf } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { silencedBy } from "./internal/directives.ts"
import { committedFiles } from "./internal/listed.ts"
import { loosenedProfile, typedRuleReport, typedRuleSilencings } from "./internal/typedRule.ts"

/** The profile, from the root. */
const profile = ".oxlintrc.deprecated-apis.jsonc"

/** A code file, by its name: TypeScript or JavaScript, wherever it is. */
const isCode = S.is(CodeFile)

/**
 * The folders that are not read, each from the root with its closing slash. `.agents/` holds the agent skills, copied
 * as they were published and never run by the app or its checks: 16 of its 18 code files are other people's, and two
 * (the ontology auditor's script and its test) are from Benjamin's own beep-effect. One of the others reads deprecated
 * CSS properties on purpose, to report a page that uses them. Leaving the folder out is his decision
 * (explorations/ideal-architecture/DECISIONS.md, 2026-11-22). The scratchpad is left out by the decision of the same
 * day that made it: the laws on how code is written apply to an experiment when it graduates into a package.
 * Anything else git would commit is read, a new folder included.
 */
const leftOut: ReadonlyArray<string> = [".agents/", `${scratchpadFolder}/`]

/**
 * Whether a directive (`internal/directives.ts`) turns this rule off: it names it, under any plugin's spelling, or
 * names no rule at all.
 */
const silences = silencedBy(/(?:^|\/)no-deprecated$/)

/**
 * What `laws deprecated-apis` finds: nothing, or each use; and what keeps it from being sure.
 *
 * @category schemas
 */

// What `tsgolint` logs of the files it found no project for: the count its summary says, none with no summary, and
// each file it names.
class Unmatched extends S.Opaque<Unmatched, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.Option(S.Int).pipe(S.annotateKey({ description: "The count its summary says; none with no summary" })),
    files: S.Array(S.String).pipe(S.annotateKey({ description: "Each file it names, as it names it" }))
  }).pipe($I.annotate("Unmatched", { description: "The files tsgolint found no project for" }))
) {}
/** `Unmatched` written out. */
declare namespace Unmatched {
  export interface Encoded {
    readonly count: O.Option<number>
    readonly files: ReadonlyArray<string>
  }
}
const UnmatchedLog = S.String.pipe(
  S.decodeTo(S.toType(Unmatched), {
    decode: SchemaGetter.transform((log: string) =>
      Unmatched.make({
        count: Str.match(/Done assigning files to programs\. Total programs: \d+\. Unmatched files: (\d+)/)(log).pipe(
          O.flatMap((found) => A.get(found, 1)),
          O.map(Number)
        ),
        files: A.map(A.fromIterable(Str.matchAll(/Unmatched file: ([^\r\n]+)/g)(log)), (found) =>
          Str.trim(`${found[1]}`)
        )
      })
    ),
    encode: SchemaGetter.forbidden(() => "tsgolint's log is only read")
  })
)
const readUnmatched = readerOf({ codec: UnmatchedLog, name: "UnmatchedLog" })
/**
 * No deprecated API is used, or each use, or why that could not be told
 *
 * **Details**
 *
 * The decoded value of `DeprecatedApisFinding`.
 * The encoded value of `DeprecatedApisFinding`, written out, and each of its cases.
 *
 * @category models
 */
export const DeprecatedApisFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file, line and column, as file:line:column" })),
    note: S.String.pipe(S.annotateKey({ description: "What is deprecated, and what its note says to use" }))
  },
  Unlisted: {
    why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" }))
  },
  Unread: {
    listed: S.Int.pipe(S.annotateKey({ description: "How many files git would commit" })),
    read: S.Int.pipe(S.annotateKey({ description: "How many of them oxlint read" }))
  },
  Unowned: {
    file: S.String.pipe(S.annotateKey({ description: "A code file no tsconfig includes, from the root" }))
  },
  Loosened: {
    why: S.String.pipe(S.annotateKey({ description: "Where the profile is not the one rule as an error" }))
  },
  Silenced: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line of the comment, as file:line" })),
    directive: S.String.pipe(S.annotateKey({ description: "The comment's directive, as written" }))
  }
}).pipe(
  $I.annotate("DeprecatedApisFinding", {
    description: "No deprecated API is used, or each use, or why that could not be told"
  })
)

export type DeprecatedApisFinding = typeof DeprecatedApisFinding.Type

export declare namespace DeprecatedApisFinding {
  /**
   * Narrows `DeprecatedApisFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<DeprecatedApisFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `DeprecatedApisFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `DeprecatedApisFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `DeprecatedApisFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<DeprecatedApisFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `DeprecatedApisFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `DeprecatedApisFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `DeprecatedApisFinding` to records whose `_tag` is `"At"`.
   *
   * @category models
   */
  export type At = Extract<DeprecatedApisFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `DeprecatedApisFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `DeprecatedApisFinding` in its serialized form, with `place`, `note`.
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
   * Narrows `DeprecatedApisFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unlisted = Extract<DeprecatedApisFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `DeprecatedApisFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `DeprecatedApisFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  /**
   * Narrows `DeprecatedApisFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<DeprecatedApisFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `DeprecatedApisFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `DeprecatedApisFinding` in its serialized form, with `listed`, `read`.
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
   * Narrows `DeprecatedApisFinding` to records whose `_tag` is `"Unowned"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type Unowned = Extract<DeprecatedApisFinding, { readonly _tag: "Unowned" }>
  /**
   * The wire representation of the `Unowned` case of `DeprecatedApisFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unowned {
    /**
     * The `Unowned` case of `DeprecatedApisFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unowned"
      readonly file: string
    }
  }
  /**
   * Narrows `DeprecatedApisFinding` to records whose `_tag` is `"Loosened"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Loosened = Extract<DeprecatedApisFinding, { readonly _tag: "Loosened" }>
  /**
   * The wire representation of the `Loosened` case of `DeprecatedApisFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Loosened {
    /**
     * The `Loosened` case of `DeprecatedApisFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Loosened"
      readonly why: string
    }
  }
  /**
   * Narrows `DeprecatedApisFinding` to records whose `_tag` is `"Silenced"`.
   *
   * @category models
   */
  export type Silenced = Extract<DeprecatedApisFinding, { readonly _tag: "Silenced" }>
  /**
   * The wire representation of the `Silenced` case of `DeprecatedApisFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Silenced {
    /**
     * The `Silenced` case of `DeprecatedApisFinding` in its serialized form, with `place`, `directive`.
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
   * The encoded form accepted by the `DeprecatedApisFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | Clean.Encoded
    | Refused.Encoded
    | At.Encoded
    | Unlisted.Encoded
    | Unread.Encoded
    | Unowned.Encoded
    | Loosened.Encoded
    | Silenced.Encoded
}

const fail = (message: string): Line => err(`deprecated:check FAIL  ${message}`)

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const deprecatedApisSentence: (finding: DeprecatedApisFinding) => Line = DeprecatedApisFinding.match({
  Clean: () => out("deprecated:check OK  no deprecated API is used (.agents/ and scratchpad/ are not read)"),
  Refused: () => fail("a deprecated API is used. Move to what its note names:"),
  At: ({ note, place }) => err(`${place}  ${note}`),
  Unlisted: ({ why }) => fail(`git could not list the files, so none was checked: ${why}`),
  Unread: ({ listed, read }) =>
    fail(`oxlint read ${read} of the ${listed} files it was handed: none may be passed over`),
  Unowned: ({ file }) =>
    fail(
      `${file} is in no tsconfig, so it is read without its package's types: include it in one the nearest tsconfig.json above it references, or the root's`
    ),
  Loosened: ({ why }) =>
    fail(
      `${profile} must be the one rule as an error and nothing else (no overrides, ignorePatterns or extends), so nothing was checked: ${why}`
    ),
  Silenced: ({ directive: written, place }) =>
    fail(`${place} turns the rule off (${written}): no comment does. Move to what the note names`)
})

/** What `tsgolint` is asked: these files, with these rules. With no rule it only finds each file's project. */
class OwnersRequest extends S.Opaque<OwnersRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.Literal(2).pipe(S.annotateKey({ description: "The version of its protocol" })),
    configs: S.Struct({
      file_paths: S.Array(S.String).pipe(S.annotateKey({ description: "The files, absolute" })),
      rules: S.Array(S.String).pipe(S.annotateKey({ description: "The rules to run: none" }))
    }).pipe(S.Array, S.annotateKey({ description: "The files, by the rules to run on them" }))
  }).pipe($I.annotate("OwnersRequest", { description: "A request to tsgolint in its headless mode" }))
) {}

const asRequest = S.encodeEffect(S.fromJsonString(OwnersRequest))

/**
 * Reads every code file git would commit, from the repository's root.
 *
 * @category programs
 */
export const deprecatedApis = Effect.fn("DeprecatedApis.deprecatedApis")(function* (): Effect.fn.Return<
  ReadonlyArray<DeprecatedApisFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  // The profile first: one that leaves a file out or turns the rule off answers nothing about the files.
  const loosened = yield* loosenedProfile({ profile, rule: "typescript/no-deprecated" })
  if (O.isSome(loosened)) {
    return A.of<DeprecatedApisFinding>(DeprecatedApisFinding.cases.Loosened.make({ why: loosened.value }))
  }
  // Every file, each ended by a zero byte: with no `-z` git quotes a name that has a letter outside ASCII, and a
  // quoted name is no file. No pathspec either: a code file in a folder nobody thought of is still listed.
  const listed = yield* committedFiles(
    (file) => isCode(file) && !A.some(leftOut, (folder) => Str.startsWith(folder)(file))
  )
  if (Result.isFailure(listed)) {
    return A.of<DeprecatedApisFinding>(DeprecatedApisFinding.cases.Unlisted.make({ why: listed.failure }))
  }
  const files = listed.success
  const tool = (name: string) => repo.join(repo.root, "node_modules", ".bin", name)
  const owners = tool("tsgolint")

  /** The files with no project, by the summary `tsgolint` logs: no summary is not an empty one. */
  const unowned = Effect.gen(function* () {
    // `OwnersRequest` holds no check over its types, so its make refuses nothing; the encode is what can fail.
    const request = yield* asRequest(
      OwnersRequest.make({
        version: 2,
        configs: [{ file_paths: A.map(files, (file) => repo.join(repo.root, file)), rules: [] }]
      })
    ).pipe(
      Effect.catchTag("SchemaError", () =>
        Effect.die(Unencodable.make({ message: "the request to oxlint for the rules' owners did not encode" }))
      )
    )
    const answer = yield* repo.run(owners, ["headless"], { stdin: request, env: { OXC_LOG: "debug" } })
    const summary = yield* readUnmatched(answer.stderr)
    const named = A.map(summary.files, (file) => repo.relative(file, repo.root))
    if (!O.contains(summary.count, A.length(named))) {
      return yield* RepoError.make({
        path: owners,
        message: `${owners} did not say which project each file has, so no file is known to be read with its types: ${Str.takeLeft(400)(Str.trim(answer.stderr))}`
      })
    }
    return named
  })

  const [orphans, report, comments] = yield* Effect.all(
    [unowned, typedRuleReport({ profile, files }), typedRuleSilencings({ files, silences })],
    { concurrency: "unbounded" }
  )
  const unread =
    report.read === A.length(files)
      ? A.empty<DeprecatedApisFinding>()
      : A.of<DeprecatedApisFinding>(
          DeprecatedApisFinding.cases.Unread.make({ listed: A.length(files), read: report.read })
        )
  const uses = A.map(report.uses, (use) => DeprecatedApisFinding.cases.At.make(use))
  const problems = A.flatten<ReadonlyArray<ReadonlyArray<DeprecatedApisFinding>>>([
    unread,
    A.map(comments, (comment) => DeprecatedApisFinding.cases.Silenced.make(comment)),
    A.map(orphans, (file) => DeprecatedApisFinding.cases.Unowned.make({ file })),
    A.isReadonlyArrayNonEmpty(uses) ? [DeprecatedApisFinding.cases.Refused.make({}), ...uses] : []
  ])
  return A.isReadonlyArrayNonEmpty(problems)
    ? problems
    : A.of<DeprecatedApisFinding>(DeprecatedApisFinding.cases.Clean.make({}))
})
