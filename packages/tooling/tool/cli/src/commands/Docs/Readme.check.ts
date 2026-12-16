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
import type { ReadBody } from "./Corpus.schema.ts"
import { Body } from "./Corpus.schema.ts"
import { readBody } from "./Markdown.rules.ts"

interface Guide {
  readonly dir: string
  readonly manifest: Manifest
}

const rootSections = ["Run it", "Find your workspace", "Verify a change", "Help and security"]
const localSections = ["Use", "Boundaries", "Verify", "Related docs"]

const publicKeys = (manifest: Manifest) =>
  A.map(
    A.filter(R.toEntries(manifest.exports), ([key, target]) => key !== "./package.json" && target != null),
    ([key]) => key
  )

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

interface Page {
  readonly guide: Guide
  readonly guides: ReadonlyArray<Guide>
  readonly markdown: ReadBody
  readonly lines: ReadonlyArray<string>
  readonly text: string
  readonly report: (message: string) => void
}

const checkTitle = ({ guide, markdown: { headings }, report }: Page) => {
  const expected = O.getOrElse(guide.manifest.name, () => "product title")
  const titles = A.filter(headings, (heading) => heading.level === 1)
  const title = titles[0]
  if (titles.length !== 1 || title?.line !== 1 || Str.isEmpty(title.text)) report("start with one # title")
  else if (guide.dir !== "." && title.text !== expected) report(`start with one # ${expected}`)
}

