/**
 * The identity law's census of a repository, from what `readPackage` gives for each package: (a) every declaration
 * the law covers, by how it is named today, and (b) every finding no fix can clear, each with its file and line. Pure:
 * the runner reads the files and passes them in, and this gives the tables of CENSUS.md as text.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { DeclarationKind, Naming } from "./identityCode.ts"
import type { FiledDeclaration, FiledFinding, PackageRead, SourceFile } from "./identityPackage.ts"
import { readPackage } from "./identityPackage.ts"

/** One package as the runner found it. */
export interface CensusPackage {
  readonly name: string
  readonly root: string
  readonly files: ReadonlyArray<SourceFile>
}

/** How the census groups the kinds R3 covers, as research 02 groups them. */
const groupOf = (kind: DeclarationKind): string =>
  kind === "class" || kind === "tagged-class" || kind === "opaque"
    ? "schema classes"
    : kind === "error"
      ? "error classes"
      : kind === "schema-export"
        ? "exported schemas"
        : kind === "service" || kind === "reference" || kind === "middleware"
          ? "service keys"
          : kind === "block"
            ? "blocks"
            : kind === "schema-local"
              ? "local schemas (not covered)"
              : kind === "check"
                ? "checks (not covered)"
                : "factories (not covered)"

const groups: ReadonlyArray<string> = [
  "schema classes",
  "error classes",
  "exported schemas",
  "service keys",
  "blocks",
  "local schemas (not covered)",
  "checks (not covered)"
]
const namings: ReadonlyArray<Naming> = ["old-composer", "literal", "none", "composer"]

const count: {
  <X>(f: (value: X) => boolean): (values: ReadonlyArray<X>) => number
  <X>(values: ReadonlyArray<X>, f: (value: X) => boolean): number
} = dual(2, <X>(values: ReadonlyArray<X>, f: (value: X) => boolean): number => A.length(A.filter(values, f)))

const row = (cells: ReadonlyArray<string | number>): string => `| ${A.join(A.map(cells, String), " | ")} |`
const header = (cells: ReadonlyArray<string>): ReadonlyArray<string> => [
  row(cells),
  row(A.map(cells, () => "---"))
]

/** Whether a package is one research 02 read: a product package, `@inventory/*`. */
const inResearchScope = (name: string): boolean => Str.startsWith("@inventory/")(name) && name !== "@inventory/patches"

/** What one run gives: each package's read, and the tables. */
export interface Census {
  readonly reads: ReadonlyArray<{ readonly package: CensusPackage; readonly read: PackageRead }>
  readonly markdown: string
}

/** A decision a person makes: one row of part (b). */
interface Decision {
  readonly what: string
  readonly where: string
  readonly detail: string
}

const byWhere = Order.mapInput(Order.String, (decision: Decision) => decision.where)

/**
 * The census of the packages passed in: part (a) and part (b) as markdown, with each package's read.
 *
 * @example censusOf([{ name: "@inventory/k", root: "packages/k", files: [] }]).markdown
 */
