/**
 * The hidden X display a headed owned browser may open on, and the process that serves it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * A local X display, by the name it was given and the number its server holds
 *
 * @see {@link XDisplay.Encoded} for the `name` and `number` fields
 * @category models
 */
export class XDisplay extends S.Opaque<XDisplay, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The display as it was named, such as :97 or :97.0" })),
    number: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The display number, which names the server's lock file and socket" })
    )
  }).pipe(
    $I.annotate("XDisplay", {
      description: "A local X display, by the name it was given and the number its server holds"
    })
  )
) {}

export declare namespace XDisplay {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link XDisplay} for the schema that checks the `name` and `number` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly number: number
  }
}

const localDisplay = /^:(\d{1,5})(?:\.\d{1,3})?$/

/**
 * A local X display read from its name, such as :97 or :97.0; a Wayland socket or a remote host is refused
 *
 * @see {@link XDisplayFromName.Encoded} for the local display name as text
 * @see {@link XDisplay} for the decoded display
 * @category models
 */
export const XDisplayFromName = S.String.check(S.isPattern(localDisplay)).pipe(
  S.decodeTo(
    XDisplay,
    SchemaTransformation.transform({
      // parseInt reads the digits after the colon and stops at the screen's dot.
      decode: (name) => ({ name, number: Number.parseInt(Str.slice(1)(name), 10) }),
      encode: (display) => display.name
    })
  ),
  $I.annotate("XDisplayFromName", {
    description:
      "A local X display read from its name, such as :97 or :97.0; a Wayland socket or a remote host is refused"
  })
)
export type XDisplayFromName = typeof XDisplayFromName.Type

export declare namespace XDisplayFromName {
  /**
   * The display name as a setting carries it.
   *
   * @see {@link XDisplayFromName} for the decoder that reads a local display name
   * @category models
   */
  export type Encoded = string
}

/**
 * The X servers that draw to memory or to a remote viewer, never to a screen of this machine
 *
 * @see {@link VirtualXServer.Encoded} for the input alternatives `"Xvfb"` and `"Xvnc"`
 * @category models
 */
export const VirtualXServer = LiteralKit(["Xvfb", "Xvnc"]).pipe(
  $I.annotate("VirtualXServer", {
    description: "The X servers that draw to memory or to a remote viewer, never to a screen of this machine"
  })
)
export type VirtualXServer = typeof VirtualXServer.Type

export declare namespace VirtualXServer {
  /**
   * The program names stored.
   *
   * @see {@link VirtualXServer} for the schema that distinguishes the cases `"Xvfb"` and `"Xvnc"`
   * @category models
   */
  export type Encoded = "Xvfb" | "Xvnc"
}

/**
 * What serves an X display: a running process found by the display's lock file, or no server that could be proven
 *
 * @see {@link DisplayOwner.Encoded} for the cases tagged `Running` and `Absent`
 * @category models
 */
export const DisplayOwner = S.TaggedUnion({
  Running: {
    program: S.NonEmptyString.pipe(S.annotateKey({ description: "The file name of the server's executable" })),
    arguments: S.Array(S.String).pipe(S.annotateKey({ description: "The server's command line, program included" }))
  },
  Absent: {
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why no server could be proven for the display" }))
  }
}).pipe(
  $I.annotate("DisplayOwner", {
    description:
      "What serves an X display: a running process found by the display's lock file, or no server that could be proven"
  })
)
export type DisplayOwner = typeof DisplayOwner.Type

export declare namespace DisplayOwner {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link DisplayOwner} for the schema that checks the cases tagged `Running` and `Absent`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Running"; readonly program: string; readonly arguments: ReadonlyArray<string> }
    | { readonly _tag: "Absent"; readonly reason: string }
}
