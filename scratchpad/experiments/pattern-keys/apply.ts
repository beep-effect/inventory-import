// Writes the plan onto a checkout: `bun scratchpad/experiments/pattern-keys/apply.ts <root of a copy>`. It rewrites
// the `exports` of the catalog's model and contract and every import of them. Run it on a copy of the repository only
// (a second worktree); it refuses the checkout it is in, by the folder a link leads to, so no real package's keys
// change by it. It writes nothing onto a copy the plan was applied to already, or one where an import would be left
// with no key.
import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Str from "effect/String"
import { rewrite } from "./PatternKeys.ts"
import { readPlans } from "./read.ts"

/** A manifest's text with its `exports` block written anew, every other line as it was. */
const withExports = (text: string, exports: Readonly<Record<string, string>>): string => {
  const lines = A.map(R.toEntries(exports), ([key, target]) => `    "${key}": "${target}"`)
  return Str.replace(/"exports": \{[^}]*\}/, `"exports": {\n${A.join(lines, ",\n")}\n  }`)(text)
}

const program = Effect.fnUntraced(function* (given: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = path.resolve(given)
  const own = yield* path.fromFileUrl(new URL("../../../", import.meta.url))
  if ((yield* fs.realPath(own)) === (yield* fs.realPath(root))) {
    return yield* Effect.die("apply.ts writes onto a copy, never the checkout it is in")
  }
  const { plans, sources } = yield* readPlans(root)
  const patterned = A.flatMap(plans, (one) => A.map(one.patterned, (key) => `${one.name}: ${key}`))
  if (A.isReadonlyArrayNonEmpty(patterned)) {
    return yield* Effect.die(
      `the plan was applied here already (${A.join(patterned, ", ")}); put the copy back with git before a second run`
    )
  }
  const stranded = A.flatMap(plans, (one) => one.stranded)
  if (A.isReadonlyArrayNonEmpty(stranded)) {
    return yield* Effect.die(`an import of a closed kind from inside its package would have no key: ${A.join(stranded, ", ")}`)
  }
  const renames = A.reduce(plans, R.empty<string, string>(), (all, one) => ({ ...all, ...one.renames }))
  const changed = yield* Effect.forEach(
    sources,
    Effect.fnUntraced(function* ({ file, source }) {
      const next = rewrite(source, renames)
      if (next === source) return 0
      yield* fs.writeFileString(path.join(root, file), next)
      return 1
    }),
    { concurrency: 1 }
  )
  yield* Effect.forEach(
    plans,
    Effect.fnUntraced(function* (one) {
      const file = path.join(root, one.dir, "package.json")
      const text = yield* fs.readFileString(file)
      yield* fs.writeFileString(file, withExports(text, one.exports))
      yield* Console.log(`${one.name}: ${R.size(one.renames)} keys become ${A.length(one.open)} pattern keys`)
    }),
    { concurrency: 1 }
  )
  yield* Console.log(`${A.reduce(changed, 0, (sum, n) => sum + n)} files rewritten`)
})

void Effect.runPromise(program(process.argv[2] ?? "").pipe(Effect.provide(NodeServices.layer)))
