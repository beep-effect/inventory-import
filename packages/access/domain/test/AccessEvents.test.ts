/**
 * What the {@link Access} model records holds ids and roles, never a person's name or email: no field of any event
 * of its aggregates is the kernel's {@link DisplayName} or the contract's {@link AccountEmail}, told by each
 * schema's own identifier. The one thing not to break: a name or an email added to an event would have to be erased
 * from history when a person leaves, and this test fails first.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Access } from "@inventory/access-domain/Access.model"
import { DisplayName } from "@inventory/kernel/Text"

/** The identifiers no event field may carry. */
const personal = A.getSomes([
  O.fromUndefinedOr(SchemaAST.resolveIdentifier(DisplayName.ast)),
  O.fromUndefinedOr(SchemaAST.resolveIdentifier(AccountEmail.ast))
])

/** Whether a field's schema is one of the personal ones, by its identifier. */
const isPersonal = (schema: S.Constraint): boolean =>
  O.exists(O.fromUndefinedOr(SchemaAST.resolveIdentifier(schema.ast)), (identifier) => A.contains(personal, identifier))

/** One event class as this test reads it: its tag, and its fields' schemas by name. */
type Recorded = { readonly tag: string; readonly fields: S.Struct.Fields }

/** The fields of one event whose schema is a personal one, each as `<tag>.<field>`. */
const personalFieldsOf = (event: Recorded): ReadonlyArray<string> =>
  A.map(
    A.filter(R.toEntries<string, S.Constraint>(event.fields), ([, schema]) => isPersonal(schema)),
    ([field]) => `${event.tag}.${field}`
  )

it("no event of the access model carries a person's name or email", () => {
  // An event class is a schema class, so it carries its fields' schemas, each read here by its identifier.
  const events = A.flatMap(Access.aggregates, (aggregate): ReadonlyArray<Recorded> => aggregate.definition.events)
  const carried = A.flatMap(events, personalFieldsOf)
  // Both identifiers were found, and there are events to read: the test would otherwise pass on nothing.
  expect(personal).toHaveLength(2)
  expect(A.isReadonlyArrayNonEmpty(events)).toBe(true)
  expect(carried).toEqual([])
})