const checkOpening = ({ guide, markdown: { headings }, lines, text, report }: Page) => {
  const root = guide.dir === "."
  const sections = A.filter(headings, (heading) => heading.level === 2)
  const lead = A.join(A.drop(A.take(lines, (sections[0]?.line ?? lines.length + 1) - 1), 1), "\n")
  if (!/^\s*[^![\s#<`].*\p{L}/mu.test(lead)) report("add a purpose paragraph")
  if (root && !/!\[.*?\]\(.+?\)/.test(lead)) report("show a preview before the tasks")
  if (/\b(?:TODO|TBD|FIXME|lorem ipsum|what it holds is said here once it holds something)\b/i.test(text))
    report("replace placeholder text")
}

const sectionBodies = ({ markdown: { headings, links }, lines }: Page) => {
  const sections = A.filter(headings, (heading) => heading.level === 2)
  return A.map(sections, (section, index) => {
    const end = (sections[index + 1]?.line ?? lines.length + 1) - 1
    const content = A.join(A.drop(A.take(lines, end), section.line), "\n")
    const linked = A.some(links, (link) => link.line > section.line && link.line <= end)
    return { name: section.text, line: section.line, content, linked }
  })
}

const checkContent = (input: {
  readonly section: ReturnType<typeof sectionBodies>[number]
  readonly report: Page["report"]
}) => {
  const { section, report } = input
  const content = Str.replace(/<!--[\s\S]*?-->|^#{3,} .*$/gm, "")(section.content)
  if (!/\S/.test(content)) report(`fill in ## ${section.name}`)
  if (section.name === "Related docs" && !section.linked) report("link to a related document")
  return content
}

const checkSections = (page: Page) => {
  const sections = sectionBodies(page)
  const { report } = page
  const root = page.guide.dir === "."
  let previous = 0
  let use = ""
  for (const required of root ? rootSections : localSections) {
    const matches = A.filter(sections, (section) => section.name === required)
    const section = matches[0]
    if (section === undefined || matches.length !== 1 || section.line <= previous) {
      report(`include ## ${required} exactly once in order`)
      continue
    }
    previous = section.line
    const content = checkContent({ section, report })
    if (required === "Use") use = content
  }
  return use
}

const checkLinks = Effect.fn("Docs.readmeLinks")(function* ({
  guide: { dir },
  markdown: { links },
  report
}: Page): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  for (const { destination, line } of links) {
    if (/^(?:[a-z][\w+.-]*:|#|\/\/)/i.test(destination)) continue
    const [path] = Str.split(/[?#]/)(destination)
    const resolved = repo.resolve(repo.root, dir, Str.replace(/%20/g, " ")(path))
    if ((!Str.startsWith(repo.root + "/")(resolved) && resolved !== repo.root) || !(yield* repo.exists(resolved)))
      report(`line ${line}: repair link to ${destination}`)
  }
})

const checkScripts = (input: Page) => {
  const {
    guide: { dir },
    report,
    text
  } = input
  const commands = /\bbun run (?:--cwd (\S+) )?([\w:.-]+)/g
  for (const [, cwd, script] of Str.matchAll(commands)(text)) {
    const owner = cwd !== undefined ? A.findFirst(input.guides, (item) => item.dir === cwd) : O.some(input.guide)
    if (!O.exists(owner, (item) => R.has(item.manifest.scripts, script ?? "")))
      report(`use a declared script in ${cwd ?? dir} instead of ${script}`)
  }
}

const imports = /\b(?:from\s+|import\s*(?:\(\s*)?|require\(\s*)["']([^"']+)["']/g

const belongsTo = (specifier: string) => (pkg: string) =>
  Str.isNonEmpty(pkg) && (specifier === pkg || Str.startsWith(pkg + "/")(specifier))

const checkImports = Effect.fn("Docs.readmeImports")(function* ({
  guides,
  text,
  report
}: Page): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  for (const [, specifier = ""] of Str.matchAll(imports)(text)) {
    for (const item of guides) {
      const pkg = O.getOrElse(item.manifest.name, () => "")
      if (!belongsTo(specifier)(pkg)) continue
      const target = targetOf({ manifest: item.manifest, path: "." + Str.slice(pkg.length)(specifier) })
      if (O.isNone(target) || !(yield* repo.exists(repo.join(repo.root, item.dir, target.value))))
        report(`import a public entry instead of ${specifier}`)
    }
  }
})

const checkExample = ({ page, use }: { readonly page: Page; readonly use: string }) => {
  const {
    guide: { dir, manifest },
    report
  } = page
  if (dir === ".") return
  if (Str.startsWith("apps/")(dir)) {
    if (!/\bbun run (?:--cwd \S+ )?(?:dev|preview|start)\b/.test(use)) report("show the launch command in Use")
    return
  }
  checkPackageExample({ manifest, use, report })
}

const checkPackageExample = ({
  manifest,
  use,
  report
}: {
  readonly manifest: Manifest
  readonly use: string
  readonly report: Page["report"]
}) => {
  const name = O.getOrElse(manifest.name, () => "")
  const invocation = R.some(manifest.bin, (_, bin) => A.contains(Str.split(/[\s`]+/)(use), bin))
  const example = A.some(A.fromIterable(Str.matchAll(imports)(use)), ([, path = ""]) => belongsTo(path)(name))
  if (!R.isEmptyReadonlyRecord(manifest.bin) || A.isReadonlyArrayNonEmpty(publicKeys(manifest))) {
    if (!invocation && !example) report("show a public import or binary invocation in Use")
  } else if (!/no public API/i.test(use) || !/\bbun run test\b/.test(use))
    report("state there is no public API and show bun run test in Use")
}

/**
 * Inspect one file, including its relative destinations and the examples a reader can copy.
 *
 * @category programs
 */
export const inspectReadme = Effect.fn("Docs.inspectReadme")(function* (input: {
  readonly guide: Guide
  readonly guides: ReadonlyArray<Guide>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const { dir } = input.guide
  const file = repo.join(dir, "README.md")
  const absolute = repo.join(repo.root, file)
  if (!(yield* repo.exists(absolute))) return [`${file}: add the required guide`]
  const text = yield* repo.text(absolute)
  const markdown = readBody(Body.make({ first: 1, text }))
  const lines = Str.split(/\r?\n/)(text)
  const errors = A.empty<string>()
  const page: Page = {
    ...input,
    text,
    markdown,
    lines,
    report: (message) => {
      errors.push(message)
    }
  }
  checkTitle(page)
  checkOpening(page)
  const use = checkSections(page)
  checkExample({ page, use })
  checkScripts(page)
  yield* checkLinks(page)
  yield* checkImports(page)
  return A.map(errors, (message) => `${file}: ${message}`)
})

/**
 * Discover tracked and new members from the same workspace globs used by purge.
 *
 * @category programs
 */
export const readmeFindings = Effect.fn("Docs.readmeFindings")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const manifest = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
  const patterns = Manifest.workspacePathspecs(manifest)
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
  return A.flatten(results)
})
