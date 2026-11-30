/**
 * Gate 4, vocabulary coherence (report 14 section 6.4): the kernel's vocabulary literal, decoded strictly, the
 * committed exception list and the decision log's headings give no finding. The gate reads the three real inputs,
 * never copies of them: the literal from `@inventory/kernel/Terms`, the list from `exceptions/no-gist-parent.json`
 * and `explorations/erp-ontology/DECISIONS.md` as text. The log lives outside this package, so `turbo.json` names it
 * among the test's inputs; an edit to any of the three runs this file again.
 *
 * The planted mistake and the C12 negative are copies of the literal made in the test: no committed input changes.
 * So are the party slice's constructs (PLAN, step 2): a copy of the literal holding each of them, with a copy of the
 * list that adds `Party`'s entry, read beside the real log, and that copy with one mistake planted per new rule.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Vocabulary } from "@beep/vocabulary/Model"
import type { Finding } from "@beep/vocabulary/Rules"
import { ExceptionList, coherenceFindings, decisionHeadings } from "@beep/vocabulary/Rules"

import { vocabulary } from "@inventory/kernel/Terms"

import decisionLog from "../../../explorations/erp-ontology/DECISIONS.md?raw"
import exceptionFile from "../exceptions/no-gist-parent.json" with { type: "json" }
import { constructsExceptions, constructsVocabulary } from "./support/constructs.ts"
import { coverageFaults, coverageReport, coverageRows, enumSchemes, notTerms } from "./support/coverage.ts"

const strict = { onExcessProperty: "error", errors: "all" } as const
const decodeVocabulary = S.decodeUnknownEffect(Vocabulary, strict)
const decodeExceptions = S.decodeUnknownEffect(ExceptionList, strict)

const decisions = decisionHeadings(decisionLog)

/** A finding as the rule, the table and the key it names, so a changed sentence does not fail the gate's test. */
const named = (findings: ReadonlyArray<Finding>) => A.map(findings, (found) => [found.rule, found.kind, found.key])

/** Every term the vocabulary holds, by its key, with the decision it names: classes, properties, schemes, concepts. */
const termRatifications = (decoded: Vocabulary): ReadonlyArray<readonly [string, number]> => [
  ...A.map(R.toEntries(decoded.classes), ([key, term]) => [key, term.ratification.decision] as const),
  ...A.map(R.toEntries(decoded.objectProperties), ([key, term]) => [key, term.ratification.decision] as const),
  ...A.map(R.toEntries(decoded.datatypeProperties), ([key, term]) => [key, term.ratification.decision] as const),
  ...A.flatMap(R.toEntries(decoded.schemes), ([key, scheme]) => [
    [key, scheme.ratification.decision] as const,
    ...A.map(R.toEntries(scheme.concepts), ([notation, concept]) => [notation, concept.ratification.decision] as const)
  ])
]

/** Every decision number the vocabulary's terms name: classes, properties, schemes and concepts. */
const termDecisions = (decoded: Vocabulary): ReadonlyArray<number> =>
  A.map(termRatifications(decoded), ([, decision]) => decision)

/** Gate 4 on a copy of the constructs' literal, read with the copied list and the real log. */
const findingsOfCopy = Effect.fn("findingsOfCopy")(function* (
  copy: unknown
): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, S.SchemaError> {
  const decoded = yield* decodeVocabulary(copy)
  const exceptions = yield* decodeExceptions(constructsExceptions)
  return named(coherenceFindings({ vocabulary: decoded, exceptions, decisions }))
})

