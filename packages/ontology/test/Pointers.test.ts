/**
 * Checks record and field pointers against the enrolled schema ASTs and the vocabulary. The placement table uses
 * the same helpers and reader as the enrolled records, so it exercises real annotations.
 *
 * **Details**
 *
 * Each negative case changes one input to isolate its rule. An unmarked name or a swapped Activity property
 * changes the expected placement. A retired term fails P14 even when a retired notation of a live scheme can
 * pass P8. The tests also cover classes with no stored ID and exports enrolled as standing for no term.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Model from "effect/schema/Model"
import * as TestSchema from "effect/testing/TestSchema"

import { Vocabulary } from "@beep/vocabulary/Model"
import type { LiftPath, PathMark } from "@beep/vocabulary/Pointer"
import { noTermFor, pathFor, pointerFor, readKeyMark } from "@beep/vocabulary/Pointer"
import type { Curie } from "@beep/vocabulary/Vocab"

import { Activity } from "@inventory/kernel/Activity"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import { vocabulary } from "@inventory/kernel/Terms"
import { aboutClass, aboutPath, aboutProperty, aboutScheme, noTerm } from "@inventory/kernel/TermsPointer"
import { DisplayName } from "@inventory/kernel/Text"

import enrolmentFile from "../enrolment.json" with { type: "json" }
import { enrolled, variants } from "../src/Enrolled.data.ts"
import type { PointerFinding } from "../src/Pointers.rules.ts"
import {
  CollectionEntry,
  Enrolment,
  ModelVariant,
  Placement,
  PointerInput,
  pointerFindings
} from "../src/Pointers.rules.ts"
import { constructsVocabulary } from "./support/constructs.ts"
import { memberWith, twoNodePath } from "./support/member.ts"

const strict = { onExcessProperty: "error", errors: "all" } as const
const decodeVocabulary = (input: unknown) => Vocabulary.decodeUnknownEffect(input, strict)
const decodeEnrolment = (input: unknown) => Enrolment.decodeUnknownEffect(input, strict)

const member = "packages/kernel/src/Member.schema.ts#Member"
const role = "packages/kernel/src/Role.schema.ts#Role"
const activity = "packages/kernel/src/Activity.schema.ts#Activity"
const person = "packages/access/contract/src/People/values/Person.value.ts#Person"
const auditTrail = "packages/access/contract/src/Activity/AuditTrail.read.ts#AuditTrail"
const agentRun = "packages/kernel/src/AgentRun.schema.ts#AgentRun"
const organizationChoice = "packages/access/contract/src/Session/values/OrganizationChoice.value.ts#OrganizationChoice"
const modelCallPurpose = "packages/usage/contract/src/Allowance/values/ModelCallPurpose.value.ts#ModelCallPurpose"
const membership = "packages/access/contract/src/Session/values/Membership.value.ts#Membership"

/** A mark as the reader reads it in a field's key annotations: the helper's object, put on a throwaway schema. */
const reading = (mark: S.Annotations.Key<string>) => readKeyMark(S.String.annotateKey(mark).ast)

const roleGrant = aboutPath([
  {
    property: "inv:grantedTo",
    reverse: true,
    node: "inv:Grant",
    fixed: [{ property: "inv:grantScope", concept: "inv:GrantScopeKindScheme-organization" }]
  },
  { property: "inv:grantsRole" }
])

/** The person's name, reached through the membership's person (report 18 section 7). */
const personName = aboutPath([{ property: "inv:membershipOf", node: "inv:Person" }, { property: "inv:name" }])

/** Report 14 sections 3.3, 3.5 and 3.6, with report 18 section 7: record, field, mark, and `Activity.reference` (decision "failed-confirm-in-activity"), and `Activity.operator`, a screen field. Twenty-six rows. */
const table: ReadonlyArray<readonly [string, string, S.Annotations.Key<string>]> = [
  [member, "id", aboutClass("inv:Member")],
  [member, "name", personName],
  [member, "role", roleGrant],
  [member, "organizationId", aboutProperty("inv:membershipIn")],
  [
    member,
    "organizationName",
    aboutPath([{ property: "inv:membershipIn", node: "inv:Tenant" }, { property: "inv:name" }])
  ],
  [activity, "id", aboutClass("inv:AuditEntry")],
  [activity, "organizationId", aboutProperty("inv:inTenant")],
  [activity, "actorId", aboutProperty("inv:recordedActor")],
  [activity, "actorName", noTerm("Screen")],
  [activity, "action", aboutProperty("inv:action")],
  [activity, "actionLabel", noTerm("Screen")],
  [activity, "detail", noTerm("Screen")],
  [
    activity,
    "agent",
    aboutPath([{ property: "inv:recordedAgentRun", node: "inv:AgentRun" }, { property: "inv:agentName" }])
  ],
  [activity, "operator", noTerm("Screen")],
  [activity, "reference", noTerm("Error")],
  [activity, "createdAt", aboutProperty("inv:recordedAt")],
  [person, "memberId", aboutClass("inv:Member")],
  [person, "name", personName],
  [person, "role", roleGrant],
  [
    person,
    "email",
    aboutPath([{ property: "inv:memberAccount", node: "inv:SignInAccount" }, { property: "inv:accountEmail" }])
  ],
  [person, "joinedAt", aboutProperty("inv:joinedAt")],
  [agentRun, "agent", aboutProperty("inv:agentName")],
  [agentRun, "maxRole", aboutProperty("inv:maxRole")],
  [organizationChoice, "id", aboutClass("inv:Tenant")],
  [organizationChoice, "memberId", noTerm("Screen")],
  [organizationChoice, "name", aboutProperty("inv:name")],
  [
    "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
    "sku",
    aboutPath([
      {
        property: "inv:identifiedBy",
        node: "inv:ItemIdentifier",
        fixed: [{ property: "inv:identifierKind", concept: "inv:IdentifierKindScheme-sku" }]
      },
      { property: "inv:identifierText" }
    ])
  ],
  ["packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields", "name", aboutProperty("inv:name")],
  [
    "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
    "description",
    aboutProperty("inv:description")
  ],
  [
    "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
    "category",
    aboutProperty("inv:itemCategory")
  ],
  ["packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields", "uom", aboutProperty("inv:baseUnit")],
  [
    "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
    "unitCost",
    aboutPath([
      { property: "inv:costOf", node: "inv:CostObservation", reverse: true },
      { property: "inv:costAmount", node: "inv:MoneyAmount" },
      { property: "inv:minorUnits" }
    ])
  ],
  [
    "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
    "quantityOnHand",
    aboutPath([
      { property: "inv:forItem", node: "inv:StockPosition", reverse: true },
      { property: "inv:hasMeasure", node: "inv:InventoryMeasure" },
      { property: "inv:hasQuantity", node: "inv:QuantityValue" },
      { property: "inv:numericValue" }
    ])
  ],
  [
    "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
    "reorderPoint",
    aboutPath([{ property: "inv:reorderPoint", node: "inv:QuantityValue" }, { property: "inv:numericValue" }])
  ],
  [
    "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
    "stocking",
    aboutProperty("inv:lifecycleState")
  ],
  [
    "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
    "lotTracked",
    aboutProperty("inv:trackingMethod")
  ],
  ["packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields", "tags", aboutProperty("inv:taggedWith")],
  [
    "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
    "firstReceivedOn",
    aboutProperty("inv:firstReceivedOn")
  ],
  [
    "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
    "dimensions",
    aboutPath([{ property: "inv:length", node: "inv:QuantityValue" }, { property: "inv:numericValue" }])
  ],
  [
    "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
    "vendors",
    aboutPath([{ property: "inv:offeredItem", node: "inv:VendorItem", reverse: true }, { property: "inv:vendorName" }])
  ],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "sku",
    aboutPath([
      {
        property: "inv:identifiedBy",
        node: "inv:ItemIdentifier",
        fixed: [{ property: "inv:identifierKind", concept: "inv:IdentifierKindScheme-sku" }]
      },
      { property: "inv:identifierText" }
    ])
  ],
  ["packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem", "name", aboutProperty("inv:name")],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "description",
    aboutProperty("inv:description")
  ],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "category",
    aboutProperty("inv:itemCategory")
  ],
  ["packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem", "uom", aboutProperty("inv:baseUnit")],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "unitCost",
    aboutPath([
      { property: "inv:costOf", node: "inv:CostObservation", reverse: true },
      { property: "inv:costAmount", node: "inv:MoneyAmount" },
      { property: "inv:minorUnits" }
    ])
  ],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "quantityOnHand",
    aboutPath([
      { property: "inv:forItem", node: "inv:StockPosition", reverse: true },
      { property: "inv:hasMeasure", node: "inv:InventoryMeasure" },
      { property: "inv:hasQuantity", node: "inv:QuantityValue" },
      { property: "inv:numericValue" }
    ])
  ],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "reorderPoint",
    aboutPath([{ property: "inv:reorderPoint", node: "inv:QuantityValue" }, { property: "inv:numericValue" }])
  ],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "stocking",
    aboutProperty("inv:lifecycleState")
  ],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "lotTracked",
    aboutProperty("inv:trackingMethod")
  ],
  ["packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem", "tags", aboutProperty("inv:taggedWith")],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "firstReceivedOn",
    aboutProperty("inv:firstReceivedOn")
  ],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "dimensions",
    aboutPath([{ property: "inv:length", node: "inv:QuantityValue" }, { property: "inv:numericValue" }])
  ],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "vendors",
    aboutPath([{ property: "inv:offeredItem", node: "inv:VendorItem", reverse: true }, { property: "inv:vendorName" }])
  ],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "id",
    aboutClass("inv:InventoryItemSpecification")
  ],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "aisleLabel",
    noTerm("Deferred", "warehouse")
  ],
  [
    "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
    "shelfCode",
    noTerm("Deferred", "warehouse")
  ],
  ["packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem", "createdAt", noTerm("Bookkeeping")],
  ["packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem", "createdBy", noTerm("Bookkeeping")],
  ["packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem", "revision", noTerm("Bookkeeping")],
  ["packages/catalog/contract/src/Item/values/Vendor.value.ts#Vendor", "vendorName", aboutProperty("inv:vendorName")],
  [
    "packages/catalog/contract/src/Item/values/Vendor.value.ts#Vendor",
    "vendorSku",
    aboutPath([
      {
        property: "inv:identifiedBy",
        node: "inv:ItemIdentifier",
        fixed: [{ property: "inv:identifierKind", concept: "inv:IdentifierKindScheme-vendorSku" }]
      },
      { property: "inv:identifierText" }
    ])
  ],
  [
    "packages/catalog/contract/src/Item/values/Vendor.value.ts#Vendor",
    "unitCost",
    aboutPath([{ property: "inv:unitPrice", node: "inv:MoneyAmount" }, { property: "inv:minorUnits" }])
  ],
  [
    "packages/catalog/contract/src/Item/values/Vendor.value.ts#Vendor",
    "leadTimeDays",
    aboutPath([{ property: "inv:leadTime", node: "inv:QuantityValue" }, { property: "inv:numericValue" }])
  ],
  ["packages/catalog/contract/src/Item/values/Vendor.value.ts#Vendor", "isPreferred", aboutProperty("inv:isPreferred")]
]

