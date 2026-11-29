// Reads a checkout for the plan: the two packages' manifests and files, and every import of them in the code of the
// apps, the packages and the scratchpad's other experiments.
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import { type Package, plan, type Plan, readingsOf } from "./PatternKeys.ts"

/** The two packages the experiment rewrites. */
export const packages: ReadonlyArray<{ readonly name: string; readonly dir: string }> = [
  { name: "@inventory/catalog-model", dir: "packages/catalog/model" },
  { name: "@inventory/catalog-contract", dir: "packages/catalog/contract" }
]

const Manifest = S.fromJsonString(S.Struct({ exports: S.Record(S.String, S.String) }))

const isCode = (file: string): boolean =>
  O.isSome(Str.match(/\.(tsx?|mts|mjs)$/)(file)) && !Str.includes("node_modules/")(file) && !Str.includes("/dist/")(file)

/** Every code file under the folders that may import a package, from the root. This experiment's own are left out. */
export const codeFiles = Effect.fnUntraced(function* (root: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const under = yield* Effect.forEach(
    ["apps", "packages", "scratchpad/experiments"],
    Effect.fnUntraced(function* (dir) {
      const all = yield* fs.readDirectory(path.join(root, dir), { recursive: true })
      return A.map(A.filter(all, isCode), (file) => `${dir}/${file}`)
    }),
    { concurrency: 1 }
  )
  return A.sort(
    A.filter(A.flatten(under), (file) => !Str.startsWith("scratchpad/experiments/pattern-keys/")(file)),
    Order.String
  )
})

/** The plan of each of the two packages, and each code file with its text. */
export const readPlans = Effect.fnUntraced(function* (root: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const files = yield* codeFiles(root)
  const sources = yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* (file) {
      const source = yield* fs.readFileString(path.join(root, file))
      return { file, source }
    }),
    { concurrency: 1 }
  )
  const names = A.map(packages, (pkg) => pkg.name)
  const readings = A.flatMap(sources, ({ file, source }) => readingsOf({ file, source, names }))
  const plans: ReadonlyArray<Plan> = yield* Effect.forEach(
    packages,
    Effect.fnUntraced(function* ({ name, dir }) {
      const manifest = yield* fs.readFileString(path.join(root, dir, "package.json")).pipe(Effect.flatMap(S.decodeEffect(Manifest)))
      const src = `${dir}/src/`
      const pkg: Package = {
        name,
        dir,
        exports: manifest.exports,
        files: A.flatMap(files, (file) => (Str.startsWith(src)(file) ? [Str.slice(src.length)(file)] : []))
      }
      return plan(pkg, readings)
    }),
    { concurrency: 1 }
  )
  return { plans, sources, readings }
})
