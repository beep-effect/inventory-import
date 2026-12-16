/**
 * Locate the installed browser used by repository journeys and capture sessions.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

/** The configured path, or the system locations in lookup order. */
const browserPlaces = (named: O.Option<string>): ReadonlyArray<string> =>
  O.match(named, {
    onNone: () => ["/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser"],
    onSome: (place) => [place]
  })

/**
 * Locate Chrome using the caller's filesystem. A configured CHROME_PATH is authoritative.
 * Failure carries the paths tried in lookup order for the caller's diagnostic.
 *
 * @category programs
 */
export const findSystemChrome = Effect.fn("SystemChrome.find")(function* (
  exists: (path: string) => Effect.Effect<boolean>
): Effect.fn.Return<string, ReadonlyArray<string>> {
  const named = yield* Config.option(Config.String("CHROME_PATH")).pipe(Effect.orElseSucceed(O.none))
  const places = browserPlaces(named)
  const found = yield* Effect.findFirst(places, exists)
  return yield* Effect.fromOption(found).pipe(Effect.mapError(() => places))
})
