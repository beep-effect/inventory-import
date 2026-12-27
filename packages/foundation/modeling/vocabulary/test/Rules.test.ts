/**
 * Gate 4's rules on a small vocabulary of an example library, not this repository's: the valid one gives no finding,
 * and each copy changed to break one rule gives that rule's findings and no other. The decision log is text handed
 * in, so C12's planted number 999 changes no committed file. The party slice's constructs (a category, a retirement,
 * a gist property, an identity criterion's basis) are planted on copies too, each beside a near miss that passes; the
 * gist properties C9 compares with are written on planted gist lists only, never read from gist's file, one of them as
 * decision 153 read gist 14.1.0: no domain and no range.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { expectTypeOf } from "vitest"

import type { ClassTerm } from "@beep/vocabulary/Model"
import { IdentityCriterion, Vocabulary } from "@beep/vocabulary/Model"
import {
  ExceptionList,
  Finding,
  ParentException,
  RuleId,
  TermKind,
  coherenceFindings,
  decisionHeadings
} from "@beep/vocabulary/Rules"

const strict = { onExcessProperty: "error", errors: "all" } as const

const log = A.join(
  [
    "# Decisions",
    "",
    "### 2. Genres have no gist parent (2026-01-02)",
    "",
    "### 3. The library's terms are accepted (2026-01-03)",
    "",
    "### 39 and 43. A combined entry (2026-01-04)",
    "",
    "## Open",
    "",
    "| 50 | Whether a shelf is a place | open |"
  ],
  "\n"
)

const genreReason = "Its individuals are the concepts of GenreScheme; no gist class fits yet."
const accepted = { decision: 3 } as const

const book = {
  prefLabel: "Book",
  definition: "A written work published as one volume, read by a library's members.",
  tag: "Kind",
  parent: { kind: "Gist", name: "Content" },
  identity: { kind: "Stated", criterion: "The edition's ISBN, the same book being the same edition." },
  ratification: accepted
} as const

const library = {
  prefLabel: "Library",
  definition: "An organization that lends books to the members it registers.",
  tag: "Kind",
  parent: { kind: "Gist", name: "Organization" },
  identity: { kind: "Stated", criterion: "The registration number the library was given." },
  ratification: accepted
} as const

const branch = {
  prefLabel: "Branch",
  definition: "A library in its role as one of the places a lending network runs.",
  tag: "Role",
  parent: { kind: "Local", key: "Library" },
  identity: { kind: "Inherited" },
  ratification: accepted
} as const

const loan = {
  prefLabel: "Loan",
  definition: "A relationship between one member and one book for the time it is out.",
  tag: "Relator",
  parent: { kind: "Gist", name: "TemporalRelation" },
  identity: { kind: "Stated", criterion: "The loan number, kept after the book is returned." },
  ratification: accepted
} as const

const genre = {
  prefLabel: "Genre",
  definition: "A kind of writing a library shelves its books by.",
  tag: "Information",
  parent: { kind: "None", reason: genreReason },
  identity: { kind: "Stated", criterion: "The genre's notation in GenreScheme." },
  ratification: accepted
} as const

const loanOf = {
  prefLabel: "loan of",
  definition: "Links a loan to the book that is lent.",
  domain: "Loan",
  range: { kind: "Class", key: "Book" },
  ratification: accepted
} as const

const loanStatus = {
  prefLabel: "loan status",
  definition: "Links a loan to the stage of lending it is at.",
  domain: "Loan",
  range: { kind: "Scheme", key: "LoanStatusScheme" },
  ratification: accepted
} as const

const heldAt = {
  prefLabel: "held at",
  definition: "Links anything a library keeps to the branch that keeps it.",
  range: { kind: "Class", key: "Branch" },
  ratification: accepted
} as const

const publishedAt = {
  prefLabel: "published at",
  definition: "The instant at which a book's edition was first offered for sale.",
  domain: "Book",
  datatype: "xsd:dateTime",
  ratification: accepted
} as const

const concept = (prefLabel: string) =>
  ({ prefLabel, definition: `A stage of lending: the book is ${prefLabel}.`, ratification: accepted }) as const

const fiction = {
  prefLabel: "fiction",
  definition: "Writing that tells of people and events that are invented.",
  ratification: accepted,
  alsoInstanceOf: "Genre"
} as const

const loanStatusScheme = {
  prefLabel: "Loan status",
  definition: "The stages of lending a loan moves through.",
  closed: true,
  concepts: { "on-loan": concept("on loan"), returned: concept("returned") },
  ratification: accepted
} as const

const genreScheme = {
  prefLabel: "Genre",
  definition: "The kinds of writing a library shelves its books by.",
  closed: false,
  concepts: { fiction },
  ratification: accepted
} as const

const gist = {
  version: "14.1.0",
  namespace: "https://w3id.org/semanticarts/ns/ontology/gist/",
  versionIri: "https://w3id.org/semanticarts/ontology/gistCore14.1.0",
  classes: { Content: {}, Organization: {}, TemporalRelation: {} },
  disjointPairs: [["Organization", "Content"]]
} as const

const valid = {
  base: "https://example.org/library",
  namespace: "https://example.org/library/ontology/",
  version: "0.1.0",
  gist,
  classes: { Book: book, Library: library, Branch: branch, Loan: loan, Genre: genre },
  objectProperties: { loanOf, loanStatus, heldAt },
  datatypeProperties: { publishedAt },
  schemes: { LoanStatusScheme: loanStatusScheme, GenreScheme: genreScheme }
} as const satisfies Vocabulary.Encoded

const exceptions = [{ class: "Genre", reason: genreReason, ratification: { decision: 2 } }] as const

/** The gate's full findings and their rule, kind and key for the shorter assertions. */
const findingsWith = Effect.fn("findingsWith")(function* ({
  vocabulary,
  list
}: {
  readonly vocabulary: unknown
  readonly list: unknown
}): Effect.fn.Return<
  { readonly findings: ReadonlyArray<Finding>; readonly keys: ReadonlyArray<ReadonlyArray<string>> },
  S.SchemaError
> {
  const decoded = yield* Vocabulary.decodeUnknownEffect(vocabulary, strict)
  const entries = yield* ExceptionList.decodeUnknownEffect(list, strict)
  const findings = coherenceFindings({ vocabulary: decoded, exceptions: entries, decisions: decisionHeadings(log) })
  return { findings, keys: A.map(findings, ({ rule, kind, key }) => [rule, kind, key]) }
})

/** The finding keys for a copy of the library with its own exception list. */
const findingsOf = (vocabulary: unknown) =>
  Effect.map(findingsWith({ vocabulary, list: exceptions }), ({ keys }) => keys)

const withClasses = (classes: object): unknown => ({ ...valid, classes: { ...valid.classes, ...classes } })

describe("decisionHeadings", () => {
  it("reads the number of each `### <n>. ` heading and nothing else", () => {
    expect(A.sort(A.fromIterable(decisionHeadings(log)), Num.Order)).toEqual([2, 3])
  })

  it("does not match a combined heading, a deeper heading, an indented one or one with no space after the dot", () => {
    const text = A.join(["### 39 and 43. Both", "#### 5. Deeper", " ### 6. Indented", "### 7.No space", "### 8."], "\n")
    expect(HashSet.size(decisionHeadings(text))).toBe(0)
  })

  it("reads positive decision numbers without leading zeros", () => {
    const text = "### 0. Zero\n### 03. Padded\n### 12. Accepted"
    expect(A.fromIterable(decisionHeadings(text))).toEqual([12])
  })

  it("reads no number past what a ratification can name: past a safe integer, or too long to be finite", () => {
    const text = A.join(
      ["### 9007199254740993. Too big", `### ${Str.repeat(400)("9")}. Infinite`, "### 12. Accepted"],
      "\n"
    )
    expect(A.fromIterable(decisionHeadings(text))).toEqual([12])
  })

  it("reads a heading on a line ended by a carriage return", () => {
    expect(HashSet.has(decisionHeadings("intro\r\n### 97. A class with no gist parent\r\n"), 97)).toBe(true)
  })
})

