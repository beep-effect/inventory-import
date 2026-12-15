/**
 * Checks the two README outlines and resolves examples against local manifests.
 * Only Git runs, with arguments derived from the root manifest.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries } from "../../Text.schema.ts"
import { Body } from "./Corpus.schema.ts"
import { readBody } from "./Markdown.rules.ts"

interface Guide {
  readonly dir: string
  readonly manifest: Manifest
}

const existing = [
  "README.md: include ## Find your workspace exactly once in order",
  "README.md: include ## Help and security exactly once in order",
  "README.md: include ## Verify a change exactly once in order",
  "apps/docs/README.md: add the required guide",
  "apps/inventory/README.md: add the required guide",
  "apps/model/README.md: add the required guide",
  "apps/taxonomy/README.md: add the required guide",
  "packages/access/contract/README.md: add the required guide",
  "packages/access/domain/README.md: add the required guide",
  "packages/access/host/README.md: add the required guide",
  "packages/access/web/README.md: add the required guide",
  "packages/agent-briefings/host/README.md: add the required guide",
  "packages/catalog/contract/README.md: add the required guide",
  "packages/catalog/domain/README.md: add the required guide",
  "packages/catalog/host/README.md: add the required guide",
  "packages/catalog/web/README.md: add the required guide",
  "packages/client/README.md: add the required guide",
  "packages/drivers/agent-record-ingest/README.md: add the required guide",
  "packages/drivers/better-auth/README.md: add the required guide",
  "packages/drivers/d1/README.md: add the required guide",
  "packages/drivers/duckdb/README.md: add the required guide",
  "packages/drivers/openrouter/README.md: add the required guide",
  "packages/drivers/quickbooks-online/README.md: add the required guide",
  "packages/foundation/browser/browser/README.md: add the required guide",
  "packages/foundation/capability/config-file/README.md: add the required guide",
  "packages/foundation/capability/file-processing/README.md: add the required guide",
  "packages/foundation/capability/langextract/README.md: add the required guide",
  "packages/foundation/capability/mcp-kit/README.md: add the required guide",
  "packages/foundation/capability/nlp-processing/README.md: add the required guide",
  "packages/foundation/capability/semantic-web/README.md: add the required guide",
  "packages/foundation/capability/walker/README.md: add the required guide",
  "packages/foundation/capability/xdg/README.md: add the required guide",
  "packages/foundation/modeling/agent-record-model/README.md: add the required guide",
  "packages/foundation/modeling/annotation/README.md: add the required guide",
  "packages/foundation/modeling/csv/README.md: add the required guide",
  "packages/foundation/modeling/epistemics/README.md: add the required guide",
  "packages/foundation/modeling/github-commands/README.md: add the required guide",
  "packages/foundation/modeling/github-references/README.md: add the required guide",
  "packages/foundation/modeling/github-reporting/README.md: add the required guide",
  "packages/foundation/modeling/glob/README.md: add the required guide",
  "packages/foundation/modeling/identity/README.md: include ## Boundaries exactly once in order",
  "packages/foundation/modeling/identity/README.md: include ## Related docs exactly once in order",
  "packages/foundation/modeling/identity/README.md: include ## Use exactly once in order",
  "packages/foundation/modeling/identity/README.md: include ## Verify exactly once in order",
  "packages/foundation/modeling/identity/README.md: show a public import or binary invocation in Use",
  "packages/foundation/modeling/iri/README.md: add the required guide",
  "packages/foundation/modeling/jsonc/README.md: add the required guide",
  "packages/foundation/modeling/jsonl/README.md: add the required guide",
  "packages/foundation/modeling/lockfiles/README.md: add the required guide",
  "packages/foundation/modeling/managed-section/README.md: add the required guide",
  "packages/foundation/modeling/markdown/README.md: add the required guide",
  "packages/foundation/modeling/npm-spec/README.md: add the required guide",
  "packages/foundation/modeling/package-json/README.md: add the required guide",
  "packages/foundation/modeling/rdf/README.md: add the required guide",
  "packages/foundation/modeling/sbom/README.md: add the required guide",
  "packages/foundation/modeling/schema/README.md: include ## Boundaries exactly once in order",
  "packages/foundation/modeling/schema/README.md: include ## Related docs exactly once in order",
  "packages/foundation/modeling/schema/README.md: include ## Use exactly once in order",
  "packages/foundation/modeling/schema/README.md: include ## Verify exactly once in order",
  "packages/foundation/modeling/schema/README.md: show a public import or binary invocation in Use",
  "packages/foundation/modeling/schema/README.md: start with one # @beep/schema",
  "packages/foundation/modeling/schema/README.md: use a declared script in packages/foundation/modeling/schema instead of beep",
  "packages/foundation/modeling/semver/README.md: add the required guide",
  "packages/foundation/modeling/spdx/README.md: add the required guide",
  "packages/foundation/modeling/table-schema/README.md: add the required guide",
  "packages/foundation/modeling/text/README.md: add the required guide",
  "packages/foundation/modeling/toml/README.md: add the required guide",
  "packages/foundation/modeling/tsconfig/README.md: add the required guide",
  "packages/foundation/modeling/utils/README.md: include ## Boundaries exactly once in order",
  "packages/foundation/modeling/utils/README.md: include ## Related docs exactly once in order",
  "packages/foundation/modeling/utils/README.md: include ## Use exactly once in order",
  "packages/foundation/modeling/utils/README.md: include ## Verify exactly once in order",
  "packages/foundation/modeling/utils/README.md: show a public import or binary invocation in Use",
  "packages/foundation/modeling/utils/README.md: start with one # @beep/utils",
  "packages/foundation/modeling/utils/README.md: use a declared script in packages/foundation/modeling/utils instead of beep",
  "packages/foundation/modeling/vocabulary/README.md: add the required guide",
  "packages/foundation/modeling/workflow/README.md: add the required guide",
  "packages/foundation/modeling/xlsx/README.md: include ## Boundaries exactly once in order",
  "packages/foundation/modeling/xlsx/README.md: include ## Related docs exactly once in order",
  "packages/foundation/modeling/xlsx/README.md: include ## Use exactly once in order",
  "packages/foundation/modeling/xlsx/README.md: include ## Verify exactly once in order",
  "packages/foundation/modeling/xlsx/README.md: show a public import or binary invocation in Use",
  "packages/foundation/modeling/yaml/README.md: add the required guide",
  "packages/foundation/primitive/cli-help/README.md: add the required guide",
  "packages/foundation/primitive/locale/README.md: add the required guide",
  "packages/foundation/primitive/observability/README.md: add the required guide",
  "packages/foundation/primitive/redaction/README.md: add the required guide",
  "packages/foundation/primitive/system-chrome/README.md: add the required guide",
  "packages/foundation/primitive/types/README.md: include ## Boundaries exactly once in order",
  "packages/foundation/primitive/types/README.md: include ## Related docs exactly once in order",
  "packages/foundation/primitive/types/README.md: include ## Use exactly once in order",
  "packages/foundation/primitive/types/README.md: include ## Verify exactly once in order",
  "packages/foundation/primitive/types/README.md: show a public import or binary invocation in Use",
  "packages/foundation/primitive/types/README.md: start with one # @beep/types",
  "packages/foundation/primitive/types/README.md: use a declared script in packages/foundation/primitive/types instead of beep",
  "packages/foundation/testing/import-graph/README.md: add the required guide",
  "packages/foundation/testing/memory-file-system/README.md: add the required guide",
  "packages/foundation/testing/test-throw/README.md: add the required guide",
  "packages/foundation/typing/unsafe-assert/README.md: add the required guide",
  "packages/foundation/ui-system/data-table/README.md: add the required guide",
  "packages/foundation/ui-system/form/README.md: add the required guide",
  "packages/foundation/ui-system/ui/README.md: add the required guide",
  "packages/infra/README.md: add the required guide",
  "packages/kernel/README.md: add the required guide",
  "packages/ontology/README.md: add the required guide",
  "packages/patches/README.md: add the required guide",
  "packages/review/README.md: add the required guide",
  "packages/tooling/tool/agent-record/README.md: add the required guide",
  "packages/tooling/tool/app-map/README.md: add the required guide",
  "packages/tooling/tool/cli/README.md: add the required guide",
  "packages/tooling/tool/doc-model/README.md: add the required guide",
  "packages/usage/contract/README.md: add the required guide",
  "packages/usage/domain/README.md: add the required guide"
]

const rootSections = ["Run it", "Find your workspace", "Verify a change", "Help and security"]
const localSections = ["Use", "Boundaries", "Verify", "Related docs"]

const publicKeys = (manifest: Manifest) =>
  A.filter(R.keys(manifest.exports), (key) => key !== "./package.json" && manifest.exports[key] != null)

const targetOf = (input: { readonly manifest: Manifest; readonly path: string }) => {
  const { manifest, path } = input
  if (/(^|\/)(internal|src|\.\.?)(\/|$)/.test(Str.slice(2)(path))) return O.none<string>()
  const key = R.has(manifest.exports, path)
    ? O.some(path)
    : A.findFirst(R.keys(manifest.exports), (pattern) => {
        const [prefix, suffix] = Str.split("*")(pattern)
        return suffix !== undefined && Str.startsWith(prefix)(path) && Str.endsWith(suffix)(path)
      })
  return O.flatMap(key, (pattern) => {
    const value = manifest.exports[pattern]
    if (typeof value !== "string" || pattern === "./package.json") return O.none()
    const [prefix, suffix = ""] = Str.split("*")(pattern)
    return O.some(Str.replace("*", Str.slice(prefix.length, path.length - suffix.length)(path))(value))
  })
}

/**
 * Inspect one file, including its relative destinations and the examples a reader can copy.
 *
 * @category checks
 */
