/**
 * What the design's `Name` accepts, put on record. Each `expectTypeOf` below compiles today; a comment says which
 * should not, what it breaks, and whether the type or the law should close it. `proposed.test-d.ts` shows the same
 * calls refused by `Proposed.NameProblem`. Read by `bun run scratch:check`, never run.
 *
 * What the compiler prints for a refused name, quoted from `tsrs` (2026-12-03), in every signature alike:
 *
 *   $I.id("a b"), $I.named("a b", …), $I.named({ … })("a b"), S.String.pipe($I.annotate("a b", …)),
 *   $I.annotate(S.String, "a b", …), each at the name argument:
 *     error TS2345: Argument of type '"a b"' is not assignable to parameter of type 'Name<"a b">'.
 *       Type 'string' is not assignable to type '{ readonly "identity: refused": "identity: a name holds no white space"; }'.
 *
 * The reason is on the second line, where the cursor is. Readable; the first line's `Name<"a b">` says nothing.
 */
import { expectTypeOf } from "vitest"

import type * as Identity from "../../Identity.ts"
import { $I } from "../../internal/identity.ts"

// A union of literals. Accepted, and should not be: the identifier becomes a union, so a class or a service whose
// identifier is "@inventory/probe/A" | "@inventory/probe/B" is typed as either. The law reads the literal at the
// call and sees none in `$I.id(ab)`; with an explicit type argument it sees "A" and the type says either.
// Close in the type (Proposed: "a name is one literal, not a union of several").
declare const ab: "A" | "B"
expectTypeOf($I.id(ab)).toEqualTypeOf<"@inventory/probe/A" | "@inventory/probe/B">()
expectTypeOf($I.id<"A" | "B">("A")).toEqualTypeOf<"@inventory/probe/A" | "@inventory/probe/B">()
expectTypeOf<Identity.NameProblem<"A" | "B">>().toEqualTypeOf<never>()
// The design's NameProblem distributes over a union: one bad member refuses the whole, so the refusal is an accident.
expectTypeOf<Identity.NameProblem<"A" | "a b">>().toEqualTypeOf<"identity: a name holds no white space">()

// A template with a hole. Accepted, and should not be: `string` is refused, `${string}Id` is not, and its identifier
// is a pattern no law can compare with a class name. Close in the type (Proposed: IsPattern).
declare const hole: `${string}Id`
expectTypeOf($I.id(hole)).toEqualTypeOf<`@inventory/probe/${string}Id`>()
expectTypeOf<Identity.NameProblem<`${string}Id`>>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<`Shelf${number}`>>().toEqualTypeOf<never>()

// White space the design refuses: a space, a newline, a tab, and so a trailing space.
expectTypeOf<Identity.NameProblem<"A\tB">>().toEqualTypeOf<"identity: a name holds no white space">()
expectTypeOf<Identity.NameProblem<"A\nB">>().toEqualTypeOf<"identity: a name holds no white space">()
expectTypeOf<Identity.NameProblem<"Role ">>().toEqualTypeOf<"identity: a name holds no white space">()

// White space the design accepts, and should not: a carriage return and U+2028 split a log line as a newline does
// (log injection); U+00A0 prints as a space and makes two names that look alike. Close in the type.
expectTypeOf<Identity.NameProblem<"A\rB">>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<"A B">>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<"A B">>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<"A\vB">>().toEqualTypeOf<never>()

// Signs the design accepts. Each breaks a reader of the name:
// - an OpenAPI component name must match /^[a-zA-Z0-9.\-_]+$/ (effect JsonSchema.ts:802; Effect rewrites any other
//   character to "_", so "@inventory/probe/Shelf#1" and "@inventory/probe/Shelf:1" both become
//   "_inventory_probe_Shelf_1" and the second is silently suffixed "_1": read in JsonSchema.ts:730-750, not run);
// - a JSON pointer escapes "~" as "~0" and "/" as "~1" (RFC 6901), and a "#" or "%" must be percent-encoded in a URI
//   fragment `$ref`;
// - a Prometheus metric name allows [a-zA-Z_:][a-zA-Z0-9_:]* only, so "." and "-" and an emoji are refused;
// - "." reads as a path separator in `withSpan("Service.method")` names the repository already writes.
// Close in the type, with the shape every name already has (Proposed).
expectTypeOf<Identity.NameProblem<"Role😀">>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<"Shelf.Count">>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<"Shelf#1">>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<"Shelf:Count">>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<"Shelf~1">>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<"Shelf%20">>().toEqualTypeOf<never>()
expectTypeOf<Identity.NameProblem<"Shelf-Count">>().toEqualTypeOf<never>()

// A small first letter and a digit first: accepted. A name equals its class, const, tag or block, and every one of
// the 1,033 names today's composer gives outside packages/foundation and tests is [A-Z][A-Za-z0-9]*. "9Lives" can
// name no class at all. Close in the type, or leave to the law (the name must equal a declaration): Needs Benjamin.
expectTypeOf($I.id("role")).toEqualTypeOf<"@inventory/probe/role">()
expectTypeOf($I.id("9Lives")).toEqualTypeOf<"@inventory/probe/9Lives">()

// A number or a symbol: refused, since `N extends string`.
// @ts-expect-error a number
$I.id(1)
// @ts-expect-error a symbol
$I.id(Symbol.for("Role"))

// A name is not bounded in length: harmless; neither the type nor the law needs to.
expectTypeOf<Identity.NameProblem<"Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa">>()
  .toEqualTypeOf<never>()