describe("coherenceFindings", () => {
  it.effect(
    "finds nothing in a coherent vocabulary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(valid)
      expect(found).toEqual([])
    })
  )

  it.effect(
    "C1: a key used by an object property and a datatype property",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = { ...valid, datatypeProperties: { ...valid.datatypeProperties, loanOf: publishedAt } }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C1", "DatatypeProperty", "loanOf"]])
    })
  )

  it.effect(
    "C1: a key used by a class and a scheme",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(withClasses({ GenreScheme: library }))
      expect(found).toEqual([["C1", "Scheme", "GenreScheme"]])
    })
  )

  it.effect(
    "C1: reports all collisions in table and key order among disjoint properties",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const vocabulary = {
        ...valid,
        classes: { ...valid.classes, GenreScheme: library, LoanStatusScheme: loan },
        objectProperties: {
          ...valid.objectProperties,
          ...R.fromEntries(A.makeBy(1_024, (index) => [`relation${index}`, loanOf] as const))
        },
        datatypeProperties: {
          ...R.fromEntries(A.makeBy(1_024, (index) => [`attribute${index}`, publishedAt] as const)),
          loanStatus: publishedAt,
          loanOf: publishedAt
        }
      }
      const { findings } = yield* findingsWith({ vocabulary, list: exceptions })
      expect(findings).toEqual([
        Finding.make({
          rule: "C1",
          kind: "DatatypeProperty",
          key: "loanStatus",
          detail: "The key loanStatus is used by more than one term."
        }),
        Finding.make({
          rule: "C1",
          kind: "DatatypeProperty",
          key: "loanOf",
          detail: "The key loanOf is used by more than one term."
        }),
        Finding.make({
          rule: "C1",
          kind: "Scheme",
          key: "LoanStatusScheme",
          detail: "The key LoanStatusScheme is used by more than one term."
        }),
        Finding.make({
          rule: "C1",
          kind: "Scheme",
          key: "GenreScheme",
          detail: "The key GenreScheme is used by more than one term."
        })
      ])
    })
  )

  it.effect(
    "C3: a gist parent not on the gist list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = withClasses({ Book: { ...book, parent: { kind: "Gist", name: "Event" } } })
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C3", "Class", "Book"]])
    })
  )

  it.effect(
    "C3: a local parent that is not a class of the vocabulary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = withClasses({ Branch: { ...branch, parent: { kind: "Local", key: "Network" } } })
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C3", "Class", "Branch"]])
    })
  )

  it.effect(
    "C3: reports only the two cycle members when another class leads into the cycle",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const shelf = { ...library, prefLabel: "Shelf", parent: { kind: "Local", key: "Branch" } }
      const annex = { ...branch, prefLabel: "Annex", parent: { kind: "Local", key: "Branch" } }
      const copy = withClasses({
        Branch: { ...branch, parent: { kind: "Local", key: "Shelf" } },
        Shelf: shelf,
        Annex: annex
      })
      const found = yield* findingsOf(copy)
      expect(found).toEqual([
        ["C3", "Class", "Branch"],
        ["C3", "Class", "Shelf"]
      ])
    })
  )

  it.effect(
    "C3: a class between two cycles is on neither, so only the four classes of the cycles are reported",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const under = ({ prefLabel, key }: { readonly prefLabel: string; readonly key: string }) => ({
        ...branch,
        prefLabel,
        parent: { kind: "Local", key }
      })
      const copy = withClasses({
        Upper: under({ prefLabel: "Upper", key: "UpperTwin" }),
        UpperTwin: under({ prefLabel: "Upper twin", key: "Upper" }),
        Between: under({ prefLabel: "Between", key: "Upper" }),
        Lower: { ...under({ prefLabel: "Lower", key: "LowerTwin" }), categoryParents: ["Between"] },
        LowerTwin: under({ prefLabel: "Lower twin", key: "Lower" }),
        Below: under({ prefLabel: "Below", key: "Lower" })
      })
      const { findings } = yield* findingsWith({ vocabulary: copy, list: exceptions })
      expect(
        A.map(
          A.filter(findings, ({ detail }) => detail === "Its chain of parents comes back to it."),
          ({ key }) => key
        )
      ).toEqual(["Upper", "UpperTwin", "Lower", "LowerTwin"])
    })
  )

  it.effect(
    "C3: a cycle through a category parent and a local parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        withClasses({
          Book: { ...book, categoryParents: ["Shelfable"] },
          Shelfable: {
            prefLabel: "Shelfable",
            definition: "Anything that can be placed on a shelf.",
            tag: "Category",
            parent: { kind: "Local", key: "Book" },
            ratification: accepted
          }
        })
      )
      expect(found).toEqual([
        ["C3", "Class", "Book"],
        ["C3", "Class", "Shelfable"]
      ])
    })
  )

  it.effect(
    "C4: the planted mistake, a class given no parent that the list does not name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = withClasses({ Loan: { ...loan, parent: { kind: "None", reason: "planted, with no entry" } } })
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C4", "Class", "Loan"]])
    })
  )

  it.effect(
    "C4: a reason that differs from the list's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = withClasses({ Genre: { ...genre, parent: { kind: "None", reason: `${genreReason} Later.` } } })
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C4", "Class", "Genre"]])
    })
  )

  it.effect(
    "C4: an entry for a class that has a parent, and an entry written twice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const list = [
        ...exceptions,
        { class: "Book", reason: genreReason, ratification: { decision: 2 } },
        { ...exceptions[0], ratification: accepted }
      ]
      const { findings } = yield* findingsWith({ vocabulary: valid, list })
      expect(findings).toEqual([
        Finding.make({
          rule: "C4",
          kind: "Exception",
          key: "Book",
          detail: "The exception list names a class that has a parent or does not exist."
        }),
        Finding.make({
          rule: "C4",
          kind: "Exception",
          key: "Genre",
          detail: "The exception list names this class twice."
        })
      ])
    })
  )

  it.effect(
    "C4: an exception for a class absent from the vocabulary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const list = [...exceptions, { class: "Periodical", reason: genreReason, ratification: accepted }]
      const { findings } = yield* findingsWith({ vocabulary: valid, list })
      expect(findings).toEqual([
        Finding.make({
          rule: "C4",
          kind: "Exception",
          key: "Periodical",
          detail: "The exception list names a class that has a parent or does not exist."
        })
      ])
    })
  )

  it.effect(
    "C4: the first exception supplies the reason and every repeat is reported in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const missing = { class: "Periodical", reason: genreReason, ratification: accepted }
      const list = [...exceptions, missing, { ...exceptions[0], reason: "A different reason." }, exceptions[0], missing]
      const { findings } = yield* findingsWith({
        vocabulary: withClasses({ Loan: { ...loan, parent: genre.parent } }),
        list
      })
      const duplicate = "The exception list names this class twice."
      const absent = "The exception list names a class that has a parent or does not exist."
      expect(findings).toEqual([
        Finding.make({
          rule: "C4",
          kind: "Class",
          key: "Loan",
          detail: "It has no parent and no entry on the exception list."
        }),
        Finding.make({ rule: "C4", kind: "Exception", key: "Periodical", detail: absent }),
        Finding.make({ rule: "C4", kind: "Exception", key: "Genre", detail: duplicate }),
        Finding.make({ rule: "C4", kind: "Exception", key: "Genre", detail: duplicate }),
        Finding.make({ rule: "C4", kind: "Exception", key: "Periodical", detail: duplicate }),
        Finding.make({ rule: "C4", kind: "Exception", key: "Periodical", detail: absent })
      ])
    })
  )

  it.effect(
    "C5: a gist class whose gist parent is not on the list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = { ...valid, gist: { ...gist, classes: { ...gist.classes, Person: { parent: "LivingThing" } } } }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C5", "Gist", "Person"]])
    })
  )

  it.effect(
    "C6: a disjoint pair naming a class not on the gist list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = { ...valid, gist: { ...gist, disjointPairs: [...gist.disjointPairs, ["Organization", "Place"]] } }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C6", "Gist", "Place"]])
    })
  )

  it.effect(
    "C5: a gist class that is its own gist parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = { ...valid, gist: { ...gist, classes: { ...gist.classes, Content: { parent: "Content" } } } }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C5", "Gist", "Content"]])
    })
  )

  it.effect(
    "C5: only the cycle members are reported when another class leads into the cycle",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const classes = {
        ...gist.classes,
        Member: { parent: "Person" },
        Person: { parent: "LivingThing" },
        LivingThing: { parent: "Person" }
      }
      const found = yield* findingsOf({ ...valid, gist: { ...gist, classes } })
      expect(found).toEqual([
        ["C5", "Gist", "Person"],
        ["C5", "Gist", "LivingThing"]
      ])
    })
  )

  it.effect(
    "C6: a disjoint pair that names one class twice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = { ...valid, gist: { ...gist, disjointPairs: [...gist.disjointPairs, ["Content", "Content"]] } }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C6", "Gist", "Content"]])
    })
  )

  it.effect(
    "C6: a disjoint pair repeated in the same order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = { ...valid, gist: { ...gist, disjointPairs: [...gist.disjointPairs, ["Organization", "Content"]] } }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C6", "Gist", "Organization"]])
    })
  )

  it.effect(
    "C6: a disjoint pair repeated in reverse",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = { ...valid, gist: { ...gist, disjointPairs: [...gist.disjointPairs, ["Content", "Organization"]] } }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C6", "Gist", "Content"]])
    })
  )

  it.effect(
    "C6: both repeats retain the pair's authored order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { findings } = yield* findingsWith({
        vocabulary: {
          ...valid,
          gist: {
            ...gist,
            disjointPairs: [...gist.disjointPairs, ["Organization", "Content"], ["Content", "Organization"]]
          }
        },
        list: exceptions
      })
      expect(findings).toEqual([
        Finding.make({
          rule: "C6",
          kind: "Gist",
          key: "Organization",
          detail: "The disjoint pair of Organization and Content is stated twice."
        }),
        Finding.make({
          rule: "C6",
          kind: "Gist",
          key: "Content",
          detail: "The disjoint pair of Content and Organization is stated twice."
        })
      ])
    })
  )

  it.effect(
    "C7: an inherited identity with a gist parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const vocabulary = withClasses({ Book: { ...book, identity: { kind: "Inherited" } } })
      const { findings } = yield* findingsWith({ vocabulary, list: exceptions })
      expect(findings).toEqual([
        Finding.make({
          rule: "C7",
          kind: "Class",
          key: "Book",
          detail: "It is tagged kind, so its identity criterion is stated, not inherited."
        })
      ])
    })
  )

  it.effect(
    "C8: an object property with a missing domain and a valid range",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = {
        ...valid,
        objectProperties: { ...valid.objectProperties, loanOf: { ...loanOf, domain: "Periodical" } }
      }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C8", "ObjectProperty", "loanOf"]])
    })
  )

  it.effect(
    "C8: a domain, a class range and a scheme range the vocabulary lacks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = {
        ...valid,
        objectProperties: {
          ...valid.objectProperties,
          loanOf: { ...loanOf, range: { kind: "Class", key: "Periodical" } },
          loanStatus: { ...loanStatus, range: { kind: "Scheme", key: "ReturnScheme" } }
        },
        datatypeProperties: { publishedAt: { ...publishedAt, domain: "Periodical" } }
      }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([
        ["C8", "ObjectProperty", "loanOf"],
        ["C8", "ObjectProperty", "loanStatus"],
        ["C8", "DatatypeProperty", "publishedAt"]
      ])
    })
  )

  it.effect(
    "C10: a scheme with no concept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = { ...valid, schemes: { ...valid.schemes, GenreScheme: { ...genreScheme, concepts: {} } } }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C10", "Scheme", "GenreScheme"]])
    })
  )

  it.effect(
    "C10: a concept that is an individual of a class the vocabulary lacks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = {
        ...valid,
        schemes: {
          ...valid.schemes,
          GenreScheme: { ...genreScheme, concepts: { fiction: { ...fiction, alsoInstanceOf: "Category" } } }
        }
      }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C10", "Concept", "GenreScheme-fiction"]])
    })
  )

  it.effect(
    "C11: a role class with a gist parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = withClasses({
        Branch: { ...branch, parent: { kind: "Gist", name: "Organization" }, identity: library.identity }
      })
      const { findings } = yield* findingsWith({ vocabulary: copy, list: exceptions })
      expect(findings).toEqual([
        Finding.make({
          rule: "C11",
          kind: "Class",
          key: "Branch",
          detail: "It is tagged role but has no parent in the vocabulary."
        })
      ])
    })
  )

  it.effect(
    "C12: a term naming decision 999, which has no heading",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = withClasses({ Book: { ...book, ratification: { decision: 999 } } })
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C12", "Class", "Book"]])
    })
  )

  it.effect(
    "C12: an object property, a datatype property and a scheme naming decision 999",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const unanswered = { decision: 999 }
      const copy = {
        ...valid,
        objectProperties: { ...valid.objectProperties, loanOf: { ...loanOf, ratification: unanswered } },
        datatypeProperties: {
          ...valid.datatypeProperties,
          publishedAt: { ...publishedAt, ratification: unanswered }
        },
        schemes: { ...valid.schemes, GenreScheme: { ...genreScheme, ratification: unanswered } }
      }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([
        ["C12", "ObjectProperty", "loanOf"],
        ["C12", "DatatypeProperty", "publishedAt"],
        ["C12", "Scheme", "GenreScheme"]
      ])
    })
  )

  it.effect(
    "C12: a concept and an exception entry naming a decision with no heading of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = {
        ...valid,
        schemes: {
          ...valid.schemes,
          GenreScheme: { ...genreScheme, concepts: { fiction: { ...fiction, ratification: { decision: 39 } } } }
        }
      }
      const list = [{ ...exceptions[0], ratification: { decision: 43 } }]
      const { keys: found } = yield* findingsWith({ vocabulary: copy, list })
      expect(found).toEqual([
        ["C12", "Concept", "GenreScheme-fiction"],
        ["C12", "Exception", "Genre"]
      ])
    })
  )

  it.effect(
    "C13: a patch before publication, a prerelease, or build metadata",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const extraPart = Finding.make({
        rule: "C13",
        kind: "Vocabulary",
        key: valid.namespace,
        detail: "Its version has more than three numbers."
      })
      const patch = Finding.make({
        rule: "C13",
        kind: "Vocabulary",
        key: valid.namespace,
        detail: "Before publication its version is 0.y.0."
      })
      const patched = yield* findingsWith({ vocabulary: { ...valid, version: "0.1.1" }, list: exceptions })
      expect(patched.findings).toEqual([patch])
      const prerelease = yield* findingsWith({ vocabulary: { ...valid, version: "0.2.0-rc.1" }, list: exceptions })
      expect(prerelease.findings).toEqual([extraPart])
      const build = yield* findingsWith({ vocabulary: { ...valid, version: "0.2.0+library.1" }, list: exceptions })
      expect(build.findings).toEqual([extraPart])
      const both = yield* findingsWith({ vocabulary: { ...valid, version: "0.1.1+library.1" }, list: exceptions })
      expect(both.findings).toEqual([extraPart, patch])
      const plain = yield* findingsWith({ vocabulary: { ...valid, version: "0.2.0" }, list: exceptions })
      expect(plain.findings).toEqual([])
      const published = yield* findingsWith({ vocabulary: { ...valid, version: "1.0.3" }, list: exceptions })
      expect(published.findings).toEqual([])
    })
  )
})

