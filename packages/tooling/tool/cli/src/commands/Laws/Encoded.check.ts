/**
 * The drift test of a written-out `Encoded` (goals/shape-rules, R4 and R5; Benjamin, 2026-11-29: "written out, with a
 * generated type test a package"). Each package whose `src` declares a schema's `Encoded` by hand, in
 * `export declare namespace X { export type Encoded = … }` or `export interface Encoded { … }`, holds a generated
 * `test/Encoded.types.test.ts` that compares each one with the schema's own encoded type, so one that drifts fails
 * the package's type-check. `laws encoded --write` writes the files and removes one a package no longer needs; git
 * ignores them, and each package's turbo task `encoded:write` runs `laws encoded --write --package .` before its own
 * type-check, tests and build, so the type-check is the drift's one gate (goals/merge-conflicts, step 3: a committed
 * file renumbered its imports on every new module, and conflicted). The task is each package's own, so a package's
 * hash changes only with its own files (goals/ci-cache, step 7). Without `--write` it says which file is missing,
 * stale or not needed.
 *
 * What it does not read is what the shapes laws leave out (`shapesLeftOut`), the kit's hashed files among it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { readEntries, readLine } from "../../Text.schema.ts"
import { shapesLeftOut } from "./Shapes.check.ts"
import { asOwner, exportName } from "./internal/importPathsCode.ts"
import { hashedKitFiles } from "./internal/kit.ts"
import { writtenEncodeds } from "./internal/shapesCode.ts"
import { parsedAs } from "./internal/tryCode.ts"

const $I = $RepoCliId.create("commands/Laws/Encoded.check")

/** The generated file's path in its package. */
export const encodedTestFile = "test/Encoded.types.test.ts"

/**
 * Each package's `encoded:write` script: its turbo task, which its check, tests and build wait for (goals/ci-cache,
 * step 7). `config-sync` writes it into a package that has none.
 */
export const encodedWriteScript = "beep-cli laws encoded --write --package ."

/**
 * The drift test as `bun run format` leaves it: the repository's own oxfmt, given the text on its standard input
 * under the file's path, puts the imports in IM-1's layers by `.oxfmtrc.json`. A checkout with no oxfmt (a test's
 * tree) keeps the text as generated, and so does an answer oxfmt refuses.
 */
const formattedAs = Effect.fn("Encoded.formattedAs")(function* (drift: {
  readonly file: string
  readonly text: string
}): Effect.fn.Return<string, RepoError, Repo> {
  const { file, text } = drift
  const repo = yield* Repo
  const oxfmt = repo.join(repo.root, "node_modules", ".bin", "oxfmt")
  if (!(yield* repo.exists(oxfmt))) return text
  const answer = yield* repo.run(oxfmt, [`--stdin-filepath=${file}`], { stdin: text })
  return answer.code === 0 && Str.isNonEmpty(answer.stdout) ? answer.stdout : text
})

/**
 * What is wrong with a drift test: it is missing, it is not what the written-out Encoded types give, or no schema of
 * its package writes its Encoded out, so it is not needed.
 *
 * @category schemas
 */
export const StaleReason = LiteralKit(["missing", "stale", "unneeded"]).pipe(
  $I.annoteSchema("StaleReason", { description: "What is wrong with a drift test: missing, stale or not needed" })
)

/**
 * The decoded value of `StaleReason`.
 *
 * @category models
 */
export type StaleReason = typeof StaleReason.Type

/** The encoded value of `StaleReason`, written out. */
export declare namespace StaleReason {
  export type Encoded = "missing" | "stale" | "unneeded"
}

/** What each reason says of the drift test it is about. */
const staleWords: (reason: StaleReason) => string = StaleReason.match({
  missing: () => "is missing",
  stale: () => "is not what the package's written-out Encoded types give",
  unneeded: () => "no schema of the package writes its Encoded out"
})

/**
 * What `laws encoded` finds: every package's drift test is current, or what is wrong with one.
 *
 * @category schemas
 */
export const EncodedFinding = S.TaggedUnion({
  Clean: {
    packages: S.Int.pipe(S.annotateKey({ description: "How many packages hold a drift test" })),
    schemas: S.Int.pipe(S.annotateKey({ description: "How many written-out Encoded types they compare" }))
  },
  Wrote: {
    file: S.String.pipe(S.annotateKey({ description: "A drift test written or removed, from the root" }))
  },
  Stale: {
    file: S.String.pipe(S.annotateKey({ description: "A drift test that is missing, stale or not needed" })),
    reason: StaleReason.pipe(S.annotateKey({ description: "What is wrong with it" }))
  },
  Unlisted: {
    why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" }))
  },
  NoPackage: {
    folder: S.String.pipe(S.annotateKey({ description: "The folder asked for, from the root, that holds no package" }))
  }
}).pipe($I.annoteSchema("EncodedFinding", { description: "Whether each package's Encoded drift test is current" }))

