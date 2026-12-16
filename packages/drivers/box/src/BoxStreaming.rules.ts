/**
 * The Box operations that send or receive bytes, which the generator leaves out: uploads, downloads, avatars,
 * thumbnails, zip downloads, chunked uploads and the event stream.
 *
 * **Details**
 *
 * A byte input is a `Uint8Array`, a Node readable or an Effect `Stream`; a byte answer is an Effect `Stream` of
 * `Uint8Array` chunks. Each call holds its own `AbortController`: ending a byte stream early, or interrupting the call,
 * aborts the SDK's request. A URL the caller supplies is refused when it, or any address its host resolves to, is in
 * internal network space.
 *
 * @packageDocumentation
 */

import * as NodeDns from "node:dns"

import * as NodeStream from "@effect/platform-node-shared/NodeStream"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"

import { assertAllowedRemoteUrl, BlockedHostError } from "@beep/schema/SafeRemoteHost"
import { HttpsUrl } from "@beep/schema/URL"

import { BoxError, BoxErrorReason } from "./Box.errors.ts"
import * as M from "./generated/BoxModels.schema.ts"
import {
  decodeWith,
  invokeSdk,
  invokeSdkSync,
  logDriverFailure,
  spanAttributes,
  withCancellation,
  withSdkCall
} from "./internal/boxRuntime.ts"
import { $I } from "./internal/identity.ts"

const isNodeReadable = (value: unknown): value is NodeJS.ReadableStream =>
  P.isObject(value) &&
  P.isFunction(Reflect.get(value, "read")) &&
  P.isFunction(Reflect.get(value, "on")) &&
  P.isFunction(Reflect.get(value, "pipe"))

const BoxNodeReadable = S.declare(isNodeReadable).pipe(
  $I.annotate("BoxNodeReadable", {
    description: "A Node readable that a Box upload reads its bytes from."
  })
)

const BoxByteEffectStream = S.declare((value: unknown): value is Stream.Stream<Uint8Array, BoxError> =>
  Stream.isStream(value)
).pipe(
  $I.annotate("BoxByteEffectStream", {
    description: "An Effect stream of byte chunks that a Box upload reads its bytes from."
  })
)

/**
 * The bytes a Box upload sends: a `Uint8Array`, a Node readable or an Effect stream of byte chunks.
 *
 * **Example** (Bytes in memory)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { BoxByteInput } from "@beep/box/BoxStreaming"
 *
 * S.is(BoxByteInput)(new Uint8Array([1, 2])) // => true
 * ```
 *
 * @see {@link BoxByteInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const BoxByteInput = S.Union([S.Uint8Array, BoxNodeReadable, BoxByteEffectStream]).pipe(
  $I.annotate("BoxByteInput", {
    description: "The bytes a Box upload sends: a Uint8Array, a Node readable or an Effect stream of byte chunks."
  })
)

/**
 * The bytes a Box upload sends.
 *
 * @category models
 */
export type BoxByteInput = typeof BoxByteInput.Type

