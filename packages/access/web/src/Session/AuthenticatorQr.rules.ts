/**
 * Turn a private authenticator URI into the setup key and a QR code with a four-module quiet zone.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/packages/core/src/lib/qr-code.ts

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"

import { encode } from "uqr"

/**
 * Read the TOTP key for manual setup, without exposing the URI as a link.
 *
 * @category converting
 */
export const setupKey = (uri: Redacted.Redacted<string>): O.Option<Redacted.Redacted<string>> =>
  O.fromNullishOr(URL.parse(Redacted.value(uri))).pipe(
    O.filter((url) => url.protocol === "otpauth:" && url.hostname === "totp"),
    O.flatMap((url) => O.fromNullishOr(url.searchParams.get("secret"))),
    O.filter(Str.isNonEmpty),
    O.map(Redacted.make)
  )

/**
 * Encode locally. The result contains only QR module coordinates and stays private until rendered.
 *
 * @category converting
 */
export const authenticatorQr = (uri: Redacted.Redacted<string>) =>
  setupKey(uri).pipe(
    O.flatMap(() => O.liftThrowable(() => encode(Redacted.value(uri), { border: 4, ecc: "M" }))()),
    O.map(({ data, size }) => ({
      size,
      path: Redacted.make(
        pipe(
          data,
          A.map((row, y) =>
            pipe(
              row,
              A.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")),
              A.join("")
            )
          ),
          A.join("")
        )
      )
    }))
  )
