/**
 * Receipt for a successful demo sign-in, used to match the returning session before starting an upload.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MemberKey } from "@inventory/kernel/Member"

import { $I } from "../../internal/identity.ts"

/**
 * The workspace to expect after signing in
 *
 * @see {@link DemoSession.Encoded} for the member key and first-use flag returned after sign-in.
 * @category models
 */
export class DemoSession extends S.Opaque<DemoSession, { readonly brand: unique symbol }>()(
  S.Struct({
    firstUse: S.Boolean.pipe(S.annotateKey({ description: "Whether this link created the demo account" })),
    member: MemberKey.pipe(S.annotateKey({ description: "The sole member allowed to start this sample" }))
  }).pipe($I.annotate("DemoSession", { description: "The workspace to expect after signing in" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

export declare namespace DemoSession {
  /**
   * The member key is returned to the authenticated browser, never used to select an account.
   *
   * @see {@link DemoSession} for the schema that checks the member key and first-use flag in the reply.
   * @category models
   */
  export interface Encoded {
    readonly firstUse: boolean
    readonly member: MemberKey.Encoded
  }
}

/**
 * A fresh link after departure opens the account with no member or workspace.
 *
 * @see {@link AccountOnlySession.Encoded} for the response sent to the browser
 * @category models
 */
export class AccountOnlySession extends S.Opaque<AccountOnlySession, { readonly brand: unique symbol }>()(
  S.Struct({
    accountOnly: S.Literal(true).pipe(S.annotateKey({ description: "The account has no demo workspace" }))
  }).pipe($I.annotate("AccountOnlySession", { description: "A returning reviewer signed in without a workspace" }))
) {
  static readonly is = S.is(this)
}
export declare namespace AccountOnlySession {
  /**
   * No member or invitation identifier travels on this path.
   *
   * @see {@link AccountOnlySession} for the decoded receipt
   * @category models
   */
  export interface Encoded {
    readonly accountOnly: true
  }
}
