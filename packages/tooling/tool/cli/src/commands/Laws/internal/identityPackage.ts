/**
 * Compares declarations across the source files owned by one package.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import { readIdentity, readIdentityFile } from "./identityCode.ts"
import type { Declaration, Given, IdentityFinding, PackageOf } from "./identityModels.ts"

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
  /** Each file the parser could not read, with its complaint. */
  readonly unread: ReadonlyArray<{ readonly file: string; readonly complaint: string }>
}

const byPath = Order.mapInput(Order.String, (file: SourceFile) => file.file)

/**
 * The identity law over one package's `src` (tests, stories and fixtures are the runner's to leave out).
 *
 */
export const readPackage = (input: {
  readonly package: PackageOf
  readonly files: ReadonlyArray<SourceFile>
}): PackageRead => {
  const identityPath = `${input.package.root}/src/internal/identity.ts`
  const sorted = A.sort(input.files, byPath)
  const read = A.reduce(
    sorted,
    {
      seen: HashMap.empty<string, string>(),
      findings: A.empty<FiledFinding>(),
      declarations: A.empty<FiledDeclaration>(),
      names: A.empty<FiledName>(),
      unread: A.empty<{ readonly file: string; readonly complaint: string }>()
    },
    (state, { file, source }) => {
      const one = readIdentity({ file, source, package: input.package, seen: state.seen })
      return {
        seen: A.reduce(one.names, state.seen, (seen, given) =>
          HashMap.has(seen, given.name) ? seen : HashMap.set(seen, given.name, `${file}:${given.line}`)
        ),
        findings: A.appendAll(
          state.findings,
          A.map(one.findings, (finding) => ({ ...finding, file }))
        ),
        declarations: A.appendAll(
          state.declarations,
          A.map(one.declarations, (declaration) => ({ ...declaration, file }))
        ),
        names: A.appendAll(
          state.names,
          A.map(one.names, (given) => ({ ...given, file }))
        ),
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
  return {
    findings: A.appendAll(
      identityFindings,
      A.filter(
        read.findings,
        (hit) =>
          hit.prefixFor === undefined ||
          A.filter(
            read.declarations,
            (declaration) =>
              (declaration.covered || declaration.naming === "composer") &&
              O.exists(declaration.name, (name) => Str.capitalize(name) === hit.prefixFor)
          ).length < 2
      )
    ),
    declarations: read.declarations,
    names: read.names,
    unread: read.unread
  }
}