describe("what the decode holds before any rule runs", () => {
  it.effect(
    "requires a safe concept notation as the scheme's record key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Vocabulary> {
      const vocabulary = yield* Vocabulary.decodeUnknownEffect(valid, strict)
      assertSome(
        O.flatMap(R.get(vocabulary.schemes, "LoanStatusScheme"), (scheme) => R.get(scheme.concepts, "on-loan")).pipe(
          O.map((term) => term.prefLabel)
        ),
        "on loan"
      )
      const invalid = {
        ...valid,
        schemes: {
          ...valid.schemes,
          LoanStatusScheme: { ...loanStatusScheme, concepts: { "on/loan": loanStatusScheme.concepts["on-loan"] } }
        }
      }
      const refusal = yield* Effect.flip(Vocabulary.decodeUnknownEffect(invalid, strict))
      expect(refusal.message).toContain('["schemes"]["LoanStatusScheme"]["concepts"]["on/loan"]')
    })
  )

  it.effect(
    "refuses a scheme key that does not end in Scheme (C1)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const refusal = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect({ ...valid, schemes: { Genres: genreScheme } }, strict)
      )
      expect(refusal.message).toContain("Genres")
    })
  )

  it.effect(
    "refuses an empty label (C2)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const refusal = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect(withClasses({ Book: { ...book, prefLabel: "" } }), strict)
      )
      expect(refusal.message).toContain("prefLabel")
    })
  )

  it.effect(
    "refuses an exception entry that names a CURIE instead of a class key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, readonly ParentException[]> {
      const refusal = yield* Effect.flip(
        ExceptionList.decodeUnknownEffect([{ ...exceptions[0], class: "ex:Genre" }], strict)
      )
      expect(refusal.message).toContain("class")
    })
  )
})

