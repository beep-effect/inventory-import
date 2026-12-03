/**
 * No file `.gitignore` names is tracked: `git ls-files -ci --exclude-standard` prints nothing.
 *
 * A file the repository ignores is one a task writes (a generated `Encoded.types.test.ts`, a build's output). Ignored,
 * each checkout writes its own; tracked anyway, two lanes that each regenerate it both change it, and a merge meets
 * there. Two were tracked until #488 (`packages/access/web/test/Encoded.types.test.ts`, committed with `git add -f`
 * in a loop round, and `packages/foundation/ui-system/form/test/Encoded.types.test.ts`, committed before the
 * `.gitignore` line reached its branch), and one conflicted in step 7's count of goals/merge-conflicts
 * (explorations/merge-conflicts/decisions/2026-12-03-laws-page-sorted-and-no-tracked-ignored-file.md).
 *
 * Which files are tracked and which `.gitignore` names is git's answer to give, so this asks git, and fails when git
 * does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { readLine } from "../../Text.schema.ts"

const $I = $RepoCliId.create("commands/Laws/TrackedIgnored.check")

/**
 * What `laws tracked-ignored` finds: nothing, or a refusal and each file tracked that `.gitignore` names.
 *
 * @category schemas
 */
export const TrackedIgnoredFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  At: { file: S.String.pipe(S.annotateKey({ description: "The tracked file, from the repository's root" })) }
}).pipe(
  $I.annoteSchema("TrackedIgnoredFinding", {
    description: "No tracked file that .gitignore names, or a refusal and each such file"
  })
)

/**
 * The decoded value of `TrackedIgnoredFinding`.
 *
 * @category models
 */
export type TrackedIgnoredFinding = typeof TrackedIgnoredFinding.Type

/** The encoded value of `TrackedIgnoredFinding`, written out, and each of its cases. */
export declare namespace TrackedIgnoredFinding {
  export type Clean = Extract<TrackedIgnoredFinding, { readonly _tag: "Clean" }>
  export namespace Clean {
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  export type Refused = Extract<TrackedIgnoredFinding, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  export type At = Extract<TrackedIgnoredFinding, { readonly _tag: "At" }>
  export namespace At {
    export interface Encoded {
      readonly _tag: "At"
      readonly file: string
    }
  }
  export type Encoded = Clean.Encoded | Refused.Encoded | At.Encoded
}

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const trackedIgnoredSentence: (finding: TrackedIgnoredFinding) => Line = TrackedIgnoredFinding.match({
  Clean: () => out("tracked-ignored:check OK  no tracked file is one .gitignore names"),
  Refused: () =>
    err(
      "tracked-ignored:check FAIL  a file .gitignore names is tracked, so two lanes that each write it meet there. Stop\n" +
        "    tracking it (git rm --cached <file>; the file stays on disk), or, when it is a source after all, take it out\n" +
        "    of .gitignore (explorations/merge-conflicts/decisions/2026-12-03-laws-page-sorted-and-no-tracked-ignored-file.md):"
    ),
  At: ({ file }) => err(`  ${file}`)
})

/**
 * Asks git for every tracked file that `.gitignore` names.
 *
 * @category rules
 */
export const trackedIgnored = Effect.fn("TrackedIgnored.trackedIgnored")(function* (): Effect.fn.Return<
  ReadonlyArray<TrackedIgnoredFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["ls-files", "-z", "--cached", "--ignored", "--exclude-standard"])
  if (answer.code !== 0) {
    const said = yield* readLine(answer.stderr)
    return yield* RepoError.make({ path: "git ls-files", message: `git could not list the tracked files: ${said}` })
  }
  const files = A.sort(A.filter(Str.split("\0")(answer.stdout), Str.isNonEmpty), Order.String)
  return A.isReadonlyArrayNonEmpty(files)
    ? A.prepend<TrackedIgnoredFinding, TrackedIgnoredFinding>(
        A.map(files, (file) => TrackedIgnoredFinding.cases.At.make({ file })),
        TrackedIgnoredFinding.cases.Refused.make({})
      )
    : A.of<TrackedIgnoredFinding>(TrackedIgnoredFinding.cases.Clean.make({}))
})
