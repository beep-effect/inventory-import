/**
 * No file git would commit holds a line git writes when a merge conflicts: one that opens a side (seven `<` and a
 * space), the base's side of a three-way conflict (seven `|` and a space), the line between the sides (seven `=` and
 * nothing else) or one that closes it (seven `>` and a space). Main once held them in a comment of `Root.command.ts`,
 * which every other check passed; so they are refused in any tracked file, in `bun run check`.
 *
 * **Details**
 *
 * A Markdown file may quote them: lines inside a fenced code block are not read, and seven `=` alone, a heading's
 * underline outside a conflict, counts only between an opening line and its close. Everywhere else each such line is
 * refused, whatever the file. It names the file and line.
 *
 * "Every file git would commit" is git's answer to give, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { GrepHit, readGrepHits } from "../../GitAnswer.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The four lines git writes in a conflicted file, as a pattern written so this file holds none of them.
 *
 * @category constants
 */
export const conflictMarker = "^(<{7} |[|]{7} |={7}$|>{7} )"

/** Which of the four lines a line is, if any. */
const markerOf = (line: string): O.Option<"Open" | "Base" | "Between" | "Close"> => {
  if (Str.startsWith(`${Str.repeat(7)("<")} `)(line)) return O.some("Open")
  if (Str.startsWith(`${Str.repeat(7)("|")} `)(line)) return O.some("Base")
  if (line === Str.repeat(7)("=")) return O.some("Between")
  if (Str.startsWith(`${Str.repeat(7)(">")} `)(line)) return O.some("Close")
  return O.none()
}

/** A fence that opens or closes a code block in Markdown. */
const isFence = (line: string): boolean => /^\s{0,3}(```|~~~)/.test(line)

const isMarkdown = (file: string): boolean => Str.endsWith(".md")(file) || Str.endsWith(".mdx")(file)

/**
 * The lines of a Markdown file that are a conflict's, counted from one: none inside a fenced code block, and seven
 * `=` alone only between an opening line and its close.
 *
 * **Example** (Ignoring conflict markers inside a Markdown fence)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { markdownMarkers } from "./ConflictMarkers.check.ts"
 *
 * const fence = Str.repeat(3)("`")
 * markdownMarkers(["# A", "=======", fence, "<<<<<<< ours", fence]) // => []
 * ```
 *
 * @category getters
 */
export const markdownMarkers = (lines: ReadonlyArray<string>): ReadonlyArray<number> => {
  const steps = Iterable.scan(
    lines.entries(),
    { found: O.none<number>(), fenced: false, open: false },
    (state, [at, line]) => {
      const found = O.none<number>()
      if (isFence(line)) return { ...state, found, fenced: !state.fenced }
      if (state.fenced) return { ...state, found }
      return O.match(markerOf(line), {
        onNone: () => ({ ...state, found }),
        onSome: (marker) =>
          marker === "Between" && !state.open
            ? { ...state, found }
            : { ...state, found: O.some(at + 1), open: marker !== "Close" && (marker === "Open" || state.open) }
      })
    }
  )
  return A.fromIterable(
    Iterable.filterMap(
      steps,
      Filter.fromPredicateOption(({ found }) => found)
    )
  )
}

/**
 * No line of a merge conflict in any file git would commit, or a refusal and each place one is
 *
 * **Details**
 *
 * What `laws conflict-markers` finds: nothing, or a refusal and each place one is.
 *
 * @see {@link ConflictMarkersFinding.Encoded} for the input alternatives including `Clean.Encoded` and `Refused.Encoded`
 * @category models
 */
export const ConflictMarkersFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  At: { place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })) }
}).pipe(
  $I.annotate("ConflictMarkersFinding", {
    description: "No line of a merge conflict in any file git would commit, or a refusal and each place one is"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    conflictMarkersSentence: schema.match({
      Clean: () =>
        out(
          "conflict-markers:check OK  no line of a merge conflict in any file git would commit (a Markdown code block may quote one)"
        ),
      Refused: () =>
        err(
          "conflict-markers:check FAIL  a merge conflict was committed: settle it, keeping what each side meant, and take its lines out, at:"
        ),
      At: ({ place }) => err(place)
    })
  }))
)

export type ConflictMarkersFinding = typeof ConflictMarkersFinding.Type

export declare namespace ConflictMarkersFinding {
  /**
   * Narrows `ConflictMarkersFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<ConflictMarkersFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `ConflictMarkersFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `ConflictMarkersFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `ConflictMarkersFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<ConflictMarkersFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `ConflictMarkersFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `ConflictMarkersFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `ConflictMarkersFinding` to records whose `_tag` is `"At"`. Read the decoded payload from `place`.
   *
   * @category models
   */
  export type At = Extract<ConflictMarkersFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `ConflictMarkersFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `ConflictMarkersFinding` in its serialized form, with `place`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
    }
  }
  /**
   * The encoded form accepted by the `ConflictMarkersFinding` schema.
   *
   * @see {@link ConflictMarkersFinding} for the schema that distinguishes the cases including `Clean.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded = Clean.Encoded | Refused.Encoded | At.Encoded
}

/**
 * Searches every file git would commit, tracked or new, and reads each Markdown file git names again for its code
 * blocks.
 *
 * @category programs
 */
export const conflictMarkers = Effect.fn("ConflictMarkers.conflictMarkers")(function* (): Effect.fn.Return<
  ReadonlyArray<ConflictMarkersFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["grep", "--untracked", "-I", "-n", "-E", conflictMarker])
  // git grep answers 1 when nothing matched; anything above is git failing, which is no answer.
  if (answer.code > 1) {
    const said = yield* readLine(answer.stderr)
    return yield* RepoError.make({
      path: "git grep",
      message: `git could not search the files: ${said}`
    })
  }
  const hits = yield* readGrepHits(answer.stdout)
  const plain = A.filter(hits, (hit) => !isMarkdown(hit.file))
  const markdown = A.dedupe(
    A.map(
      A.filter(hits, (hit) => isMarkdown(hit.file)),
      (hit) => hit.file
    )
  )
  const quoted = yield* Effect.forEach(
    markdown,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (text) =>
        A.map(markdownMarkers(Str.split("\n")(text)), (line) => GrepHit.make({ file, line }))
      ),
    { concurrency: 1 }
  )
  const places = A.map(A.appendAll(plain, A.flatten(quoted)), (hit) => `${hit.file}:${hit.line}`)
  return A.isArrayNonEmpty(places)
    ? A.prepend<ConflictMarkersFinding, ConflictMarkersFinding>(
        A.map(places, (place) => ConflictMarkersFinding.cases.At.make({ place })),
        ConflictMarkersFinding.cases.Refused.make({})
      )
    : A.of<ConflictMarkersFinding>(ConflictMarkersFinding.cases.Clean.make({}))
})