export const censusOf = (packages: ReadonlyArray<CensusPackage>): Census => {
  const reads = A.map(packages, (pkg) => ({ package: pkg, read: readPackage({ package: pkg, files: pkg.files }) }))
  const all = A.flatMap(reads, ({ read }) => read.declarations)
  const covered = A.filter(all, (declaration) => declaration.covered)
  const nominal = A.filter(covered, (declaration) => declaration.kind !== "block")

  // (a) as the code is today
  const perPackage = A.map(reads, ({ package: pkg, read }) => {
    const mine = A.filter(read.declarations, (d) => d.covered && d.kind !== "block")
    const blocks = count(read.declarations, (d) => d.kind === "block")
    return row([
      pkg.root,
      A.length(pkg.files),
      A.length(mine),
      ...A.map(namings, (naming) => count(mine, (d) => d.naming === naming)),
      blocks
    ])
  })
  const totalRow = row([
    "**all**",
    A.reduce(reads, 0, (sum, { package: pkg }) => sum + A.length(pkg.files)),
    A.length(nominal),
    ...A.map(namings, (naming) => count(nominal, (d) => d.naming === naming)),
    count(all, (d) => d.kind === "block")
  ])
  const scoped = A.filter(reads, ({ package: pkg }) => inResearchScope(pkg.name))
  const scopedNominal = A.flatMap(scoped, ({ read }) => A.filter(read.declarations, (d) => d.covered && d.kind !== "block"))
  const scopedRow = row([
    "**research 02's scope** (`@inventory/*`)",
    A.reduce(scoped, 0, (sum, { package: pkg }) => sum + A.length(pkg.files)),
    A.length(scopedNominal),
    ...A.map(namings, (naming) => count(scopedNominal, (d) => d.naming === naming)),
    A.reduce(scoped, 0, (sum, { read }) => sum + count(read.declarations, (d) => d.kind === "block"))
  ])
  const byGroup = (declarations: ReadonlyArray<FiledDeclaration>) =>
    A.map(groups, (group) => {
      const mine = A.filter(declarations, (d) => groupOf(d.kind) === group)
      return row([group, A.length(mine), ...A.map(namings, (naming) => count(mine, (d) => d.naming === naming))])
    })
  const kinds = A.dedupe(A.map(all, (d) => d.kind))
  const byKind = A.map(kinds, (kind) => {
    const mine = A.filter(all, (d) => d.kind === kind)
    const scopedMine = A.filter(A.flatMap(scoped, ({ read }) => read.declarations), (d) => d.kind === kind)
    return row([kind, A.length(mine), A.length(scopedMine), ...A.map(namings, (naming) => count(mine, (d) => d.naming === naming))])
  })

  // The law's findings today, by rule.
  const findings = A.flatMap(reads, ({ read }) => read.findings)
  const rules = ["R0", "R1", "R2", "R3", "R4", "R4b", "R5"]
  const findingRows = A.map(reads, ({ package: pkg, read }) =>
    row([
      pkg.root,
      ...A.map(rules, (rule) => count(read.findings, (f) => f.rule === rule)),
      count(read.findings, (f) => f.mechanical),
      count(read.findings, (f) => !f.mechanical)
    ])
  )
  const findingTotal = row([
    "**all**",
    ...A.map(rules, (rule) => count(findings, (f) => f.rule === rule)),
    count(findings, (f) => f.mechanical),
    count(findings, (f) => !f.mechanical)
  ])

  // (b) what a person must decide
  const decisionOf = (d: FiledDeclaration): ReadonlyArray<Decision> => {
    const where = `${d.file}:${d.line}`
    const name = O.getOrElse(d.name, () => "")
    const given = O.getOrElse(d.given, () => "")
    const differs = O.isSome(d.given) && O.isSome(d.name) && given !== name
    const needsDescription =
      d.described === "missing" && d.kind !== "service" && d.kind !== "reference" && d.kind !== "middleware"
    return [
      ...(differs && (d.covered || d.naming !== "none")
        ? [{ what: "name differs", where, detail: `${d.kind} \`${name}\` named "${given}" (${d.naming})` }]
        : []),
      ...(d.covered && needsDescription
        ? [{ what: "no description", where, detail: `${d.kind} \`${name || "(no name)"}\` (${d.naming})` }]
        : []),
      ...(d.covered && O.isNone(d.name) ? [{ what: "no name to take", where, detail: `${d.kind}, given "${given}"` }] : []),
      ...(d.covered && d.inFunction ? [{ what: "built in a function", where, detail: `${d.kind} \`${name}\` (${d.naming})` }] : [])
    ]
  }
  const decisions = A.flatMap(all, decisionOf)
  // A name given twice in a package, once every covered declaration (and every named check or factory) takes the
  // name of what it names: what R5 will see after the mechanical fix.
  const twice = A.flatMap(reads, ({ package: pkg, read }) => {
    const named = A.filter(read.declarations, (d) => (d.covered || d.naming !== "none") && O.isSome(d.name))
    const byName = A.groupBy(named, (d) => O.getOrElse(d.name, () => ""))
    return A.flatMap(R.toEntries(byName), ([name, places]) =>
      A.length(places) < 2
        ? []
        : [
            {
              what: "name given twice",
              where: `${pkg.root}`,
              detail: `\`${name}\`: ${A.join(A.map(places, (d) => `${d.file}:${d.line} (${d.kind})`), ", ")}`
            }
          ]
    )
  })
  // Research 01's measure: the leaf names the old composer and hand-written identifiers give, in more than one file.
  const oldTwice = A.flatMap(reads, ({ package: pkg, read }) => {
    const byName = A.groupBy(read.oldNames, (given) => given.name)
    return A.flatMap(R.toEntries(byName), ([name, places]) => {
      const files = A.dedupe(A.map(places, (given) => given.file))
      return A.length(files) < 2 ? [] : [{ package: pkg.root, name, files }]
    })
  })
  const oldNameCount = A.reduce(reads, 0, (sum, { read }) => sum + A.length(A.dedupe(A.map(read.oldNames, (g) => g.name))))
  const decisionTable = (what: string) => {
    const mine = A.sort(A.filter(A.appendAll(decisions, twice), (d) => d.what === what), byWhere)
    return [`#### ${what}: ${A.length(mine)}`, "", ...header(["where", "what"]), ...A.map(mine, (d) => row([d.where, d.detail])), ""]
  }
  const unread = A.flatMap(reads, ({ read }) => read.unread)

  const lines: ReadonlyArray<string> = [
    "### (a) As the code is today",
    "",
    "Every declaration R3 covers (a schema class at any depth, an exported schema const, a service key, a reference, a",
    "middleware; blocks apart), by how it is named.",
    "",
    ...header(["package", "src files", "covered", "old composer", "literal", "none", "new composer", "blocks"]),
    ...perPackage,
    totalRow,
    scopedRow,
    "",
    "By group, as research 02 groups them (blocks and the two uncovered kinds for scale):",
    "",
    ...header(["group", "declarations", ...namings]),
    ...byGroup(all),
    "",
    "By kind, the whole repository and research 02's scope:",
    "",
    ...header(["kind", "all", "research scope", ...namings]),
    ...byKind,
    "",
    "The law's findings as the code is today, every package read as if covered:",
    "",
    ...header(["package", ...rules, "mechanical", "a person decides"]),
    ...findingRows,
    findingTotal,
    "",
    `Files the parser could not read: ${A.length(unread)}${A.isReadonlyArrayEmpty(unread) ? "" : ` (${A.join(A.map(unread, (u) => u.file), ", ")})`}.`,
    "",
    "### (b) What a person must decide",
    "",
    ...decisionTable("name differs"),
    ...decisionTable("no description"),
    ...decisionTable("no name to take"),
    ...decisionTable("built in a function"),
    ...decisionTable("name given twice"),
    `#### The old measure: a leaf name in more than one file of its package: ${A.length(oldTwice)} of ${oldNameCount}`,
    "",
    ...header(["package", "name", "files"]),
    ...A.map(oldTwice, (twiceOld) => row([twiceOld.package, twiceOld.name, A.join(twiceOld.files, ", ")])),
    ""
  ]
  return { reads, markdown: A.join(lines, "\n") }
}

/** Every finding of a census, filed: what a runner prints for a closer look. */
export const findingsOf = (census: Census): ReadonlyArray<FiledFinding> => A.flatMap(census.reads, ({ read }) => read.findings)