const placements = A.map(table, ([entry, field, mark]) => Placement.make({ entry, field, mark: reading(mark) }))

/** The table with one row's mark replaced: a planted field is held to the plant's own mark. */
const placedAs: {
  (field: string, mark: S.Annotations.Key<string>): (entry: string) => ReadonlyArray<Placement>
  (entry: string, field: string, mark: S.Annotations.Key<string>): ReadonlyArray<Placement>
} = dual(3, (entry: string, field: string, mark: S.Annotations.Key<string>): ReadonlyArray<Placement> =>
  A.map(placements, (row) =>
    row.entry === entry && row.field === field ? Placement.make({ entry, field, mark: reading(mark) }) : row
  )
)

/** A finding as its rule, entry and field, so a changed sentence does not fail the gate's test. */
const named = (findings: ReadonlyArray<PointerFinding>) =>
  A.map(findings, (found) => [found.rule, found.entry, O.match(found.field, { onNone: () => "", onSome: identity })])

type GateOverrides = Partial<Omit<PointerInput, "brand">> & {
  readonly enrolled?: Readonly<Record<string, S.Top>>
  readonly variants?: Readonly<Record<string, Readonly<Record<string, S.Top>>>>
}

/** The real inputs, decoded; a negative overrides one of them. */
const inspect = Effect.fn("inspect")(function* (
  overrides: GateOverrides
): Effect.fn.Return<ReadonlyArray<PointerFinding>, S.SchemaError> {
  const decoded = yield* decodeVocabulary(vocabulary)
  const enrolment = yield* decodeEnrolment(enrolmentFile)
  const { enrolled: schemas, variants: modelVariants, ...metadata } = overrides
  const schemaTable = O.match(O.fromUndefinedOr(schemas), { onNone: () => enrolled, onSome: identity })
  const variantTable = O.match(O.fromUndefinedOr(modelVariants), { onNone: () => variants, onSome: identity })
  return pointerFindings(
    PointerInput.make({
      vocabulary: decoded,
      prefix: "inv",
      tenant: "Tenant",
      slices: ["party", "warehouse"],
      enrolment,
      placements,
      ...metadata
    }),
    schemaTable,
    variantTable
  )
})

const pointerReport = (findings: ReadonlyArray<PointerFinding>) =>
  A.join(
    A.map(findings, ({ rule, entry, field, detail }) => {
      const target = O.match(field, { onNone: () => entry, onSome: (name) => `${entry}.${name}` })
      const message = `${rule} ${target} — ${detail}.`
      if (rule === "P3") {
        return `${message} Use S.annotateKey(mark) with exactly one vocabulary pointer or a justified noTerm mark.`
      }
      if (rule === "P13") {
        return `${message} Keep one [entry, field, mark] row in the placement table in Pointers.test.ts for each schema field, using the same mark as the field.`
      }
      return message
    }),
    "\n"
  )

const gate = (overrides: GateOverrides) => Effect.map(inspect(overrides), named)

/** A class's six variants as Enrolled.data.ts maps them. */
const sixOf = <C extends Record<ModelVariant, S.Top>>(model: C) =>
  R.fromEntries(A.map(ModelVariant.literals, (name) => [name, model[name]] as const))

/** Section 6.5's P13 plant as a class: Activity's fields with the tenant and actor properties swapped. */
class Swapped extends Model.Class<Swapped>("Swapped")(
  {
    ...Activity.fields,
    organizationId: OrganizationId.pipe(S.annotateKey(aboutProperty("inv:recordedActor"))),
    actorId: MemberId.pipe(S.annotateKey(aboutProperty("inv:inTenant")))
  },
  { description: "Activity with two marks swapped", ...aboutClass("inv:AuditEntry") }
) {}

/** Activity's fields with createdAt marked on its select variant only: the other variants lose the mark. */
class Uneven extends Model.Class<Uneven>("Uneven")(
  {
    ...Activity.fields,
    createdAt: Model.fieldEvolve(Model.DateTimeInsert, {
      select: (s) => s.annotateKey(aboutProperty("inv:recordedAt"))
    })
  },
  { description: "Activity with createdAt marked on one variant", ...aboutClass("inv:AuditEntry") }
) {}

