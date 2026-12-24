/**
 * A completed subprocess or the reason it stopped, before the machine renders a ROBOT result.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./identity.ts"

class Exited extends S.Opaque<Exited, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Exited", {
    code: S.Int.pipe(S.annotateKey({ description: "The subprocess exit code" })),
    stdout: S.String.pipe(S.annotateKey({ description: "The contents of standard output" })),
    stderr: S.String.pipe(S.annotateKey({ description: "The contents of standard error" }))
  }).pipe($I.annotate("Exited", { description: "A subprocess that returned an exit code" }))
) {}

class Stopped extends S.Opaque<Stopped, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Stopped", {
    reason: S.String.pipe(S.annotateKey({ description: "Why the subprocess could not finish" }))
  }).pipe($I.annotate("Stopped", { description: "A subprocess that did not reach an exit code" }))
) {}

/**
 * The subprocess output or the reason it stopped
 *
 * **Details**
 *
 * The two outcomes the machine reads from a subprocess.
 *
 * @see {@link ProcessResult.Encoded} for the cases tagged `Exited` and `Stopped`
 * @category models
 */
export const ProcessResult = S.Union([
  Exited.annotateKey({ description: "An exit with captured output" }).pipe(S.Opaque<Exited>()),
  Stopped.annotateKey({ description: "A timeout or another stop without an exit code" }).pipe(S.Opaque<Stopped>())
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("ProcessResult", { description: "The subprocess output or the reason it stopped" })
)

export type ProcessResult = typeof ProcessResult.Type

export declare namespace ProcessResult {
  /**
   * `ProcessResult` on the wire.
   *
   * @see {@link ProcessResult} for the schema that checks the cases tagged `Exited` and `Stopped`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Exited"; readonly code: number; readonly stdout: string; readonly stderr: string }
    | { readonly _tag: "Stopped"; readonly reason: string }
}