// ---------------------------------------------------------------------------------------------------------------
// Categories (decision 12): C3's walk, C7's absent criterion and C14
// ---------------------------------------------------------------------------------------------------------------

const lenderReason = "A category over libraries and members who lend; it supplies no identity of its own."

/** A category over the kinds that lend, with no identity criterion and no gist parent. */
const lender = {
  prefLabel: "Lender",
  definition: "Anything that lends books, whether a library or one of its members.",
  tag: "Category",
  parent: { kind: "None", reason: lenderReason },
  ratification: accepted
} as const

const withLender = {
  ...valid,
  classes: { ...valid.classes, Lender: lender, Library: { ...library, categoryParents: ["Lender"] } }
} as const satisfies Vocabulary.Encoded

/** A phase of a book, which inherits the book's criterion (V17). */
const onLoan = {
  prefLabel: "On loan",
  definition: "A book in the stage of being out with a member.",
  tag: "Phase",
  parent: { kind: "Local", key: "Book" },
  identity: { kind: "Inherited" },
  ratification: accepted
} as const

/** An event, which states its own criterion. */
const bookReturn = {
  prefLabel: "Return",
  definition: "The handing back of a lent book at a branch's desk.",
  tag: "Event",
  parent: { kind: "Gist", name: "TemporalRelation" },
  identity: { kind: "Stated", criterion: "The loan it ends, each loan being returned once." },
  ratification: accepted
} as const

/** A value, which states its own criterion. */
const fee = {
  prefLabel: "Fee",
  definition: "An amount a member owes for a book kept past its due date.",
  tag: "Value",
  parent: { kind: "Gist", name: "Content" },
  identity: { kind: "Stated", criterion: "The amount and its currency, equal amounts being one value." },
  ratification: accepted
} as const

const lenderExceptions = [...exceptions, { class: "Lender", reason: lenderReason, ratification: { decision: 2 } }]

/** The findings of a copy of the library with the category, its exception entry beside the library's own. */
const findingsWithLender = (classes: object) =>
  Effect.map(
    findingsWith({
      vocabulary: { ...withLender, classes: { ...withLender.classes, ...classes } },
      list: lenderExceptions
    }),
    ({ keys }) => keys
  )

