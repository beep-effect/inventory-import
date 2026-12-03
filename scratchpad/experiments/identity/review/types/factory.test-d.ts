/**
 * A factory handed the composer and a name (the `makeLimit` scenario): every way an author will try to write one,
 * and which compile.
 * The tries that do not compile are members of one exported record, so the Effect diagnostic that asks every exported
 * function of two values for a pipeable form stays out of the way. Read by `bun run scratch:check`, never run.
 *
 * What the compiler prints at the author's body for each try that does not compile (quoted from `tsrs`):
 *
 *   (name: string) => identity.id(name):
 *     TS2345 Argument of type 'string' is not assignable to parameter of type 'Name<string>'.
 *       Type 'string' is not assignable to type '{ readonly "identity: refused": "identity: a name is a string literal"; }'.
 *   <N extends string>(name: N) => identity.id(name):
 *     TS2345 Argument of type 'N' is not assignable to parameter of type 'Name<N>'. ... 'N' could be instantiated
 *       with a different subtype of constraint 'string'. ... Type 'N' is not assignable to type 'Refuse<NameProblem<N>>'.
 *     Six lines, no sentence of identity's: the fix (type the parameter `Identity.Name<N>`) is not said.
 *   <const N>(name: Identity.Name<N>) => identity.id(`${name}Limit`):
 *     TS2345 Argument of type 'string' is not assignable to parameter of type 'Name<`${Name<N>}Limit`>'.
 *       Type 'string' is not assignable to type '`${Name<N>}Limit`'.
 *     Refused, rightly (a derived name is not a literal the law can read), but the message does not say why.
 */
import * as S from "effect/Schema"
import { expectTypeOf } from "vitest"

import * as Identity from "../../Identity.ts"
import { $I } from "../../internal/identity.ts"

// 1. The name as `Identity.Name<N>`, a `const N`: compiles, as the scenario writes it.
const byName = <const N extends string>(identity: Identity.Composer, name: Identity.Name<N>) => identity.id(name)
expectTypeOf(byName($I, "Shelf")).toEqualTypeOf<`${string}/Shelf`>()
// @ts-expect-error a bad name is refused at the factory's caller, with the reason
byName($I, "a b")
// The composer typed `Identity.Composer` (P = string) forgets the package: the identifier is `${string}/Shelf`.
// Typing it `Identity.Composer<P>` keeps it. Note for the factory author; no hole.
const byNameKept = <P extends string, const N extends string>(
  identity: Identity.Composer<P>,
  name: Identity.Name<N>
): Identity.Identifier<P, N> => identity.id(name)
expectTypeOf(byNameKept($I, "Shelf")).toEqualTypeOf<"@inventory/probe/Shelf">()

// A union through the factory: accepted, as through `$I.id` (names.test-d.ts).
declare const ab: "A" | "B"
expectTypeOf(byName($I, ab)).toEqualTypeOf<`${string}/A` | `${string}/B`>()

export const refused = {
  // 2. The name as `string`: refused at the body, with the reason. No hole.
  // @ts-expect-error a string handed on
  byString: (identity: Identity.Composer, name: string) => identity.id(name),
  // 3. The name as a bare generic `N`: refused at the body, with a message that does not say what to write (above).
  // The type is right to refuse; the documentation of `Identity.Name` should say "type the parameter Name<N>".
  // @ts-expect-error a generic N handed on
  byGeneric: <N extends string>(identity: Identity.Composer, name: N) => identity.id(name),
  // 4. A name derived from the caller's: refused, rightly.
  byDerived: <const N extends string>(identity: Identity.Composer, name: Identity.Name<N>) =>
    // @ts-expect-error `${name}Limit` is not a literal
    identity.id(`${name}Limit`),
  // 7b. Examples of the wrong type for the schema the factory built: refused.
  limitWrongExamples: <const N extends string>(identity: Identity.Composer, name: Identity.Name<N>) =>
    // @ts-expect-error examples of the wrong type for S.Int
    S.Int.pipe(identity.annotate(name, { description: "d", examples: ["0"] })),
  // 8. The factory handed a ready record, typed as the design offers for it: `Identity.Annotation` is an interface,
  // and an interface has no implicit index signature, so it fits none of the receivers whose record type has one:
  // S.makeFilter (Annotations.Filter), a domain Event or Rejection (Schema's Declaration annotations), S.Class.
  // A hole: the type the design names for factories cannot be used by one. Close in the type: write `Annotation` as
  // a type alias (`type Annotation = { readonly identifier: Identifier; readonly description: string }`), which has
  // the implicit index signature; `proposed.test-d.ts` holds that it then fits all three.
  // @ts-expect-error Identity.Annotation does not fit Annotations.Filter
  filterOf: (annotation: Identity.Annotation) => S.makeFilter((n: number) => n >= 0, annotation)
}

// 5. The parameter typed `Identity.Name<string>`: the author's body compiles, and no call can ever be made. The trap
// is found by the first caller, not the author. Note: the type can do no better than the caller's message.
const byNameOfString = (identity: Identity.Composer, name: Identity.Name<string>) => identity.id(name)
// @ts-expect-error every call refused, "a name is a string literal"
byNameOfString($I, "Shelf")

// 6. A cast at the boundary: `name as Identity.Name<N>` compiles and lets any name through. The type cannot close
// it; a law against `as Identity.Name` (or the repository's ban on unexplained casts) can.
const byCast = <const N extends string>(identity: Identity.Composer, name: N) => identity.id(name as Identity.Name<N>)
expectTypeOf(byCast($I, "shelf limit")).toEqualTypeOf<`${string}/shelf limit`>()

// 7. `annotate` inside the factory, with the schema built there: the record is checked against it (7b above).
const limit = <const N extends string>(identity: Identity.Composer, name: Identity.Name<N>, max: number) =>
  S.Int.check(S.isBetween({ minimum: 0, maximum: max })).pipe(
    identity.annotate(name, { description: `0 to ${max}`, examples: [0] })
  )
expectTypeOf(limit($I, "ShelfLimit", 12).Type).toEqualTypeOf<number>()
