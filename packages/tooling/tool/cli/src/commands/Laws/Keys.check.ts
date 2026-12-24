/**
 * No key-shaped string (an OpenRouter or Anthropic key, a PEM private key) is in any file git would commit: tracked
 * files and new files `.gitignore` does not exclude. It names the file and line, never the string. A test that
 * needs a key-shaped value puts it together at run time.
 *
 * **Details**
 *
 * "Every file git would commit" is git's answer to give, so this asks git. That includes the scratchpad
 * (`scratchpad/`), where an experiment is committed to a public
 * repository like everything else, so a key in one is refused like any other.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { readGrepHits } from "../../GitAnswer.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"

const pattern = "sk-or-[A-Za-z0-9_-]{16,}|sk-ant-[A-Za-z0-9_-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY"

/**
 * No key-shaped string, or a refusal and each place one is
 *
 * **Details**
 *
 * What `laws keys` finds: nothing, or a refusal and each place a key-shaped string is. Never the string.
 *
 * @see {@link KeysFinding.Encoded} for the input alternatives including `Clean.Encoded` and `Refused.Encoded`
 * @category models
 */
export const KeysFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  At: { place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })) }
}).pipe(
  $I.annotate("KeysFinding", { description: "No key-shaped string, or a refusal and each place one is" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    keysSentence: schema.match({
      Clean: () => out("keys:check OK  no key-shaped string in any file git would commit"),
      Refused: () => err("keys:check FAIL  a key-shaped string is in:"),
      At: ({ place }) => err(place)
    })
  }))
)

export type KeysFinding = typeof KeysFinding.Type

export declare namespace KeysFinding {
  /**
   * Narrows `KeysFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<KeysFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `KeysFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `KeysFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `KeysFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<KeysFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `KeysFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `KeysFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `KeysFinding` to records whose `_tag` is `"At"`. Read the decoded payload from `place`.
   *
   * @category models
   */
  export type At = Extract<KeysFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `KeysFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `KeysFinding` in its serialized form, with `place`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
    }
  }
  /**
   * The encoded form accepted by the `KeysFinding` schema.
   *
   * @see {@link KeysFinding} for the schema that distinguishes the cases including `Clean.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded = Clean.Encoded | Refused.Encoded | At.Encoded
}

/**
 * Searches the repository from its root.
 *
 * @category programs
 */
export const keys = Effect.fn("Keys.keys")(function* (): Effect.fn.Return<ReadonlyArray<KeysFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["grep", "--untracked", "-I", "-n", "-E", pattern, "--", "."])
  const hits = yield* readGrepHits(answer.stdout)
  const found = A.map(hits, ({ file, line }) => `${file}:${line}`)
  return A.isArrayNonEmpty(found)
    ? A.prepend<KeysFinding, KeysFinding>(
        A.map(found, (place) => KeysFinding.cases.At.make({ place })),
        KeysFinding.cases.Refused.make({})
      )
    : A.of<KeysFinding>(KeysFinding.cases.Clean.make({}))
})
