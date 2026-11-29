/**
 * Where `dev https` takes its certificate from, and what it says on the way: your own pair when both files are named,
 * otherwise the pair it made in `.wrangler/certs` (made by mkcert when it is not there yet).
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

/** A certificate and its key, as paths to PEM files. */
export interface CertificatePair {
  readonly cert: string
  readonly key: string
}

/**
 * The pair to use, and whether it is the person's own (`DEV_HTTPS_CERT` and `DEV_HTTPS_KEY`, both set) or the one this
 * command makes.
 *
 * @example
 * chosenPair({ cert: O.some("a.pem"), key: O.none(), made }) // { pair: made, own: false }
 *
 * @category rules
 */
export const chosenPair = (input: {
  readonly cert: O.Option<string>
  readonly key: O.Option<string>
  readonly made: CertificatePair
}): { readonly pair: CertificatePair; readonly own: boolean } =>
  O.match(O.all({ cert: input.cert, key: input.key }), {
    onNone: () => ({ pair: input.made, own: false }),
    onSome: (pair) => ({ pair, own: true })
  })

/**
 * What to do when there is no certificate and mkcert is not there to make one.
 *
 * @category constants
 */
export const noCertificate =
  "dev:https needs a certificate. Install mkcert (https://github.com/FiloSottile/mkcert) and run this again, or set\n" +
  "DEV_HTTPS_CERT and DEV_HTTPS_KEY to a certificate and key of your own. `bun run dev` needs neither."

/**
 * The lines printed once mkcert made a certificate.
 *
 * @category constants
 */
export const madeLines: ReadonlyArray<string> = [
  "Made a certificate for localhost in .wrangler/certs (git-ignored).",
  "If the browser warns about it, run `mkcert -install` once to trust mkcert's local authority."
]

/**
 * mkcert's words for a certificate of localhost, 127.0.0.1 and ::1, written to `pair`.
 *
 * @category rules
 */
export const mkcertArgs = (pair: CertificatePair): ReadonlyArray<string> => [
  "-cert-file",
  pair.cert,
  "-key-file",
  pair.key,
  "localhost",
  "127.0.0.1",
  "::1"
]
