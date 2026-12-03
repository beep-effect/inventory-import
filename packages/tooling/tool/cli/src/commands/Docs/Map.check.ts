/**
 * The part of `docs check` that holds `docs/map.md` to what is generated, and `docs map --write`, which writes it
 * (goals/reference-grade, step 10). The page is written from the module kinds' registry and their guides, the
 * standards' frontmatter and the goals' and explorations'; each guide's file to copy must be there and of its kind,
 * and each of its laws a command of `bun run beep laws`
 * (explorations/ideal-architecture/decisions/2026-12-03-the-map-is-a-generated-docs-map-md.md,
 * 2026-12-03-each-kind-names-the-one-file-to-copy.md, 2026-12-03-each-kind-lists-the-laws-that-hold-it.md).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { kindGuides } from "../Laws/KindGuides.data.ts"
import type { KindGuide } from "../Laws/KindGuides.schema.ts"
import { kinds } from "../Laws/Kinds.schema.ts"
import { firstDifferingLine } from "./CommandsPage.rules.ts"
import { frontmatterOf } from "./Corpus.rules.ts"
import { mapPage } from "./Map.data.ts"
import { documentRow, guideFindings, renderMap } from "./Map.rules.ts"
import type { DocumentRow } from "./Map.schema.ts"
import { KindRow, MapFinding } from "./Map.schema.ts"

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const mapSentence: (finding: MapFinding) => Line = MapFinding.match({
  CopyMissing: ({ kind, file }) =>
    err(
      `docs:check FAIL  the kind ${kind} names ${file} as the file to copy, and it is not there.\n` +
        "    Name another file of the kind in packages/tooling/tool/cli/src/commands/Laws/KindGuides.data.ts."
    ),
  CopyOtherKind: ({ kind, file, ending }) =>
    err(
      `docs:check FAIL  the kind ${kind} names ${file} as the file to copy, which is ${Str.isEmpty(ending) ? "of no kind" : `a .${ending} file`}.\n` +
        "    Name a file of the kind in packages/tooling/tool/cli/src/commands/Laws/KindGuides.data.ts."
    ),
  LawUnknown: ({ kind, law }) =>
    err(
      `docs:check FAIL  the kind ${kind} names the law ${law}, which bun run beep laws does not have.\n` +
        "    Name a law of bun run beep laws --help in packages/tooling/tool/cli/src/commands/Laws/KindGuides.data.ts."
    ),
  Stale: ({ file, line }) =>
    err(
      `docs:check FAIL  ${file} is not what the kinds, the standards and the goals make of it, from line ${line}.\n` +
        "    It is generated: run bun run beep docs map --write, and change the registry or a document, never the page."
    ),
  Written: ({ file, kinds: count }) => out(`docs map: wrote ${file}, ${count} kinds`),
  Current: ({ file, kinds: count }) =>
    out(`docs:check OK  ${file} is what the kinds, the standards and the goals make of it, ${count} kinds`)
})

/** The documents of a folder's subfolders, each the one file named, in the order of the folders' names. */
const packetsOf = Effect.fn("Map.packets")(function* (input: {
  readonly folder: string
  readonly file: string
}): Effect.fn.Return<ReadonlyArray<DocumentRow>, RepoError, Repo> {
  const repo = yield* Repo
  const entries = yield* repo.entries(repo.join(repo.root, input.folder))
  const names = A.sort(
    A.map(
      A.filter(entries, (entry) => entry.directory),
      (entry) => entry.name
    ),
    Str.Order
  )
  const rows = yield* Effect.forEach(
    names,
    Effect.fnUntraced(function* (name): Effect.fn.Return<O.Option<DocumentRow>, RepoError, Repo> {
      const file = `${input.folder}/${name}/${input.file}`
      const path = repo.join(repo.root, file)
      if (!(yield* repo.exists(path))) return O.none()
      const text = yield* repo.text(path)
      return O.some(documentRow({ file, frontmatter: frontmatterOf(text) }))
    }),
    { concurrency: "unbounded" }
  )
  return A.getSomes(rows)
})

/** The standards of `docs/standards/`, but its index, in the order of their names. */
const standardsOf = Effect.fn("Map.standards")(function* (): Effect.fn.Return<
  ReadonlyArray<DocumentRow>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const folder = "docs/standards"
  const entries = yield* repo.entries(repo.join(repo.root, folder))
  const names = A.sort(
    A.map(
      A.filter(entries, (entry) => !entry.directory && Str.endsWith(".md")(entry.name) && entry.name !== "index.md"),
      (entry) => entry.name
    ),
    Str.Order
  )
  return yield* Effect.forEach(
    names,
    (name) =>
      Effect.map(repo.text(repo.join(repo.root, folder, name)), (text) =>
        documentRow({ file: `${folder}/${name}`, frontmatter: frontmatterOf(text) })
      ),
    { concurrency: "unbounded" }
  )
})

/** The files to copy that are there. */
const presentCopies = Effect.fn("Map.present")(function* (): Effect.fn.Return<
  HashSet.HashSet<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const copies = A.getSomes(A.map(R.values(kindGuides), (guide) => guide.copy))
  const there = yield* Effect.forEach(
    copies,
    (file) => Effect.map(repo.exists(repo.join(repo.root, file)), (found) => (found ? O.some(file) : O.none())),
    { concurrency: "unbounded" }
  )
  return HashSet.fromIterable(A.getSomes(there))
})

// The guides read by any ending, as `kinds` is.
const guides: R.ReadonlyRecord<string, KindGuide> = kindGuides

/** Every kind's row, in the registry's order. */
const kindRows: ReadonlyArray<KindRow> = A.map(R.toEntries(kinds), ([ending, kind]) => {
  const guide = R.get(guides, ending)
  return KindRow.make({
    ending: `.${ending}.${kind.extension}`,
    declares: kind.declares,
    layers: kind.heldBy,
    copy: O.flatMap(guide, (found) => found.copy),
    laws: O.match(guide, { onNone: A.empty<string>, onSome: (found) => found.laws })
  })
})

/**
 * The page against what is generated from the kinds, the standards and the goals, and each kind's guide against the
 * laws and the files there are; with `write`, the page is written when it differs.
 *
 * @param input - The names of the laws of `bun run beep laws`, and whether to write the page.
 * @returns The findings: each wrong guide, then the page stale, written or current.
 * @category rules
 */
export const docsMap = Effect.fn("Map.check")(function* (input: {
  readonly laws: ReadonlyArray<string>
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<MapFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const present = yield* presentCopies()
  const laws = HashSet.fromIterable(input.laws)
  const wrong = A.flatMap(R.toEntries(kindGuides), ([kind, guide]) => guideFindings({ kind, guide, laws, present }))
  const standards = yield* standardsOf()
  const goals = yield* packetsOf({ folder: "goals", file: "SPEC.md" })
  const explorations = yield* packetsOf({ folder: "explorations", file: "README.md" })
  const generated = renderMap({ kinds: kindRows, standards, folders: A.appendAll(goals, explorations) })
  const file = repo.join(repo.root, mapPage)
  const committed = (yield* repo.exists(file)) ? yield* repo.text(file) : ""
  const counted = A.length(kindRows)
  if (committed === generated) return A.append(wrong, MapFinding.cases.Current.make({ file: mapPage, kinds: counted }))
  if (input.write) {
    yield* repo.write(file, generated)
    return A.append(wrong, MapFinding.cases.Written.make({ file: mapPage, kinds: counted }))
  }
  return A.append(wrong, MapFinding.cases.Stale.make({ file: mapPage, line: firstDifferingLine(committed, generated) }))
})