/**
 * The decoded value of `EncodedFinding`.
 *
 * @category models
 */
export type EncodedFinding = typeof EncodedFinding.Type

/**
 * The encoded value of `EncodedFinding`, written out.
 *
 * @category models
 */
export declare namespace EncodedFinding {
  export type Encoded =
    | { readonly _tag: "Clean"; readonly packages: number; readonly schemas: number }
    | { readonly _tag: "Wrote"; readonly file: string }
    | { readonly _tag: "Stale"; readonly file: string; readonly reason: StaleReason.Encoded }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | { readonly _tag: "NoPackage"; readonly folder: string }
}

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const encodedSentence: (finding: EncodedFinding) => Line = EncodedFinding.match({
  Clean: ({ packages, schemas }) =>
    out(
      `encoded:write OK  each written-out Encoded has its drift test: ${schemas} in ${packages} packages (${A.join(shapesLeftOut, ", ")} and the kit's hashed files are not read)`
    ),
  Wrote: ({ file }) => out(`encoded:write wrote ${file}`),
  Stale: ({ file, reason }) =>
    err(`encoded FAIL  ${file}  ${staleWords(reason)}; run bun run beep laws encoded --write`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  NoPackage: ({ folder }) => err(`encoded FAIL  ${folder} holds no package, so no drift test was checked`)
})

/**
 * What one run of `laws encoded` is asked: whether to write, and the one package to look at, or every package.
 *
 * @category schemas
 */
export class EncodedRun extends S.Opaque<EncodedRun, { readonly brand: unique symbol }>()(
  S.Struct({
    write: S.Boolean.pipe(
      S.annotateKey({ description: "Write each drift test that is missing or stale, and remove one not needed" })
    ),
    only: S.Option(S.String).pipe(
      S.annotateKey({
        description: "The one package's folder, from where the command is run; none reads every package"
      })
    )
  }).pipe($I.annoteSchema("EncodedRun", { description: "What one run of laws encoded is asked" }))
) {}

/** The encoded value of `EncodedRun`, written out. */
export declare namespace EncodedRun {
  export interface Encoded {
    readonly write: boolean
    readonly only: O.Option<string>
  }
}

/** One source file's written-out schemas: its path from its package's folder, what the test imports it by. */
interface Written {
  readonly file: string
  readonly from: string
  readonly names: ReadonlyArray<string>
}

/**
 * The drift test for one package: each file's written-out `Encoded` against its schema's, or none when there is none.
 *
 * @example driftTest([{ file: "src/Sku.ts", from: "@x/catalog/Sku", names: ["Sku"] }]) // O.some("/**\n * Generated …")
 */
export const driftTest = (written: ReadonlyArray<Written>): O.Option<string> => {
  const files = A.filter(
    A.sort(
      written,
      Order.mapInput(Order.String, (each: Written) => each.file)
    ),
    (each) => A.isReadonlyArrayNonEmpty(each.names)
  )
  if (!A.isReadonlyArrayNonEmpty(files)) return O.none()
  const imports = A.map(files, (each, index) => `import type * as M${index} from "${each.from}"`)
  const checks = A.flatMap(files, (each, index) =>
    A.map(
      A.sort(each.names, Order.String),
      (name) => `    expectTypeOf<M${index}.${name}.Encoded>().toEqualTypeOf<typeof M${index}.${name}.Encoded>()`
    )
  )
  return O.some(
    A.join(
      [
        "/**",
        " * Generated by `bun run beep laws encoded --write` (goals/shape-rules, R4 and R5): each schema's written-out",
        " * `Encoded` is compared with the schema's own encoded type, so one that drifts fails the type-check. Do not edit.",
        " *",
        " * @packageDocumentation",
        " */",
        "",
        'import { describe, expectTypeOf, it } from "vitest"',
        ...imports,
        "",
        'describe("each written-out Encoded", () => {',
        `  it("is its schema's own encoded type", () => {`,
        ...checks,
        "  })",
        "})",
        ""
      ],
      "\n"
    )
  )
}

const isSource = (file: string): boolean => O.isSome(Str.match(/\.tsx?$/)(file)) && !Str.endsWith(".d.ts")(file)

/**
 * Runs the law over every package git would commit, or over the one `only` names: `write` writes each drift test that
 * is missing or stale and removes one no longer needed.
 *
 * @category rules
 */
export const encodedTests = Effect.fn("Encoded.encodedTests")(function* (
  run: EncodedRun
): Effect.fn.Return<ReadonlyArray<EncodedFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const write = run.write
  // The one package asked for, as a folder from the root.
  const only = O.map(run.only, (folder) => repo.relative(repo.resolve(folder), repo.root))
  const git = yield* repo.run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--deduplicate"])
  if (git.code !== 0) {
    const why = yield* readLine(git.stderr)
    return [EncodedFinding.cases.Unlisted.make({ why })]
  }
  const hashed = yield* hashedKitFiles()
  const entries = yield* readEntries(git.stdout)
  const tracked = A.filter(
    entries,
    (file) => !A.some(shapesLeftOut, (path) => Str.startsWith(path)(file)) && !A.contains(hashed, file)
  )
  const everyPackage = A.sort(
    A.flatMap(tracked, (file) =>
      file === "package.json" || !Str.endsWith("/package.json")(file)
        ? []
        : [Str.slice(0, file.length - "/package.json".length)(file)]
    ),
    Order.String
  )
  if (O.isSome(only) && !A.contains(everyPackage, only.value)) {
    return [EncodedFinding.cases.NoPackage.make({ folder: only.value })]
  }
  // The packages this run writes or checks: the one asked for, or all of them.
  const packages = O.match(only, { onNone: () => everyPackage, onSome: A.of })
  // A file belongs to the deepest package whose folder holds it.
  const ownerOf = (file: string): O.Option<string> =>
    A.last(A.filter(everyPackage, (folder) => Str.startsWith(`${folder}/`)(file)))
  // What each package exports: a test imports an exported file by the package's name (imports.md, IM-4).
  const workspaces = yield* repo.workspaces
  const owners = A.flatMap(workspaces, (workspace) =>
    asOwner({ dir: repo.relative(workspace.dir, repo.root), manifest: workspace.manifest })
  )
  const found = yield* Effect.forEach(
    packages,
    Effect.fnUntraced(function* (folder: string): Effect.fn.Return<ReadonlyArray<EncodedFinding>, RepoError> {
      const owner = A.findFirst(owners, (one) => one.dir === folder)
      const sources = A.filter(
        tracked,
        (file) => Str.startsWith(`${folder}/src/`)(file) && isSource(file) && O.contains(ownerOf(file), folder)
      )
      const written = yield* Effect.forEach(
        sources,
        (file) =>
          Effect.map(repo.text(repo.join(repo.root, file)), (source): Written => ({
            file: Str.slice(folder.length + 1)(file),
            from: O.getOrElse(
              O.flatMap(owner, (one) => exportName({ owner: one, file })),
              () => `../${Str.slice(folder.length + 1)(file)}`
            ),
            names: O.match(parsedAs({ file, source }).program, { onNone: () => [], onSome: writtenEncodeds })
          })),
        { concurrency: 1 }
      )
      const target = `${folder}/${encodedTestFile}`
      const path = repo.join(repo.root, target)
      const wanted = yield* O.match(driftTest(written), {
        onNone: () => Effect.succeedNone,
        onSome: (text) => Effect.asSome(Effect.provideService(formattedAs({ file: target, text }), Repo, repo))
      })
      const there = yield* repo.exists(path)
      const now = yield* there ? Effect.asSome(repo.text(path)) : Effect.succeed(O.none<string>())
      if (O.isNone(wanted)) {
        if (!there) return []
        if (write) {
          yield* repo.remove(path)
          return [EncodedFinding.cases.Wrote.make({ file: target })]
        }
        return [EncodedFinding.cases.Stale.make({ file: target, reason: "unneeded" })]
      }
      if (O.contains(now, wanted.value)) return []
      if (write) {
        yield* repo.write(path, wanted.value)
        return [EncodedFinding.cases.Wrote.make({ file: target })]
      }
      return [
        EncodedFinding.cases.Stale.make({
          file: target,
          reason: there ? "stale" : "missing"
        })
      ]
    }),
    { concurrency: 1 }
  )
  const problems = A.flatten(found)
  if (A.some(problems, EncodedFinding.guards.Stale)) return problems
  const tests = yield* Effect.filter(packages, (folder) => repo.exists(repo.join(repo.root, folder, encodedTestFile)), {
    concurrency: 1
  })
  const compared = yield* Effect.forEach(
    tests,
    (folder) =>
      Effect.map(repo.text(repo.join(repo.root, folder, encodedTestFile)), (text) =>
        A.length(A.filter(Str.split("\n")(text), Str.includes("toEqualTypeOf")))
      ),
    { concurrency: 1 }
  )
  return [
    ...problems,
    EncodedFinding.cases.Clean.make({ packages: A.length(tests), schemas: A.reduce(compared, 0, (sum, n) => sum + n) })
  ]
})
