/**
 * Migrate the trade entries and keep the glossary page current with its term files.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { MainBase } from "./AgainstMain.schema.ts"
import { againstMain } from "./AgainstMain.task.ts"
import { Frontmatter } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"
import { TermFrontmatter, isTermFile } from "./DocumentType.schema.ts"
import type { GlossaryEntry } from "./Glossary.rules.ts"
import { generatedGlossary, glossaryHeader, glossaryPage, tradeEntries, tradeTermFile } from "./Glossary.rules.ts"
import { resolveDefinitions } from "./Vocabulary.task.ts"

const page = "docs/glossary.md"
const receipt = "goals/terms/history/2026-12-03-glossary-sweep.md"
const completion = A.join(
  [
    "---",
    "type: History",
    "title: The trade glossary migration",
    "description: The trade definitions and mistakes are now kept in individual term files.",
    "---",
    "",
    "The command `bun run beep docs migrate-glossary --write` preserved the 48 reviewed trade entries in their term files and generated the glossary. The generated page must now match the term files.",
    ""
  ],
  "\n"
)
const generated = Str.startsWith(glossaryHeader + "\n\n" + generatedGlossary + "\n")
/**
 * The digest of the original trade page whose entries were reviewed.
 *
 * @category constants
 */
export const reviewedSource = "6f569d8a8ea7169afcec17c102486531a71dcf542b29c9624879aea1239fc4e3"
const problem: {
  (message: string): (path: string) => RepoError
  (path: string, message: string): RepoError
} = dual(2, (path: string, message: string) => RepoError.make({ path, message: path + ": " + message }))

/** The term list from the same corpus as the public document check. */
const readTerms = Effect.fn("Glossary.readTerms")(function* (): Effect.fn.Return<
  ReadonlyArray<GlossaryEntry>,
  RepoError,
  Corpus | Repo
> {
  const graph = yield* (yield* Corpus).graph
  const unread = A.findFirst(graph.unread, (doc) => Str.startsWith("docs/terms/")(doc.path))
  if (O.isSome(unread)) return yield* problem(unread.value.path, unread.value.reason)
  const terms = yield* graph.documents.pipe(
    HashMap.values,
    A.filter((doc) => isTermFile(doc.path)),
    Effect.forEach(
      Effect.fnUntraced(function* (doc): Effect.fn.Return<Omit<GlossaryEntry, "description">, RepoError> {
        if (!Frontmatter.guards.Mapping(doc.frontmatter)) return yield* problem(doc.path, "expected term frontmatter")
        const parsed = TermFrontmatter.decodeUnknownOption(doc.frontmatter.fields)
        if (O.isNone(parsed)) return yield* problem(doc.path, "expected a valid Term")
        return {
          slug: Str.slice("docs/terms/".length, -3)(doc.path),
          term: yield* TermFrontmatter.encodeEffect(parsed.value).pipe(
            Effect.mapError((cause) => problem(doc.path, cause.message))
          )
        }
      }),
      { concurrency: 1 }
    )
  )
  for (const { slug, term } of terms) {
    if (term.broader !== undefined && !A.some(terms, (other) => "terms/" + other.slug === term.broader))
      return yield* problem("docs/terms/" + slug + ".md", "missing broader term " + term.broader)
  }
  return yield* resolveDefinitions(terms)
})

const originalOnMain = Effect.fn("Glossary.originalOnMain")(function* (): Effect.fn.Return<
  O.Option<string>,
  RepoError,
  Repo
> {
  const base = yield* againstMain()
  if (!MainBase.guards.Found(base)) return O.none()
  const repo = yield* Repo
  const closed = yield* repo.run("git", ["cat-file", "-e", base.base + ":" + receipt])
  if (closed.code === 0) {
    const history = repo.join(repo.root, receipt)
    if (!(yield* repo.exists(history)) || (yield* repo.text(history)) !== completion)
      return yield* problem(receipt, "restore the completed glossary migration history")
    return O.none()
  }
  const previous = yield* repo.run("git", ["show", base.base + ":" + page])
  return previous.code === 0 && (yield* repo.sha256(previous.bytes)) === reviewedSource
    ? O.some(previous.stdout)
    : O.none()
})

/** A complete atomic page replacement, after its inputs have been read and checked. */
const replacePage = Effect.fn("Glossary.replacePage")(function* ({
  before,
  after
}: {
  readonly before: string
  readonly after: string
}): Effect.fn.Return<void, RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem | Scope.Scope> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.realPath(repo.root)
  const dest = repo.join(root, page)
  const tmp = yield* fs.makeTempFileScoped({ directory: repo.dirname(dest), prefix: ".glossary-" })
  yield* fs.writeFileString(tmp, after)
  if ((yield* fs.realPath(dest)) !== dest || (yield* repo.text(dest)) !== before)
    return yield* problem(page, "changed during generation; rerun")
  yield* fs.chmod(tmp, (yield* fs.stat(dest)).mode)
  yield* fs.rename(tmp, dest)
}, Effect.scoped)

