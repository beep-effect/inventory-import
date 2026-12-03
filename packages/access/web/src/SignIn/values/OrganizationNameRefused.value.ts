/**
 * The page that creates a first organization refused the name typed: empty, or spaces only. Sign-up refuses the same
 * name with the same sentence (Benjamin, 2026-11-29, "a name of spaces only at sign-up").
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $AccessWebId } from "../../internal/identity.ts"

const $I = $AccessWebId.create("SignIn")

/** The first organization's name was refused before anything was sent; `message` is the box's sentence. */
export class OrganizationNameRefused extends S.TaggedError<
  OrganizationNameRefused,
  { readonly brand: unique symbol }
>()(
  "OrganizationNameRefused",
  { message: S.String.pipe(S.annotateKey({ description: "What the organization box says" })) },
  $I.annote("OrganizationNameRefused", { description: "The first organization's name was empty or spaces only." })
) {}

/** `OrganizationNameRefused` encoded. */
export declare namespace OrganizationNameRefused {
  export interface Encoded {
    readonly _tag: "OrganizationNameRefused"
    readonly message: string
  }
}
