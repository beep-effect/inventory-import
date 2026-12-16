/**
 * Fetching the phone drawer's code ahead of its first press, as a browser call: a load that fails is logged at Debug
 * and nothing more, since the drawer's own `React.lazy` meets it when it is opened. Moved from the root's
 * `ReviewRegion.atoms.ts`; the region's runtime calls it once the review turns out to be narrow.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

class PhoneDrawerChunkNotLoaded extends S.TaggedError<PhoneDrawerChunkNotLoaded, { readonly brand: unique symbol }>(
  $I.id("PhoneDrawerChunkNotLoaded")
)(
  "PhoneDrawerChunkNotLoaded",
  { cause: S.Defect({ includeStack: true }) },
  { description: "The browser could not load the phone review drawer." }
) {
  /** Preserve the cause of the rejected operation. */
  static readonly fromCause = (cause: unknown) => PhoneDrawerChunkNotLoaded.make({ cause })
}

type DrawerLoader = Extract<
  Parameters<typeof Effect.tryPromise<unknown, PhoneDrawerChunkNotLoaded>>[0],
  { readonly try: unknown }
>["try"]

/**
 * Fetches the drawer ahead of time and logs a failed speculative load.
 *
 * @category programs
 */
export const preloadPhoneDrawer = Effect.fn("review.preloadPhoneDrawer")((load: DrawerLoader) =>
  Effect.tryPromise({
    try: load,
    catch: PhoneDrawerChunkNotLoaded.fromCause
  }).pipe(Effect.ignore({ log: "Debug", message: "The phone drawer's code, fetched ahead, did not load" }))
)
