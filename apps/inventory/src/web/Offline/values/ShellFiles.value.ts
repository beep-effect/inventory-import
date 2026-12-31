/**
 * What the build publishes about the offline page, for the browser that prepares it.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../internal/identity.ts"

/**
 * One file of the offline page
 *
 * @see {@link ShellFile.Encoded} for the entry as published
 * @category models
 */
export class ShellFile extends S.Opaque<ShellFile, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.check(
      S.isPattern(/^\/offline-import\/(?:assets\/[\w.-]+-[\w-]{8}\.(?:js|css|woff2|wasm|data))?$/)
    ).annotateKey({ description: "The page itself, or a built file whose name carries its hash" }),
    integrity: S.String.check(S.isPattern(/^sha256-[A-Za-z0-9+/]{43}=$/)).annotateKey({
      description: "The digest the browser checks before it keeps the file"
    })
  }).pipe($I.annotate("ShellFile", { description: "One file of the offline page" }))
) {}
export declare namespace ShellFile {
  /**
   * The path and its digest as the build writes them.
   *
   * @see {@link ShellFile} for the schema that checks both
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly integrity: string
  }
}

/**
 * The offline page's service worker and every file it answers with
 *
 * **Details**
 *
 * The preparing page reads it when the person presses, so the online site's own page carries none of it.
 *
 * @see {@link ShellFiles.Encoded} for the list as published
 * @category models
 */
export class ShellFiles extends S.Opaque<ShellFiles, { readonly brand: unique symbol }>()(
  S.Struct({
    worker: S.String.check(S.isPattern(/^\/offline-import\/shell-[a-f0-9]{64}\.js$/)).annotateKey({
      description: "The service worker's script, also the name of the cache it reads"
    }),
    files: S.NonEmptyArray(ShellFile).annotateKey({ description: "Every file to keep, the page first" })
  }).pipe(
    $I.annotate("ShellFiles", { description: "The offline page's service worker and every file it answers with" })
  )
) {
  /** Where the build publishes the list, from the site's root. */
  static readonly path = "offline-import/files.json"
  static readonly FromJson = S.fromJsonString(ShellFiles).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
  )
}
export declare namespace ShellFiles {
  /**
   * The list as the build writes it.
   *
   * @see {@link ShellFiles} for the schema that checks the list
   * @category models
   */
  export interface Encoded {
    readonly worker: string
    readonly files: A.NonEmptyReadonlyArray<ShellFile.Encoded>
  }
}
