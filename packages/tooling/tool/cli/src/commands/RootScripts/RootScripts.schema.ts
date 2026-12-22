/**
 * The root scripts that leave the root `package.json` and the command each one ran, as data: what `scripts rewrite`
 * writes in place of a mention of one, and what the Bash hook answers a removed name with. What a rewrite of a file
 * finds is a finding of its own.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A name the root package.json keeps
 *
 * **Details**
 *
 * The names the root `package.json` keeps: the closed list `scripts:check` holds, every other command reached as
 * `bun run beep <group> <command>`.
 *
 * @see {@link KeptScript.Encoded} for the script names retained during synchronization
 * @category models
 */
// literal-case: script names in package.json, typed on the command line
export const KeptScript = LiteralKit([
  "beep",
  "build",
  "check",
  "check:changed",
  "check:full",
  "config-sync",
  "db:make-migrations",
  "db:migrate",
  "db:reset",
  "dev",
  "format",
  "lint",
  "lint:fix",
  "prepare",
  "purge",
  "start",
  "test",
  "version-sync"
]).pipe($I.annotate("KeptScript", { description: "A name the root package.json keeps" }))

export type KeptScript = typeof KeptScript.Type

export declare namespace KeptScript {
  /**
   * The encoded form accepted by the `KeptScript` schema.
   *
   * @see {@link KeptScript} for the schema that checks the script names retained during synchronization
   * @category models
   */
  export type Encoded =
    | "beep"
    | "build"
    | "check"
    | "check:changed"
    | "check:full"
    | "config-sync"
    | "db:make-migrations"
    | "db:migrate"
    | "db:reset"
    | "dev"
    | "format"
    | "lint"
    | "lint:fix"
    | "prepare"
    | "purge"
    | "start"
    | "test"
    | "version-sync"
}

/**
 * A root script that goes, with its command
 *
 * **Details**
 *
 * One root script that goes: its name, and the line that runs its command from the root.
 *
 * @see {@link RemovedScript.Encoded} for fields such as `name` and `command`
 * @category models
 */
export class RemovedScript extends S.Opaque<RemovedScript, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The root script's name (`docs:check`)" })),
    command: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The line that runs its command from the root (`bun run beep docs check`)" })
    ),
    passesDashes: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether words after a `--` still go after a `--`: true where the command hands them on to another tool (turbo's flags after `check run --tier ci --`)"
      })
    )
  }).pipe($I.annotate("RemovedScript", { description: "A root script that goes, with its command" }))
) {}
export declare namespace RemovedScript {
  /**
   * `RemovedScript` as it is written.
   *
   * @see {@link RemovedScript} for the schema that checks fields such as `name` and `command`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly command: string
    readonly passesDashes: boolean
  }
}

/**
 * A text with its mentions of removed scripts rewritten
 *
 * **Details**
 *
 * A text with every mention of a removed script rewritten, and how many there were.
 *
 * @see {@link Rewritten.Encoded} for the `text` and `mentions` fields
 * @category models
 */
export class Rewritten extends S.Opaque<Rewritten, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "The text, each mention naming its command" })),
    mentions: S.Int.pipe(S.annotateKey({ description: "How many mentions were rewritten" }))
  }).pipe($I.annotate("Rewritten", { description: "A text with its mentions of removed scripts rewritten" }))
) {}
export declare namespace Rewritten {
  /**
   * `Rewritten` as it is written.
   *
   * @see {@link Rewritten} for the schema that checks the `text` and `mentions` fields
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly mentions: number
  }
}

/**
 * What a rewrite of mentions of removed scripts finds
 *
 * **Details**
 *
 * What `scripts rewrite` finds: a file it rewrote, a file it would rewrite without `--write`, or no mention in any
 * file it was given.
 *
 * @see {@link RewriteFinding.Encoded} for the input alternatives including `Wrote.Encoded` and `Would.Encoded`
 * @category models
 */
export const RewriteFinding = S.TaggedUnion({
  Wrote: {
    file: S.String.pipe(S.annotateKey({ description: "The file, as it was given" })),
    mentions: S.Int.pipe(S.annotateKey({ description: "How many mentions it rewrote" }))
  },
  Would: {
    file: S.String.pipe(S.annotateKey({ description: "The file, as it was given" })),
    mentions: S.Int.pipe(S.annotateKey({ description: "How many mentions `--write` would rewrite" }))
  },
  Clean: {
    files: S.Int.pipe(S.annotateKey({ description: "How many files it read" }))
  }
}).pipe($I.annotate("RewriteFinding", { description: "What a rewrite of mentions of removed scripts finds" }))
export type RewriteFinding = typeof RewriteFinding.Type
export declare namespace RewriteFinding {
  /**
   * Narrows `RewriteFinding` to records whose `_tag` is `"Wrote"`.
   *
   * @category models
   */
  export type Wrote = Extract<RewriteFinding, { readonly _tag: "Wrote" }>
  /**
   * The wire representation of the `Wrote` case of `RewriteFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Wrote {
    /**
     * The `Wrote` case of `RewriteFinding` in its serialized form, with `file`, `mentions`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Wrote"
      readonly file: string
      readonly mentions: number
    }
  }
  /**
   * Narrows `RewriteFinding` to records whose `_tag` is `"Would"`.
   *
   * @category models
   */
  export type Would = Extract<RewriteFinding, { readonly _tag: "Would" }>
  /**
   * The wire representation of the `Would` case of `RewriteFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Would {
    /**
     * The `Would` case of `RewriteFinding` in its serialized form, with `file`, `mentions`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Would"
      readonly file: string
      readonly mentions: number
    }
  }
  /**
   * Narrows `RewriteFinding` to records whose `_tag` is `"Clean"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type Clean = Extract<RewriteFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `RewriteFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `RewriteFinding` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
      readonly files: number
    }
  }
  /**
   * The encoded form accepted by the `RewriteFinding` schema.
   *
   * @see {@link RewriteFinding} for the schema that distinguishes the cases including `Wrote.Encoded` and `Would.Encoded`
   * @category models
   */
  export type Encoded = Wrote.Encoded | Would.Encoded | Clean.Encoded
}
