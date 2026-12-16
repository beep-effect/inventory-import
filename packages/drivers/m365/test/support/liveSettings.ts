/**
 * The settings of this package's live cases, read from the process configuration: a setting counts only when it
 * holds non-blank text that is not an unresolved `op://` reference, so a case skips instead of calling Graph with it.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

/** Whether a setting holds a value: some non-blank text that is not an unresolved `op://` reference. */
const isResolved = (value: string): boolean =>
  Str.isNonEmpty(Str.replace(/\s/g, "")(value)) && !Str.startsWith("op://")(value)

/**
 * A setting's value when it is set and resolved.
 *
 * @category getters
 */
export const setting = (name: string): Effect.Effect<O.Option<string>, Config.ConfigError> =>
  Config.String(name).pipe(Config.option, Effect.map(O.filter(isResolved)))

/**
 * Whether an opt-in setting is set to `1`.
 *
 * @category getters
 */
export const optedIn = (name: string): Effect.Effect<boolean, Config.ConfigError> =>
  setting(name).pipe(Effect.map(O.exists((value) => value === "1")))
