/**
 * The settings `.dev.vars` gives the Worker when Vite runs it alone. The Cloudflare plugin hands the Worker only the
 * names the app's Cloudflare config declares, and takes a declared secret's value from `.dev.vars`; a text setting
 * keeps the config's own value. So the Vite config declares every name the file sets a secret, over the config, and
 * the file wins, as it did when Wrangler's configuration file configured the Worker.
 *
 * **Details**
 *
 * The one thing not to break: a name the file does not set is not declared a secret, since the plugin warns of every
 * declared secret it finds no value for, and the config's default of that name stays.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

const assignment = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/

/**
 * The names a `.dev.vars` file sets, in its order: a line `NAME=value`, or `export NAME=value`. A comment, a blank line
 * and a line that sets nothing are left out.
 *
 * @category converting
 */
export const devVarsNames = (text: string): ReadonlyArray<string> =>
  A.dedupe(A.flatMap(Str.split(text, "\n"), (line) => O.toArray(Str.match(assignment)(line).pipe(O.flatMap(A.get(1))))))
