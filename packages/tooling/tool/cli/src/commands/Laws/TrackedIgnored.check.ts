/**
 * Git must track neither ignored files nor reserved build outputs.
 *
 * **Details**
 *
 * A file the repository ignores is one a task writes (a generated `Encoded.types.test.ts`, a build's output). Ignored,
 * each checkout writes its own; tracked anyway, two lanes that each regenerate it both change it, and a merge meets
 * there. A file gets tracked by `git add -f`, or by a commit made before the `.gitignore` line reached its branch,
 * and then conflicts.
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

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * No tracked file that .gitignore names, or a refusal and each such file
 *
 * **Details**
 *
 * What `laws tracked-ignored` finds: nothing, or a refusal and each file tracked that `.gitignore` names.
 *
 * @see {@link TrackedIgnoredFinding.Encoded} for the input alternatives including `Clean.Encoded` and `Refused.Encoded`
 * @category models
 */
export const TrackedIgnoredFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  At: { file: S.String.pipe(S.annotateKey({ description: "The tracked file, from the repository's root" })) }
}).pipe(
  $I.annotate("TrackedIgnoredFinding", {
    description: "No tracked file that .gitignore names, or a refusal and each such file"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    trackedIgnoredSentence: schema.match({
      Clean: () => out("tracked-ignored:check OK  no ignored file or reserved build output is tracked"),
      Refused: () =>
        err(
          "tracked-ignored:check FAIL  an ignored file or reserved build output is tracked. Stop tracking it with git rm --cached <file>. " +
            "The file stays on disk. Move source files out of generated test, documentation and cache paths and remove any ignore rule that hides them."
        ),
      At: ({ file }) => err(`  ${file}`)
    })
  }))
)

export type TrackedIgnoredFinding = typeof TrackedIgnoredFinding.Type

export declare namespace TrackedIgnoredFinding {
  /**
   * Narrows `TrackedIgnoredFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<TrackedIgnoredFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `TrackedIgnoredFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `TrackedIgnoredFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `TrackedIgnoredFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<TrackedIgnoredFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `TrackedIgnoredFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `TrackedIgnoredFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `TrackedIgnoredFinding` to records whose `_tag` is `"At"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type At = Extract<TrackedIgnoredFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `TrackedIgnoredFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `TrackedIgnoredFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly file: string
    }
  }
  /**
   * The encoded form accepted by the `TrackedIgnoredFinding` schema.
   *
   * @see {@link TrackedIgnoredFinding} for the schema that distinguishes the cases including `Clean.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded = Clean.Encoded | Refused.Encoded | At.Encoded
}

/**
 * Ask Git for tracked files covered by ignore rules or reserved for build outputs.
 *
 * @category programs
 */
export const trackedIgnored = Effect.fn("TrackedIgnored.trackedIgnored")(function* (): Effect.fn.Return<
  ReadonlyArray<TrackedIgnoredFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  // Cached laws omit reserved outputs even if a checkout changes its ignore rules.
  const answer = yield* repo.run("git", [
    "ls-files",
    "-z",
    "--cached",
    "--ignored",
    "--exclude-standard",
    "--exclude=**/test/doc-examples/**",
    "--exclude=**/test/Encoded.types.test.ts",
    "--exclude=**/.data/docs/**",
    "--exclude=**/.turbo/**",
    "--exclude=/.fallow/cache/**"
  ])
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