describe("gate 5, record pointers", () => {
  it.effect(
    "finds nothing in the fourteen enrolled exports, the committed enrolment list and the vocabulary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* inspect({})
      expect(found, pointerReport(found)).toEqual([])
    })
  )

  it.effect(
    "maps the fourteen enrolled exports in order, including the three catalog records and both literal schemes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const enrolment = yield* decodeEnrolment(enrolmentFile)
      const keys = A.map(enrolment, (entry) => `${entry.file}#${entry.export}`)
      expect(keys).toEqual([
        member,
        role,
        activity,
        person,
        auditTrail,
        agentRun,
        organizationChoice,
        modelCallPurpose,
        membership,
        "packages/catalog/contract/src/Item/values/ItemFields.value.ts#ItemFields",
        "packages/catalog/contract/src/Item/values/StoredItem.value.ts#StoredItem",
        "packages/catalog/contract/src/Item/values/Vendor.value.ts#Vendor",
        "packages/catalog/contract/src/Item/values/Uom.value.ts#Uom",
        "packages/catalog/contract/src/values/Category.value.ts#Category"
      ])
      expect(A.map(enrolment, (entry) => entry.as)).toEqual([
        "record",
        "scheme",
        "record",
        "record",
        "collection",
        "record",
        "record",
        "scheme",
        "noTerm",
        "record",
        "record",
        "record",
        "scheme",
        "scheme"
      ])
      expect(R.keys(enrolled)).toEqual(keys)
    })
  )

  it("states sixty-four placements, every field of the eight records once", () => {
    expect(placements).toHaveLength(64)
    expect(A.dedupe(A.map(placements, (row) => `${row.entry}#${row.field}`))).toHaveLength(64)
  })
})