describe("a category and its category parents", () => {
  it.effect(
    "near miss: a category with no criterion, under which a class with its own gist parent falls, passes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsWithLender({})
      expect(found).toEqual([])
    })
  )

  it.effect(
    "near miss: a subkind that inherits its local parent's criterion passes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const paperback = {
        ...book,
        prefLabel: "Paperback",
        tag: "Subkind",
        parent: { kind: "Local", key: "Book" },
        identity: { kind: "Inherited" }
      }
      const found = yield* findingsOf(withClasses({ Paperback: paperback }))
      expect(found).toEqual([])
    })
  )

  it.effect(
    "C3: a category parent that is not a class of the vocabulary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsWithLender({ Library: { ...library, categoryParents: ["Borrower"] } })
      expect(found).toEqual([["C3", "Class", "Library"]])
    })
  )

  it.effect(
    "C3: a category that is its own category parent, a cycle only the category link closes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsWithLender({ Lender: { ...lender, categoryParents: ["Lender"] } })
      expect(found).toEqual([["C3", "Class", "Lender"]])
    })
  )

  it.effect(
    "C7: a category that states an identity criterion",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const vocabulary = {
        ...withLender,
        classes: { ...withLender.classes, Lender: { ...lender, identity: library.identity } }
      }
      const { findings } = yield* findingsWith({ vocabulary, list: lenderExceptions })
      expect(findings).toEqual([
        Finding.make({
          rule: "C7",
          kind: "Class",
          key: "Lender",
          detail: "It is tagged category, so its identity criterion is absent, not stated."
        })
      ])
    })
  )

  it.effect(
    "C7: a kind with no identity criterion",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const noCriterion = {
        prefLabel: book.prefLabel,
        definition: book.definition,
        tag: book.tag,
        parent: book.parent,
        ratification: accepted
      }
      const { findings } = yield* findingsWith({ vocabulary: withClasses({ Book: noCriterion }), list: exceptions })
      expect(findings).toEqual([
        Finding.make({
          rule: "C7",
          kind: "Class",
          key: "Book",
          detail: "It is tagged kind, so its identity criterion is stated, not absent."
        })
      ])
    })
  )

  it.effect(
    "C7: a relator and an information class without stated identity criteria",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const vocabulary = withClasses({ Loan: Struct.omit(loan, ["identity"]), Genre: Struct.omit(genre, ["identity"]) })
      const { findings } = yield* findingsWith({ vocabulary, list: exceptions })
      expect(findings).toEqual([
        Finding.make({
          rule: "C7",
          kind: "Class",
          key: "Loan",
          detail: "It is tagged relator, so its identity criterion is stated, not absent."
        }),
        Finding.make({
          rule: "C7",
          kind: "Class",
          key: "Genre",
          detail: "It is tagged information, so its identity criterion is stated, not absent."
        })
      ])
    })
  )

  it.effect(
    "C7: a subkind that inherits its criterion but has a gist parent, not a local one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const paperback = { ...book, prefLabel: "Paperback", tag: "Subkind", identity: { kind: "Inherited" } }
      const { findings } = yield* findingsWith({
        vocabulary: withClasses({ Paperback: paperback }),
        list: exceptions
      })
      expect(findings).toEqual([
        Finding.make({
          rule: "C7",
          kind: "Class",
          key: "Paperback",
          detail: "It inherits its identity criterion but has no parent in the vocabulary."
        })
      ])
    })
  )

  it.effect(
    "C7: a role under a local parent that states its own criterion instead of inheriting it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { findings } = yield* findingsWith({
        vocabulary: withClasses({ Branch: { ...branch, identity: library.identity } }),
        list: exceptions
      })
      expect(findings).toEqual([
        Finding.make({
          rule: "C7",
          kind: "Class",
          key: "Branch",
          detail: "It is tagged role, so its identity criterion is inherited, not stated."
        })
      ])
    })
  )

  it.effect(
    "near miss: a phase that inherits from its local parent, and an event and a value that state theirs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(withClasses({ OnLoan: onLoan, Return: bookReturn, Fee: fee }))
      expect(found).toEqual([])
    })
  )

  it.effect(
    "C7: a phase that states its criterion, and an event and a value that inherit theirs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const local = { kind: "Local", key: "Loan" } as const
      const found = yield* findingsOf(
        withClasses({
          OnLoan: { ...onLoan, identity: library.identity },
          Return: { ...bookReturn, parent: local, identity: { kind: "Inherited" } },
          Fee: { ...fee, parent: local, identity: { kind: "Inherited" } }
        })
      )
      expect(found).toEqual([
        ["C7", "Class", "OnLoan"],
        ["C7", "Class", "Return"],
        ["C7", "Class", "Fee"]
      ])
    })
  )

  it.effect(
    "C14: a category parent that is not tagged category",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsWithLender({ Library: { ...library, categoryParents: ["Book"] } })
      expect(found).toEqual([["C14", "Class", "Library"]])
    })
  )

  it.effect(
    "C14: a category parent named twice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsWithLender({ Library: { ...library, categoryParents: ["Lender", "Lender"] } })
      expect(found).toEqual([["C14", "Class", "Library"]])
    })
  )

  it.effect(
    "C14: each repeated non-category parent is reported after its tag finding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { findings } = yield* findingsWith({
        vocabulary: withClasses({ Library: { ...library, categoryParents: ["Book", "Book", "Book"] } }),
        list: exceptions
      })
      const tag = Finding.make({
        rule: "C14",
        kind: "Class",
        key: "Library",
        detail: "Its category parent Book is not tagged category."
      })
      const duplicate = Finding.make({
        rule: "C14",
        kind: "Class",
        key: "Library",
        detail: "It names the category parent Book twice."
      })
      expect(findings).toEqual([tag, tag, duplicate, tag, duplicate])
    })
  )

  it.effect(
    "C14: a category as a class's one identity-bearing parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsWithLender({ Branch: { ...branch, parent: { kind: "Local", key: "Lender" } } })
      expect(found).toEqual([["C14", "Class", "Branch"]])
    })
  )
})

// ---------------------------------------------------------------------------------------------------------------
// Retirement (decision 33, report 05's V14): C15
// ---------------------------------------------------------------------------------------------------------------

const replaced: {
  (since: string): (by: string) => { readonly kind: "Replaced"; readonly replacedBy: string; readonly since: string }
  (by: string, since: string): { readonly kind: "Replaced"; readonly replacedBy: string; readonly since: string }
} = dual(
  2,
  (by: string, since: string): { readonly kind: "Replaced"; readonly replacedBy: string; readonly since: string } =>
    ({ kind: "Replaced", replacedBy: by, since }) as const
)
const withdrawn = { kind: "Withdrawn", reason: "No longer kept in any branch's catalogue.", since: "0.1.0" } as const

/** A copy of the library whose loan status scheme holds the given concepts beside its own. */
const withStatuses = (concepts: object): unknown => ({
  ...valid,
  schemes: {
    ...valid.schemes,
    LoanStatusScheme: { ...loanStatusScheme, concepts: { ...loanStatusScheme.concepts, ...concepts } }
  }
})

