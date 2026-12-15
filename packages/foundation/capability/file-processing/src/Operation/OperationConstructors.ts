/**
 * Operation constructors for runtime-neutral file processing engines.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import { PosixPath } from "@beep/schema/PosixPath"

import type { ArtifactId } from "../Artifact/Artifact.schema.ts"
import { deriveArtifactId } from "../Artifact/ArtifactConstructors.ts"
import { FileProcessingOperationError } from "./Operation.errors.ts"
import type { ExportArchiveOperation } from "./Operation.schema.ts"

const decodePosixPath = S.decodeEffect(PosixPath)

/**
 * Decode an archive child's relative path and derive its artifact id from the archive source id, mapping either
 * failure to `ArchiveExportFailed`.
 *
 * **Details**
 *
 * Failure messages start with `subject`, as in "libpff child artifact path was not POSIX-normalized." or "libpff child
 * artifact id could not be derived.". `engine`, when given, is copied onto the operation error. Hashing the child id
 * parts needs the `Digest` service.
 *
 * @category constructors
 */
export const deriveArchiveChildArtifact: {
  /**
   * Data-first. The archive operation, the child's path, then the subject and engine for failure messages.
   *
   * **Example** (Derive an archive child artifact)
   *
   * ```ts
   * import { deriveArchiveChildArtifact } from "@beep/file-processing/Operation/OperationConstructors"
   * import { ExportArchiveOperation } from "@beep/file-processing/Operation/OperationSchema"
   * import * as Digest from "effect/crypto/Digest"
   * import * as Effect from "effect/Effect"
   *
   * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
   * const operation = await Effect.runPromise(
   *   ExportArchiveOperation.decodeUnknownEffect({
   *     format: "Pst",
   *     operationId: `operation:${hex}`,
   *     operationKind: "ExportArchive",
   *     preference: { engine: "Libpff" },
   *     source: {
   *       digest: `sha256:${hex}`,
   *       extension: "pst",
   *       id: `artifact:${hex}`,
   *       locator: { kind: "Synthetic", value: "mailbox.pst" },
   *       name: "mailbox.pst",
   *       relativePath: "mailbox.pst",
   *       sizeBytes: 128
   *     }
   *   })
   * )
   * const child = await Effect.runPromise(
   *   deriveArchiveChildArtifact(operation, "children/message.txt", { subject: "Example" }).pipe(
   *     Effect.provide(Digest.layerWebCrypto)
   *   )
   * )
   * child.relativePath // => "children/message.txt"
   * ```
   */
  (
    operation: ExportArchiveOperation,
    path: string,
    options: { readonly subject: string; readonly engine?: string }
  ): Effect.Effect<
    { readonly id: ArtifactId; readonly relativePath: PosixPath },
    FileProcessingOperationError,
    Digest.Digest
  >
  /**
   * Data-last. Fix the child's path and message context, then apply it to an archive operation.
   *
   * **Example** (Reject a path that is not POSIX-normalized)
   *
   * ```ts
   * import { deriveArchiveChildArtifact } from "@beep/file-processing/Operation/OperationConstructors"
   * import { ExportArchiveOperation } from "@beep/file-processing/Operation/OperationSchema"
   * import * as Digest from "effect/crypto/Digest"
   * import * as Effect from "effect/Effect"
   *
   * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
   * const operation = await Effect.runPromise(
   *   ExportArchiveOperation.decodeUnknownEffect({
   *     format: "Pst",
   *     operationId: `operation:${hex}`,
   *     operationKind: "ExportArchive",
   *     preference: { engine: "Libpff" },
   *     source: {
   *       digest: `sha256:${hex}`,
   *       extension: "pst",
   *       id: `artifact:${hex}`,
   *       locator: { kind: "Synthetic", value: "mailbox.pst" },
   *       name: "mailbox.pst",
   *       relativePath: "mailbox.pst",
   *       sizeBytes: 128
   *     }
   *   })
   * )
   * const derive = deriveArchiveChildArtifact("children\\message.txt", { engine: "libpff", subject: "libpff" })
   * const error = await Effect.runPromise(Effect.flip(derive(operation)).pipe(Effect.provide(Digest.layerWebCrypto)))
   * error.reason // => "ArchiveExportFailed"
   * ```
   */
  (
    path: string,
    options: { readonly subject: string; readonly engine?: string }
  ): (
    operation: ExportArchiveOperation
  ) => Effect.Effect<
    { readonly id: ArtifactId; readonly relativePath: PosixPath },
    FileProcessingOperationError,
    Digest.Digest
  >
} = dual(
  3,
  Effect.fn("Operation.deriveArchiveChildArtifact")(function* (
    operation: ExportArchiveOperation,
    path: string,
    options: { readonly subject: string; readonly engine?: string }
  ): Effect.fn.Return<
    { readonly id: ArtifactId; readonly relativePath: PosixPath },
    FileProcessingOperationError,
    Digest.Digest
  > {
    const { subject, ...engine } = options
    const failure = (problem: string) => () =>
      FileProcessingOperationError.fromReason("ArchiveExportFailed", {
        artifactId: operation.source.id,
        ...engine,
        format: operation.format,
        message: `${subject} child artifact ${problem}.`,
        operationId: operation.operationId
      })
    const relativePath = yield* decodePosixPath(path).pipe(Effect.mapError(failure("path was not POSIX-normalized")))
    const id = yield* deriveArtifactId([operation.source.id, relativePath]).pipe(
      Effect.mapError(failure("id could not be derived"))
    )
    return { id, relativePath }
  })
)