describe("gate 5's negatives, one rule each", () => {
  it.effect(
    "P8: an explicit concept notation still has to name a concept in the scheme",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const misplacedPurpose = S.Literals(["View", "Check"]).annotate({
        ...aboutScheme("inv:ModelCallPurposeScheme"),
        conceptNotations: { View: "unknown", Check: "check" }
      })
      const found = yield* gate({ enrolled: { ...enrolled, [modelCallPurpose]: misplacedPurpose } })
      expect(found).toEqual([["P8", modelCallPurpose, ""]])
    })
  )

  it.effect(
    "P1: Enrolled.data.ts leaves out an export enrolment.json lists",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      // OrganizationChoice, whose terms other records name too: left out, it is missed by P1 alone. Person is the only
      // record that names memberAccount, accountEmail and joinedAt, so leaving it out would draw P11 as well.
      const { [organizationChoice]: _left, ...rest } = enrolled
      const found = yield* gate({ enrolled: rest })
      expect(found).toEqual([["P1", organizationChoice, ""]])
    })
  )

  it.effect(
    "P2: a union of literals in Role's place points at no scheme",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      // literal-case: these fixtures use MemberRoleScheme or AccessLevelScheme concept notations
      const unpointed = S.Literals(["viewer", "editor", "admin"])
      const found = yield* gate({ enrolled: { ...enrolled, [role]: unpointed } })
      expect(found).toEqual([["P2", role, ""]])
    })
  )

  it.effect(
    "tells the author of a new unmarked field where to write both marks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const findings = yield* inspect({
        enrolled: { ...enrolled, [member]: memberWith({ name: DisplayName }) },
        placements: A.filter(placements, (row) => row.entry !== member || row.field !== "name")
      })
      const report = pointerReport(findings)
      expect(report).toContain(`P3 ${member}.name`)
      expect(report).toContain("S.annotateKey(mark)")
      expect(report).toContain(`P13 ${member}.name`)
      expect(report).toContain("[entry, field, mark]")
    })
  )

  it.effect(
    "P3, as section 6.5 plants it: Member's name unmarked; P13 names the same field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const planted = memberWith({ name: DisplayName })
      const found = yield* gate({ enrolled: { ...enrolled, [member]: planted } })
      expect(found).toEqual([
        ["P3", member, "name"],
        ["P13", member, "name"]
      ])
    })
  )

  it.effect(
    "P3 alone: Member's name unmarked, with the table holding the field unmarked too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const planted = memberWith({ name: DisplayName })
      const found = yield* gate({
        enrolled: { ...enrolled, [member]: planted },
        placements: placedAs(member, "name", {})
      })
      expect(found).toEqual([["P3", member, "name"]])
    })
  )

  it.effect(
    "P4: a second field names Member's own class",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const mark = aboutClass("inv:Member")
      const planted = memberWith({ organizationName: DisplayName.pipe(S.annotateKey(mark)) })
      const findings = yield* gate({
        enrolled: { ...enrolled, [member]: planted },
        placements: placedAs(member, "organizationName", mark)
      })
      expect(findings).toEqual([["P4", member, ""]])
    })
  )

  it.effect(
    "P5: a field names a property whose domain is another class",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const mark = aboutProperty("inv:recordedAt")
      const planted = memberWith({ name: DisplayName.pipe(S.annotateKey(mark)) })
      const findings = yield* gate({
        enrolled: { ...enrolled, [member]: planted },
        placements: placedAs(member, "name", mark)
      })
      expect(findings).toEqual([["P5", member, "name"]])
    })
  )

  it.effect(
    "P6: two fields name a property ranging over the tenant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const mark = aboutProperty("inv:inTenant")
      const planted = memberWith({ organizationName: DisplayName.pipe(S.annotateKey(mark)) })
      const findings = yield* gate({
        enrolled: { ...enrolled, [member]: planted },
        placements: placedAs(member, "organizationName", mark)
      })
      expect(findings).toEqual([["P6", member, ""]])
    })
  )

  it.effect(
    "P7: a datatype value step refuses a field that is a union of literals",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const mark = aboutPath([{ property: "inv:membershipOf", node: "inv:Person" }, { property: "inv:name" }])
      const inspectName = (name: S.Top) =>
        inspect({
          enrolled: { ...enrolled, [member]: memberWith({ name: name.annotateKey(mark) }) },
          placements: placedAs(member, "name", mark)
        })
      const accepted = yield* inspectName(DisplayName)
      expect(accepted).toStrictEqual([])
      const found = yield* inspectName(S.Literals(["Ravi", "Dana"]))
      expect(A.map(found, ({ rule, entry, field, detail }) => [rule, entry, field, detail])).toStrictEqual([
        ["P7", member, O.some("name"), "inv:name is a datatype property, fed by a union of literals"]
      ])
    })
  )

  it.effect(
    "P7: the grant step without reverse, so grantedTo runs from the member to the grant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const mark = aboutPath([
        {
          property: "inv:grantedTo",
          node: "inv:Grant",
          fixed: [{ property: "inv:grantScope", concept: "inv:GrantScopeKindScheme-organization" }]
        },
        { property: "inv:grantsRole" }
      ])
      const planted = memberWith({ role: Member.fields.role.annotateKey(mark) })
      const findings = yield* inspect({
        enrolled: { ...enrolled, [member]: planted },
        placements: placedAs(member, "role", mark)
      })
      expect(named(findings)).toEqual([
        ["P7", member, "role"],
        ["P7", member, "role"]
      ])
      expect(A.map(findings, (finding) => finding.detail)).toEqual([
        "inv:grantedTo's range is not Grant, the class of the node it makes",
        "inv:grantedTo's domain is neither Member nor an ancestor of it"
      ])
    })
  )

  it.effect(
    "P7: a reverse grant step cannot reach the record through a scheme range",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const grantedTo = {
        ...vocabulary.objectProperties.grantedTo,
        range: vocabulary.objectProperties.grantScope.range
      }
      const decoded = yield* decodeVocabulary({
        ...vocabulary,
        objectProperties: { ...vocabulary.objectProperties, grantedTo }
      })
      const found = yield* gate({ vocabulary: decoded })
      expect(found).toEqual([
        ["P7", member, "role"],
        ["P7", person, "role"]
      ])
    })
  )

  it.effect(
    "P7: refuses a path taking two node steps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const planted = memberWith({ name: DisplayName.pipe(S.annotateKey(twoNodePath)) })
      const findings = yield* inspect({
        enrolled: { ...enrolled, [member]: planted },
        placements: placedAs(member, "name", twoNodePath)
      })
      expect(named(findings)).toEqual([["P7", member, "name"]])
      expect(A.map(findings, (finding) => finding.detail)).toEqual(["a path takes one node step at most"])
    })
  )

  it.effect(
    "P7: grantedTo and grantScope with no declared domain, which a node step needs exactly",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { domain: _grantedTo, ...grantedTo } = vocabulary.objectProperties.grantedTo
      const { domain: _grantScope, ...grantScope } = vocabulary.objectProperties.grantScope
      const decoded = yield* decodeVocabulary({
        ...vocabulary,
        objectProperties: { ...vocabulary.objectProperties, grantedTo, grantScope }
      })
      const found = yield* gate({ vocabulary: decoded })
      expect(found).toEqual([
        ["P7", member, "role"],
        ["P7", member, "role"],
        ["P7", person, "role"],
        ["P7", person, "role"]
      ])
    })
  )

  it.effect(
    "P5: a term that does not decode, written by hand, names no property",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      // Typed as a plain record, as code the type-checker does not read would write it: `term` is declared to Effect's
      // annotations as text (`@beep/vocabulary`'s `Pointer.ts`), so a number is refused there.
      const mark: Readonly<Record<string, unknown>> = { term: 5 }
      const planted = memberWith({ name: DisplayName.pipe(S.annotateKey(mark)) })
      const found = yield* gate({
        enrolled: { ...enrolled, [member]: planted },
        placements: placedAs(member, "name", mark)
      })
      expect(found).toEqual([["P5", member, "name"]])
    })
  )

  it.effect(
    "P8: a union in Role's place allows a literal its scheme has no notation for",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      // literal-case: these fixtures use MemberRoleScheme or AccessLevelScheme concept notations
      const widened = S.Literals(["viewer", "owner"]).pipe(S.annotate(aboutScheme("inv:MemberRoleScheme")))
      const found = yield* gate({ enrolled: { ...enrolled, [role]: widened } })
      expect(found).toEqual([["P8", role, ""]])
    })
  )

  it.effect(
    "P9: a field deferred to a slice the gate does not know",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const mark = noTermFor<"catalogue">()("Deferred", "catalogue")
      const planted = memberWith({ name: DisplayName.pipe(S.annotateKey(mark)) })
      const findings = yield* gate({
        enrolled: { ...enrolled, [member]: planted },
        placements: placedAs(member, "name", mark)
      })
      expect(findings).toEqual([["P9", member, "name"]])
    })
  )

  it.effect(
    "P2: an enrolled scheme points at a scheme but is no union of literals",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const malformed = S.String.annotate(aboutScheme("inv:MemberRoleScheme"))
      const found = yield* inspect({ enrolled: { ...enrolled, [role]: malformed } })
      expect(named(found)).toStrictEqual([["P2", role, ""]])
      expect(A.map(found, ({ detail }) => detail)).toStrictEqual([
        "the schema is no union of literals pointing at a scheme"
      ])
    })
  )

  it.effect(
    "P10: a class whose createdAt is marked on its select variant only",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* inspect({
        enrolled: { ...enrolled, [activity]: Uneven, [auditTrail]: S.Array(Uneven.json) },
        variants: { ...variants, [activity]: sixOf(Uneven) }
      })
      expect(A.map(found, ({ rule, entry, field, detail }) => [rule, entry, field, detail])).toStrictEqual([
        ["P10", activity, O.some("createdAt"), "the insert variant's mark differs from the class's"],
        ["P10", activity, O.some("createdAt"), "the json variant's mark differs from the class's"]
      ])
    })
  )

  it.effect(
    "P10: Enrolled.data.ts's table for Activity drops a variant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { jsonUpdate: _dropped, ...five } = sixOf(Activity)
      const found = yield* gate({ variants: { ...variants, [activity]: five } })
      expect(found).toEqual([["P10", activity, ""]])
    })
  )

  it.effect(
    "P10: Enrolled.data.ts maps no variants for Activity, which has six",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* gate({ variants: {} })
      expect(found).toEqual([["P10", activity, ""]])
    })
  )

  it.effect(
    "P10: a foreign json mapping leaves AuditTrail bound to the enrolled class's own json",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* inspect({
        variants: { ...variants, [activity]: { ...sixOf(Activity), json: Activity.insert } }
      })
      expect(A.map(found, ({ rule, entry, field, detail }) => [rule, entry, field, detail])).toStrictEqual([
        ["P10", activity, O.none(), "Enrolled.data.ts's json is not the class's own variant"]
      ])
    })
  )

  it.effect(
    "P10: variants mapped for Member, which is no class, and for Role, which is no record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* gate({ variants: { ...variants, [member]: sixOf(Activity), [role]: sixOf(Activity) } })
      expect(found).toEqual([
        ["P10", member, ""],
        ["P10", role, ""]
      ])
    })
  )

  // Records already reference membershipOf through name paths. Only the CQ-P07 fixture supplies evidence for
  // membershipStatus, so removing that evidence isolates P11.
  it.effect(
    "P11: membershipStatus, named by no record, without its fixture evidence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { evidence: _evidence, ...unevidenced } = vocabulary.objectProperties.membershipStatus
      const decoded = yield* decodeVocabulary({
        ...vocabulary,
        objectProperties: { ...vocabulary.objectProperties, membershipStatus: unevidenced }
      })
      const found = yield* gate({ vocabulary: decoded })
      expect(found).toEqual([["P11", "vocabulary", "membershipStatus"]])
    })
  )

  it.effect(
    "P1: reports a runtime-only export and duplicate enrolment independently",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const full = yield* decodeEnrolment(enrolmentFile)
      const withoutChoice = A.filter(full, (entry) => entry.export !== "OrganizationChoice")
      const unmapped = yield* inspect({
        enrolment: withoutChoice,
        placements: A.filter(placements, (row) => row.entry !== organizationChoice)
      })
      expect(named(unmapped)).toEqual([["P1", organizationChoice, ""]])
      expect(A.map(unmapped, (finding) => finding.detail)).toEqual([
        "Enrolled.data.ts maps it, enrolment.json does not"
      ])
      const twice = A.appendAll(
        full,
        A.filter(full, (entry) => entry.export === "Role")
      )
      const duplicate = yield* inspect({ enrolment: twice })
      expect(named(duplicate)).toEqual([["P1", role, ""]])
      expect(A.map(duplicate, (finding) => finding.detail)).toEqual(["enrolment.json lists it twice"])
    })
  )

  it.effect(
    "P1: a well-formed collection reference names an unknown variant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const reference = "packages/kernel/src/Activity.schema.ts#Activity.unknown"
      const enrolment = yield* decodeEnrolment(
        A.map(enrolmentFile, (entry) => ("of" in entry ? { ...entry, of: reference } : entry))
      )
      const findings = yield* inspect({ enrolment })
      expect(named(findings)).toEqual([["P1", auditTrail, ""]])
      expect(A.map(findings, (finding) => finding.detail)).toEqual([
        `${reference} names no variant of an enrolled class`
      ])
    })
  )

  it.effect(
    "CollectionEntry round-trips a dotted file path and an unknown variant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const encoded: CollectionEntry.Encoded = {
        file: "test/versions/v1.2/AuditTrail.read.ts",
        export: "AuditTrail",
        as: "collection",
        of: "test/versions/v1.2/Activity.schema.ts#Activity.unknown"
      }
      const decoded = CollectionEntry.make({
        ...encoded,
        of: { entry: "test/versions/v1.2/Activity.schema.ts#Activity", variant: "unknown" }
      })
      expect(
        S.toJsonSchemaDocument(S.toEncoded(CollectionEntry), { referencePolicy: () => undefined }).schema
      ).toMatchObject({
        properties: { of: { allOf: [{ description: "The element, as file#Export.variant" }] } }
      })
      const asserts = new TestSchema.Asserts(CollectionEntry)
      yield* asserts.decoding().succeedEffect(encoded, decoded)
      yield* asserts.encoding().succeedEffect(decoded, encoded)
    })
  )

  it.effect(
    "P12: a fixed tuple element is refused even when its rest is the class's own variant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const tuple = S.TupleWithRest(S.Tuple([Activity.json]), [Activity.json])
      const found = yield* inspect({ enrolled: { ...enrolled, [auditTrail]: tuple } })
      expect(named(found)).toStrictEqual([["P12", auditTrail, ""]])
      expect(A.map(found, ({ detail }) => detail)).toStrictEqual([
        "the collection is not an array of packages/kernel/src/Activity.schema.ts#Activity.json itself"
      ])
      const array = yield* inspect({ enrolled: { ...enrolled, [auditTrail]: S.Array(Activity.json) } })
      expect(array).toStrictEqual([])
    })
  )

  it.effect(
    "P12: the audit trail's entry names the insert variant, which is not its element",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const enrolment = yield* decodeEnrolment(
        A.map(enrolmentFile, (entry) =>
          "of" in entry ? { ...entry, of: "packages/kernel/src/Activity.schema.ts#Activity.insert" } : entry
        )
      )
      const found = yield* gate({ enrolment })
      expect(found).toEqual([["P12", auditTrail, ""]])
    })
  )

  it.effect(
    "P13, as section 6.5 plants it: Activity's tenant and actor properties swapped; P1 to P12 see nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* gate({
        enrolled: { ...enrolled, [activity]: Swapped, [auditTrail]: S.Array(Swapped.json) },
        variants: { ...variants, [activity]: sixOf(Swapped) }
      })
      expect(found).toEqual([
        ["P13", activity, "organizationId"],
        ["P13", activity, "actorId"]
      ])
    })
  )

  it.effect(
    "P13: identifies a missing placement and a placement for an unknown field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const missing = yield* inspect({
        placements: A.filter(placements, (row) => row.entry !== member || row.field !== "name")
      })
      expect(named(missing)).toEqual([["P13", member, "name"]])
      expect(A.map(missing, (finding) => finding.detail)).toEqual(["the table gives this field no mark"])
      const phantom = Placement.make({ entry: member, field: "phantom", mark: reading(noTerm("Screen")) })
      const extra = yield* inspect({ placements: A.append(placements, phantom) })
      expect(named(extra)).toEqual([["P13", member, "phantom"]])
      expect(A.map(extra, (finding) => finding.detail)).toEqual(["the table names a field the record does not have"])
    })
  )

  it.effect(
    "P13: a table row for Role, which is enrolled as a scheme, not a record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const stray = Placement.make({ entry: role, field: "viewer", mark: reading(noTerm("Screen")) })
      const found = yield* gate({ placements: [...placements, stray] })
      expect(found).toEqual([["P13", role, "viewer"]])
    })
  )
})