describe("gate 4, vocabulary coherence", () => {
  it.effect("finds nothing in the kernel's vocabulary, the committed exception list and the decision log", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(vocabulary)
      const exceptions = yield* decodeExceptions(exceptionFile)
      expect(coherenceFindings({ vocabulary: decoded, exceptions, decisions })).toEqual([])
    })
  )

  // Decision 129 with 176: each new term and Party's exception entry name the accepting decision, and the thread's 20
  // other terms keep 111, Person, Organization and grantScope among them, whose new links change no text of theirs.
  // Member's text changed in step 11 (report 18 section 3.2) and membershipIn's in step 12 (decision 169, report 18
  // section 4.4), so both name 176 now.
  it.effect(
    "the thread's 20 other terms name decision 111, the slice's ninety-six name 176, and so does Party's exception entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* decodeVocabulary(vocabulary)
        const exceptions = yield* decodeExceptions(exceptionFile)
        const named176 = A.filter(termRatifications(decoded), ([, decision]) => decision === 176)
        const named111 = A.filter(termRatifications(decoded), ([, decision]) => decision === 111)
        expect(A.map(named176, ([key]) => key)).toStrictEqual([
          "Member",
          "Party",
          "SourceRecord",
          "IdentityDecision",
          "IdentityEvidence",
          "AgentRun",
          "ModelCall",
          "SignInAccount",
          "PostalAddress",
          "ContactPoint",
          "ContactAssignment",
          "membershipIn",
          "recordOf",
          "decidesOn",
          "identityOutcome",
          "decidedBy",
          "citesEvidence",
          "membershipStatus",
          "memberAccount",
          "recordedAgentRun",
          "maxRole",
          "callPurpose",
          "calledFor",
          "hasPostalAddress",
          "addressPurpose",
          "defaultFor",
          "hasContactPoint",
          "contactPointKind",
          "contactPerson",
          "contactAccount",
          "assignmentPoint",
          "servesPurpose",
          "contactAt",
          "contactType",
          "contactOwner",
          "primaryContact",
          "accountStatus",
          "membershipWorkspace",
          "memberContactPoint",
          "sourceSystem",
          "sourceType",
          "sourceId",
          "capturedAt",
          "isCustomer",
          "isVendor",
          "eventTime",
          "evidenceText",
          "joinedAt",
          "accountEmail",
          "name",
          "agentName",
          "calledAt",
          "addressLines",
          "locality",
          "region",
          "postalCode",
          "countryCode",
          "contactValue",
          "extension",
          "givenName",
          "middleName",
          "familyName",
          "jobTitle",
          "profileImage",
          "profileText",
          "IdentityOutcomeScheme",
          "sameParty",
          "differentParties",
          "MembershipStatusScheme",
          "pending",
          "active",
          "suspended",
          "revoked",
          "ModelCallPurposeScheme",
          "view",
          "check",
          "suggest",
          "ContactPurposeScheme",
          "billing",
          "shipping",
          "receiving",
          "ordering",
          "ship_from",
          "manufacturing",
          "other",
          "ContactPointKindScheme",
          "email",
          "phone",
          "ContactTypeScheme",
          "customer",
          "marketing",
          "sales",
          "vendor",
          "AccountStatusScheme",
          "active",
          "archived"
        ])
        expect(named111).toHaveLength(20)
        expect(A.map(named111, ([key]) => key)).toEqual(
          expect.arrayContaining(["Person", "Organization", "grantScope"])
        )
        expect(termRatifications(decoded)).toHaveLength(116)
        expect(A.map(exceptions, (entry) => [entry.class, entry.ratification.decision])).toEqual([
          ["Role", 97],
          ["Party", 176]
        ])
      })
  )

  // The literal states gist's release twice, as a number and inside the IRI the OWL file names as its source. No rule
  // of the gate compares them, and only the IRI is written, so a number moved alone would go unseen.
  it("gist's version IRI is the release the vocabulary says it projects", () => {
    expect(vocabulary.gist.versionIri).toBe(`https://w3id.org/semanticarts/ontology/gistCore${vocabulary.gist.version}`)
  })

  // Section 6.4's planted mistake: `none` is a legal parent, so the copy decodes, and only C4 can see that no entry
  // of the list allows it. The reason is held to a definition's length, so it is longer than the report's "planted".
  it.effect("reports exactly C4 on Grant when a copy gives Grant no parent and the list no entry", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const planted = {
        ...vocabulary,
        classes: {
          ...vocabulary.classes,
          Grant: { ...vocabulary.classes.Grant, parent: { kind: "none", reason: "A planted parentless class." } }
        }
      }
      const decoded = yield* decodeVocabulary(planted)
      const exceptions = yield* decodeExceptions(exceptionFile)
      expect(named(coherenceFindings({ vocabulary: decoded, exceptions, decisions }))).toEqual([
        ["C4", "class", "Grant"]
      ])
    })
  )

  // The C12 negative: decision 999 has no heading in the real log, which is read unchanged.
  it.effect("reports exactly C12 on Member when a copy names decision 999", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const unanswered = {
        ...vocabulary,
        classes: {
          ...vocabulary.classes,
          Member: { ...vocabulary.classes.Member, ratification: { decision: 999 } }
        }
      }
      const decoded = yield* decodeVocabulary(unanswered)
      const exceptions = yield* decodeExceptions(exceptionFile)
      expect(named(coherenceFindings({ vocabulary: decoded, exceptions, decisions }))).toEqual([
        ["C12", "class", "Member"]
      ])
    })
  )

  // Report 18 section 4.2: eventTime passes C9 because gist:atDateTime declares no domain and the range xsd:dateTime,
  // eventTime's datatype; the kernel's literal above is the near miss.
  it.effect("reports exactly C9 on eventTime when atDateTime declares another range, or leaves the gist list", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const exceptions = yield* decodeExceptions(exceptionFile)
      const { atDateTime, ...others } = vocabulary.gist.properties
      const ranged = yield* decodeVocabulary({
        ...vocabulary,
        gist: { ...vocabulary.gist, properties: { ...others, atDateTime: { ...atDateTime, range: "xsd:string" } } }
      })
      const unlisted = yield* decodeVocabulary({ ...vocabulary, gist: { ...vocabulary.gist, properties: others } })
      expect(named(coherenceFindings({ vocabulary: ranged, exceptions, decisions }))).toEqual([
        ["C9", "datatypeProperty", "eventTime"]
      ])
      expect(named(coherenceFindings({ vocabulary: unlisted, exceptions, decisions }))).toEqual([
        ["C9", "datatypeProperty", "eventTime"]
      ])
    })
  )

  // Report 18 sections 4.1 and 8 (decisions 166 and 174): the three address links pass C9 because gist:hasAddress
  // declares no domain and the range gist:Address, which PostalAddress and ContactPoint reach through their gist
  // parents; the kernel's literal above is the near miss. Given the range gist:Event, or taken off the list, each fails.
  it.effect(
    "reports exactly C9 on the three address links when hasAddress declares another range, or leaves the list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const exceptions = yield* decodeExceptions(exceptionFile)
        const { hasAddress, ...others } = vocabulary.gist.properties
        const ranged = yield* decodeVocabulary({
          ...vocabulary,
          gist: { ...vocabulary.gist, properties: { ...others, hasAddress: { ...hasAddress, range: "Event" } } }
        })
        const unlisted = yield* decodeVocabulary({ ...vocabulary, gist: { ...vocabulary.gist, properties: others } })
        const links = [
          ["C9", "objectProperty", "hasPostalAddress"],
          ["C9", "objectProperty", "hasContactPoint"],
          ["C9", "objectProperty", "memberContactPoint"]
        ]
        expect(named(coherenceFindings({ vocabulary: ranged, exceptions, decisions }))).toEqual(links)
        expect(named(coherenceFindings({ vocabulary: unlisted, exceptions, decisions }))).toEqual(links)
      })
  )

  it.effect(
    "near miss: a copy holding a category, retired terms and gist sub-properties, with Party's entry, passes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* decodeVocabulary(constructsVocabulary)
        const exceptions = yield* decodeExceptions(constructsExceptions)
        expect(coherenceFindings({ vocabulary: decoded, exceptions, decisions })).toEqual([])
        // The copy's own terms name decisions 12, 33 and 35, each a heading of the real log (rule C12), beside the
        // kernel's 111 and 176.
        expect(A.dedupe(termDecisions(decoded))).toEqual([111, 176, 12, 33, 35])
      })
  )

  it.effect(
    "reports exactly C4 on Party when the copy is read with the committed list, whose entry gives another reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* decodeVocabulary(constructsVocabulary)
        const exceptions = yield* decodeExceptions(exceptionFile)
        expect(named(coherenceFindings({ vocabulary: decoded, exceptions, decisions }))).toEqual([
          ["C4", "class", "Party"]
        ])
      })
  )

  it.effect("reports exactly C7 on Party when the category states an identity criterion", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const planted = {
        ...constructsVocabulary,
        classes: {
          ...constructsVocabulary.classes,
          Party: {
            ...constructsVocabulary.classes.Party,
            identity: { kind: "stated", criterion: "the person or the organization it is." }
          }
        }
      }
      const found = yield* findingsOfCopy(planted)
      expect(found).toEqual([["C7", "class", "Party"]])
    })
  )

  it.effect("reports exactly C14 on Person when its category parent is Tenant, which is no category", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const planted = {
        ...constructsVocabulary,
        classes: {
          ...constructsVocabulary.classes,
          Person: { ...constructsVocabulary.classes.Person, categoryParents: ["Tenant"] }
        }
      }
      const found = yield* findingsOfCopy(planted)
      expect(found).toEqual([["C14", "class", "Person"]])
    })
  )

  it.effect("reports exactly C15 on Workspace when its successor is no class", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const planted = {
        ...constructsVocabulary,
        classes: {
          ...constructsVocabulary.classes,
          Workspace: {
            ...constructsVocabulary.classes.Workspace,
            deprecation: { kind: "replaced", replacedBy: "membershipIn", since: vocabulary.version }
          }
        }
      }
      const found = yield* findingsOfCopy(planted)
      expect(found).toEqual([["C15", "class", "Workspace"]])
    })
  )

  it.effect("reports exactly C9 on every relation and attribute under a gist property that leaves the gist list", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const planted = {
        ...constructsVocabulary,
        gist: {
          ...constructsVocabulary.gist,
          properties: {
            isAbout: constructsVocabulary.gist.properties.isAbout,
            atDateTime: constructsVocabulary.gist.properties.atDateTime,
            plantedAttribute: constructsVocabulary.gist.properties.plantedAttribute,
            hasAddress: constructsVocabulary.gist.properties.hasAddress
          }
        }
      }
      const found = yield* findingsOfCopy(planted)
      // The retired relation is held to its gist parent too: C9 reads every property, live or retired. The kernel's
      // identityOutcome, membershipStatus, callPurpose, addressPurpose, contactPointKind, servesPurpose, contactType and
      // accountStatus sit under isCategorizedBy too, and name under gist's name (decision 176); eventTime keeps
      // atDateTime on the list, and the three address links hasAddress.
      expect(found).toEqual([
        ["C9", "objectProperty", "grantScope"],
        ["C9", "objectProperty", "identityOutcome"],
        ["C9", "objectProperty", "membershipStatus"],
        ["C9", "objectProperty", "callPurpose"],
        ["C9", "objectProperty", "addressPurpose"],
        ["C9", "objectProperty", "contactPointKind"],
        ["C9", "objectProperty", "servesPurpose"],
        ["C9", "objectProperty", "contactType"],
        ["C9", "objectProperty", "accountStatus"],
        ["C9", "objectProperty", "workspaceMembership"],
        ["C9", "datatypeProperty", "name"]
      ])
    })
  )
})

