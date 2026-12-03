/**
 * What the type-checker holds of `$I.named` on a block, and what it leaves to the identity law. Read by
 * `bun run scratch:check`, never run.
 */
import * as S from "effect/Schema"
import { expectTypeOf } from "vitest"

import * as Domain from "@alchemy.run/domain"

import { $I } from "./internal/identity.ts"

// The record `named` returns is a `Domain.Annotations`: the call's result is not a fresh literal, so the extra key
// `identifier` is no excess property, and `description` overlaps the weak type.
expectTypeOf($I.named("Bin", { description: "d" })).toExtend<Domain.Annotations>()
expectTypeOf($I.named("BinFull", { description: "d", httpApiStatus: 409 }).identifier).toEqualTypeOf<
  "@inventory/catalog-domain/BinFull"
>()

// Written by hand inline, an `identifier` is accepted by an Event (and a Rejection), whose record is also Effect's own
// declaration annotations. On every other maker, typed `Domain.Annotations`, the library alone refuses it (TS2353)
// and does not type `X.annotations.identifier`: checked by type-checking this folder alone (the report says how).
// Not asserted here, because `candidates/makers/scenarios.ts` augments `Annotations` with `identifier` and `title` for
// the whole scratchpad project, so in `bun run scratch:check` both compile.
export class InlineEvent extends Domain.Event(
  "InlineEvent",
  {},
  { description: "d", identifier: "@inventory/catalog-domain/InlineEvent" }
) {}

// What the type does not hold: that the name in `named` is the block's own. This compiles, and the event's schema is
// then called `@inventory/catalog-domain/Spilled`. The identity law reads both literals and refuses it.
export class Wrong extends Domain.Event("Overflowed", {}, $I.named("Spilled", { description: "d" })) {}

// What the composer loses: the excess-property check. Inline on a Command, the misspelt key below is refused
// (TS2353, checked on this folder alone); through `named` the record is no fresh literal, so it compiles and the key
// is carried, read by nobody. The library's readers want `httpApiCacheControl`.
export class Misspelt extends Domain.Command(
  "Misspelt",
  { input: { bin: S.String } },
  $I.named("Misspelt", { description: "d", httpApiCacheControll: "private" })
) {}

// A name the composer is not given as a literal is refused, so a block cannot be named from a variable.
declare const computed: string
// @ts-expect-error a name nobody wrote as a literal
$I.named(computed, { description: "d" })
