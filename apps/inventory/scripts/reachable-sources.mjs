/**
 * The browser's source files the app can load, found by following imports from its entry: what the production
 * stylesheet scans for Tailwind classes (vite.config.ts, `usedSourcesOnly`). Every shadcn component is installed and
 * most are not used; scanning them all put 81 kB of classes nothing draws into every page's stylesheet. Following the
 * imports keeps it true without a list kept by hand: a component someone starts to use is found by the same walk.
 * An import that names a local file which cannot be found stops the build: a file missed here would lose its styles.
 * The walk says so in its answer (`problem`), and the build stops on it (vite.config.ts): nothing here throws.
 *
 * @packageDocumentation
 */

import { existsSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"

import * as MutableHashSet from "effect/MutableHashSet"

// `import ... from "x"`, `export ... from "x"`, `import "x"`, `import("x")`.
const specifiers =
  /(?:import|export)\s[^"'`;]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g
const extensions = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]

/**
 * The target a key of `exports` gives `key`, as Node reads it: the exact key first, else the pattern key (one `*`)
 * with the longest part before its `*` that matches, its target given the same `*` (`"./fixtures/*"` names
 * `@inventory/review/fixtures/jobs`). Undefined when no key names it, or the key's target is not one path.
 */
const exportTarget = (exports, key) => {
  if (typeof exports[key] === "string") return exports[key]
  const patterns = Object.keys(exports)
    .filter((pattern) => pattern.split("*").length === 2)
    .map((pattern) => ({
      pattern,
      before: pattern.slice(0, pattern.indexOf("*")),
      after: pattern.slice(pattern.indexOf("*") + 1)
    }))
    .filter(
      ({ before, after }) => key.startsWith(before) && key.endsWith(after) && key.length >= before.length + after.length
    )
    .sort((a, b) => b.before.length - a.before.length)
  const best = patterns[0]
  if (best === undefined || typeof exports[best.pattern] !== "string") return undefined
  const star = key.slice(best.before.length, key.length - best.after.length)
  return exports[best.pattern].replaceAll("*", star)
}

/**
 * The file a workspace package's export names (`file`, undefined when the specifier is not one of `packages`), or
 * why it names none (`problem`).
 */
const exported = (specifier, packages) => {
  for (const [name, dir] of Object.entries(packages)) {
    if (specifier !== name && !specifier.startsWith(`${name}/`)) continue
    const exports = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).exports ?? {}
    const key = specifier === name ? "." : `./${specifier.slice(name.length + 1)}`
    const target = exportTarget(exports, key)
    if (target === undefined) return { file: undefined, problem: `"${specifier}" is not an export of ${name}` }
    return { file: resolve(dir, target), problem: undefined }
  }
  return { file: undefined, problem: undefined }
}

const assets = /\.(css|svg|png|woff2?)$/

/** The first of `paths` that is a file, or undefined. */
const firstFile = (paths) => paths.find((path) => existsSync(path) && statSync(path).isFile())

/**
 * The path an import names before its extension (`local`): under `alias` for `@/`, beside `file` for a relative one,
 * or the file a workspace package's export names, with why it names none (`problem`).
 */
const namedBy = (specifier, file, walk) => {
  if (specifier.startsWith("@/")) return { local: join(walk.alias, specifier.slice(2)), problem: undefined }
  if (specifier.startsWith(".")) return { local: resolve(dirname(file), specifier), problem: undefined }
  const named = exported(specifier, walk.packages)
  return { local: named.file, problem: named.problem }
}

/**
 * The file one import of `file` leads to (`next`, undefined for an asset or a package left to its own stylesheet), or
 * why it leads nowhere (`problem`).
 */
const followed = (specifier, file, walk) => {
  const { local, problem } = namedBy(specifier, file, walk)
  if (local === undefined || assets.test(local)) return { next: undefined, problem }
  const found = firstFile(extensions.map((ext) => `${local}${ext}`))
  return found === undefined
    ? { next: undefined, problem: `${relative(walk.root, file)} imports "${specifier}", which was not found` }
    : { next: found, problem: undefined }
}

/** The files `file`'s imports lead to that the walk follows (`next`), and the first import that leads nowhere (`problem`). */
const importsOf = (file, walk) => {
  const steps = [...readFileSync(file, "utf8").matchAll(specifiers)].map((match) =>
    followed(match.slice(1).find((part) => part !== undefined) ?? "", file, walk)
  )
  return {
    next: steps.flatMap((step) => (step.next !== undefined && walk.follows(step.next) ? [step.next] : [])),
    problem: steps.find((step) => step.problem !== undefined)?.problem
  }
}

/**
 * What the walk needs of its input: `root`, `alias`, each package's folder resolved, and whether it follows a file:
 * one under `root` or a package's folder, and not one of `except`.
 */
const walkOf = (input) => {
  const { root, alias } = input
  // Pages only a development build shows: their imports are not followed, so their classes stay out of the stylesheet.
  const except = MutableHashSet.fromIterable((input.except ?? []).map((file) => resolve(file)))
  const packages = Object.fromEntries(Object.entries(input.packages ?? {}).map(([name, dir]) => [name, resolve(dir)]))
  const inside = (path) => path.startsWith(root) || Object.values(packages).some((dir) => path.startsWith(`${dir}/`))
  return { root, alias, packages, follows: (path) => inside(path) && !MutableHashSet.has(except, path) }
}

/**
 * Every file under `root`, or inside one of the workspace `packages` (name to folder), reachable from `entry` by
 * static or dynamic imports, `@/` meaning `alias` and a package's specifier meaning the file its exact export names.
 * Other packages are left to their own stylesheets.
 * A file named in `except` is not followed: a page that only a development build shows.
 * The answer is the files, sorted (`files`), or the first import that could not be followed (`problem`), with no files.
 */
export function reachableSources(input) {
  const walk = walkOf(input)
  const seen = MutableHashSet.empty()
  const pending = [resolve(input.entry)]
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (MutableHashSet.has(seen, file)) continue
    MutableHashSet.add(seen, file)
    const { next, problem } = importsOf(file, walk)
    if (problem !== undefined) return { files: [], problem }
    pending.push(...next)
  }
  return { files: [...seen].sort(), problem: undefined }
}