// V18 (decision 146) on the kernel's terms: CQ-I08 asks what tells two records of a class apart, and C16 holds that
// the properties a criterion rests on are the vocabulary's and that none of them is a name or an email. The kernel
// states `restsOn` for Member and ModelCall (report 18), so these copies add it for AuditEntry and Grant, and plant the
// kernel's own `name` (report 18 section 5, under gist's `name`, a designation) under Organization's criterion.
const { classes } = constructsVocabulary

/** The copy with Member, AuditEntry and Grant each resting on the relation that holds it to the others. */
const restingOn = {
  ...constructsVocabulary,
  classes: {
    ...classes,
    Member: { ...classes.Member, identity: { ...classes.Member.identity, restsOn: ["membershipIn"] } },
    AuditEntry: { ...classes.AuditEntry, identity: { ...classes.AuditEntry.identity, restsOn: ["inTenant"] } },
    Grant: { ...classes.Grant, identity: { ...classes.Grant.identity, restsOn: ["grantedTo"] } }
  }
}

describe("gate 4, what a criterion rests on (CQ-I08, V18)", () => {
  it.effect("near miss: Member on membershipIn, AuditEntry on inTenant and Grant on grantedTo give no finding", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOfCopy(restingOn)
      expect(found).toEqual([])
    })
  )

  it.effect("reports exactly C16 on Organization when its criterion rests on its name", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const planted = {
        ...restingOn,
        classes: {
          ...restingOn.classes,
          Organization: { ...classes.Organization, identity: { ...classes.Organization.identity, restsOn: ["name"] } }
        }
      }
      const found = yield* findingsOfCopy(planted)
      expect(found).toEqual([["C16", "class", "Organization"]])
    })
  )
})