export declare namespace BoxByteInput {
  /**
   * Encoded representation of {@link BoxByteInput}.
   *
   * @see {@link BoxByteInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = Uint8Array | NodeJS.ReadableStream | Stream.Stream<Uint8Array, BoxError>
}

/**
 * The bytes a Box download answers with, read as they arrive.
 *
 * @category models
 */
export type BoxByteStream = Stream.Stream<Uint8Array, BoxError>

const LastPartIndex = S.Int.check(S.isGreaterThanOrEqualTo(-1)).pipe(
  $I.annotate("LastPartIndex", {
    description: "The index of the last part a chunked upload sent, -1 before the first."
  })
)

/**
 * What a chunked upload has sent so far: the parts, their running hash and where the next part goes.
 *
 * @see {@link BoxPartAccumulator.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxPartAccumulator extends S.Opaque<BoxPartAccumulator, { readonly brand: unique symbol }>()(
  S.Struct({
    fileHash: S.Unknown.annotateKey({ description: "The SDK's running hash of the bytes sent." }),
    fileSize: S.Natural.annotateKey({ description: "The size of the whole file in bytes." }),
    lastIndex: LastPartIndex.annotateKey({ description: "The index of the last part sent, -1 before the first." }),
    parts: M.UploadPart.pipe(S.Array, S.annotateKey({ description: "The parts sent so far." })),
    planUrl: S.optional(S.String).annotateKey({ description: "Where the upload session's plan is read." }),
    uploadPartUrl: S.String.annotateKey({ description: "Where the next part is sent." })
  }).pipe(
    $I.annotate("BoxPartAccumulator", {
      description: "What a chunked upload has sent so far: the parts, their running hash and where the next part goes."
    })
  )
) {}

export declare namespace BoxPartAccumulator {
  /**
   * Encoded representation of {@link BoxPartAccumulator}.
   *
   * @see {@link BoxPartAccumulator} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileHash: unknown
    readonly fileSize: number
    readonly lastIndex: number
    readonly parts: ReadonlyArray<M.UploadPart.Encoded>
    readonly planUrl?: string | undefined
    readonly uploadPartUrl: string
  }
}

/**
 * The body of an avatar upload: the picture's bytes and, optionally, its file name and content type.
 *
 * @see {@link BoxCreateUserAvatarRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxCreateUserAvatarRequestBody extends S.Opaque<
  BoxCreateUserAvatarRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    pic: BoxByteInput.annotateKey({ description: "The picture's bytes." }),
    picContentType: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The picture's content type." })),
    picFileName: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The picture's file name." }))
  }).pipe(
    $I.annotate("BoxCreateUserAvatarRequestBody", {
      description: "The body of an avatar upload: the picture's bytes and, optionally, its file name and content type."
    })
  )
) {}

export declare namespace BoxCreateUserAvatarRequestBody {
  /**
   * Encoded representation of {@link BoxCreateUserAvatarRequestBody}.
   *
   * @see {@link BoxCreateUserAvatarRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly pic: BoxByteInput.Encoded
    readonly picContentType?: string
    readonly picFileName?: string
  }
}

/**
 * The body of a file upload: where it goes and the file's bytes.
 *
 * @see {@link BoxUploadFileRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxUploadFileRequestBody extends S.Opaque<BoxUploadFileRequestBody, { readonly brand: unique symbol }>()(
  S.Struct({
    attributes: M.UploadFileRequestBodyAttributesField.annotateKey({
      description: "The new file's name and folder."
    }),
    file: BoxByteInput.annotateKey({ description: "The file's bytes." }),
    fileContentType: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The file's content type." })),
    fileFileName: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The file name sent with the bytes." }))
  }).pipe(
    $I.annotate("BoxUploadFileRequestBody", {
      description: "The body of a file upload: where it goes and the file's bytes."
    })
  )
) {}

export declare namespace BoxUploadFileRequestBody {
  /**
   * Encoded representation of {@link BoxUploadFileRequestBody}.
   *
   * @see {@link BoxUploadFileRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly attributes: M.UploadFileRequestBodyAttributesField.Encoded
    readonly file: BoxByteInput.Encoded
    readonly fileContentType?: string
    readonly fileFileName?: string
  }
}

/**
 * The body of a new version of a file: its attributes and the new bytes.
 *
 * @see {@link BoxUploadFileVersionRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxUploadFileVersionRequestBody extends S.Opaque<
  BoxUploadFileVersionRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    attributes: M.UploadFileVersionRequestBodyAttributesField.annotateKey({
      description: "The version's name and modification time."
    }),
    file: BoxByteInput.annotateKey({ description: "The new bytes." }),
    fileContentType: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The file's content type." })),
    fileFileName: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The file name sent with the bytes." }))
  }).pipe(
    $I.annotate("BoxUploadFileVersionRequestBody", {
      description: "The body of a new version of a file: its attributes and the new bytes."
    })
  )
) {}

export declare namespace BoxUploadFileVersionRequestBody {
  /**
   * Encoded representation of {@link BoxUploadFileVersionRequestBody}.
   *
   * @see {@link BoxUploadFileVersionRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly attributes: M.UploadFileVersionRequestBodyAttributesField.Encoded
    readonly file: BoxByteInput.Encoded
    readonly fileContentType?: string
    readonly fileFileName?: string
  }
}

/**
 * The body of an upload that Box checks before it accepts the bytes.
 *
 * @see {@link BoxUploadWithPreflightCheckRequestBody.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxUploadWithPreflightCheckRequestBody extends S.Opaque<
  BoxUploadWithPreflightCheckRequestBody,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    attributes: M.UploadWithPreflightCheckRequestBodyAttributesField.annotateKey({
      description: "The new file's name, folder and size."
    }),
    file: BoxByteInput.annotateKey({ description: "The file's bytes." }),
    fileContentType: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The file's content type." })),
    fileFileName: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The file name sent with the bytes." }))
  }).pipe(
    $I.annotate("BoxUploadWithPreflightCheckRequestBody", {
      description: "The body of an upload that Box checks before it accepts the bytes."
    })
  )
) {}

export declare namespace BoxUploadWithPreflightCheckRequestBody {
  /**
   * Encoded representation of {@link BoxUploadWithPreflightCheckRequestBody}.
   *
   * @see {@link BoxUploadWithPreflightCheckRequestBody} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly attributes: M.UploadWithPreflightCheckRequestBodyAttributesField.Encoded
    readonly file: BoxByteInput.Encoded
    readonly fileContentType?: string
    readonly fileFileName?: string
  }
}

/**
 * What a caller gives `avatars.createUserAvatar`.
 *
 * @see {@link BoxCreateUserAvatarPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxCreateUserAvatarPayload extends S.Opaque<
  BoxCreateUserAvatarPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    optionalsInput: M.CreateUserAvatarOptionalsInput.pipe(S.optionalKey),
    requestBody: BoxCreateUserAvatarRequestBody,
    userId: S.String
  }).pipe(
    $I.annotate("BoxCreateUserAvatarPayload", {
      description: "What a caller gives avatars.createUserAvatar."
    })
  )
) {}

export declare namespace BoxCreateUserAvatarPayload {
  /**
   * Encoded representation of {@link BoxCreateUserAvatarPayload}.
   *
   * @see {@link BoxCreateUserAvatarPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly optionalsInput?: M.CreateUserAvatarOptionalsInput.Encoded
    readonly requestBody: BoxCreateUserAvatarRequestBody.Encoded
    readonly userId: string
  }
}

/**
 * What a caller gives `avatars.getUserAvatar`.
 *
 * @see {@link BoxGetUserAvatarPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxGetUserAvatarPayload extends S.Opaque<BoxGetUserAvatarPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    optionalsInput: M.GetUserAvatarOptionalsInput.pipe(S.optionalKey),
    userId: S.String
  }).pipe(
    $I.annotate("BoxGetUserAvatarPayload", {
      description: "What a caller gives avatars.getUserAvatar."
    })
  )
) {}

export declare namespace BoxGetUserAvatarPayload {
  /**
   * Encoded representation of {@link BoxGetUserAvatarPayload}.
   *
   * @see {@link BoxGetUserAvatarPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly optionalsInput?: M.GetUserAvatarOptionalsInput.Encoded
    readonly userId: string
  }
}

/**
 * What a caller gives `downloads.downloadFile`.
 *
 * @see {@link BoxDownloadFilePayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxDownloadFilePayload extends S.Opaque<BoxDownloadFilePayload, { readonly brand: unique symbol }>()(
  S.Struct({
    fileId: S.String,
    optionalsInput: M.DownloadFileOptionalsInput.pipe(S.optionalKey)
  }).pipe(
    $I.annotate("BoxDownloadFilePayload", {
      description: "What a caller gives downloads.downloadFile."
    })
  )
) {}

export declare namespace BoxDownloadFilePayload {
  /**
   * Encoded representation of {@link BoxDownloadFilePayload}.
   *
   * @see {@link BoxDownloadFilePayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileId: string
    readonly optionalsInput?: M.DownloadFileOptionalsInput.Encoded
  }
}

/**
 * What a caller gives `files.getFileThumbnailById`.
 *
 * @see {@link BoxGetFileThumbnailByIdPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxGetFileThumbnailByIdPayload extends S.Opaque<
  BoxGetFileThumbnailByIdPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    extension: M.GetFileThumbnailByIdExtension,
    fileId: S.String,
    optionalsInput: M.GetFileThumbnailByIdOptionalsInput.pipe(S.optionalKey)
  }).pipe(
    $I.annotate("BoxGetFileThumbnailByIdPayload", {
      description: "What a caller gives files.getFileThumbnailById."
    })
  )
) {}

export declare namespace BoxGetFileThumbnailByIdPayload {
  /**
   * Encoded representation of {@link BoxGetFileThumbnailByIdPayload}.
   *
   * @see {@link BoxGetFileThumbnailByIdPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly extension: M.GetFileThumbnailByIdExtension.Encoded
    readonly fileId: string
    readonly optionalsInput?: M.GetFileThumbnailByIdOptionalsInput.Encoded
  }
}

/**
 * What a caller gives `uploads.uploadFile`.
 *
 * @see {@link BoxUploadFilePayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxUploadFilePayload extends S.Opaque<BoxUploadFilePayload, { readonly brand: unique symbol }>()(
  S.Struct({
    optionalsInput: M.UploadFileOptionalsInput.pipe(S.optionalKey),
    requestBody: BoxUploadFileRequestBody
  }).pipe(
    $I.annotate("BoxUploadFilePayload", {
      description: "What a caller gives uploads.uploadFile."
    })
  )
) {}

export declare namespace BoxUploadFilePayload {
  /**
   * Encoded representation of {@link BoxUploadFilePayload}.
   *
   * @see {@link BoxUploadFilePayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly optionalsInput?: M.UploadFileOptionalsInput.Encoded
    readonly requestBody: BoxUploadFileRequestBody.Encoded
  }
}

/**
 * What a caller gives `uploads.uploadFileVersion`.
 *
 * @see {@link BoxUploadFileVersionPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxUploadFileVersionPayload extends S.Opaque<
  BoxUploadFileVersionPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    fileId: S.String,
    optionalsInput: M.UploadFileVersionOptionalsInput.pipe(S.optionalKey),
    requestBody: BoxUploadFileVersionRequestBody
  }).pipe(
    $I.annotate("BoxUploadFileVersionPayload", {
      description: "What a caller gives uploads.uploadFileVersion."
    })
  )
) {}

export declare namespace BoxUploadFileVersionPayload {
  /**
   * Encoded representation of {@link BoxUploadFileVersionPayload}.
   *
   * @see {@link BoxUploadFileVersionPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fileId: string
    readonly optionalsInput?: M.UploadFileVersionOptionalsInput.Encoded
    readonly requestBody: BoxUploadFileVersionRequestBody.Encoded
  }
}

/**
 * What a caller gives `uploads.uploadWithPreflightCheck`.
 *
 * @see {@link BoxUploadWithPreflightCheckPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxUploadWithPreflightCheckPayload extends S.Opaque<
  BoxUploadWithPreflightCheckPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    optionalsInput: M.UploadWithPreflightCheckOptionalsInput.pipe(S.optionalKey),
    requestBody: BoxUploadWithPreflightCheckRequestBody
  }).pipe(
    $I.annotate("BoxUploadWithPreflightCheckPayload", {
      description: "What a caller gives uploads.uploadWithPreflightCheck."
    })
  )
) {}

export declare namespace BoxUploadWithPreflightCheckPayload {
  /**
   * Encoded representation of {@link BoxUploadWithPreflightCheckPayload}.
   *
   * @see {@link BoxUploadWithPreflightCheckPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly optionalsInput?: M.UploadWithPreflightCheckOptionalsInput.Encoded
    readonly requestBody: BoxUploadWithPreflightCheckRequestBody.Encoded
  }
}

/**
 * What a caller gives `chunkedUploads.uploadFilePart`.
 *
 * @see {@link BoxUploadFilePartPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxUploadFilePartPayload extends S.Opaque<BoxUploadFilePartPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    headersInput: M.UploadFilePartHeadersInput,
    optionalsInput: M.UploadFilePartOptionalsInput.pipe(S.optionalKey),
    requestBody: BoxByteInput,
    uploadSessionId: S.String
  }).pipe(
    $I.annotate("BoxUploadFilePartPayload", {
      description: "What a caller gives chunkedUploads.uploadFilePart."
    })
  )
) {}

export declare namespace BoxUploadFilePartPayload {
  /**
   * Encoded representation of {@link BoxUploadFilePartPayload}.
   *
   * @see {@link BoxUploadFilePartPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headersInput: M.UploadFilePartHeadersInput.Encoded
    readonly optionalsInput?: M.UploadFilePartOptionalsInput.Encoded
    readonly requestBody: BoxByteInput.Encoded
    readonly uploadSessionId: string
  }
}

/**
 * What a caller gives `chunkedUploads.uploadFilePartByUrl`.
 *
 * @see {@link BoxUploadFilePartByUrlPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxUploadFilePartByUrlPayload extends S.Opaque<
  BoxUploadFilePartByUrlPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    headersInput: M.UploadFilePartByUrlHeadersInput,
    optionalsInput: M.UploadFilePartByUrlOptionalsInput.pipe(S.optionalKey),
    requestBody: BoxByteInput,
    url: HttpsUrl
  }).pipe(
    $I.annotate("BoxUploadFilePartByUrlPayload", {
      description: "What a caller gives chunkedUploads.uploadFilePartByUrl."
    })
  )
) {}

export declare namespace BoxUploadFilePartByUrlPayload {
  /**
   * Encoded representation of {@link BoxUploadFilePartByUrlPayload}.
   *
   * @see {@link BoxUploadFilePartByUrlPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headersInput: M.UploadFilePartByUrlHeadersInput.Encoded
    readonly optionalsInput?: M.UploadFilePartByUrlOptionalsInput.Encoded
    readonly requestBody: BoxByteInput.Encoded
    readonly url: string
  }
}

/**
 * What a caller gives `chunkedUploads.reducer` and `chunkedUploads.reducerForFileVersion`.
 *
 * @see {@link BoxChunkedUploadReducerPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxChunkedUploadReducerPayload extends S.Opaque<
  BoxChunkedUploadReducerPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    acc: BoxPartAccumulator,
    chunk: BoxByteInput
  }).pipe(
    $I.annotate("BoxChunkedUploadReducerPayload", {
      description: "What a caller gives chunkedUploads.reducer and chunkedUploads.reducerForFileVersion."
    })
  )
) {}

export declare namespace BoxChunkedUploadReducerPayload {
  /**
   * Encoded representation of {@link BoxChunkedUploadReducerPayload}.
   *
   * @see {@link BoxChunkedUploadReducerPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly acc: BoxPartAccumulator.Encoded
    readonly chunk: BoxByteInput.Encoded
  }
}

/**
 * What a caller gives `chunkedUploads.uploadBigFile`.
 *
 * @see {@link BoxUploadBigFilePayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxUploadBigFilePayload extends S.Opaque<BoxUploadBigFilePayload, { readonly brand: unique symbol }>()(
  S.Struct({
    file: BoxByteInput,
    fileName: S.String,
    fileSize: S.Natural,
    parentFolderId: S.String
  }).pipe(
    $I.annotate("BoxUploadBigFilePayload", {
      description: "What a caller gives chunkedUploads.uploadBigFile."
    })
  )
) {}

export declare namespace BoxUploadBigFilePayload {
  /**
   * Encoded representation of {@link BoxUploadBigFilePayload}.
   *
   * @see {@link BoxUploadBigFilePayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly file: BoxByteInput.Encoded
    readonly fileName: string
    readonly fileSize: number
    readonly parentFolderId: string
  }
}

/**
 * What a caller gives `chunkedUploads.uploadBigFileVersion`.
 *
 * @see {@link BoxUploadBigFileVersionPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxUploadBigFileVersionPayload extends S.Opaque<
  BoxUploadBigFileVersionPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    file: BoxByteInput,
    fileId: S.String,
    fileName: S.String.pipe(S.optionalKey),
    fileSize: S.Natural
  }).pipe(
    $I.annotate("BoxUploadBigFileVersionPayload", {
      description: "What a caller gives chunkedUploads.uploadBigFileVersion."
    })
  )
) {}

export declare namespace BoxUploadBigFileVersionPayload {
  /**
   * Encoded representation of {@link BoxUploadBigFileVersionPayload}.
   *
   * @see {@link BoxUploadBigFileVersionPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly file: BoxByteInput.Encoded
    readonly fileId: string
    readonly fileName?: string
    readonly fileSize: number
  }
}

/**
 * What a caller gives `events.getEventStream`.
 *
 * @see {@link BoxGetEventStreamPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxGetEventStreamPayload extends S.Opaque<BoxGetEventStreamPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    headersInput: M.GetEventStreamHeadersInput.pipe(S.optionalKey),
    queryParams: M.GetEventStreamQueryParams.pipe(S.optionalKey)
  }).pipe(
    $I.annotate("BoxGetEventStreamPayload", {
      description: "What a caller gives events.getEventStream."
    })
  )
) {}

export declare namespace BoxGetEventStreamPayload {
  /**
   * Encoded representation of {@link BoxGetEventStreamPayload}.
   *
   * @see {@link BoxGetEventStreamPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headersInput?: M.GetEventStreamHeadersInput.Encoded
    readonly queryParams?: M.GetEventStreamQueryParams.Encoded
  }
}

/**
 * What a caller gives `zipDownloads.getZipDownloadContent`.
 *
 * @see {@link BoxGetZipDownloadContentPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxGetZipDownloadContentPayload extends S.Opaque<
  BoxGetZipDownloadContentPayload,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    downloadUrl: HttpsUrl,
    optionalsInput: M.GetZipDownloadContentOptionalsInput.pipe(S.optionalKey)
  }).pipe(
    $I.annotate("BoxGetZipDownloadContentPayload", {
      description: "What a caller gives zipDownloads.getZipDownloadContent."
    })
  )
) {}

export declare namespace BoxGetZipDownloadContentPayload {
  /**
   * Encoded representation of {@link BoxGetZipDownloadContentPayload}.
   *
   * @see {@link BoxGetZipDownloadContentPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly downloadUrl: string
    readonly optionalsInput?: M.GetZipDownloadContentOptionalsInput.Encoded
  }
}

/**
 * What a caller gives `zipDownloads.downloadZip`.
 *
 * @see {@link BoxDownloadZipPayload.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxDownloadZipPayload extends S.Opaque<BoxDownloadZipPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    optionalsInput: M.DownloadZipOptionalsInput.pipe(S.optionalKey),
    requestBody: M.ZipDownloadRequest
  }).pipe(
    $I.annotate("BoxDownloadZipPayload", {
      description: "What a caller gives zipDownloads.downloadZip."
    })
  )
) {}

export declare namespace BoxDownloadZipPayload {
  /**
   * Encoded representation of {@link BoxDownloadZipPayload}.
   *
   * @see {@link BoxDownloadZipPayload} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly optionalsInput?: M.DownloadZipOptionalsInput.Encoded
    readonly requestBody: M.ZipDownloadRequest.Encoded
  }
}

const MaybeFileFull = S.OptionFromUndefinedOr(M.FileFull).pipe(
  $I.annotate("MaybeFileFull", {
    description: "The file a new version made, when Box answered with one."
  })
)

/**
 * The byte operations of the Box service, by SDK manager.
 *
 * @category services
 */
export interface BoxStreamingOperations {
  readonly avatars: {
    readonly createUserAvatar: (payload: BoxCreateUserAvatarPayload.Encoded) => Effect.Effect<M.UserAvatar, BoxError>
    readonly getUserAvatar: (payload: BoxGetUserAvatarPayload.Encoded) => BoxByteStream
  }
  readonly chunkedUploads: {
    readonly reducer: (payload: BoxChunkedUploadReducerPayload.Encoded) => Effect.Effect<BoxPartAccumulator, BoxError>
    readonly reducerForFileVersion: (
      payload: BoxChunkedUploadReducerPayload.Encoded
    ) => Effect.Effect<BoxPartAccumulator, BoxError>
    readonly uploadBigFile: (payload: BoxUploadBigFilePayload.Encoded) => Effect.Effect<M.FileFull, BoxError>
    readonly uploadBigFileVersion: (
      payload: BoxUploadBigFileVersionPayload.Encoded
    ) => Effect.Effect<O.Option<M.FileFull>, BoxError>
    readonly uploadFilePart: (payload: BoxUploadFilePartPayload.Encoded) => Effect.Effect<M.UploadedPart, BoxError>
    readonly uploadFilePartByUrl: (
      payload: BoxUploadFilePartByUrlPayload.Encoded
    ) => Effect.Effect<M.UploadedPart, BoxError>
  }
  readonly downloads: {
    readonly downloadFile: (payload: BoxDownloadFilePayload.Encoded) => BoxByteStream
  }
  readonly events: {
    readonly getEventStream: (payload: BoxGetEventStreamPayload.Encoded) => Stream.Stream<M.Event, BoxError>
  }
  readonly files: {
    readonly getFileThumbnailById: (payload: BoxGetFileThumbnailByIdPayload.Encoded) => BoxByteStream
  }
  readonly uploads: {
    readonly uploadFile: (payload: BoxUploadFilePayload.Encoded) => Effect.Effect<M.Files, BoxError>
    readonly uploadFileVersion: (payload: BoxUploadFileVersionPayload.Encoded) => Effect.Effect<M.Files, BoxError>
    readonly uploadWithPreflightCheck: (
      payload: BoxUploadWithPreflightCheckPayload.Encoded
    ) => Effect.Effect<M.Files, BoxError>
  }
  readonly zipDownloads: {
    readonly downloadZip: (payload: BoxDownloadZipPayload.Encoded) => BoxByteStream
    readonly getZipDownloadContent: (payload: BoxGetZipDownloadContentPayload.Encoded) => BoxByteStream
  }
}

/** A Node readable of the bytes, whichever form they came in. */
const readableOf = (input: BoxByteInput): NodeJS.ReadableStream => {
  if (P.isUint8Array(input)) return NodeStream.toReadableNever(Stream.make(input))
  if (isNodeReadable(input)) return input
  return NodeStream.toReadableNever(input)
}

const encoder = new TextEncoder()

/** One chunk the SDK's stream emitted, as bytes, or a stream failure when it is neither bytes nor text. */
const chunkBytes =
  (method: M.BoxMethodName) =>
  (chunk: unknown): Effect.Effect<Uint8Array, BoxError> => {
    if (P.isUint8Array(chunk)) return Effect.succeed(chunk)
    if (P.isString(chunk)) return Effect.succeed(encoder.encode(chunk))
    return Effect.fail(BoxError.fromReason(BoxErrorReason.Enum.Stream, { method }))
  }

/** A host's addresses, from the operating system's resolver; a failed lookup refuses the host. */
const resolveHost = (hostname: string): Effect.Effect<ReadonlyArray<string>, BlockedHostError> =>
  Effect.tryPromise({
    try: () => NodeDns.promises.lookup(hostname, { all: true }),
    catch: (cause) =>
      BlockedHostError.make({
        host: hostname,
        message: `Refusing to reach ${hostname}: its address could not be resolved`,
        cause: O.some(cause)
      })
  }).pipe(Effect.map(A.map((record) => record.address)))

/** Refuses a URL whose host, or any address it resolves to, is in internal network space. */
const refuseInternalUrl = (target: {
  readonly method: M.BoxMethodName
  readonly url: string
}): Effect.Effect<void, BoxError> =>
  assertAllowedRemoteUrl(target.url, { resolve: resolveHost }).pipe(
    Effect.mapError((cause) => BoxError.fromReason(BoxErrorReason.Enum.Transport, { cause, method: target.method }))
  )

/** The SDK's byte stream as an Effect stream that aborts the call when it ends. */
const byteStreamOf = (answer: {
  readonly method: M.BoxMethodName
  readonly value: unknown
  readonly controller: AbortController
}): BoxByteStream => {
  const release = Effect.sync(() => answer.controller.abort())
  const value = answer.value
  if (!isNodeReadable(value))
    return Stream.fail(BoxError.fromReason(BoxErrorReason.Enum.Stream, { method: answer.method })).pipe(
      Stream.ensuring(release)
    )
  return NodeStream.fromReadable<unknown, BoxError>({
    evaluate: () => value,
    onError: (cause) => BoxError.fromUnknown({ method: answer.method, cause })
  }).pipe(Stream.mapEffect(chunkBytes(answer.method)), Stream.ensuring(release))
}

/** The SDK's event stream as an Effect stream of decoded events that aborts the call when it ends. */
const eventStreamOf = (answer: {
  readonly method: M.BoxMethodName
  readonly value: unknown
  readonly controller: AbortController
}): Stream.Stream<M.Event, BoxError> => {
  const release = Effect.sync(() => answer.controller.abort())
  const value = answer.value
  if (!isNodeReadable(value))
    return Stream.fail(BoxError.fromReason(BoxErrorReason.Enum.Stream, { method: answer.method })).pipe(
      Stream.ensuring(release)
    )
  return NodeStream.fromReadable<unknown, BoxError>({
    evaluate: () => value,
    onError: (cause) => BoxError.fromUnknown({ method: answer.method, cause })
  }).pipe(
    Stream.mapEffect((event) =>
      S.decodeUnknownEffect(M.Event)(event).pipe(
        Effect.mapError((cause) =>
          BoxError.fromReason(BoxErrorReason.Enum.ResponseDecoding, { cause, method: answer.method })
        )
      )
    ),
    Stream.ensuring(release)
  )
}

/** One byte operation whose answer is a record: the payload decoded, the SDK called, the answer decoded. */
const runRecordCall = <Payload, Success>(call: {
  readonly method: M.BoxMethodName
  readonly payloadSchema: S.ConstraintDecoder<Payload>
  readonly successSchema: S.ConstraintDecoder<Success>
  readonly payload: unknown
  readonly invoke: (held: {
    readonly decoded: Payload
    readonly signal: AbortSignal
  }) => Effect.Effect<unknown, BoxError>
}): Effect.Effect<Success, BoxError> =>
  withSdkCall({
    method: call.method,
    payloadSchema: call.payloadSchema,
    payload: call.payload,
    use: ({ decoded, controller }) =>
      call.invoke({ decoded, signal: controller.signal }).pipe(
        Effect.flatMap((value) =>
          decodeWith({
            schema: call.successSchema,
            value,
            method: call.method,
            reason: BoxErrorReason.Enum.ResponseDecoding
          })
        ),
        Effect.tapError(logDriverFailure("box.streaming_record_failure")),
        Effect.withSpan("Box.streamRecord", { attributes: spanAttributes(call.method) })
      ),
    release: ({ controller }) => Effect.sync(() => controller.abort())
  })

/**
 * One operation whose answer is a stream: the call's controller stays open for the stream and is aborted when the
 * stream ends, or at once when the call fails.
 */
const runStreamCall = <Payload, A>(call: {
  readonly method: M.BoxMethodName
  readonly payloadSchema: S.ConstraintDecoder<Payload>
  readonly payload: unknown
  readonly invoke: (held: {
    readonly decoded: Payload
    readonly signal: AbortSignal
  }) => Effect.Effect<unknown, BoxError>
  readonly streamOf: (answer: {
    readonly method: M.BoxMethodName
    readonly value: unknown
    readonly controller: AbortController
  }) => Stream.Stream<A, BoxError>
}): Stream.Stream<A, BoxError> =>
  Stream.unwrap(
    withSdkCall({
      method: call.method,
      payloadSchema: call.payloadSchema,
      payload: call.payload,
      use: ({ decoded, controller }) =>
        call.invoke({ decoded, signal: controller.signal }).pipe(
          Effect.map((value) => call.streamOf({ method: call.method, value, controller })),
          Effect.tapError(logDriverFailure("box.streaming_failure")),
          Effect.withSpan("Box.streamOpen", { attributes: spanAttributes(call.method) })
        ),
      release: ({ controller, exit }) => (Exit.isSuccess(exit) ? Effect.void : Effect.sync(() => controller.abort()))
    })
  ).pipe(Stream.withSpan("Box.stream", { attributes: spanAttributes(call.method) }))

/**
 * The byte operations of the Box service, bound to one SDK client.
 *
 * **Details**
 *
 * The client is box-node-sdk's `BoxClient`, or any value with the same managers; a missing manager or method fails
 * the call with a `BoxError` whose reason is `SdkShape`.
 *
 * @category constructors
 */
export const makeStreamingOperations = (client: unknown): BoxStreamingOperations => ({
  avatars: {
    createUserAvatar: (payload) =>
      runRecordCall({
        method: "avatars.createUserAvatar",
        payloadSchema: BoxCreateUserAvatarPayload,
        successSchema: M.UserAvatar,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdk({
            client,
            method: "avatars.createUserAvatar",
            args: [
              decoded.userId,
              Struct.assign(decoded.requestBody, { pic: readableOf(decoded.requestBody.pic) }),
              withCancellation({ optionals: decoded.optionalsInput, signal })
            ]
          })
      }),
    getUserAvatar: (payload) =>
      runStreamCall({
        method: "avatars.getUserAvatar",
        payloadSchema: BoxGetUserAvatarPayload,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdk({
            client,
            method: "avatars.getUserAvatar",
            args: [decoded.userId, withCancellation({ optionals: decoded.optionalsInput, signal })]
          }),
        streamOf: byteStreamOf
      })
  },
  chunkedUploads: {
    reducer: (payload) =>
      runRecordCall({
        method: "chunkedUploads.reducer",
        payloadSchema: BoxChunkedUploadReducerPayload,
        successSchema: BoxPartAccumulator,
        payload,
        invoke: ({ decoded }) =>
          invokeSdk({
            client,
            method: "chunkedUploads.reducer",
            args: [decoded.acc, readableOf(decoded.chunk)]
          })
      }),
    reducerForFileVersion: (payload) =>
      runRecordCall({
        method: "chunkedUploads.reducerForFileVersion",
        payloadSchema: BoxChunkedUploadReducerPayload,
        successSchema: BoxPartAccumulator,
        payload,
        invoke: ({ decoded }) =>
          invokeSdk({
            client,
            method: "chunkedUploads.reducerForFileVersion",
            args: [decoded.acc, readableOf(decoded.chunk)]
          })
      }),
    uploadBigFile: (payload) =>
      runRecordCall({
        method: "chunkedUploads.uploadBigFile",
        payloadSchema: BoxUploadBigFilePayload,
        successSchema: M.FileFull,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdk({
            client,
            method: "chunkedUploads.uploadBigFile",
            args: [readableOf(decoded.file), decoded.fileName, decoded.fileSize, decoded.parentFolderId, signal]
          })
      }),
    uploadBigFileVersion: (payload) =>
      runRecordCall({
        method: "chunkedUploads.uploadBigFileVersion",
        payloadSchema: BoxUploadBigFileVersionPayload,
        successSchema: MaybeFileFull,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdk({
            client,
            method: "chunkedUploads.uploadBigFileVersion",
            args: [decoded.fileId, readableOf(decoded.file), decoded.fileSize, decoded.fileName, signal]
          })
      }),
    uploadFilePart: (payload) =>
      runRecordCall({
        method: "chunkedUploads.uploadFilePart",
        payloadSchema: BoxUploadFilePartPayload,
        successSchema: M.UploadedPart,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdk({
            client,
            method: "chunkedUploads.uploadFilePart",
            args: [
              decoded.uploadSessionId,
              readableOf(decoded.requestBody),
              decoded.headersInput,
              withCancellation({ optionals: decoded.optionalsInput, signal })
            ]
          })
      }),
    uploadFilePartByUrl: (payload) =>
      runRecordCall({
        method: "chunkedUploads.uploadFilePartByUrl",
        payloadSchema: BoxUploadFilePartByUrlPayload,
        successSchema: M.UploadedPart,
        payload,
        invoke: ({ decoded, signal }) =>
          refuseInternalUrl({ method: "chunkedUploads.uploadFilePartByUrl", url: decoded.url }).pipe(
            Effect.andThen(
              invokeSdk({
                client,
                method: "chunkedUploads.uploadFilePartByUrl",
                args: [
                  decoded.url,
                  readableOf(decoded.requestBody),
                  decoded.headersInput,
                  withCancellation({ optionals: decoded.optionalsInput, signal })
                ]
              })
            )
          )
      })
  },
  downloads: {
    downloadFile: (payload) =>
      runStreamCall({
        method: "downloads.downloadFile",
        payloadSchema: BoxDownloadFilePayload,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdk({
            client,
            method: "downloads.downloadFile",
            args: [decoded.fileId, withCancellation({ optionals: decoded.optionalsInput, signal })]
          }),
        streamOf: byteStreamOf
      })
  },
  events: {
    getEventStream: (payload) =>
      runStreamCall({
        method: "events.getEventStream",
        payloadSchema: BoxGetEventStreamPayload,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdkSync({
            client,
            method: "events.getEventStream",
            args: [decoded.queryParams, decoded.headersInput, signal]
          }),
        streamOf: eventStreamOf
      })
  },
  files: {
    getFileThumbnailById: (payload) =>
      runStreamCall({
        method: "files.getFileThumbnailById",
        payloadSchema: BoxGetFileThumbnailByIdPayload,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdk({
            client,
            method: "files.getFileThumbnailById",
            args: [decoded.fileId, decoded.extension, withCancellation({ optionals: decoded.optionalsInput, signal })]
          }),
        streamOf: byteStreamOf
      })
  },
  uploads: {
    uploadFile: (payload) =>
      runRecordCall({
        method: "uploads.uploadFile",
        payloadSchema: BoxUploadFilePayload,
        successSchema: M.Files,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdk({
            client,
            method: "uploads.uploadFile",
            args: [
              Struct.assign(decoded.requestBody, { file: readableOf(decoded.requestBody.file) }),
              withCancellation({ optionals: decoded.optionalsInput, signal })
            ]
          })
      }),
    uploadFileVersion: (payload) =>
      runRecordCall({
        method: "uploads.uploadFileVersion",
        payloadSchema: BoxUploadFileVersionPayload,
        successSchema: M.Files,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdk({
            client,
            method: "uploads.uploadFileVersion",
            args: [
              decoded.fileId,
              Struct.assign(decoded.requestBody, { file: readableOf(decoded.requestBody.file) }),
              withCancellation({ optionals: decoded.optionalsInput, signal })
            ]
          })
      }),
    uploadWithPreflightCheck: (payload) =>
      runRecordCall({
        method: "uploads.uploadWithPreflightCheck",
        payloadSchema: BoxUploadWithPreflightCheckPayload,
        successSchema: M.Files,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdk({
            client,
            method: "uploads.uploadWithPreflightCheck",
            args: [
              Struct.assign(decoded.requestBody, { file: readableOf(decoded.requestBody.file) }),
              withCancellation({ optionals: decoded.optionalsInput, signal })
            ]
          })
      })
  },
  zipDownloads: {
    downloadZip: (payload) =>
      runStreamCall({
        method: "zipDownloads.downloadZip",
        payloadSchema: BoxDownloadZipPayload,
        payload,
        invoke: ({ decoded, signal }) =>
          invokeSdk({
            client,
            method: "zipDownloads.downloadZip",
            args: [decoded.requestBody, withCancellation({ optionals: decoded.optionalsInput, signal })]
          }),
        streamOf: byteStreamOf
      }),
    getZipDownloadContent: (payload) =>
      runStreamCall({
        method: "zipDownloads.getZipDownloadContent",
        payloadSchema: BoxGetZipDownloadContentPayload,
        payload,
        invoke: ({ decoded, signal }) =>
          refuseInternalUrl({ method: "zipDownloads.getZipDownloadContent", url: decoded.downloadUrl }).pipe(
            Effect.andThen(
              invokeSdk({
                client,
                method: "zipDownloads.getZipDownloadContent",
                args: [decoded.downloadUrl, withCancellation({ optionals: decoded.optionalsInput, signal })]
              })
            )
          ),
        streamOf: byteStreamOf
      })
  }
})
