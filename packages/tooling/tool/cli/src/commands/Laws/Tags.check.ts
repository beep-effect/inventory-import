/**
 * A tagged value's case is told by what its type gives, never by its `_tag` by hand: `Option.isSome` and
 * `Option.match`, `AsyncResult.isFailure`, a tagged enum's `$is` and `$match`, a schema union's `guards`, `isAnyOf` and
 * `match`, `Schema.is` of one member. And a case is built by its own
 * constructor (`Union.cases.A.make`, a tagged enum's `A(…)`, an error's `.make`), never as an object with a `_tag` key.
 * A hand-written tag names a case as a string the compiler checks only where it narrows. An object built by hand skips what the constructor
 * checks and brands.
 *
 * **Details**
 *
 * What is refused: `x._tag === "A"` with any of `===`, `!==`, `==`, `!=`, on either side, through `?.` and brackets;
 * the same through anything the tag flows into: a name it was read or assigned into (`const
 * tag = x._tag`, `const { _tag } = x`, `const { _tag: kind } = x`, `const tag = x._tag ?? ""`, `t = x._tag`), a place
 * of a list or a record it was put in (`const [t] = [x._tag]`, `const o = { k: x._tag }` then `o.k`), a choice or a
 * template that is only the tag, what a function that hands the tag back answers (`kindOf(x)`, a function declared
 * after its first use, a record's method `k.of(x)`, `Effect.map(effect, (error) => error._tag)`, then `yield*`); a tag
 * handed to a call (`A.contains(["A", "B"], x._tag)`, `expect(tag).toBe("A")`); a sentence that names a tag (a
 * template with words) compared or handed to an expectation; a method called on a tag (`x._tag.startsWith("Sav")`);
 * a record read by a tag (`handlers[x._tag]`). A value that holds a tag is the tag in each of these: tags joined
 * (`A.join([x._tag], "")`, `[x._tag].join("")`, the join itself included), a list or a record with one in it
 * (`expect({ k: x._tag })`, `[x._tag].includes("A")`), a list spread (`[...tags]`, `f(...tags)`), taken out again
 * (`[t] = [x._tag]`, `for (const t of A.map(xs, (e) => e._tag))`). `P.isTagged(x, "A")` is refused too: it takes any
 * value, so a misspelled tag compiles where the type's guards would not. And an object literal with a `_tag` key,
 * in any module: a case typed by hand there is no leave to build it by hand (`Data.taggedEnum` or `S.TaggedUnion` gives
 * it a constructor). What passes: `"_tag" in x`, a `_tag` read and handed on as a value (returned, or put in a record),
 * and a sentence that names one handed on as words (a message, a key, the message an expectation says when it fails).
 *
 * A file whose names lead into each other past the steps its length allows, one nested too deep, one too large, or
 * one the parser reads with errors (`budget.ts`) is refused as a whole, once, at the line being read, in
 * words that say which: never read without end, never passed in silence.
 *
 * Where: every file of our own code and every test, the screens' and the server's, the model's, the host's and the
 * repository's own commands alike. The vendored kit (its components and hooks, and each package a `vendor.json`
 * copies from beep-effect) keeps its own. No file is excepted, and none is held to a count: a count lets one
 * hand-written tag be swapped for another and pass. Experiments and their tests follow the same rule.
 *
 * "Every file git would commit" is git's answer to give, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { readLine, readLines } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { Unread } from "./internal/budget.ts"
import { ownListedFiles, unlistedCase } from "./internal/listed.ts"
import { HowKind, TagsRead, readTags } from "./internal/tagsCode.ts"
import { isVendoredUi } from "./internal/uiPackages.ts"

/** The folders that hold our own code and every test, experiments included. */
const ownFolders = A.make<[string, string, string]>("scratchpad", "apps", "packages")

const ownFile =
  /^(?:scratchpad\/(?:.*\/)?[^/]*\.(?:[cm]?ts|tsx)|(?:apps\/[^/]+|packages(?:\/.*)?)\/(?:src|test)\/(?:.*\/)?[^/]*\.tsx?|packages\/(?:client|review|foundation\/ui-system\/ui)\/(?:.*\/)?[^/]*\.tsx?)$/

/**
 * Whether the law reads a file, from the root, before a `vendor.json` above it is asked for. The run over the whole
 * tree and the run on one edited file share this answer, so neither reads a file the other leaves.
 *
 * **Example** (Reading a package's test and leaving the vendored kit)
 *
 * ```ts
 * import { isTagsFile } from "./Tags.check.ts"
 *
 * isTagsFile("packages/tooling/tool/cli/test/Tags.test.ts") // => true
 * isTagsFile("packages/foundation/ui-system/ui/src/components/button.tsx") // => false
 * ```
 *
 * @category predicates
 */
export const isTagsFile = (file: string): boolean => ownFile.test(file) && !isVendoredUi(file)

/**
 * No `_tag` is told apart or built by hand, or a refusal and each place one is
 *
 * **Details**
 *
 * What `laws tags` finds: nothing, or a refusal and each place a `_tag` is told apart or built by hand.
 *
 * @see {@link TagsFinding.Encoded} for the `Clean.Encoded | Refused.Encoded | Unlisted.Encoded | At.Encoded | Unread.Encoded` input
 * @category models
 */