/** Whether the glossary migration recorded its completion. */
const migrationClosed = Effect.fnUntraced(function* (): Effect.fn.Return<boolean, RepoError, Repo> {
  const repo = yield* Repo
  const history = repo.join(repo.root, receipt)
  return (yield* repo.exists(history)) && (yield* repo.text(history)) === completion
})

/** A missing page: reported by the check, and written anew only once no hand-written glossary waits on main. */
const missingPage = Effect.fnUntraced(function* ({
  write,
  original,
  terms
}: {
  readonly write: boolean
  readonly original: O.Option<string>
  readonly terms: ReadonlyArray<GlossaryEntry>
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem> {
  if (!write) return [err("docs:check FAIL  missing " + page)]
  if (O.isSome(original)) return [err("Restore the hand-written glossary before migrating its terms.")]
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.realPath(repo.root)
  const dir = repo.join(root, "docs")
  if ((yield* fs.realPath(dir)) !== dir) return yield* problem(page, "expected a regular documents folder")
  yield* fs.writeFileString(repo.join(root, page), glossaryPage(terms), { flag: "wx" })
  return [out(`docs glossary  wrote ${page}, ${terms.length} terms`)]
})

/**
 * While the reviewed trade glossary is on main, what the check says before the page is compared: that it awaits its
 * migration, that the migration must run first, or which reviewed term the migration lost. None once each is kept.
 */
const tradeTermsHeld = Effect.fnUntraced(function* ({
  write,
  original,
  current,
  terms
}: {
  readonly write: boolean
  readonly original: O.Option<string>
  readonly current: string
  readonly terms: ReadonlyArray<GlossaryEntry>
}): Effect.fn.Return<O.Option<ReadonlyArray<Line>>, RepoError, Repo> {
  if (O.isNone(original)) return O.none()
  if (!(yield* migrationClosed()))
    return O.some(
      original.value === current && !write
        ? [out("docs:check OK  the reviewed trade glossary awaits migration")]
        : [err("Run docs migrate-glossary --write to preserve the reviewed trade terms first.")]
    )
  if (!generated(current))
    return O.some([err("Run docs migrate-glossary --write to preserve the reviewed trade terms first.")])
  const parsed = tradeEntries(original.value)
  if (Result.isFailure(parsed)) return yield* problem(page, parsed.failure)
  const lost = A.findFirst(
    parsed.success,
    (entry) =>
      !O.exists(
        A.findFirst(terms, (one) => one.slug === entry.slug),
        (present) => tradeTermFile(present) === tradeTermFile(entry)
      )
  )
  return O.map(lost, (entry) => [
    err("docs:check FAIL  the migration must preserve the reviewed trade term " + entry.slug)
  ])
})

/** Compare the page with the one the terms make, and write it when asked, never over a hand-written glossary. */
const refreshPage = Effect.fnUntraced(function* ({
  write,
  current,
  terms
}: {
  readonly write: boolean
  readonly current: string
  readonly terms: ReadonlyArray<GlossaryEntry>
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem> {
  const wanted = glossaryPage(terms)
  if (wanted === current) return [out(`docs:check OK  ${page} is current, ${terms.length} terms`)]
  if (!write) return [err("docs:check FAIL  " + page + " is stale. Run bun run beep docs glossary --write.")]
  if (!generated(current) && !(yield* migrationClosed()))
    return [err("Refusing to replace a hand-written glossary. Run docs migrate-glossary first.")]
  yield* replacePage({ before: current, after: wanted })
  return [out(`docs glossary  wrote ${page}, ${terms.length} terms`)]
})

/**
 * Check or regenerate a glossary, retaining the reviewed source until the migration runs.
 *
 * @category programs
 */
export const docsGlossary = Effect.fn("Docs.glossary")(function* (
  write: boolean
): Effect.fn.Return<
  ReadonlyArray<Line>,
  RepoError | PlatformError.PlatformError,
  Repo | FileSystem.FileSystem | Corpus
> {
  const repo = yield* Repo
  const file = repo.join(repo.root, page)
  const terms = yield* readTerms()
  const original = yield* originalOnMain()
  if (!(yield* repo.exists(file))) return yield* missingPage({ write, original, terms })
  const current = yield* repo.text(file)
  const held = yield* tradeTermsHeld({ write, original, current, terms })
  if (O.isSome(held)) return held.value
  return yield* refreshPage({ write, current, terms })
})

/** The reviewed trade entries of the hand-written page, refused when it is not the reviewed source. */
const reviewedEntries = Effect.fnUntraced(function* (
  current: string
): Effect.fn.Return<ReadonlyArray<GlossaryEntry>, RepoError, Repo> {
  const repo = yield* Repo
  if ((yield* repo.sha256(new TextEncoder().encode(current))) !== reviewedSource)
    return yield* problem(page, "the source differs from the reviewed 48 entries; review it before migrating")
  const parsed = tradeEntries(current)
  if (Result.isFailure(parsed)) return yield* problem(page, parsed.failure)
  return parsed.success
})

/** Whether the migration's history is recorded already, refusing one that differs or that Git would not keep. */
const historyRecorded = Effect.fnUntraced(function* (
  history: string
): Effect.fn.Return<boolean, RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const recorded = yield* repo.exists(history)
  if (recorded && ((yield* fs.realPath(history)) !== history || (yield* repo.text(history)) !== completion))
    return yield* problem(receipt, "an existing history differs from the migration")
  if ((yield* repo.run("git", ["check-ignore", "-q", "--", history])).code !== 1)
    return yield* problem(receipt, "cannot record migration completion in Git")
  return recorded
})

/** Make the history's folders, refusing any that is a symbolic link. */
const historyFolders = Effect.fnUntraced(function* (
  root: string
): Effect.fn.Return<void, RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  for (const folder of ["goals", "goals/terms", "goals/terms/history"]) {
    const path = repo.join(root, folder)
    if (!(yield* repo.exists(path))) yield* fs.makeDirectory(path)
    if ((yield* fs.realPath(path)) !== path) return yield* problem(folder, "expected a regular history directory")
  }
})

/** Link a new file in place through a temporary one, so no reader sees it half written. */
const linkNew = Effect.fnUntraced(function* ({
  path,
  text,
  prefix
}: {
  readonly path: string
  readonly text: string
  readonly prefix: string
}): Effect.fn.Return<void, PlatformError.PlatformError, Repo | FileSystem.FileSystem | Scope.Scope> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const temp = yield* fs.makeTempFileScoped({ directory: repo.dirname(path), prefix })
  yield* fs.writeFileString(temp, text)
  yield* fs.chmod(temp, 0o644)
  yield* fs.link(temp, path)
}, Effect.scoped)

/** Write the new term files, the history once, and the page the terms now make. */
const writeMigration = Effect.fnUntraced(function* ({
  root,
  directory,
  history,
  recorded,
  current,
  existing,
  additions
}: {
  readonly root: string
  readonly directory: string
  readonly history: string
  readonly recorded: boolean
  readonly current: string
  readonly existing: ReadonlyArray<GlossaryEntry>
  readonly additions: ReadonlyArray<GlossaryEntry>
}): Effect.fn.Return<void, RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  yield* historyFolders(root)
  for (const entry of additions)
    yield* linkNew({
      path: repo.join(directory, entry.slug + ".md"),
      text: tradeTermFile(entry),
      prefix: ".glossary-term-"
    })
  if (!recorded) yield* linkNew({ path: history, text: completion, prefix: ".glossary-history-" })
  yield* replacePage({ before: current, after: glossaryPage([...existing, ...additions]) })
})

