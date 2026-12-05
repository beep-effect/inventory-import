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
 * one the parser reads with errors (the read budget, `unreadSentence`) is refused as a whole, once, at the line being read, in
 * words that say which: never read without end, never passed in silence.
 *
 * Where: every file of our own code and every test, the screens' and the server's, the model's, the host's and the
 * repository's own commands alike. The vendored kit (its components and hooks, and each package a `vendor.json`
 * copies from beep-effect) keeps its own. No file is excepted, and none is held to a count: a count lets one
 * hand-written tag be swapped for another and pass. One folder is left out by name, the scratchpad (`scratchpad/`):
 * an experiment is tried there under the type-checker only, and this law applies to it when its code graduates into
 * a package.
 *
 * "Every file git would commit" is git's answer to give, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { RepoError } from "../../Cli.errors.ts"
import { scratchpadFolder } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { readLines } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { unreadSentence } from "./internal/budget.ts"
import { listedWithVendor, ownListedFiles } from "./internal/listed.ts"
import { HowKind, TagsRead, readTags } from "./internal/tagsCode.ts"
import { vendoredPathspecs } from "./internal/uiPackages.ts"

/**
 * Our own code and every test; the vendored components and the agents' skills left out, and the scratchpad, which
 * the patterns below never reach and which is named here so that it stays out if they widen: an experiment is held
 * to this when it graduates into a package. Each is a glob pathspec:
 * without the magic git reads `**` as `*`, so a pattern missed every file straight under its folder
 * (the app shell's own `App.component.tsx`).
 */
const ownCode = A.appendAll(
  A.map(
    [
      "apps/*/src/**/*.ts",
      "apps/*/src/**/*.tsx",
      "apps/*/test/**/*.ts",
      "apps/*/test/**/*.tsx",
      "packages/**/src/**/*.ts",
      "packages/**/src/**/*.tsx",
      "packages/**/test/**/*.ts",
      "packages/**/test/**/*.tsx",
      "packages/client/**/*.ts",
      "packages/client/**/*.tsx",
      "packages/review/**/*.ts",
      "packages/review/**/*.tsx",
      "packages/foundation/ui-system/ui/**/*.ts",
      "packages/foundation/ui-system/ui/**/*.tsx"
    ],
    (pattern) => `:(glob)${pattern}`
  ),
  [...vendoredPathspecs, ":!.agents", `:!${scratchpadFolder}`]
)

/**
 * No `_tag` is told apart or built by hand, or a refusal and each place one is
 *
 * **Details**
 *
 * What `laws tags` finds: nothing, or a refusal and each place a `_tag` is told apart or built by hand.
 *
 * @category models
 */
export const TagsFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  Unlisted: {
    why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" }))
  },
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
  })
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
   * @category models
   */
  export type Encoded = Clean.Encoded | Refused.Encoded | Unlisted.Encoded | At.Encoded | Unread.Encoded
}

/** The words for each way a tag is told apart by hand; a comparison is said with its operator. */
const sayHow: (how: HowKind) => string = HowKind.match({
  "===": (how) => `_tag ${how}`,
  "!==": (how) => `_tag ${how}`,
  "==": (how) => `_tag ${how}`,
  "!=": (how) => `_tag ${how}`,
  Argument: () => "a _tag handed to a call",
  Method: () => "a method called on a _tag",
  Key: () => "a record read by a _tag",
  ObjectLiteral: () => "an object built with a _tag key: use the case's own constructor or .make",
  IsTagged: () =>
    "P.isTagged with a tag as a string: it takes any value, so a misspelled tag compiles. Use the type's guards, match or Match.valueTags"
})

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const tagsSentence: (finding: TagsFinding) => Line = TagsFinding.match({
  Clean: () => out("tags:check OK  no _tag is told apart or built by hand"),
  Refused: () =>
    err(
      "tags:check FAIL  a _tag told apart or built by hand. Use what the type gives: O.isSome or O.match, AsyncResult.isFailure, a tagged enum's $is or $match, a schema union's guards, isAnyOf or match, S.is of one class; build a case with its constructor or .make:"
    ),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  At: ({ how, place }) => err(`${place}  ${sayHow(how)}`),
  Unread: ({ place, why }) => err(`${place}  ${why}`)
})

/**
 * Reads every file of our own code and every test from the repository's root.
 *
 * @category programs
 */
export const tags = Effect.fn("Tags.tags")(function* (): Effect.fn.Return<ReadonlyArray<TagsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const listed = yield* listedWithVendor({ code: ownCode, zeroTerminated: false })
  if (Result.isFailure(listed)) {
    return A.make<[TagsFinding, TagsFinding]>(
      TagsFinding.cases.Refused.make({}),
      TagsFinding.cases.Unlisted.make({ why: listed.failure })
    )
  }
  const code = yield* readLines(listed.success.code)
  const vendor = yield* readLines(listed.success.vendor)
  const files = yield* Effect.filter(ownListedFiles(code, vendor), (file) => repo.exists(repo.join(repo.root, file)), {
    concurrency: 1
  })
  const found = yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (source) => {
        const read = readTags({ file, source })
        // A file the law did not read is refused once, where it stopped, in words that say why.
        return TagsRead.match(read, {
          Read: ({ found }) =>
            A.map(found, (byHand) => TagsFinding.cases.At.make({ place: `${file}:${byHand.line}`, how: byHand.how })),
          Stopped: ({ line, unread }) =>
            A.of(TagsFinding.cases.Unread.make({ place: `${file}:${line}`, why: unreadSentence(unread) }))
        })
      }),
    { concurrency: 1 }
  )
  const problems = A.flatten(found)
  return A.isArrayNonEmpty(problems)
    ? A.prepend<TagsFinding, TagsFinding>(problems, TagsFinding.cases.Refused.make({}))
    : A.of<TagsFinding>(TagsFinding.cases.Clean.make({}))
})
