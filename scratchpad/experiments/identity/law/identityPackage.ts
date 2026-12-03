/**
 * The identity law over one package: every file of its `src` read in path order, each given the names the files
 * before it gave (R5), its `src/internal/identity.ts` held to its `package.json` name (R0), and the file required
 * where the package declares anything that takes a name. What `Identity.check.ts` would run for each covered package;
 * the reading of files and of `package.json` stays the runner's, so this stays pure.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import type { Declaration, Given, IdentityFinding, PackageOf } from "./identityCode.ts"
import { readIdentity, readIdentityFile } from "./identityCode.ts"

/** One file of a package's `src`: its path from the root and its text. */
export interface SourceFile {
  readonly file: string
  readonly source: string
}

/** A finding with its file. */
export interface FiledFinding extends IdentityFinding {
  readonly file: string
}

/** A declaration with its file. */
export interface FiledDeclaration extends Declaration {
  readonly file: string
}

/** A name with its file. */
export interface FiledName extends Given {
  readonly file: string
}

/** What the law finds in one package. */
export interface PackageRead {
  readonly findings: ReadonlyArray<FiledFinding>
  readonly declarations: ReadonlyArray<FiledDeclaration>
  readonly names: ReadonlyArray<FiledName>
  readonly oldNames: ReadonlyArray<FiledName>
  /** Each file the parser could not read, with its complaint. */
  readonly unread: ReadonlyArray<{ readonly file: string; readonly complaint: string }>
}

const byPath = Order.mapInput(Order.String, (file: SourceFile) => file.file)

/**
 * The identity law over one package's `src` (tests, stories and fixtures are the runner's to leave out).
 *
 * @example readPackage({ package: { name: "@inventory/k", root: "packages/k" }, files: [] })
 */
export const readPackage = (input: { readonly package: PackageOf; readonly files: ReadonlyArray<SourceFile> }): PackageRead => {
  const identityPath = `${input.package.root}/src/internal/identity.ts`
  const sorted = A.sort(input.files, byPath)
  const read = A.reduce(
    sorted,
    {
      seen: HashMap.empty<string, string>(),
      findings: A.empty<FiledFinding>(),
      declarations: A.empty<FiledDeclaration>(),
      names: A.empty<FiledName>(),
      oldNames: A.empty<FiledName>(),
      unread: A.empty<{ readonly file: string; readonly complaint: string }>()
    },
    (state, { file, source }) => {
      const one = readIdentity({ file, source, package: input.package, seen: state.seen })
      return {
        seen: A.reduce(one.names, state.seen, (seen, given) =>
          HashMap.has(seen, given.name) ? seen : HashMap.set(seen, given.name, `${file}:${given.line}`)
        ),
        findings: A.appendAll(state.findings, A.map(one.findings, (finding) => ({ ...finding, file }))),
        declarations: A.appendAll(state.declarations, A.map(one.declarations, (declaration) => ({ ...declaration, file }))),
        names: A.appendAll(state.names, A.map(one.names, (given) => ({ ...given, file }))),
        oldNames: A.appendAll(state.oldNames, A.map(one.oldNames, (given) => ({ ...given, file }))),
        unread: O.match(one.unread, {
          onNone: () => state.unread,
          onSome: (complaint) => A.append(state.unread, { file, complaint })
        })
      }
    }
  )
  const identityFile = A.findFirst(sorted, ({ file }) => file === identityPath)
  const requires = A.some(read.declarations, (declaration) => declaration.covered)
  const identityFindings: ReadonlyArray<FiledFinding> = O.match(identityFile, {
    onNone: () =>
      requires
        ? [
            {
              rule: "R0" as const,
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
      A.map(readIdentityFile({ source, packageName: input.package.name }), (finding) => ({ ...finding, file: identityPath }))
  })
  return {
    findings: A.appendAll(identityFindings, read.findings),
    declarations: read.declarations,
    names: read.names,
    oldNames: read.oldNames,
    unread: read.unread
  }
}