// Sutton's coverage table, read against the module (PLAN, step 14; SPEC's acceptance): report 18 section 9 as committed
// is the near miss, and each plant edits one cell of a copy of its text, or one term of a copy of the literal, so the
// fault it draws is the one kind `coverageFaults` names for it.
describe("gate 4, Sutton's coverage table against the module (report 18 section 9)", () => {
  /** The report's text with one passage replaced, the passage first checked to be there. */
  const edited = (from: string, to: string) => {
    expect(Str.includes(from)(coverageReport)).toBe(true)
    return Str.replace(from, to)(coverageReport)
  }

  it("skips table rows with two or four cells", () => {
    const table = [
      "## 9. Sutton's slice-1 records, as answered",
      "| `Company` | `id` |",
      "| `Company` | `id` | `sourceId` | extra |",
      "| `Company` | `id` | `sourceId` |"
    ]
    expect(coverageRows(A.join(table, "\n"))).toStrictEqual([[["Company"], "`id`", ["id"], "`sourceId`"]])
  })

  it.effect("near miss: every name the table places is a term, and no field it leaves has a property of its name", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(vocabulary)
      expect(coverageFaults({ report: coverageReport, vocabulary: decoded })).toStrictEqual([])
      // The table covers SPEC's nine types in 74 rows; `UserProfile.email`, unplaced, passes beside the concept
      // `email`, since a field is placed on a property and only properties are read for it.
      const rows = coverageRows(coverageReport)
      expect(A.length(rows)).toBe(74)
      expect(A.dedupe(A.flatMap(rows, ([types]) => types))).toStrictEqual([
        "Company",
        "Contact",
        "Address",
        "Organization",
        "OrganizationMember",
        "UserProfile",
        "User",
        "CurrentUser",
        "CurrentUserOrganization"
      ])
      expect(R.has(decoded.datatypeProperties, "email")).toBe(false)
      expect(
        O.isSome(
          O.flatMap(R.get(decoded.schemes, "ContactPointKindScheme"), (scheme) => R.get(scheme.concepts, "email"))
        )
      ).toBe(true)
      // The enums paragraph is read: its four schemes, and none from "`CompanyKind` chooses a class and is no scheme".
      expect(enumSchemes(coverageReport)).toStrictEqual([
        "AccountStatusScheme",
        "ContactTypeScheme",
        "ContactPurposeScheme",
        "MembershipStatusScheme"
      ])
      // `Company.contacts` and `Organization.members`, given no property and no path, have none of their name.
      expect(R.has(decoded.objectProperties, "contacts")).toBe(false)
      expect(R.has(decoded.datatypeProperties, "contacts")).toBe(false)
      expect(R.has(decoded.objectProperties, "members")).toBe(false)
      expect(R.has(decoded.datatypeProperties, "members")).toBe(false)
    })
  )

  it.effect(
    "planted: a dotted name that is no field of the table, or an excused word off its own row, is one fault",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* decodeVocabulary(vocabulary)
        expect(
          coverageFaults({
            report: edited(
              "| `CurrentUser` | `id` | as `User.id`: unplaced (158) |",
              "| `CurrentUser` | `id` | as `User.idd`: unplaced (158) |"
            ),
            vocabulary: decoded
          })
        ).toStrictEqual(["CurrentUser `id`: User.idd is no field of the table"])
        expect(
          coverageFaults({
            report: edited(
              "| `Company` | `status` | `accountStatus` (130) |",
              "| `Company` | `status` | `company` (130) |"
            ),
            vocabulary: decoded
          })
        ).toStrictEqual(["Company `status`: company is no term of the module"])
      })
  )

  it.effect("planted: a placement on a name the module lacks, or on no class for a type's record, is one fault", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(vocabulary)
      expect(
        coverageFaults({
          report: edited("| `Company` | `id` | `sourceId` |", "| `Company` | `id` | `sourceKey` |"),
          vocabulary: decoded
        })
      ).toStrictEqual(["Company `id`: sourceKey is no term of the module"])
      expect(
        coverageFaults({
          report: edited(
            "| `Address` | the record | `PostalAddress`, reached",
            "| `Address` | the record | an address, reached"
          ),
          vocabulary: decoded
        })
      ).toStrictEqual(["Address: no row names a class of the module for its record"])
      // `UserProfile`'s class is read from `OrganizationMember`'s `profile` row only: moved to another type, or given
      // another field, it names none.
      expect(
        coverageFaults({
          report: edited("| `OrganizationMember` | `profile` | part of", "| `Organization` | `profile` | part of"),
          vocabulary: decoded
        })
      ).toStrictEqual(["UserProfile: no row names a class of the module for its record"])
      expect(
        coverageFaults({
          report: edited(
            "| `OrganizationMember` | `profile` | part of",
            "| `OrganizationMember` | `preferences` | part of"
          ),
          vocabulary: decoded
        })
      ).toStrictEqual(["UserProfile: no row names a class of the module for its record"])
    })
  )

  it.effect(
    "planted: a field given no term, left unplaced or left for later, with a property of its name, is one fault",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* decodeVocabulary(vocabulary)
        expect(
          coverageFaults({
            report: edited("| `Contact` | `notes`, `dateCreated` |", "| `Contact` | `notes`, `jobTitle` |"),
            vocabulary: decoded
          })
        ).toStrictEqual([
          "Contact `notes`, `jobTitle`: the table says no term, and the module holds the property jobTitle"
        ])
        expect(
          coverageFaults({
            // `Address.id`, which no view's row names, so the edit leaves every dotted name a field of the table.
            report: edited("| `Address` | `id` | unplaced:", "| `Address` | `name` | unplaced:"),
            vocabulary: decoded
          })
        ).toStrictEqual(["Address `name`: the table says unplaced, and the module holds the property name"])
        expect(
          coverageFaults({
            report: edited("| `Company` | `customFields`, `files` |", "| `Company` | `customFields`, `extension` |"),
            vocabulary: decoded
          })
        ).toStrictEqual([
          "Company `customFields`, `extension`: the table says later, and the module holds the property extension"
        ])
        // A view's row read after its "as `Type.field`: ".
        expect(
          coverageFaults({
            report: edited(
              "| `CurrentUser` | `id` | as `User.id`: unplaced (158) |",
              "| `CurrentUser` | `name` | as `User.id`: unplaced (158) |"
            ),
            vocabulary: decoded
          })
        ).toStrictEqual(["CurrentUser `name`: the table says unplaced, and the module holds the property name"])
        // The two fields whose fact is stated from the other side, each given a property of its name.
        const withContacts = yield* decodeVocabulary({
          ...vocabulary,
          datatypeProperties: { ...vocabulary.datatypeProperties, contacts: vocabulary.datatypeProperties.jobTitle }
        })
        expect(coverageFaults({ report: coverageReport, vocabulary: withContacts })).toStrictEqual([
          "Company `contacts`: the table says no property, and the module holds the property contacts"
        ])
        const withMembers = yield* decodeVocabulary({
          ...vocabulary,
          datatypeProperties: { ...vocabulary.datatypeProperties, members: vocabulary.datatypeProperties.jobTitle }
        })
        expect(coverageFaults({ report: coverageReport, vocabulary: withMembers })).toStrictEqual([
          "Organization `members`: the table says no path, and the module holds the property members"
        ])
      })
  )

  it.effect("planted: a scheme the enums name that the module lacks, or no scheme read at all, is one fault", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(vocabulary)
      expect(
        coverageFaults({
          report: edited("`ContactType` is `ContactTypeScheme`;", "`ContactType` is `ContactKindScheme`;"),
          vocabulary: decoded
        })
      ).toStrictEqual(["the enums name ContactKindScheme, which is no scheme of the module"])
      expect(
        coverageFaults({
          report: edited("`AccountStatusScheme`; `ContactType`", "`AccountStatus`; `ContactType`"),
          vocabulary: decoded
        })
      ).toStrictEqual(["the enums name AccountStatus, which is no scheme of the module"])
      expect(
        coverageFaults({ report: edited("Enums: `CompanyKind`", "Enum types: `CompanyKind`"), vocabulary: decoded })
      ).toStrictEqual(["report 18 section 9 holds no enums paragraph that names a scheme"])
    })
  )

  it.effect(
    "planted: an excused word that leaves the table, or becomes a term, is one fault, so it hides no term",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const decoded = yield* decodeVocabulary(vocabulary)
        expect(
          coverageFaults({
            report: edited(
              "`extension` on `phoneNumber`'s `ContactPoint`",
              "`extension` on the phone's `ContactPoint`"
            ),
            vocabulary: decoded
          })
        ).toStrictEqual(['the excused word phoneNumber is not in the "Placed as" cell of UserProfile `phoneNumberExt`'])
        const withKind = yield* decodeVocabulary({
          ...vocabulary,
          datatypeProperties: { ...vocabulary.datatypeProperties, kind: vocabulary.datatypeProperties.jobTitle }
        })
        expect(coverageFaults({ report: coverageReport, vocabulary: withKind })).toStrictEqual([
          "the excused word kind is a term of the module"
        ])
      })
  )

  it.effect("planted: the section's heading changed, the text holds no row and that is a fault, not agreement", Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decodeVocabulary(vocabulary)
      const moved = edited("## 9. Sutton's slice-1 records, as answered", "## 9. Sutton's records")
      expect(A.length(coverageRows(moved))).toBe(0)
      expect(coverageFaults({ report: moved, vocabulary: decoded })).toStrictEqual([
        `report 18 section 9 holds no row of its table under "## 9. Sutton's slice-1 records, as answered"`,
        "report 18 section 9 holds no enums paragraph that names a scheme",
        ...A.map(
          notTerms,
          ([word, type, at]) => `the excused word ${word} is not in the "Placed as" cell of ${type} ${at}`
        )
      ])
    })
  )
})