/**
 * Write the reviewed trade entries, retaining existing files only when they already equal the expected output.
 *
 * @category programs
 */
export const migrateGlossary = Effect.fn("Docs.migrateGlossary")(function* (
  write: boolean
): Effect.fn.Return<
  ReadonlyArray<Line>,
  RepoError | PlatformError.PlatformError,
  Repo | FileSystem.FileSystem | Corpus
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.realPath(repo.root)
  const current = yield* repo.text(repo.join(root, page))
  if ((yield* fs.realPath(repo.join(root, page))) !== repo.join(root, page))
    return yield* problem(page, "expected a regular glossary page")
  if (generated(current)) return yield* docsGlossary(false)
  const entries = yield* reviewedEntries(current)
  const existing = yield* readTerms()
  const directory = repo.join(root, "docs/terms")
  if ((yield* fs.realPath(directory)) !== directory)
    return yield* problem(directory, "expected a regular term directory")
  const checked = yield* Effect.forEach(
    entries,
    Effect.fnUntraced(function* (entry): Effect.fn.Return<
      O.Option<GlossaryEntry>,
      RepoError | PlatformError.PlatformError
    > {
      const file = repo.join(directory, entry.slug + ".md")
      if (yield* repo.exists(file)) {
        if (
          (yield* fs.realPath(file)) !== file ||
          (yield* repo.text(file)) !== tradeTermFile(entry) ||
          !A.some(existing, (one) => one.slug === entry.slug)
        )
          return yield* problem(file, "an existing term differs from the migration or is outside the corpus")
        return O.none()
      }
      const ignored = yield* repo.run("git", ["check-ignore", "-q", "--", file])
      if (ignored.code !== 1) return yield* problem(file, "cannot add this term to the Git corpus")
      return O.some(entry)
    }),
    { concurrency: 1 }
  )
  const additions = A.getSomes(checked)
  const history = repo.join(root, receipt)
  const recorded = yield* historyRecorded(history)
  if (write) yield* writeMigration({ root, directory, history, recorded, current, existing, additions })
  return [
    out(
      `docs migrate-glossary  ${entries.length} trade entries, ${additions.length} term files ${write ? "written" : "to write"}`
    )
  ]
})