export const inspectReadme = Effect.fn("Docs.inspectReadme")(function* (input: {
  readonly guide: Guide
  readonly guides: ReadonlyArray<Guide>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const { dir, manifest } = input.guide
  const root = dir === "."
  const file = repo.join(dir, "README.md")
  const absolute = repo.join(repo.root, file)
  if (!(yield* repo.exists(absolute))) return [`${file}: add the required guide`]
  const text = yield* repo.text(absolute)
  const { headings, links } = readBody(Body.make({ first: 1, text }))
  const lines = Str.split(/\r?\n/)(text)
  const errors = A.empty<string>()
  const titles = A.filter(headings, (heading) => heading.level === 1)
  const title = titles[0]
  const name = O.getOrElse(manifest.name, () => "")
  if (titles.length !== 1 || title?.line !== 1 || title.text === "" || (!root && title.text !== name))
    errors.push(`start with one # ${root ? "product title" : name}`)
  const sections = A.filter(headings, (heading) => heading.level === 2)
  const lead = A.join(A.drop(A.take(lines, (sections[0]?.line ?? lines.length + 1) - 1), 1), "\n")
  if (!/[a-zA-Z]/.test(Str.replace(/!\[.*?\]\(.*?\)/g, "")(lead))) errors.push("add a purpose paragraph")
  if (root && !/!\[.*?\]\(.+?\)/.test(lead)) errors.push("show a preview before the tasks")
  if (/\b(?:TODO|TBD|FIXME|lorem ipsum|what it holds is said here once it holds something)\b/i.test(text))
    errors.push("replace placeholder text")
  let previous = 0
  let use = ""
  for (const required of root ? rootSections : localSections) {
    const matches = A.filter(sections, (section) => section.text === required)
    const section = matches[0]
    if (section === undefined || matches.length !== 1 || section.line <= previous) {
      errors.push(`include ## ${required} exactly once in order`)
      continue
    }
    previous = section.line
    const next = A.findFirst(sections, (other) => other.line > section.line)
    const end = O.match(next, { onNone: () => lines.length, onSome: (other) => other.line - 1 })
    const content = A.join(A.drop(A.take(lines, end), section.line), "\n")
    if (!/\S/.test(Str.replace(/<!--[\s\S]*?-->|^#{3,} .*$/gm, "")(content))) errors.push(`fill in ## ${required}`)
    if (required === "Use") use = content
    if (required === "Related docs" && !A.some(links, (link) => link.line > section.line && link.line <= end))
      errors.push("link to a related document")
  }
  for (const { destination, line } of links) {
    if (/^(?:[a-z][\w+.-]*:|#|\/\/)/i.test(destination)) continue
    const [path] = Str.split(/[?#]/)(destination)
    const resolved = repo.resolve(repo.root, dir, Str.replace(/%20/g, " ")(path))
    if ((!Str.startsWith(repo.root + "/")(resolved) && resolved !== repo.root) || !(yield* repo.exists(resolved)))
      errors.push(`line ${line}: repair link to ${destination}`)
  }
  const commands = /\bbun run (?:--cwd (\S+) )?([\w:.-]+)/g
  for (const [, cwd, script] of Str.matchAll(commands)(text)) {
    const owner = cwd !== undefined ? A.findFirst(input.guides, (item) => item.dir === cwd) : O.some(input.guide)
    if (!O.exists(owner, (item) => R.has(item.manifest.scripts, script ?? "")))
      errors.push(`use a declared script in ${cwd ?? dir} instead of ${script}`)
  }
  const imports = /\b(?:from\s+|import\s*(?:\(\s*)?|require\(\s*)["']([^"']+)["']/g
  for (const [, specifier = ""] of Str.matchAll(imports)(text)) {
    for (const item of input.guides) {
      const pkg = O.getOrElse(item.manifest.name, () => "")
      if (pkg === "" || (specifier !== pkg && !Str.startsWith(pkg + "/")(specifier))) continue
      const target = targetOf({ manifest: item.manifest, path: "." + Str.slice(pkg.length)(specifier) })
      if (O.isNone(target) || !(yield* repo.exists(repo.join(repo.root, item.dir, target.value))))
        errors.push(`import a public entry instead of ${specifier}`)
    }
  }
  if (!root) {
    const binaries = R.keys(manifest.bin)
    const invocation = A.some(binaries, (bin) => A.contains(Str.split(/[\s`]+/)(use), bin))
    const example = A.some(
      A.fromIterable(Str.matchAll(imports)(use)),
      ([, path = ""]) => path === name || Str.startsWith(name + "/")(path)
    )
    if (Str.startsWith("apps/")(dir)) {
      if (!/\bbun run (?:--cwd \S+ )?(?:dev|preview|start)\b/.test(use)) errors.push("show the launch command in Use")
    } else if (A.isReadonlyArrayNonEmpty(binaries) || A.isReadonlyArrayNonEmpty(publicKeys(manifest))) {
      if (!invocation && !example) errors.push("show a public import or binary invocation in Use")
    } else if (!/no public API/i.test(use) || !/\bbun run test\b/.test(use))
      errors.push("state there is no public API and show bun run test in Use")
  }
  return A.map(errors, (message) => `${file}: ${message}`)
})

/**
 * Discover tracked and new members from the same workspace globs used by purge.
 *
 * @category checks
 */
export const readmeFindings = Effect.fn("Docs.readmeFindings")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const manifest = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
  const patterns = manifest.workspaces.pipe(
    O.getOrElse(() => []),
    A.map((glob) => `:(glob)${glob}/package.json`)
  )
  if (A.isReadonlyArrayEmpty(patterns)) return ["package.json: declare workspace globs"]
  const result = yield* repo.run(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...patterns],
    { cwd: repo.root }
  )
  if (result.code !== 0) return yield* RepoError.make({ path: repo.root, message: result.stderr })
  const guides: Array<Guide> = [{ dir: ".", manifest }]
  for (const path of yield* readEntries(result.stdout)) {
    const absolute = repo.join(repo.root, path)
    if (yield* repo.exists(absolute))
      guides.push({ dir: repo.dirname(path), manifest: yield* repo.json(Manifest)(absolute) })
  }
  const results = yield* Effect.forEach(guides, (guide) => inspectReadme({ guide, guides }), { concurrency: 1 })
  return A.filter(A.flatten(results), (message) => !A.contains(existing, message))
})