// ---------------------------------------------------------------------------------------------------------------
// Category parents and retired terms
// ---------------------------------------------------------------------------------------------------------------

/** The constructs vocabulary's copy with Activity's `action` live again, so the real records find nothing in it and a plant one rule. */
const live = {
  ...constructsVocabulary,
  datatypeProperties: { ...constructsVocabulary.datatypeProperties, action: vocabulary.datatypeProperties.action }
} as const satisfies Vocabulary.Encoded

/** That copy with two properties of this test's own whose domain is the category `Party`, each shown on a fixture. */
const partied = {
  ...live,
  objectProperties: {
    ...live.objectProperties,
    partyGrant: {
      prefLabel: "party grant",
      definition: "Links a party to a grant it holds, a relation of this test's own.",
      domain: "Party",
      range: { kind: "Class", key: "Grant" },
      evidence: "Fixture",
      ratification: { decision: 12 }
    }
  },
  datatypeProperties: {
    ...live.datatypeProperties,
    knownAs: {
      prefLabel: "known as",
      definition: "The name a party is known by, an attribute of this test's own.",
      domain: "Party",
      datatype: "xsd:string",
      evidence: "Fixture",
      ratification: { decision: 12 }
    }
  }
} as const satisfies Vocabulary.Encoded

/**
 * That copy with `scopeKind`, a retired relation of this test's own from a grant to a scheme, as `grantScope` is: a
 * path can fix a grant's scope through it and break P14 alone. The existing retired relation in the fixture cannot serve here: that
 * relation ranges over a class and a fixed property must range over the concept's scheme (P7).
 */
const retiring = {
  ...partied,
  objectProperties: {
    ...partied.objectProperties,
    scopeKind: {
      prefLabel: "scope kind",
      definition:
        "Linked a grant to the kind of its scope, before grant scope replaced it, a relation of this test's own.",
      domain: "Grant",
      range: { kind: "Scheme", key: "GrantScopeKindScheme" },
      deprecation: { kind: "Replaced", replacedBy: "grantScope", since: partied.version },
      ratification: { decision: 33 }
    }
  }
} as const satisfies Vocabulary.Encoded

/**
 * That copy with a live concept, `basic`, in the retired `AccessLevelScheme`, and `accessLevel`, a live relation from a
 * grant to that scheme. Gate 4's C15 refuses a live property whose range is retired (V14), so this copy is incoherent
 * on purpose: it is the one way a path fixes a live concept of a retired scheme without also naming a retired property.
 */
const lapsedScheme = {
  ...retiring,
  objectProperties: {
    ...retiring.objectProperties,
    accessLevel: {
      prefLabel: "access level",
      definition: "Links a grant to the access level it gives, a relation of this test's own.",
      domain: "Grant",
      range: { kind: "Scheme", key: "AccessLevelScheme" },
      ratification: { decision: 33 }
    }
  },
  schemes: {
    ...retiring.schemes,
    AccessLevelScheme: {
      ...retiring.schemes.AccessLevelScheme,
      concepts: {
        ...retiring.schemes.AccessLevelScheme.concepts,
        basic: {
          prefLabel: "Basic access",
          definition: "An access level whose holder could read every record, a concept of this test's own.",
          ratification: { decision: 33 }
        }
      }
    }
  }
} as const satisfies Vocabulary.Encoded

/**
 * The copy with `partied`'s terms and `Run`, a class of this test's own whose records store no id (decision 135), with
 * an attribute of a run and a relation from an audit entry to its run, each shown on a fixture.
 */
