/**
 * The failures the in-memory file system reports, each the `PlatformError` that Node's adapter gives for the same
 * call on a real disk, built without a hand-written tag.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { FailureRequest } from "../MemoryFileSystem.ts"
import { $I } from "./identity.ts"

/** Every reason Effect's platform layer gives a system failure. */
const FailureReason = LiteralKit([
  "AlreadyExists",
  "BadResource",
  "Busy",
  "DirectoryNotEmpty",
  "InvalidData",
  "NotFound",
  "PermissionDenied",
  "TimedOut",
  "UnexpectedEof",
  "Unknown",
  "WouldBlock",
  "WriteZero"
]).pipe($I.annotate("FailureReason", { description: "Why a file-system call failed, as Effect's platform names it" }))

/** What every reason carries: the module, the method that failed, the path it was given, and what the system said. */
const failureFields = {
  module: S.String.pipe(S.annotateKey({ description: "The platform module that failed" })),
  method: S.String.pipe(S.annotateKey({ description: "The file-system method that failed" })),
  pathOrDescriptor: S.String.pipe(S.annotateKey({ description: "The path the method was given" })),
  description: S.optional(S.String).pipe(S.annotateKey({ description: "What the system said, as Node words it" })),
  syscall: S.optional(S.String).pipe(S.annotateKey({ description: "The system call that failed" }))
}

/** One system failure per reason, so each is built by its own case's constructor. */
const SystemFailure = S.TaggedUnion({
  AlreadyExists: failureFields,
  BadResource: failureFields,
  Busy: failureFields,
  DirectoryNotEmpty: failureFields,
  InvalidData: failureFields,
  NotFound: failureFields,
  PermissionDenied: failureFields,
  TimedOut: failureFields,
  UnexpectedEof: failureFields,
  Unknown: failureFields,
  WouldBlock: failureFields,
  WriteZero: failureFields
}).pipe($I.annotate("SystemFailure", { description: "A file-system failure with its reason, method and path" }))

/**
 * The `PlatformError` a file-system call fails with, for one reason, method and path.
 *
 * @category constructors
 */
export const fail: {
  /**
   * Data-last: the call first, the reason after.
   *
   * **Example** (Fail a read in a pipe)
   *
   * ```ts
   * import { fail } from "./failure.ts"
   *
   * fail({ method: "readFile", path: "/a.txt" })("NotFound").message
   * // => "NotFound: FileSystem.readFile (/a.txt)"
   * ```
   */
  (request: FailureRequest): (reason: PlatformError.SystemErrorTag) => PlatformError.PlatformError
  /**
   * Data-first: the reason and the call.
   *
   * **Example** (Fail a listing)
   *
   * ```ts
   * import { fail } from "./failure.ts"
   *
   * fail("PermissionDenied", { method: "readDirectory", path: "/locked" }).message
   * // => "PermissionDenied: FileSystem.readDirectory (/locked)"
   * ```
   */
  (reason: PlatformError.SystemErrorTag, request: FailureRequest): PlatformError.PlatformError
} = dual(2, (reason: PlatformError.SystemErrorTag, request: FailureRequest): PlatformError.PlatformError => {
  const fields = {
    module: "FileSystem",
    method: request.method,
    pathOrDescriptor: request.path,
    description: request.description,
    syscall: request.syscall
  }
  return PlatformError.systemError(
    FailureReason.match(reason, {
      AlreadyExists: () => SystemFailure.cases.AlreadyExists.make(fields),
      BadResource: () => SystemFailure.cases.BadResource.make(fields),
      Busy: () => SystemFailure.cases.Busy.make(fields),
      DirectoryNotEmpty: () => SystemFailure.cases.DirectoryNotEmpty.make(fields),
      InvalidData: () => SystemFailure.cases.InvalidData.make(fields),
      NotFound: () => SystemFailure.cases.NotFound.make(fields),
      PermissionDenied: () => SystemFailure.cases.PermissionDenied.make(fields),
      TimedOut: () => SystemFailure.cases.TimedOut.make(fields),
      UnexpectedEof: () => SystemFailure.cases.UnexpectedEof.make(fields),
      Unknown: () => SystemFailure.cases.Unknown.make(fields),
      WouldBlock: () => SystemFailure.cases.WouldBlock.make(fields),
      WriteZero: () => SystemFailure.cases.WriteZero.make(fields)
    })
  )
})
