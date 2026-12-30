/**
 * What `ci plan` reads of a turbo run asked for with `--dry=json`: each task the run plans, and whether the shared
 * cache holds its result.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * One task turbo would run, and whether the shared cache holds its result
 *
 * **Details**
 *
 * `command` is `<NONEXISTENT>` for a task its package has no script for, which only carries a hash to the tasks after
 * it. `cache.remote` is true when the shared cache answered that it holds the result; a copy on the asking machine
 * alone leaves it false.
 *
 * @see {@link DryTask.Encoded} for fields such as `taskId` and `command`
 * @category models
 */
export class DryTask extends S.Opaque<DryTask, { readonly brand: unique symbol }>()(
  S.Struct({
    taskId: S.NonEmptyString.pipe(S.annotateKey({ description: "The package and the task, joined by #" })),
    command: S.String.pipe(S.annotateKey({ description: "What it runs, `<NONEXISTENT>` where it runs nothing" })),
    cache: S.Struct({
      remote: S.Boolean.pipe(S.annotateKey({ description: "Whether the shared cache holds its result" }))
    }),
    resolvedTaskDefinition: S.Struct({
      cache: S.Boolean.pipe(S.annotateKey({ description: "Whether turbo ever stores its result" }))
    })
  }).pipe(
    $I.annotate("DryTask", {
      description: "One task turbo would run, and whether the shared cache holds its result"
    })
  )
) {}

export declare namespace DryTask {
  /**
   * The encoded value of `DryTask`, written out.
   *
   * @see {@link DryTask} for the schema that checks fields such as `taskId` and `command`
   * @category models
   */
  export interface Encoded {
    readonly taskId: string
    readonly command: string
    readonly cache: { readonly remote: boolean }
    readonly resolvedTaskDefinition: { readonly cache: boolean }
  }
}

/**
 * The tasks a turbo run would run, those they wait for included
 *
 * @see {@link DryRun.Encoded} for the `tasks` field
 * @category models
 */
export class DryRun extends S.Opaque<DryRun, { readonly brand: unique symbol }>()(
  S.Struct({
    tasks: S.Array(DryTask).pipe(S.annotateKey({ description: "Every task the run plans, at any depth" }))
  }).pipe($I.annotate("DryRun", { description: "The tasks a turbo run would run, those they wait for included" }))
) {
  static readonly FromJson = S.fromJsonString(DryRun).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

export declare namespace DryRun {
  /**
   * The encoded value of `DryRun`, written out.
   *
   * @see {@link DryRun} for the schema that checks the `tasks` field
   * @category models
   */
  export interface Encoded {
    readonly tasks: ReadonlyArray<DryTask.Encoded>
  }
}
