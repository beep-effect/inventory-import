/**
 * `annotate` on a class, put on record. The design says a class takes `$I.id`, and nothing in the type stops
 * `annotate` from taking one; what comes back is no longer the class. `classes.test.ts` shows the run time.
 * Read by `bun run scratch:check`, never run.
 */
import type * as S from "effect/Schema"
import { expectTypeOf } from "vitest"

import type * as Identity from "../../Identity.ts"
import { countAnnotated, missingAnnotated, opAnnotated, type Count, type Missing, type Op } from "./classes.ts"

// S.Class: the type comes back as `Annotated<typeof Count>`, Effect's rebuilt declaration with the class's
// own statics laid over it by `Omit`. It keeps `Type` (Count) but is no longer the class ...
expectTypeOf(countAnnotated).toEqualTypeOf<Identity.Annotated<typeof Count>>()
expectTypeOf(countAnnotated.Type).toEqualTypeOf<Count>()
expectTypeOf(countAnnotated).not.toEqualTypeOf<typeof Count>()
// ... and yet the type says `fields`, `identifier` and `extend` are there, which the run time does not hold
// (classes.test.ts: each is undefined). The type lies; `keepStatics` copies only own keys, and a class's statics
// are inherited from Effect's base class.
expectTypeOf(countAnnotated.fields.n).toEqualTypeOf<S.Int>()
expectTypeOf(countAnnotated.identifier).toEqualTypeOf<string>()
expectTypeOf(countAnnotated).toHaveProperty("extend")

// S.Opaque: Effect's `Opaque` interface sets `Rebuild` to the struct's, so the annotated value's `Type` is the plain
// struct type and the opaque `Op` is lost. A field typed with it accepts any `{ a: string }`.
expectTypeOf(opAnnotated.Type).toEqualTypeOf<{ readonly a: string }>()
expectTypeOf<Op>().not.toEqualTypeOf<typeof opAnnotated.Type>()

// S.TaggedError: as S.Class.
expectTypeOf(missingAnnotated.Type).toEqualTypeOf<Missing>()
expectTypeOf(missingAnnotated).not.toEqualTypeOf<typeof Missing>()