describe("a retired term", () => {
  it.effect(
    "near miss: an earlier replacement stands when its successor retires in turn, and a withdrawn successor",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        withStatuses({
          lent: { ...concept("lent"), deprecation: replaced("out", "0.1.0") },
          out: { ...concept("out"), deprecation: replaced("on-loan", "0.1.0") },
          kept: { ...concept("kept"), deprecation: replaced("lost", "0.1.0") },
          lost: { ...concept("lost"), deprecation: withdrawn }
        })
      )
      expect(found).toEqual([])
    })
  )

  it.effect(
    "near miss: a retired class whose parent is retired too; only a live range naming it is found",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        withClasses({
          Library: { ...library, deprecation: withdrawn },
          Branch: { ...branch, deprecation: replaced("Book", "0.1.0") }
        })
      )
      expect(found).toEqual([["C15", "ObjectProperty", "heldAt"]])
    })
  )

  it.effect(
    "near miss: retired properties whose domain or range is a retired class",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = {
        ...valid,
        classes: { ...valid.classes, Book: { ...book, deprecation: withdrawn } },
        objectProperties: { ...valid.objectProperties, loanOf: { ...loanOf, deprecation: withdrawn } },
        datatypeProperties: { publishedAt: { ...publishedAt, deprecation: withdrawn } }
      }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([])
    })
  )

  it.effect(
    "C15: a successor that is not a term of the same table",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        withStatuses({ lent: { ...concept("lent"), deprecation: replaced("missing", "0.1.0") } })
      )
      expect(found).toEqual([["C15", "Concept", "LoanStatusScheme-lent"]])
      const crossed = yield* findingsOf(withClasses({ Genre: { ...genre, deprecation: replaced("loanOf", "0.1.0") } }))
      expect(crossed).toEqual([["C15", "Class", "Genre"]])
    })
  )

  it.effect(
    "C15: a retired concept cannot name a successor in another scheme",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const vocabulary = withStatuses({ lent: { ...concept("lent"), deprecation: replaced("fiction", "0.1.0") } })
      const { findings } = yield* findingsWith({ vocabulary, list: exceptions })
      expect(findings).toEqual([
        Finding.make({
          rule: "C15",
          kind: "Concept",
          key: "LoanStatusScheme-lent",
          detail: "Its successor fiction is not a term of the same table."
        })
      ])
    })
  )

  it.effect(
    "C15: retired properties and a scheme need successors in their own tables",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = {
        ...valid,
        objectProperties: {
          ...valid.objectProperties,
          loanOf: { ...loanOf, deprecation: replaced("lentTo", "0.1.0") }
        },
        datatypeProperties: {
          publishedAt: { ...publishedAt, deprecation: replaced("issuedAt", "0.1.0") }
        },
        schemes: {
          ...valid.schemes,
          GenreScheme: { ...genreScheme, deprecation: replaced("SubjectScheme", "0.1.0") }
        }
      }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([
        ["C15", "ObjectProperty", "loanOf"],
        ["C15", "DatatypeProperty", "publishedAt"],
        ["C15", "Scheme", "GenreScheme"]
      ])
    })
  )

  it.effect(
    "C15: two concepts that replace each other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        withStatuses({
          lent: { ...concept("lent"), deprecation: replaced("out", "0.1.0") },
          out: { ...concept("out"), deprecation: replaced("lent", "0.1.0") }
        })
      )
      expect(found).toEqual([
        ["C15", "Concept", "LoanStatusScheme-lent"],
        ["C15", "Concept", "LoanStatusScheme-out"]
      ])
    })
  )

  it.effect(
    "C15: a retirement dated after the vocabulary's version",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        withStatuses({ lent: { ...concept("lent"), deprecation: replaced("on-loan", "0.2.0") } })
      )
      expect(found).toEqual([["C15", "Concept", "LoanStatusScheme-lent"]])
    })
  )

  it.effect(
    "C15: live properties whose domain or range is a retired class or scheme",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = {
        ...valid,
        classes: { ...valid.classes, Book: { ...book, deprecation: withdrawn } },
        schemes: { ...valid.schemes, LoanStatusScheme: { ...loanStatusScheme, deprecation: withdrawn } }
      }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([
        ["C15", "ObjectProperty", "loanOf"],
        ["C15", "ObjectProperty", "loanStatus"],
        ["C15", "DatatypeProperty", "publishedAt"]
      ])
    })
  )

  it.effect(
    "C15: live object properties whose domain is a retired class",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      // Loan is the domain of loanOf and loanStatus and the range of nothing, so only the domain link is found.
      const found = yield* findingsOf(withClasses({ Loan: { ...loan, deprecation: withdrawn } }))
      expect(found).toEqual([
        ["C15", "ObjectProperty", "loanOf"],
        ["C15", "ObjectProperty", "loanStatus"]
      ])
    })
  )

  it.effect(
    "C15: a live class whose parent or category parent is retired",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const parent = yield* findingsOf(withClasses({ Library: { ...library, deprecation: withdrawn } }))
      expect(parent).toEqual([["C15", "Class", "Branch"]])
      const category = yield* findingsWithLender({ Lender: { ...lender, deprecation: withdrawn } })
      expect(category).toEqual([["C15", "Class", "Library"]])
    })
  )
})

// ---------------------------------------------------------------------------------------------------------------
// A property under a gist property (decision 16): C9, on planted gist lists
// ---------------------------------------------------------------------------------------------------------------

/** A planted gist list: two gist classes over the library's, and gist properties with the domains and ranges C9 reads. */
const gistWithProperties = {
  ...gist,
  classes: { ...gist.classes, TemporalRelation: { parent: "Thing" }, Thing: {} },
  properties: {
    isCategorizedBy: { kind: "Object" },
    categorizedAs: { kind: "Object", range: "Content" },
    occursIn: { kind: "Object", domain: "Thing", range: "Content" },
    servedBy: { kind: "Object", domain: "Organization" },
    startDateTime: { kind: "Datatype", range: "xsd:dateTime" },
    registeredAt: { kind: "Datatype", domain: "Organization", range: "xsd:dateTime" },
    description: { kind: "Datatype" },
    name: { kind: "Datatype", range: "xsd:string" }
  }
} as const

/** A datatype property of a branch, whose domain reaches gist's `Organization` through its local parent. */
const openedAt = {
  prefLabel: "opened at",
  definition: "The instant at which a branch first lent a book.",
  domain: "Branch",
  datatype: "xsd:dateTime",
  ratification: accepted
} as const

/** A datatype property of a book, written as text. */
const blurb = {
  prefLabel: "blurb",
  definition: "The short text that tells a reader what a book is about.",
  domain: "Book",
  datatype: "xsd:string",
  ratification: accepted
} as const

/** A category over what a library lends, with a gist parent a book reaches through it alone. */
const lendable = {
  prefLabel: "Lendable",
  definition: "Anything a library lends, whatever kind of thing it is.",
  tag: "Category",
  parent: { kind: "Gist", name: "Thing" },
  ratification: accepted
} as const

/** A copy of the library on the planted gist list, one object property and one datatype property changed. */
const onGistList: {
  (datatypeProperties: object): (objectProperties: object) => unknown
  (objectProperties: object, datatypeProperties: object): unknown
} = dual(2, (objectProperties: object, datatypeProperties: object): unknown => ({
  ...valid,
  gist: gistWithProperties,
  objectProperties: { ...valid.objectProperties, ...objectProperties },
  datatypeProperties: { ...valid.datatypeProperties, ...datatypeProperties }
}))

const gistParent = (name: string) => ({ subPropertyOf: { kind: "Gist", name } }) as const

