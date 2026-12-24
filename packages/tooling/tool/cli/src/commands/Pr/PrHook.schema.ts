/** What the `PreToolUse` hook on Bash reads of Claude Code's payload: the command and its folder. @packageDocumentation */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * A PreToolUse payload for a Bash call: its command and folder
 *
 * **Details**
 *
 * A `PreToolUse` payload for a Bash call, as far as the hook reads it: the command, and the folder it starts in.
 *
 * @see {@link PrHookInput.Encoded} for fields such as `tool_name` and `tool_input`
 * @category models
 */
export class PrHookInput extends S.Opaque<PrHookInput, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Claude Code's tool name
    tool_name: S.tag("Bash").pipe(S.annotateKey({ description: "The tool Claude Code is about to call" })),
    tool_input: S.Struct({
      command: S.String.pipe(S.annotateKey({ description: "The command it is about to run" }))
    }).pipe(S.annotateKey({ description: "The arguments of the Bash call" })),
    cwd: S.OptionFromOptionalKey(S.String).pipe(
      S.annotateKey({ description: "The folder the command starts in, when Claude Code gives it" })
    )
  }).pipe($I.annotate("PrHookInput", { description: "A PreToolUse payload for a Bash call: its command and folder" }))
) {
  static readonly FromJson = S.fromJsonString(PrHookInput).pipe(
    withStatics((codec) => ({
      decodeUnknownOption: S.decodeUnknownOption(codec)
    }))
  )
}

export declare namespace PrHookInput {
  /**
   * The encoded form accepted by the `PrHookInput` schema.
   *
   * @see {@link PrHookInput} for the schema that checks fields such as `tool_name` and `tool_input`
   * @category models
   */
  export interface Encoded {
    readonly tool_name: "Bash"
    readonly tool_input: { readonly command: string }
    readonly cwd?: string
  }
}

/**
 * A ref reserved for the repository owner: main, a release branch or a tag
 *
 * **Details**
 *
 * A ref reserved for the repository owner: `main`, a release branch, or a tag (`refs/tags/…`, or a name such as `v1.2.0`).
 * Nothing is pushed to one, and no pull request comes from one.
 *
 * @see {@link KeptRef.Encoded} for the input alternatives including `Main.Encoded` and `ReleaseBranch.Encoded`
 * @category models
 */
export const KeptRef = S.TaggedUnion({
  Main: {},
  ReleaseBranch: { branch: S.String.pipe(S.annotateKey({ description: "The release branch, release/…" })) },
  Tag: { name: S.String.pipe(S.annotateKey({ description: "The tag's name" })) }
}).pipe(
  $I.annotate("KeptRef", { description: "A ref reserved for the repository owner: main, a release branch or a tag" }),
  withStatics((schema) => ({
    /**
     * A kept ref, said for a refusal.
     *
     * @category rendering
     */
    keptRefWords: schema.match({
      Main: () => "`main`",
      ReleaseBranch: ({ branch }) => `the release branch \`${branch}\``,
      Tag: ({ name }) => `the tag \`${name}\``
    })
  }))
)

export type KeptRef = typeof KeptRef.Type

export declare namespace KeptRef {
  /**
   * Narrows `KeptRef` to records whose `_tag` is `"Main"`.
   *
   * @category models
   */
  export type Main = Extract<KeptRef, { readonly _tag: "Main" }>
  /**
   * The wire representation of the `Main` case of `KeptRef` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Main {
    /**
     * The `Main` case of `KeptRef` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Main"
    }
  }
  /**
   * Narrows `KeptRef` to records whose `_tag` is `"ReleaseBranch"`. Read the decoded payload from `branch`.
   *
   * @category models
   */
  export type ReleaseBranch = Extract<KeptRef, { readonly _tag: "ReleaseBranch" }>
  /**
   * The wire representation of the `ReleaseBranch` case of `KeptRef` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ReleaseBranch {
    /**
     * The `ReleaseBranch` case of `KeptRef` in its serialized form, with `branch`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ReleaseBranch"
      readonly branch: string
    }
  }
  /**
   * Narrows `KeptRef` to records whose `_tag` is `"Tag"`. Read the decoded payload from `name`.
   *
   * @category models
   */
  export type Tag = Extract<KeptRef, { readonly _tag: "Tag" }>
  /**
   * The wire representation of the `Tag` case of `KeptRef` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Tag {
    /**
     * The `Tag` case of `KeptRef` in its serialized form, with `name`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Tag"
      readonly name: string
    }
  }
  /**
   * The encoded form accepted by the `KeptRef` schema.
   *
   * @see {@link KeptRef} for the schema that distinguishes the cases including `Main.Encoded` and `ReleaseBranch.Encoded`
   * @category models
   */
  export type Encoded = Main.Encoded | ReleaseBranch.Encoded | Tag.Encoded
}

/**
 * What a ref is, when it is reserved for the repository owner: a branch is read with or without `refs/heads/`.
 *
 * **Example** (Keeping a release branch during cleanup)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { KeptRef } from "./PrHook.schema.ts"
 * import { keptRef } from "./PrHook.schema.ts"
 *
 * keptRef("release/1.2") // => O.some(KeptRef.cases.ReleaseBranch.make({ branch: "release/1.2" }))
 * ```
 *
 * @category constructors
 */
export const keptRef = (name: string): O.Option<KeptRef> => {
  const branch = Str.startsWith("refs/heads/")(name) ? Str.slice(Str.length("refs/heads/"))(name) : name
  if (branch === "main") return O.some(KeptRef.cases.Main.make({}))
  if (Str.startsWith("release/")(branch)) return O.some(KeptRef.cases.ReleaseBranch.make({ branch }))
  if (Str.startsWith("refs/tags/")(name))
    return O.some(KeptRef.cases.Tag.make({ name: Str.slice(Str.length("refs/tags/"))(name) }))
  if (O.isSome(Str.match(/^v\d/)(name))) return O.some(KeptRef.cases.Tag.make({ name }))
  return O.none()
}
