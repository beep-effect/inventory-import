/**
 * What the Effect language service says of this candidate's forms. Three deliberately wrong declarations were written
 * here, `bun run scratch:check` was read, and they were removed: `@ts-expect-error` does not silence an Effect
 * diagnostic, so they cannot be kept green. What the checker printed is in DESIGN.md, section 6. What stays is the
 * one wrong line that nothing reports, which is why the law exists.
 *
 * @packageDocumentation
 */
import * as Context from "effect/Context"

import { $I } from "./internal/identity.ts"

/**
 * A service whose key names another class. It compiles and no diagnostic reports it (deterministicKeys reads string
 * literals only): the law refuses it by comparing the literal in `$I.id(...)` with the class name.
 */
export class Misnamed extends Context.Service<Misnamed, { readonly n: number }>()($I.id("SomethingElse")) {}