describe("a property under a gist property", () => {
  it.effect(
    "near miss: domains and ranges that fall under the gist property's, through gist ancestors and local parents",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        onGistList(
          {
            loanOf: { ...loanOf, ...gistParent("occursIn") },
            loanStatus: { ...loanStatus, ...gistParent("isCategorizedBy") },
            heldAt: {
              ...heldAt,
              domain: "Branch",
              range: { kind: "Class", key: "Branch" },
              ...gistParent("servedBy")
            }
          },
          {
            publishedAt: { ...publishedAt, ...gistParent("startDateTime") },
            openedAt: { ...openedAt, ...gistParent("registeredAt") },
            blurb: { ...blurb, ...gistParent("description") }
          }
        )
      )
      expect(found).toEqual([])
    })
  )

  it.effect(
    "near miss: a domain that falls under the gist property's only through a category parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = {
        ...valid,
        gist: gistWithProperties,
        classes: { ...valid.classes, Lendable: lendable, Book: { ...book, categoryParents: ["Lendable"] } },
        objectProperties: {
          ...valid.objectProperties,
          loanOf: { ...loanOf, domain: "Book", ...gistParent("occursIn") }
        }
      }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([])
    })
  )

  it.effect(
    "C9: a class range reaches its gist range through local and gist ancestors",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const paperback = {
        ...book,
        prefLabel: "Paperback",
        tag: "Subkind",
        parent: { kind: "Local", key: "Book" },
        identity: { kind: "Inherited" }
      }
      const copy = {
        ...valid,
        classes: { ...valid.classes, Paperback: paperback },
        gist: {
          ...gist,
          classes: { ...gist.classes, Content: { parent: "Thing" }, Thing: {} },
          properties: { occursIn: { kind: "Object", range: "Thing" } }
        },
        objectProperties: {
          ...valid.objectProperties,
          loanOf: { ...loanOf, ...gistParent("occursIn"), range: { kind: "Class", key: "Paperback" } }
        }
      }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([])
    })
  )

  it.effect(
    "C9: an external range must equal or descend from a declared gist range",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const check = (key: string) =>
        findingsOf({
          ...valid,
          gist: {
            ...gistWithProperties,
            classes: { ...gistWithProperties.classes, Edition: { parent: "Content" } }
          },
          objectProperties: {
            ...valid.objectProperties,
            loanOf: { ...loanOf, ...gistParent("categorizedAs"), range: { kind: "External", key } }
          }
        })
      for (const key of ["Content", "Edition"]) {
        const found = yield* check(key)
        expect(found).toEqual([])
      }
      for (const key of ["Organization", "Unspecified"]) {
        const found = yield* check(key)
        expect(found).toEqual([["C9", "ObjectProperty", "loanOf"]])
      }
    })
  )

  it.effect(
    "C9: a datatype property whose domain does not fall under its gist attribute's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        onGistList({}, { publishedAt: { ...publishedAt, ...gistParent("registeredAt") } })
      )
      expect(found).toEqual([["C9", "DatatypeProperty", "publishedAt"]])
    })
  )

  it.effect(
    "C9: a gist property whose domain or class range is not on the gist list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const properties = {
        ...gistWithProperties.properties,
        // One fault each, so a finding is told by its term: the domain alone, the class range alone, the domain of
        // a datatype property.
        heldBy: { kind: "Object", domain: "Agent", range: "Content" },
        heldIn: { kind: "Object", domain: "Thing", range: "Place" },
        issuedAt: { kind: "Datatype", domain: "Event", range: "xsd:dateTime" }
      }
      const found = yield* findingsOf({ ...valid, gist: { ...gistWithProperties, properties } })
      expect(found).toEqual([
        ["C9", "Gist", "heldBy"],
        ["C9", "Gist", "heldIn"],
        ["C9", "Gist", "issuedAt"]
      ])
    })
  )

  it.effect(
    "C9: a gist parent that is not on the gist list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        onGistList(
          { loanOf: { ...loanOf, ...gistParent("hasPart") } },
          { publishedAt: { ...publishedAt, ...gistParent("startedAt") } }
        )
      )
      expect(found).toEqual([
        ["C9", "ObjectProperty", "loanOf"],
        ["C9", "DatatypeProperty", "publishedAt"]
      ])
    })
  )

  it.effect(
    "C9: a relation under a gist attribute, and an attribute under a gist relation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        onGistList(
          { loanOf: { ...loanOf, ...gistParent("name") } },
          { publishedAt: { ...publishedAt, ...gistParent("occursIn") } }
        )
      )
      expect(found).toEqual([
        ["C9", "ObjectProperty", "loanOf"],
        ["C9", "DatatypeProperty", "publishedAt"]
      ])
    })
  )

  it.effect(
    "C9: a domain that does not fall under the gist property's, and one left undeclared",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        onGistList(
          {
            loanOf: { ...loanOf, domain: "Book", ...gistParent("occursIn") },
            heldAt: { ...heldAt, ...gistParent("servedBy") }
          },
          {}
        )
      )
      expect(found).toEqual([
        ["C9", "ObjectProperty", "loanOf"],
        ["C9", "ObjectProperty", "heldAt"]
      ])
    })
  )

  it.effect(
    "C9: a class range outside the gist range, and a scheme range under a gist property with a class range",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(
        onGistList(
          {
            loanOf: { ...loanOf, range: { kind: "Class", key: "Library" }, ...gistParent("occursIn") },
            loanStatus: { ...loanStatus, ...gistParent("categorizedAs") }
          },
          {}
        )
      )
      expect(found).toEqual([
        ["C9", "ObjectProperty", "loanOf"],
        ["C9", "ObjectProperty", "loanStatus"]
      ])
    })
  )

  it.effect(
    "C9: a datatype that is not the gist property's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf(onGistList({}, { publishedAt: { ...publishedAt, ...gistParent("name") } }))
      expect(found).toEqual([["C9", "DatatypeProperty", "publishedAt"]])
    })
  )
})

describe("what the decode holds for the party slice's constructs", () => {
  it.effect(
    "decodes each of decision 18's nine tags and refuses a tenth",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Vocabulary> {
      for (const tag of ["Kind", "Subkind", "Role", "Phase", "Relator", "Event", "Information", "Category", "Value"]) {
        const decoded = yield* Vocabulary.decodeUnknownEffect(withClasses({ Book: { ...book, tag } }), strict)
        assertSome(
          O.map(R.get(decoded.classes, "Book"), (term) => term.tag),
          tag
        )
      }
      const refusal = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect(withClasses({ Book: { ...book, tag: "mixin" } }), strict)
      )
      expect(refusal.message).toContain("tag")
    })
  )

  it.effect(
    "refuses a withdrawn term with no reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const noReason = { kind: "Withdrawn", since: withdrawn.since }
      const refusal = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect(withClasses({ Genre: { ...genre, deprecation: noReason } }), strict)
      )
      expect(refusal.message).toContain("reason")
    })
  )
})

// ---------------------------------------------------------------------------------------------------------------
// What an identity criterion rests on (decision 146, report 05's V18): C16
// ---------------------------------------------------------------------------------------------------------------

/** The name a library is known by: a label, not what tells one library from another. */
const libraryName = {
  prefLabel: "library name",
  definition: "The name a library is known by on its signs and its cards.",
  domain: "Library",
  datatype: "xsd:string",
  designation: "Name",
  ratification: accepted
} as const

/** The address a library answers mail at, which it may change. */
const libraryEmail = {
  prefLabel: "library email",
  definition: "The email address at which a library answers its members.",
  domain: "Library",
  datatype: "xsd:string",
  designation: "Email",
  ratification: accepted
} as const

/** The number a library is registered under, which tells one library from another. */
const registrationNumber = {
  prefLabel: "registration number",
  definition: "The number under which a library is registered with its authority.",
  domain: "Library",
  datatype: "xsd:string",
  ratification: accepted
} as const

const withBases = {
  ...valid,
  datatypeProperties: { ...valid.datatypeProperties, libraryName, libraryEmail, registrationNumber }
} as const satisfies Vocabulary.Encoded

/** A stated criterion with the sentence of `term`'s and the basis given. */
const restingOn: {
  (restsOn: ReadonlyArray<string>): (term: typeof library | typeof book | typeof loan) => ClassTerm.Encoded
  (term: typeof library | typeof book | typeof loan, restsOn: ReadonlyArray<string>): ClassTerm.Encoded
} = dual(2, (term: typeof library | typeof book | typeof loan, restsOn: ReadonlyArray<string>): ClassTerm.Encoded => ({
  ...term,
  identity: { ...term.identity, restsOn }
}))

const findingsWithBases = (classes: object) =>
  findingsOf({ ...withBases, classes: { ...withBases.classes, ...classes } })

