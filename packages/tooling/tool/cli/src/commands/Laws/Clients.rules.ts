/**
 * A caller must have a runtime import of the client package or one of its submodules, and its test must import the package or a caller.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { outsideClients } from "./Clients.schema.ts"
import { readWrittenImports } from "./internal/importsCode.ts"

/** The repository file a relative import of `from` names, its `..` and `.` steps applied. */
const resolvedFrom = ({ from, specifier }: { readonly from: string; readonly specifier: string }): string =>
  A.join(
    A.reduce(Str.split(specifier, "/"), A.dropRight(Str.split(from, "/"), 1), (path, step) =>
      step === "." ? path : step === ".." ? A.dropRight(path, 1) : A.append(path, step)
    ),
    "/"
  )

/**
 * Reports every missing caller or test from the source texts keyed by repository file.
 *
 * @category formatting
 */
export const clientFindings: {
  /**
   * Data-first. Check source files and dependencies together.
   *
   * **Example** (Checking a checkout with no source files)
   *
   * ```ts
   * import { clientFindings } from "./Clients.rules.ts"
   *
   * clientFindings({}, [])
   * ```
   */
  (sources: R.ReadonlyRecord<string, string>, dependencies: ReadonlyArray<string>): ReadonlyArray<Line>
  /**
   * Data-last. Choose the installed dependencies before supplying the source files.
   *
   * **Example** (Checking a checkout that added Grafana)
   *
   * ```ts
   * import { clientFindings } from "./Clients.rules.ts"
   *
   * clientFindings(["@distilled.cloud/grafana"])({})
   * ```
   */
  (dependencies: ReadonlyArray<string>): (sources: R.ReadonlyRecord<string, string>) => ReadonlyArray<Line>
} = dual(2, (sources: R.ReadonlyRecord<string, string>, dependencies: ReadonlyArray<string>): ReadonlyArray<Line> => {
  const active = A.flatMap(outsideClients, (client) => {
    const importsClient = (file: string) =>
      O.exists(R.get(sources, file), (source) =>
        A.some(
          readWrittenImports({ file, source }),
          ({ specifier, reexport, typeOnly }) =>
            !reexport &&
            (file === client.test || !typeOnly) &&
            (specifier === client.package || Str.startsWith(`${client.package}/`)(specifier))
        )
      )
    const importsCaller = (file: string) =>
      O.exists(R.get(sources, file), (source) =>
        A.some(
          readWrittenImports({ file, source }),
          ({ specifier }) =>
            Str.startsWith(".")(specifier) &&
            A.contains(client.importedBy, resolvedFrom({ from: file, specifier })) &&
            importsClient(resolvedFrom({ from: file, specifier }))
        )
      )
    const refusal = (reason: string) => err(`clients:check FAIL  ${client.name}: ${reason}`)
    return [
      ...(A.some(client.importedBy, importsClient)
        ? []
        : [refusal(`no importer of ${client.package} in ${A.join(client.importedBy, ", ")}`)]),
      ...(!R.has(sources, client.test)
        ? [refusal(`missing test ${client.test}`)]
        : importsClient(client.test) || importsCaller(client.test)
          ? []
          : [refusal(`${client.test} imports neither ${client.package} nor a file that does`)])
    ]
  })
  const deferred = A.filter(
    ["@distilled.cloud/grafana", "@distilled.cloud/onepassword"],
    (name) => A.contains(dependencies, name) && !A.some(outsideClients, (client) => client.package === name)
  )
  const problems = A.appendAll(
    active,
    A.map(deferred, (name) => err(`clients:check FAIL  ${name}: register a caller and a test in Clients.schema.ts`))
  )
  return A.isArrayEmpty(problems)
    ? [out(`clients:check OK  ${A.length(outsideClients)} outside clients, each imported and tested`)]
    : problems
})
