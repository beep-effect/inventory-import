import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../src/internal/identity.ts"

/** The tab handle reads empty until the browser has assigned this page its own identity. */
export class TabIdentity extends S.Opaque<TabIdentity, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.String.pipe(S.withConstructorDefault(Effect.succeed("")), S.withDecodingDefaultTypeKey(Effect.succeed("")))
  }).pipe($I.annotate("TabIdentity", { description: "Pending tab handle text" }))
) {}
export declare namespace TabIdentity {
  export interface Encoded {
    readonly value?: string
  }
}