const unkeyed = {
  ...partied,
  classes: {
    ...partied.classes,
    Run: {
      prefLabel: "Run",
      definition: "A stretch of work an agent does for one person, a class of this test's own.",
      tag: "Event",
      parent: { kind: "Gist", name: "TemporalRelation" },
      identity: { kind: "Stated", criterion: "the work itself, which no record of this test keys." },
      storesId: false,
      ratification: { decision: 135 }
    }
  },
  objectProperties: {
    ...partied.objectProperties,
    actedThrough: {
      prefLabel: "acted through",
      definition: "Links an audit entry to the run that made its change, a relation of this test's own.",
      domain: "AuditEntry",
      range: { kind: "Class", key: "Run" },
      evidence: "Fixture",
      ratification: { decision: 135 }
    }
  },
  datatypeProperties: {
    ...partied.datatypeProperties,
    runAgent: {
      prefLabel: "run agent",
      definition: "The name of the agent that does a run, an attribute of this test's own.",
      domain: "Run",
      datatype: "xsd:string",
      evidence: "Fixture",
      ratification: { decision: 135 }
    }
  }
} as const satisfies Vocabulary.Encoded

/** The same copy with `Run` storing an id, so P4 asks one field to name it again. */
const keyedRun = {
  ...unkeyed,
  classes: { ...unkeyed.classes, Run: { ...unkeyed.classes.Run, storesId: true } }
} as const satisfies Vocabulary.Encoded

type Planted = typeof lapsedScheme & typeof unkeyed
type PlantedRegistry<K extends string> = {
  readonly inv: { readonly iri: Planted["namespace"]; readonly terms: ReadonlyArray<K> }
}
type PlantedClasses = PlantedRegistry<keyof Planted["classes"] & string>
type PlantedProperties = PlantedRegistry<
  (keyof Planted["objectProperties"] | keyof Planted["datatypeProperties"]) & string
>
type PlantedSchemes = Planted["schemes"]
type PlantedConcept = {
  readonly [K in keyof PlantedSchemes & string]: `inv:${K}-${keyof PlantedSchemes[K]["concepts"] & string}`
}[keyof PlantedSchemes & string]

/** The kernel's helpers, bound to the copy's keys: a class, a property, a scheme, a path. */
const plantedClass = pointerFor<PlantedClasses>()
const plantedProperty = pointerFor<PlantedProperties>()
const plantedScheme = pointerFor<PlantedRegistry<keyof PlantedSchemes & string>>()
const plantedPath = pathFor<Curie<PlantedClasses>, Curie<PlantedProperties>, PlantedConcept>()

const plantedFile = "packages/ontology/test/Pointers.test.ts"

/**
 * A planted record enrolled beside the real ones: the enrolment list with its entry, the schemas with it, and P13's
 * table holding the plant's own marks, so a finding names the rule the plant breaks and no other.
 */
const withRecord: {
  (
    schema: S.Top,
    marks: ReadonlyArray<readonly [string, S.Annotations.Key<string>]>
  ): (
    name: string
  ) => Effect.Effect<Required<Pick<GateOverrides, "enrolment" | "enrolled" | "placements">>, S.SchemaError>
  (
    name: string,
    schema: S.Top,
    marks: ReadonlyArray<readonly [string, S.Annotations.Key<string>]>
  ): Effect.Effect<Required<Pick<GateOverrides, "enrolment" | "enrolled" | "placements">>, S.SchemaError>
} = dual(
  3,
  Effect.fn("withRecord")(function* (
    name: string,
    schema: S.Top,
    marks: ReadonlyArray<readonly [string, S.Annotations.Key<string>]>
  ): Effect.fn.Return<Required<Pick<GateOverrides, "enrolment" | "enrolled" | "placements">>, S.SchemaError> {
    const key = `${plantedFile}#${name}`
    const enrolment = yield* decodeEnrolment([...enrolmentFile, { file: plantedFile, export: name, as: "record" }])
    const rows = A.map(marks, ([field, mark]) => Placement.make({ entry: key, field, mark: reading(mark) }))
    return { enrolment, enrolled: { ...enrolled, [key]: schema }, placements: [...placements, ...rows] }
  })
)

/**
 * A record of `cls` whose `knownAs` fills the property whose domain is `Party`. A `Person` stores no id (decision
 * 161), so its record names its class on its own annotations and has no id field (P4); the others have one.
 */
const knownAsRecord = (cls: "inv:Person" | "inv:Tenant" | "inv:Member") => {
  const known = ["knownAs", plantedProperty("inv:knownAs")] as const
  const id = ["id", plantedClass(cls)] as const
  const fields = { knownAs: S.String.pipe(S.annotateKey(known[1])) }
  return cls === "inv:Person"
    ? withRecord("KnownAs", S.Struct(fields).pipe(S.annotate(plantedClass(cls))), [known])
    : withRecord(
        "KnownAs",
        S.Struct({ id: S.String.pipe(S.annotateKey(id[1])), ...fields }).pipe(S.annotate(plantedClass(cls))),
        [id, known]
      )
}

/** A record of `cls` whose role is reached through `partyGrant`, a relation from a `Party` to its grant; as above. */
const partyGrantRecord = (cls: "inv:Person" | "inv:Member") => {
  const path = plantedPath([{ property: "inv:partyGrant", node: "inv:Grant" }, { property: "inv:grantsRole" }])
  const role = ["role", path] as const
  const id = ["id", plantedClass(cls)] as const
  const fields = { role: Role.pipe(S.annotateKey(path)) }
  return cls === "inv:Person"
    ? withRecord("PartyGrant", S.Struct(fields).pipe(S.annotate(plantedClass(cls))), [role])
    : withRecord(
        "PartyGrant",
        S.Struct({ id: S.String.pipe(S.annotateKey(id[1])), ...fields }).pipe(S.annotate(plantedClass(cls))),
        [id, role]
      )
}

/** A Member record whose one other field, `reached`, a string, is marked with `path`. */
const memberPathRecord = (path: S.Annotations.Key<string>) => {
  const marks = [
    ["id", plantedClass("inv:Member")],
    ["reached", path]
  ] as const
  class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
    S.Struct({
      id: S.String.pipe(S.annotateKey(marks[0][1])),
      reached: S.String.pipe(S.annotateKey(path))
    }).pipe(S.annotate(plantedClass("inv:Member")))
  ) {}
  return withRecord("Reached", schema, marks)
}

/** `Member` with its role path replaced by `mark`, and P13's table holding the plant's mark. */
const memberRoleAs = (mark: PathMark<LiftPath<string, string, string>>): GateOverrides => ({
  enrolled: { ...enrolled, [member]: memberWith({ role: Member.fields.role.annotateKey(mark) }) },
  placements: placedAs(member, "role", mark)
})

const knownAs = `${plantedFile}#KnownAs`
const partyGrant = `${plantedFile}#PartyGrant`
const reached = `${plantedFile}#Reached`

it.effect(
  "P7: a live concept is refused when the fixing relation ranges over another scheme",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    // literal-case: these fixtures name ontology terms by their CURIEs
    const roleWithScope = (concept: "inv:MemberRoleScheme-admin" | "inv:GrantScopeKindScheme-organization") =>
      memberRoleAs(
        aboutPath([
          {
            property: "inv:grantedTo",
            reverse: true,
            node: "inv:Grant",
            fixed: [{ property: "inv:grantScope", concept }]
          },
          { property: "inv:grantsRole" }
        ])
      )
    const found = yield* inspect(roleWithScope("inv:MemberRoleScheme-admin"))
    expect(named(found)).toStrictEqual([["P7", member, "role"]])
    expect(A.map(found, ({ detail }) => detail)).toStrictEqual(["inv:grantScope's range is not MemberRoleScheme"])
    const matching = yield* inspect(roleWithScope("inv:GrantScopeKindScheme-organization"))
    expect(matching).toStrictEqual([])
  })
)

