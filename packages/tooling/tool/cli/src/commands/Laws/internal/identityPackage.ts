/**
 * Compares declarations across the source files owned by one package.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { readIdentity, readIdentityFile } from "./identityCode.ts"
import type { Declaration, Given, IdentityFinding, PackageOf } from "./identityModels.ts"

/**
 * One file of a package's `src`: its path from the root and its text.
 *
 * @category models
 */
export interface SourceFile {
  readonly file: string
  readonly source: string
}

/**
 * A finding with its file.
 *
 * @category models
 */
export interface FiledFinding extends IdentityFinding {
  readonly file: string
}

/**
 * A declaration with its file.
 *
 * @category models
 */
export interface FiledDeclaration extends Declaration {
  readonly file: string
}

/**
 * A name with its file.
 *
 * @category models
 */
export interface FiledName extends Given {
  readonly file: string
}

/**
 * What the law finds in one package.
 *
 * @category models
 */
export interface PackageRead {
  readonly findings: ReadonlyArray<FiledFinding>
  readonly declarations: ReadonlyArray<FiledDeclaration>
  readonly names: ReadonlyArray<FiledName>
  /** Each file the parser could not read, with its complaint. */
  readonly unread: ReadonlyArray<{ readonly file: string; readonly complaint: string }>
}

const byPath = Order.mapInput(Order.String, (file: SourceFile) => file.file)

/**
 * The identity law over one package's `src` (tests, stories and fixtures are the runner's to leave out).
 *
 *
 * @category converting
 */
export const readPackage = (input: {
  readonly package: PackageOf
  readonly files: ReadonlyArray<SourceFile>
}): PackageRead => {
  const identityPath = `${input.package.root}/src/internal/identity.ts`
  const sorted = A.sort(input.files, byPath)
  const [seen, files] = A.mapAccum(sorted, HashMap.empty<string, string>(), (seen, { file, source }) => {
    const read = readIdentity({ file, source, package: input.package, seen })
    const next = A.reduce(read.names, seen, (seen, given) =>
      HashMap.has(seen, given.name) ? seen : HashMap.set(seen, given.name, `${file}:${given.line}`)
    )
    return [next, { file, read }]
  })
  const read = {
    findings: A.flatMap(files, ({ file, read }) => A.map(read.findings, (finding) => ({ ...finding, file }))),
    declarations: A.flatMap(files, ({ file, read }) =>
      A.map(read.declarations, (declaration) => ({ ...declaration, file }))
    ),
    names: A.flatMap(files, ({ file, read }) => A.map(read.names, (name) => ({ ...name, file }))),
    unread: A.getSomes(A.map(files, ({ file, read }) => O.map(read.unread, (complaint) => ({ file, complaint }))))
  }
  const counts = A.reduce(read.declarations, HashMap.empty<string, number>(), (counts, declaration) =>
    declaration.name.pipe(
      O.filter(() => declaration.covered || declaration.naming === "Composer"),
      O.map((given) =>
        HashMap.modifyAt(counts, Str.capitalize(given), (count) => O.some(1 + O.getOrElse(count, () => 0)))
      ),
      O.getOrElse(() => counts)
    )
  )
  const identityFile = A.findFirst(sorted, ({ file }) => file === identityPath)
  const requires = A.some(read.declarations, (declaration) => declaration.covered)
  const identityFindings: ReadonlyArray<FiledFinding> = O.match(identityFile, {
    onNone: (): ReadonlyArray<FiledFinding> =>
      requires
        ? [
            {
              rule: "R1",
              line: 1,
              text: "",
              instead: `export const $I = Identity.make("${input.package.name}")`,
              message: `${input.package.root} declares what takes a name and has no src/internal/identity.ts`,
              mechanical: true,
              file: identityPath
            }
          ]
        : [],
    onSome: ({ source }) =>
      A.map(readIdentityFile({ source, packageName: input.package.name }), (finding) => ({
        ...finding,
        file: identityPath
      }))
  })
  const pendingNames = A.groupBy(
    A.filterMap(
      read.findings,
      Filter.fromPredicateOption((hit) => O.fromUndefinedOr(hit.proposedName))
    ),
    (name) => name
  )
  const findings = A.filter(
    read.findings,
    (hit) =>
      hit.prefixFor === undefined ||
      counts.pipe(
        HashMap.get(hit.prefixFor),
        O.getOrElse(() => 0)
      ) < 2
  )
  return {
    findings: A.appendAll(
      identityFindings,
      A.map(findings, (hit) => {
        const name = hit.proposedName
        if (
          name === undefined ||
          (!HashMap.has(seen, name) && !O.exists(R.get(pendingNames, name), (hits) => hits.length > 1))
        )
          return hit
        return {
          ...hit,
          mechanical: false,
          instead: `Choose an unused PascalCase name ending in ${name} for this declaration.`
        }
      })
    ),
    declarations: read.declarations,
    names: read.names,
    unread: read.unread
  }
}
