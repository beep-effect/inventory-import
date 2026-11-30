/**
 * No file git would commit holds a line git writes when a merge conflicts: one that opens a side (seven `<` and a
 * space), the base's side of a three-way conflict (seven `|` and a space), the line between the sides (seven `=` and
 * nothing else) or one that closes it (seven `>` and a space). Main once held them in a comment of `Root.command.ts`,
 * which every other check passed (Benjamin, 2026-11-29: refuse them in any tracked file, in `bun run check`).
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
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"

const $I = $RepoCliId.create("commands/Laws/ConflictMarkers.check")

/** The four lines git writes in a conflicted file, as a pattern written so this file holds none of them. */
export const conflictMarker = "^(<{7} |[|]{7} |={7}$|>{7} )"

/** Which of the four lines a line is, if any. */
const markerOf = (line: string): O.Option<"open" | "base" | "between" | "close"> => {
  if (Str.startsWith(`${Str.repeat(7)("<")} `)(line)) return O.some("open")
  if (Str.startsWith(`${Str.repeat(7)("|")} `)(line)) return O.some("base")
  if (line === Str.repeat(7)("=")) return O.some("between")
  if (Str.startsWith(`${Str.repeat(7)(">")} `)(line)) return O.some("close")
  return O.none()
}

/** A fence that opens or closes a code block in Markdown. */
const isFence = (line: string): boolean => /^\s{0,3}(```|~~~)/.test(line)

const isMarkdown = (file: string): boolean => Str.endsWith(".md")(file) || Str.endsWith(".mdx")(file)

/**
 * The lines of a Markdown file that are a conflict's, counted from one: none inside a fenced code block, and seven
 * `=` alone only between an opening line and its close.
 *
 * @example markdownMarkers(["# A", "=======", "```", "<<<<<<< ours", "```"]) // []
 */
export const markdownMarkers = (lines: ReadonlyArray<string>): ReadonlyArray<number> => {
  const found: Array<number> = []
  let fenced = false
  let open = false
  A.forEach(lines, (line, at) => {
    if (isFence(line)) {
      fenced = !fenced
      return
    }
    if (fenced) return
    O.map(markerOf(line), (marker) => {
      if (marker === "open") open = true
      if (marker === "between" && !open) return
      found.push(at + 1)
      if (marker === "close") open = false
    })
  })
  return found
}

/**
 * What `laws conflict-markers` finds: nothing, or a refusal and each place one is.
 *
 * @category schemas
 */
export const ConflictMarkersFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  At: { place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })) }
}).pipe(
  $I.annoteSchema("ConflictMarkersFinding", {
    description: "No line of a merge conflict in any file git would commit, or a refusal and each place one is"
  })
)

/**
 * The decoded value of `ConflictMarkersFinding`.
 *
 * @category models
 */
export type ConflictMarkersFinding = typeof ConflictMarkersFinding.Type

/** The encoded value of `ConflictMarkersFinding`, written out, and each of its cases. */
export declare namespace ConflictMarkersFinding {
  export type Clean = Extract<ConflictMarkersFinding, { readonly _tag: "Clean" }>
  export namespace Clean {
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  export type Refused = Extract<ConflictMarkersFinding, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  export type At = Extract<ConflictMarkersFinding, { readonly _tag: "At" }>
  export namespace At {
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
    }
  }
  export type Encoded = Clean.Encoded | Refused.Encoded | At.Encoded
}

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const conflictMarkersSentence: (finding: ConflictMarkersFinding) => Line = ConflictMarkersFinding.match({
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

/** One place git's search named: its file and its line. */
interface Hit {
  readonly file: string
  readonly line: number
}

/** A line of `git grep -n` as its file and line; none for a line it cannot read. */
const hitOf = (said: string): O.Option<Hit> =>
  O.flatMap(Str.match(/^(.*?):(\d+):/)(said), (match) =>
    O.zipWith(A.get(match, 1), A.get(match, 2), (file, line): Hit => ({ file, line: Number(line) }))
  )

/**
 * Searches every file git would commit, tracked or new, and reads each Markdown file git names again for its code
 * blocks.
 *
 * @category rules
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
    return yield* RepoError.make({
      path: "git grep",
      message: `git could not search the files: ${Str.trim(answer.stderr)}`
    })
  }
  const hits = A.flatMap(A.filter(Str.split("\n")(answer.stdout), Str.isNonEmpty), (said: string) =>
    O.match(hitOf(said), { onNone: (): ReadonlyArray<Hit> => [], onSome: (hit): ReadonlyArray<Hit> => [hit] })
  )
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
        A.map(markdownMarkers(Str.split("\n")(text)), (line): Hit => ({ file, line }))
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