describe("gate 5 on the party slice's constructs", () => {
  it.effect(
    "the real records on step 2's copy: only Activity's action, an attribute the copy withdraws (P14)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(constructsVocabulary)
      const found = yield* gate({ vocabulary: decoded })
      expect(found).toEqual([["P14", activity, "action"]])
    })
  )

  it.effect(
    "the real records on the copy with action live: nothing, the two retired properties no P11 finding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(live)
      const found = yield* gate({ vocabulary: decoded })
      expect(found).toEqual([])
    })
  )

  it.effect(
    "a Person record fills a property whose domain is Party, through its category parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(partied)
      const planted = yield* knownAsRecord("inv:Person")
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([])
    })
  )

  it.effect(
    "a Tenant record fills it too: Tenant is an Organization, and Organization falls under Party",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(partied)
      const planted = yield* knownAsRecord("inv:Tenant")
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([])
    })
  )

  it.effect(
    "P5: a Member record, which falls under no Party, fills the same property",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(partied)
      const planted = yield* knownAsRecord("inv:Member")
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([["P5", knownAs, "knownAs"]])
    })
  )

  it.effect(
    "a Person record's path leaves it along a relation whose domain is Party",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(partied)
      const planted = yield* partyGrantRecord("inv:Person")
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([])
    })
  )

  it.effect(
    "P7: a Member record's path leaves it along the same relation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(partied)
      const planted = yield* partyGrantRecord("inv:Member")
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([["P7", partyGrant, "role"]])
    })
  )

  it.effect(
    "P14: a record pointed at Workspace, a retired class, once though its id field names it too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(live)
      const mark = plantedClass("inv:Workspace")
      class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
        S.Struct({ id: S.String.pipe(S.annotateKey(mark)) }).pipe(S.annotate(mark))
      ) {}
      const planted = yield* withRecord("Retired", schema, [["id", mark]])
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([["P14", `${plantedFile}#Retired`, ""]])
    })
  )

  it.effect(
    "P14: a membership record's organizationId fills workspaceMembership, a retired relation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(live)
      const marks = [
        ["id", plantedClass("inv:Member")],
        ["organizationId", plantedProperty("inv:workspaceMembership")]
      ] as const
      class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
        S.Struct({
          id: S.String.pipe(S.annotateKey(marks[0][1])),
          organizationId: S.String.pipe(S.annotateKey(marks[1][1]))
        }).pipe(S.annotate(plantedClass("inv:Member")))
      ) {}
      const planted = yield* withRecord("Membership", schema, marks)
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([["P14", `${plantedFile}#Membership`, "organizationId"]])
    })
  )

  it.effect(
    "P14: a union in Role's place points at AccessLevelScheme, a retired scheme",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(live)
      // literal-case: these fixtures use MemberRoleScheme or AccessLevelScheme concept notations
      const retired = S.Literals(["full"]).pipe(S.annotate(plantedScheme("inv:AccessLevelScheme")))
      const found = yield* gate({ vocabulary: decoded, enrolled: { ...enrolled, [role]: retired } })
      expect(found).toEqual([["P14", role, ""]])
    })
  )

  it.effect(
    "P8 passes owner, a retired notation of the live MemberRoleScheme kept in Role's literals (V12)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(live)
      // literal-case: these fixtures use MemberRoleScheme or AccessLevelScheme concept notations
      const kept = S.Literals(["viewer", "editor", "admin", "owner"]).pipe(
        S.annotate(plantedScheme("inv:MemberRoleScheme"))
      )
      const found = yield* gate({ vocabulary: decoded, enrolled: { ...enrolled, [role]: kept } })
      expect(found).toEqual([])
    })
  )

  it.effect(
    "P14: Member's role path fixes the grant's scope to whole, a retired concept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(live)
      const mark = plantedPath([
        {
          property: "inv:grantedTo",
          reverse: true,
          node: "inv:Grant",
          fixed: [{ property: "inv:grantScope", concept: "inv:GrantScopeKindScheme-whole" }]
        },
        { property: "inv:grantsRole" }
      ])
      const planted = memberWith({ role: Member.fields.role.annotateKey(mark) })
      const found = yield* gate({
        vocabulary: decoded,
        enrolled: { ...enrolled, [member]: planted },
        placements: placedAs(member, "role", mark)
      })
      expect(found).toEqual([["P14", member, "role"]])
    })
  )

  it.effect(
    "P14: a Member record's path takes a node step along workspaceMembership, a retired relation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(partied)
      const planted = yield* memberPathRecord(
        plantedPath([{ property: "inv:workspaceMembership", node: "inv:Tenant" }, { property: "inv:knownAs" }])
      )
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([["P14", reached, "reached"]])
    })
  )

  it.effect(
    "the same path along membershipIn, the live relation, passes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(partied)
      const planted = yield* memberPathRecord(
        plantedPath([{ property: "inv:membershipIn", node: "inv:Tenant" }, { property: "inv:knownAs" }])
      )
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([])
    })
  )

  it.effect(
    "P14: a Member record's path ends in loggedAt, a retired attribute, on its audit entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(partied)
      const planted = yield* memberPathRecord(
        plantedPath([
          { property: "inv:recordedActor", reverse: true, node: "inv:AuditEntry" },
          { property: "inv:loggedAt" }
        ])
      )
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([["P14", reached, "reached"]])
    })
  )

  it.effect(
    "the same path ending in recordedAt, the live attribute, passes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(partied)
      const planted = yield* memberPathRecord(
        plantedPath([
          { property: "inv:recordedActor", reverse: true, node: "inv:AuditEntry" },
          { property: "inv:recordedAt" }
        ])
      )
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([])
    })
  )

  it.effect(
    "P14 and P7: a path's node is Workspace, a retired class, which no live relation ranges over (V14)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(partied)
      const planted = yield* memberPathRecord(
        plantedPath([{ property: "inv:membershipIn", node: "inv:Workspace" }, { property: "inv:knownAs" }])
      )
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([
        ["P7", reached, "reached"],
        ["P14", reached, "reached"]
      ])
    })
  )

  it.effect(
    "P14: Member's role path fixes the grant's scope through scopeKind, a retired relation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(retiring)
      const mark = plantedPath([
        {
          property: "inv:grantedTo",
          reverse: true,
          node: "inv:Grant",
          fixed: [{ property: "inv:scopeKind", concept: "inv:GrantScopeKindScheme-organization" }]
        },
        { property: "inv:grantsRole" }
      ])
      const found = yield* gate({ vocabulary: decoded, ...memberRoleAs(mark) })
      expect(found).toEqual([["P14", member, "role"]])
    })
  )

  it.effect(
    "a live concept of a retired scheme, fixed through a live relation, is not refused (Needs Benjamin)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(lapsedScheme)
      const mark = plantedPath([
        {
          property: "inv:grantedTo",
          reverse: true,
          node: "inv:Grant",
          fixed: [{ property: "inv:accessLevel", concept: "inv:AccessLevelScheme-basic" }]
        },
        { property: "inv:grantsRole" }
      ])
      const found = yield* gate({ vocabulary: decoded, ...memberRoleAs(mark) })
      expect(found).toEqual([])
    })
  )
})

// ---------------------------------------------------------------------------------------------------------------
// Classes without a stored ID and exports enrolled as standing for no term
// ---------------------------------------------------------------------------------------------------------------

const runFile = `${plantedFile}#Run`

/** A record of `Run` whose `agent` fills `runAgent`, with an `id` field marked as given when one is. */
const runRecord = (id: O.Option<S.Annotations.Key<string>>) => {
  const agentMark = plantedProperty("inv:runAgent")
  const idMarks = O.match(id, { onNone: () => [], onSome: (mark) => [["id", mark] as const] })
  const idFields = O.match(id, { onNone: () => ({}), onSome: (mark) => ({ id: S.String.pipe(S.annotateKey(mark)) }) })
  class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
    S.Struct({ ...idFields, agent: S.String.pipe(S.annotateKey(agentMark)) }).pipe(S.annotate(plantedClass("inv:Run")))
  ) {}
  return withRecord("Run", schema, [...idMarks, ["agent", agentMark]])
}