export const TagsFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  Unlisted: unlistedCase(),
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    how: HowKind.pipe(
      S.annotateKey({
        description:
          'How: "===" and its kin, "Argument" (a tag handed to a call), "Method" (a method of a tag), "Key" (a record read by a tag), "ObjectLiteral" (an object built with a _tag key) or "IsTagged" (P.isTagged with a tag as a string)'
      })
    )
  },
  Unread: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line the law stopped at, as file:line" })),
    why: S.String.pipe(S.annotateKey({ description: "Why the law did not read the file, in words" }))
  }
}).pipe(
  $I.annotate("TagsFinding", {
    description: "No `_tag` is told apart or built by hand, or a refusal and each place one is"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    tagsSentence: schema.match({
      Clean: () => out("tags:check OK  no _tag is told apart or built by hand"),
      Refused: () =>
        err(
          "tags:check FAIL  a _tag told apart or built by hand. Use what the type gives: O.isSome or O.match, AsyncResult.isFailure, a tagged enum's $is or $match, a schema union's guards, isAnyOf or match, S.is of one class; build a case with its constructor or .make:"
        ),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      At: ({ how, place }) => err(`${place}  ${HowKind.sayHow(how)}`),
      Unread: ({ place, why }) => err(`${place}  ${why}`)
    })
  }))
)

export type TagsFinding = typeof TagsFinding.Type

export declare namespace TagsFinding {
  /**
   * Narrows `TagsFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<TagsFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `TagsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `TagsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `TagsFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<TagsFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `TagsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `TagsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `TagsFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unlisted = Extract<TagsFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `TagsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `TagsFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  /**
   * Narrows `TagsFinding` to records whose `_tag` is `"At"`.
   *
   * @category models
   */
  export type At = Extract<TagsFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `TagsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `TagsFinding` in its serialized form, with `place`, `how`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
      readonly how: HowKind.Encoded
    }
  }
  /**
   * Narrows `TagsFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<TagsFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `TagsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `TagsFinding` in its serialized form, with `place`, `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly place: string
      readonly why: string
    }
  }
  /**
   * The encoded form accepted by the `TagsFinding` schema.
   *
   * @see {@link TagsFinding} for the schema that distinguishes the cases including `Clean.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded = Clean.Encoded | Refused.Encoded | Unlisted.Encoded | At.Encoded | Unread.Encoded
}

/** What the law finds in one listed file. A file it did not read is refused once, where it stopped. */
const placesIn = Effect.fnUntraced(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<TagsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(repo.join(repo.root, file))
  return TagsRead.match(readTags({ file, source }), {
    Read: ({ found }) =>
      A.map(found, (byHand) => TagsFinding.cases.At.make({ place: `${file}:${byHand.line}`, how: byHand.how })),
    Stopped: ({ line, unread }) =>
      A.of(TagsFinding.cases.Unread.make({ place: `${file}:${line}`, why: Unread.unreadSentence(unread) }))
  })
})

/** Judges the files git lists at `pathspecs`, leaving out what a listed `vendor.json` copies. */
const tagsAt = Effect.fnUntraced(function* (
  pathspecs: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<TagsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const git = yield* repo.run("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", ...pathspecs], {
    cwd: repo.root
  })
  if (git.code !== 0) {
    const why = yield* readLine(git.stderr)
    return A.make<[TagsFinding, TagsFinding]>(
      TagsFinding.cases.Refused.make({}),
      TagsFinding.cases.Unlisted.make({ why })
    )
  }
  const listed = yield* readLines(git.stdout)
  const manifests = A.filter(listed, (file) => Str.startsWith("packages/")(file) && Str.endsWith("/vendor.json")(file))
  const files = yield* Effect.filter(
    ownListedFiles(A.filter(listed, isTagsFile), manifests),
    (file) => repo.exists(repo.join(repo.root, file)),
    { concurrency: 1 }
  )
  const found = yield* Effect.forEach(files, placesIn, { concurrency: 1 })
  const problems = A.flatten(found)
  return A.isArrayNonEmpty(problems)
    ? A.prepend<TagsFinding, TagsFinding>(problems, TagsFinding.cases.Refused.make({}))
    : A.of<TagsFinding>(TagsFinding.cases.Clean.make({}))
})

/**
 * Reads every file of our own code and every test from the repository's root.
 *
 * @category programs
 */
export const tags = Effect.fn("Tags.tags")((): Effect.Effect<ReadonlyArray<TagsFinding>, RepoError, Repo> =>
  tagsAt(ownFolders)
)

/** The file itself and a `vendor.json` in each folder above it, as pathspecs that read brackets as letters. */
const withManifestsAbove = (file: string): ReadonlyArray<string> => {
  const folders = A.dropRight(Str.split("/")(file), 1)
  return A.map(
    [file, ...A.map(folders, (_, at) => `${A.join(A.take(folders, at + 1), "/")}/vendor.json`)],
    (path) => `:(literal)${path}`
  )
}

/**
 * Reads one file, as an edit is answered: what the run over the whole tree says of it, and clean for a file that run
 * leaves out. The verdict on a file rests on its own text and the manifests above it, so no other file is read.
 *
 * @category programs
 */
export const tagsFile = Effect.fn("Tags.tagsFile")(function* (
  path: string
): Effect.fn.Return<ReadonlyArray<TagsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const file = repo.relative(repo.resolve(repo.cwd, path), repo.root)
  return isTagsFile(file) ? yield* tagsAt(withManifestsAbove(file)) : A.of(TagsFinding.cases.Clean.make({}))
})