describe("what an identity criterion rests on", () => {
  it.effect(
    "near miss: a criterion on a registration number, one on a relation, and a name nothing rests on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsWithBases({
        Library: restingOn(library, ["registrationNumber"]),
        Loan: restingOn(loan, ["loanOf"])
      })
      expect(found).toEqual([])
    })
  )

  it.effect(
    "C16: a library told apart by its name, as report 04's CQ-I08 plants it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const vocabulary = {
        ...withBases,
        classes: { ...withBases.classes, Library: restingOn(library, ["registrationNumber", "libraryName"]) }
      }
      const { findings } = yield* findingsWith({ vocabulary, list: exceptions })
      expect(findings).toEqual([
        Finding.make({
          rule: "C16",
          kind: "Class",
          key: "Library",
          detail: "Its identity criterion rests on libraryName, whose values are a name, which tells nothing apart."
        })
      ])
    })
  )

  it.effect(
    "C16: a library told apart by its email address",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const vocabulary = {
        ...withBases,
        classes: { ...withBases.classes, Library: restingOn(library, ["libraryEmail"]) }
      }
      const { findings } = yield* findingsWith({ vocabulary, list: exceptions })
      expect(findings).toEqual([
        Finding.make({
          rule: "C16",
          kind: "Class",
          key: "Library",
          detail:
            "Its identity criterion rests on libraryEmail, whose values are an email address, which tells nothing apart."
        })
      ])
    })
  )

  it.effect(
    "C16: a loan whose identity rests on a designated relation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const copy = {
        ...withBases,
        classes: { ...withBases.classes, Loan: restingOn(loan, ["loanOf"]) },
        objectProperties: { ...withBases.objectProperties, loanOf: { ...loanOf, designation: "Name" } }
      }
      const found = yield* findingsOf(copy)
      expect(found).toEqual([["C16", "Class", "Loan"]])
    })
  )

  it.effect(
    "C16: a book told apart by a key that is no property of the vocabulary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsWithBases({ Book: restingOn(book, ["isbn"]) })
      expect(found).toEqual([["C16", "Class", "Book"]])
    })
  )

  it.effect(
    "the decode: a criterion states no basis unless it says one, and an inherited one cannot say one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Vocabulary> {
      const decoded = yield* Vocabulary.decodeUnknownEffect(valid, strict)
      const basis = R.get(decoded.classes, "Library").pipe(
        O.flatMap((term) => term.identity),
        O.flatMap((identity) => (IdentityCriterion.guards.Stated(identity) ? O.some(identity.restsOn) : O.none()))
      )
      assertSome(basis, [])
      const inherited = { ...branch, identity: { kind: "Inherited", restsOn: ["registrationNumber"] } }
      const refusal = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect({ ...withBases, classes: { ...withBases.classes, Branch: inherited } }, strict)
      )
      expect(refusal.message).toContain("restsOn")
    })
  )
})

// ---------------------------------------------------------------------------------------------------------------
// The gist properties as gist 14.1.0 declares them (decisions 132 and 153): no domain and no range, so no limit
// ---------------------------------------------------------------------------------------------------------------

/** A planted list with the two gist properties decision 153 read: neither declares a domain or a range. */
const gistAsPinned = {
  ...gist,
  properties: { isCategorizedBy: { kind: "Object" }, name: { kind: "Datatype" } }
} as const

/** A name with no domain of its own, which a gist property with no domain must also take. */
const knownAs = {
  prefLabel: "known as",
  definition: "The name anything a library keeps is known by, whatever it is.",
  datatype: "xsd:string",
  designation: "Name",
  ratification: accepted
} as const

describe("a property under a gist property that declares no domain and no range", () => {
  it.effect(
    "near miss: names under gist's name, and a scheme range and a class range under isCategorizedBy, pass C9",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const found = yield* findingsOf({
        ...withBases,
        gist: gistAsPinned,
        objectProperties: {
          ...valid.objectProperties,
          loanStatus: { ...loanStatus, ...gistParent("isCategorizedBy") },
          heldAt: { ...heldAt, ...gistParent("isCategorizedBy") }
        },
        datatypeProperties: {
          ...withBases.datatypeProperties,
          libraryName: { ...libraryName, ...gistParent("name") },
          knownAs: { ...knownAs, ...gistParent("name") }
        }
      })
      expect(found).toEqual([])
    })
  )

  it.effect(
    "C9: the same names under a gist name that declares a domain and a datatype they miss",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const vocabulary = {
        ...withBases,
        gist: { ...gistAsPinned, properties: { name: { kind: "Datatype", domain: "Content", range: "xsd:dateTime" } } },
        datatypeProperties: {
          ...withBases.datatypeProperties,
          libraryName: { ...libraryName, ...gistParent("name") },
          knownAs: { ...knownAs, ...gistParent("name") }
        }
      }
      const { findings } = yield* findingsWith({ vocabulary, list: exceptions })
      const domain = "Its domain does not fall under the domain of the gist property it sits under."
      const datatype = "Its datatype is not the datatype of its gist parent name."
      expect(findings).toEqual([
        Finding.make({ rule: "C9", kind: "DatatypeProperty", key: "libraryName", detail: domain }),
        Finding.make({ rule: "C9", kind: "DatatypeProperty", key: "libraryName", detail: datatype }),
        Finding.make({ rule: "C9", kind: "DatatypeProperty", key: "knownAs", detail: domain }),
        Finding.make({ rule: "C9", kind: "DatatypeProperty", key: "knownAs", detail: datatype })
      ])
    })
  )
})

it("keeps the nominal type of each decoded parent exception", () => {
  expectTypeOf<ExceptionList[number]>().toEqualTypeOf<ParentException>()
})

describe("every rule schema generates only valid values", () => {
  const schemas = { ExceptionList, Finding, ParentException, RuleId, TermKind }
  for (const [name, schema] of R.toEntries(schemas)) {
    it.prop(
      name,
      [Arbitrary.schema(schema)],
      ([value]) => {
        assertTrue(S.is(schema)(value))
      },
      { arbitrary: { runs: 30 } }
    )
  }

  it.effect(
    "C15: a retirement version with a long build identifier is said whole, and the gate still returns its findings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const since = `0.2.0+${Str.repeat(401)("b")}`
      const { findings } = yield* findingsWith({
        vocabulary: withStatuses({ lent: { ...concept("lent"), deprecation: replaced("on-loan", since) } }),
        list: exceptions
      })
      expect(A.map(findings, ({ rule, key }) => [rule, key])).toEqual([["C15", "LoanStatusScheme-lent"]])
      expect(A.map(findings, ({ detail }) => detail)).toEqual([
        `It is retired from ${since}, after the vocabulary's 0.1.0.`
      ])
    })
  )
})

// Chains deeper than a call stack: on Node, 6,000 levels ran the recursive walks out of stack (a RangeError, and no
// findings). The gate walks them with loops. Each chain is acyclic but for the two-class cycle the gist chain ends in.
describe("coherenceFindings on deep chains", () => {
  const depth = 6_000
  const level = (n: number) => `Level${n}`

  it.effect(
    "a chain of 6,000 local parents is walked to its end",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const chain = R.fromIterableWith(A.range(1, depth), (n) => [
        level(n),
        {
          ...branch,
          prefLabel: `Branch level ${n}`,
          parent: { kind: "Local", key: n === 1 ? "Library" : level(n - 1) }
        }
      ])
      const { findings } = yield* findingsWith({ vocabulary: withClasses(chain), list: exceptions })
      expect(A.filter(findings, ({ rule }) => rule === "C3")).toEqual([])
    }),
    60_000
  )

  it.effect(
    "a chain of 6,000 gist parents is walked once, and only the two classes of the cycle it ends in are reported",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const chain = R.fromIterableWith(A.range(1, depth), (n) => [
        level(n),
        { parent: n === 1 ? "Content" : level(n - 1) }
      ])
      const classes = { ...gist.classes, ...chain, Content: { parent: "Loop" }, Loop: { parent: "Content" } }
      const { keys } = yield* findingsWith({ vocabulary: { ...valid, gist: { ...gist, classes } }, list: exceptions })
      expect(A.filter(keys, ([rule]) => rule === "C5")).toEqual([
        ["C5", "Gist", "Content"],
        ["C5", "Gist", "Loop"]
      ])
    }),
    60_000
  )
})