/** An export enrolled as standing for no term beside the real ones, P13's table untouched. */
const withNoTerm: {
  (
    schema: S.Top
  ): (name: string) => Effect.Effect<Required<Pick<GateOverrides, "enrolment" | "enrolled">>, S.SchemaError>
  (name: string, schema: S.Top): Effect.Effect<Required<Pick<GateOverrides, "enrolment" | "enrolled">>, S.SchemaError>
} = dual(
  2,
  Effect.fn("withNoTerm")(function* (
    name: string,
    schema: S.Top
  ): Effect.fn.Return<Required<Pick<GateOverrides, "enrolment" | "enrolled">>, S.SchemaError> {
    const key = `${plantedFile}#${name}`
    const enrolment = yield* decodeEnrolment([...enrolmentFile, { file: plantedFile, export: name, as: "noTerm" }])
    return { enrolment, enrolled: { ...enrolled, [key]: schema } }
  })
)

/** The sign-in page's words for one membership, as `Membership` holds them: a name and a role, and no member id. */
const wordsFields = { organizationName: DisplayName, role: Role }

const words = `${plantedFile}#Words`

describe("gate 5, a class that stores no id (decision 135)", () => {
  it.effect(
    "near miss: a Run record names its class on its own annotations alone, and no field names it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(unkeyed)
      const planted = yield* runRecord(O.none())
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([])
    })
  )

  it.effect(
    "P4: a Run record whose id field names Run, a class that stores no id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(unkeyed)
      const planted = yield* runRecord(O.some(plantedClass("inv:Run")))
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([["P4", runFile, ""]])
    })
  )

  it.effect(
    "P4 as before: the same record with no id field, once Run stores an id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(keyedRun)
      const planted = yield* runRecord(O.none())
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([["P4", runFile, ""]])
    })
  )

  it.effect(
    "an audit entry's agent reached through a run's node passes: the lift, not gate 5, refuses the node",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(unkeyed)
      const path = plantedPath([{ property: "inv:actedThrough", node: "inv:Run" }, { property: "inv:runAgent" }])
      const marks = [
        ["id", plantedClass("inv:AuditEntry")],
        ["agent", path]
      ] as const
      class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
        S.Struct({
          id: S.String.pipe(S.annotateKey(marks[0][1])),
          agent: S.String.pipe(S.annotateKey(path))
        }).pipe(S.annotate(plantedClass("inv:AuditEntry")))
      ) {}
      const planted = yield* withRecord("Agent", schema, marks)
      const found = yield* gate({ vocabulary: decoded, ...planted })
      expect(found).toEqual([])
    })
  )
})

describe("gate 5, an export enrolled as standing for no term", () => {
  it.effect(
    "near miss: a struct of screen words marked noTerm screen, its role field pointed at the role scheme",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
        S.Struct(wordsFields).pipe(S.annotate({ description: "Words", ...noTerm("Screen") }))
      ) {}
      const planted = yield* withNoTerm("Words", schema)
      const found = yield* gate(planted)
      expect(found).toEqual([])
    })
  )

  it.effect(
    "P2: the same struct with no mark of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const planted = yield* withNoTerm("Words", S.Struct(wordsFields))
      const found = yield* gate(planted)
      expect(found).toEqual([["P2", words, ""]])
    })
  )

  it.effect(
    "P2: the struct pointed at Member, which a record entry would be, enrolled as standing for no term",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
        S.Struct(wordsFields).pipe(S.annotate(aboutClass("inv:Member")))
      ) {}
      const planted = yield* withNoTerm("Words", schema)
      const found = yield* gate(planted)
      expect(found).toEqual([["P2", words, ""]])
    })
  )

  it.effect(
    "P2: the struct deferred to the party slice, whose slice enrols it when it places it (decision 99)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
        S.Struct(wordsFields).pipe(S.annotate(noTerm("Deferred", "party")))
      ) {}
      const planted = yield* withNoTerm("Words", schema)
      const found = yield* gate(planted)
      expect(found).toEqual([["P2", words, ""]])
    })
  )

  it.effect(
    "P2: the struct's annotations carry a path, which only a field may",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const path = plantedPath([{ property: "inv:actedThrough", node: "inv:Run" }, { property: "inv:runAgent" }])
      const planted = yield* withNoTerm("Words", S.Struct(wordsFields).pipe(S.annotate(path)))
      const found = yield* gate(planted)
      expect(found).toEqual([["P2", words, ""]])
    })
  )

  it.effect(
    "P2: the struct's annotations carry a path whose property has no prefix, a malformed mark of no noTerm",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const path = pathFor<string, string, string>()([{ property: "runAgent" }])
      const planted = yield* withNoTerm("Words", S.Struct(wordsFields).pipe(S.annotate(path)))
      const found = yield* gate(planted)
      expect(found).toEqual([["P2", words, ""]])
    })
  )

  it.effect(
    "P9: the struct deferred to a slice with no name, a malformed noTerm the helper still writes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const mark = noTermFor<"">()("Deferred", "")
      const planted = yield* withNoTerm("Words", S.Struct(wordsFields).pipe(S.annotate(mark)))
      const found = yield* gate(planted)
      expect(found).toEqual([["P9", words, ""]])
    })
  )

  it.effect(
    "P2: the struct's annotations carry a noTerm mark and a class's both",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
        S.Struct(wordsFields).pipe(S.annotate({ ...noTerm("Screen"), ...aboutClass("inv:Member") }))
      ) {}
      const planted = yield* withNoTerm("Words", schema)
      const found = yield* gate(planted)
      expect(found).toEqual([["P2", words, ""]])
    })
  )

  it.effect(
    "P15: a field of the struct carries a mark, of a term and of no term alike",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
        S.Struct({
          organizationName: DisplayName.pipe(S.annotateKey(noTerm("Screen"))),
          role: Role.pipe(S.annotateKey(aboutProperty("inv:grantsRole")))
        }).pipe(S.annotate(noTerm("Screen")))
      ) {}
      const planted = yield* withNoTerm("Words", schema)
      const found = yield* gate(planted)
      expect(found).toEqual([
        ["P15", words, "organizationName"],
        ["P15", words, "role"]
      ])
    })
  )

  it.effect(
    "P8: the struct's role field allows a literal the role scheme has no notation for",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      // literal-case: these fixtures use MemberRoleScheme or AccessLevelScheme concept notations
      const widened = S.Literals(["viewer", "owner"]).pipe(S.annotate(aboutScheme("inv:MemberRoleScheme")))
      class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
        S.Struct({ ...wordsFields, role: widened }).pipe(S.annotate(noTerm("Screen")))
      ) {}
      const planted = yield* withNoTerm("Words", schema)
      const found = yield* gate(planted)
      expect(found).toEqual([["P8", words, "role"]])
    })
  )

  it.effect(
    "P13 and P10: a placement row and a variants table for it, which a record alone has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      class schema extends S.Opaque<schema, { readonly brand: unique symbol }>()(
        S.Struct(wordsFields).pipe(S.annotate(noTerm("Screen")))
      ) {}
      const planted = yield* withNoTerm("Words", schema)
      const stray = Placement.make({ entry: words, field: "role", mark: reading(noTerm("Screen")) })
      const found = yield* gate({
        ...planted,
        placements: [...placements, stray],
        variants: { ...variants, [words]: sixOf(Activity) }
      })
      expect(found).toEqual([
        ["P13", words, "role"],
        ["P10", words, ""]
      ])
    })
  )
})
