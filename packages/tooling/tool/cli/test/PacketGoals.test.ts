/**
 * Exercise the packet migration, derived membership and incomplete or repeated input.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { Repo } from "../src/Repo.service.ts"
import { CorpusLive } from "../src/commands/Docs/Corpus.service.ts"
import {
  goalTables,
  goalsSearch,
  packetCommandHistory,
  packetSweepHistory
} from "../src/commands/Docs/PacketGoals.rules.ts"
import { docsMigratePacketGoals, packetInverseCheck } from "../src/commands/Docs/PacketGoals.task.ts"
import { inTree, onMain } from "./support/tree.ts"

const spec = "goals/g/SPEC.md"
const packet = "explorations/e/README.md"
const goal = "---\ntype: Goal\ntitle: G\ndescription: G.\nstatus: done\nfrom: explorations/e\n---\n\n# G\n"
const header = "| Goal | Opened from | Status |\n| --- | --- | --- |"
const row = "| [g](../../goals/g/SPEC.md) | from [its brief](BRIEF.md) | active |"
const before =
  "---\ntype: Exploration\ngoals:\n  - g\n---\n\n# Packet\n\n## Goals\n\n" + header + "\n" + row + "\n\nKeep this.\n"
const files = {
  [spec]: goal,
  [packet]: before,
  "explorations/ideal-architecture/README.md":
    '---\ntype: Exploration\nnext: its goals carry the work (the table "Goals" below); the log stays binding\n---\n\n## Goals\n\n' +
    header +
    "\n",
  "explorations/e/BRIEF.md": "---\ntype: Brief\n---\n",
  [packetCommandHistory]: "---\ntype: History\n---\n"
}

describe("exploration goal lists", () => {
  it("recognizes real tables with or without outer pipes and ignores code examples and block quotes", () => {
    const example = header + "\n" + row
    const text =
      "## Goals\n\n```md\n" +
      example +
      "\n```\n\n    | Goal | Status |\n    | --- | --- |\n\n> | Goal | Status |\n> | --- | --- |\n\nGoal | Status\n--- | ---\ng | done\n"
    expect(goalTables(text)).toHaveLength(1)
    expect(goalTables(text)[0]?.header).toEqual(["Goal", "Status"])
  })
  it("recognizes a goals table by its specification links and leaves unrelated tables alone", () => {
    const headings = "## Goals\n\n| Specification | Status |\n| --- | --- |\n"
    expect(goalTables(headings + "| [One](../../goals/one/SPEC.md) | active |\n")).toHaveLength(1)
    expect(goalTables(headings + "| [Design](BRIEF.md) | draft |\n")).toHaveLength(0)
    expect(
      goalTables(Str.replace("## Goals", "### Goals")(headings) + "| [One](../../goals/one/SPEC.md) | active |\n")
    ).toHaveLength(1)
    expect(goalTables(headings + "| `[Example](../../goals/one/SPEC.md)` | draft |\n")).toHaveLength(0)
    expect(
      goalTables(
        "---\ntype: Exploration\ndescription: |\n  | Goal | Status |\n  | --- | --- |\n  | One | active |\n---\n"
      )
    ).toHaveLength(0)
  })
  it.effect("the published search excludes body examples and accepts quoted origins", () =>
    inTree(
      {
        [spec]: Str.replace("from: explorations/e", "from: 'explorations/e' # origin")(goal),
        "goals/other/SPEC.md":
          Str.replace("from: explorations/e", "from: explorations/other")(goal) +
          "\n```yaml\nfrom: explorations/e\n```\n"
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        const result = yield* repo.run("rg", ["-lUP", goalsSearch("explorations/e"), spec, "goals/other/SPEC.md"])
        expect(result.code).toBe(0)
        expect(Str.trim(result.stdout)).toBe(spec)
      })
    )
  )
  it.effect("moves each opening fact before removing its table, writes a receipt, and repeats without changes", () =>
    inTree(
      files,
      Effect.gen(function* () {
        yield* onMain()
        const repo = yield* Repo
        const original = yield* Layer.build(CorpusLive)
        const preview = yield* docsMigratePacketGoals(false).pipe(Effect.provideContext(original))
        expect(A.map(preview, (line) => line.text)).toContain(spec)
        const same = yield* repo.text(repo.join(repo.root, spec))
        expect(same).toBe(goal)
        yield* docsMigratePacketGoals(true).pipe(Effect.provideContext(original))
        const migrated = yield* repo.text(repo.join(repo.root, spec))
        expect(migrated).toContain("Opened from [its brief](../../explorations/e/BRIEF.md).")
        const readme = yield* repo.text(repo.join(repo.root, packet))
        const architecture = yield* repo.text(repo.join(repo.root, "explorations/ideal-architecture/README.md"))
        expect(architecture).toContain("next: its goals carry the work (see Goals below); the log stays binding")
        expect(readme).toContain("Keep this.")
        expect(readme).not.toContain("goals:")
        expect(readme).toContain("docs links explorations/e")
        const closed = yield* repo.exists(repo.join(repo.root, packetSweepHistory))
        expect(closed).toBe(true)
        const fresh = yield* Layer.build(CorpusLive)
        const repeated = yield* docsMigratePacketGoals(true).pipe(Effect.provideContext(fresh))
        expect(A.map(repeated, (line) => line.text)).toEqual(["docs migrate-packet-goals  0 documents changed"])
        yield* repo.write(repo.join(repo.root, packet), before)
        const stale = yield* Layer.build(CorpusLive)
        const check = yield* packetInverseCheck().pipe(Effect.provideContext(stale))
        expect(A.map(check.findings, (line) => line.text)).toHaveLength(1)
      })
    )
  )
  it.effect("refuses a duplicate or unplaceable row before changing its valid sibling", () =>
    inTree(
      R.set(files, "goals/other/SPEC.md", goal),
      Effect.gen(function* () {
        yield* onMain()
        const repo = yield* Repo
        for (const bad of [
          row,
          Str.replace("goals/g", "goals/gone")(row),
          Str.replace("BRIEF.md", "missing.md")(Str.replace("[g](../../goals/g", "[other](../../goals/other")(row)),
          Str.replace("[g]", "[elsewhere]")(row)
        ]) {
          yield* repo.write(repo.join(repo.root, packet), Str.replace(row, row + "\n" + bad)(before))
          const ctx = yield* Layer.build(CorpusLive)
          const refused = yield* Effect.isFailure(docsMigratePacketGoals(true).pipe(Effect.provideContext(ctx)))
          expect(refused).toBe(true)
          const unchanged = yield* repo.text(repo.join(repo.root, spec))
          expect(unchanged).toBe(goal)
        }
      })
    )
  )
})

const architecture = "explorations/ideal-architecture"
const opening = { packet: architecture, slug: "focus-and-friction", fact: "his request of 2026-11-26", source: true }

const openingFixture = (entry: typeof opening) => {
  const specPath = `goals/${entry.slug}/SPEC.md`
  const readmePath = `${entry.packet}/README.md`
  const originalSpec = Str.replace("from: explorations/e", `from: ${entry.packet}`)(goal)
  const readme = A.join(
    [
      "---",
      "type: Exploration",
      "---",
      "",
      "# Packet",
      "",
      "## Goals",
      "",
      header,
      `| [${entry.slug}](../../${specPath}) | ${entry.fact} | active |`,
      ""
    ],
    "\n"
  )
  const documents = {
    [specPath]: originalSpec,
    [readmePath]: readme,
    ...(entry.source ? R.singleton(architecture + "/DECISIONS.md", "---\ntype: Decisions\n---\n\n# Decisions\n") : {})
  }
  return { specPath, readmePath, originalSpec, readme, documents }
}

describe("a goal whose table records its opening without a link", () => {
  it.effect("moves the recorded fact and links the existing decision from the goal specification", () => {
    const fixture = openingFixture(opening)
    return inTree(
      fixture.documents,
      Effect.gen(function* () {
        yield* onMain()
        const repo = yield* Repo
        const corpus = yield* Layer.build(CorpusLive)
        yield* docsMigratePacketGoals(true).pipe(Effect.provideContext(corpus))
        const written = yield* repo.text(repo.join(repo.root, fixture.specPath))
        expect(written).toBe(
          fixture.originalSpec +
            "\nOpened from his request of 2026-11-26. [Opening record](../../explorations/ideal-architecture/DECISIONS.md).\n"
        )
      })
    )
  })

  it.effect.each([
    { reason: "another packet", entry: { ...opening, packet: "explorations/other" } },
    { reason: "an unknown goal", entry: { ...opening, slug: "other-goal" } },
    { reason: "a changed fact", entry: { ...opening, fact: "a different request" } },
    { reason: "a missing decision", entry: { ...opening, source: false } }
  ])("refuses $reason and preserves the table and specification", ({ entry }) => {
    const fixture = openingFixture(entry)
    return inTree(
      fixture.documents,
      Effect.gen(function* () {
        yield* onMain()
        const repo = yield* Repo
        const corpus = yield* Layer.build(CorpusLive)
        const failure = yield* docsMigratePacketGoals(true).pipe(Effect.provideContext(corpus), Effect.flip)
        expect(failure.message).toBe(fixture.readmePath + ": cannot place opening source for " + entry.slug)
        const readmeText = yield* repo.text(repo.join(repo.root, fixture.readmePath))
        const specText = yield* repo.text(repo.join(repo.root, fixture.specPath))
        expect(readmeText).toBe(fixture.readme)
        expect(specText).toBe(fixture.originalSpec)
      })
    )
  })
})

it.effect.each([
  { phase: "during migration", target: packet, initial: before },
  { phase: "before write", target: spec, initial: goal }
])("preserves a document that changes $phase and leaves the receipt unpublished", ({ phase, target, initial }) =>
  inTree(
    files,
    Effect.gen(function* () {
      yield* onMain()
      const repo = yield* Repo
      const fs = yield* FileSystem.FileSystem
      const corpus = yield* Layer.build(CorpusLive)
      const changed = initial + "\nAnother writer's change.\n"
      const realRoot = yield* fs.realPath(repo.root)
      const absolute = repo.join(realRoot, target)
      const intervene = fs.writeFileString(absolute, changed)
      const failure = yield* docsMigratePacketGoals(true).pipe(
        Effect.provideContext(corpus),
        Effect.provideService(FileSystem.FileSystem, {
          ...fs,
          readFile: (path) =>
            phase === "during migration" && path === absolute
              ? intervene.pipe(Effect.andThen(fs.readFile(path)))
              : fs.readFile(path),
          writeFileString: (path, data, options) => {
            const write = fs.writeFileString(path, data, options)
            return phase === "before write" ? write.pipe(Effect.andThen(intervene)) : write
          }
        }),
        Effect.flip
      )
      expect(failure.message).toBe(target + ": document changed " + phase + "; rerun")
      const kept = yield* repo.text(absolute)
      expect(kept).toBe(changed)
      const sibling = target === packet ? spec : packet
      const siblingText = yield* repo.text(repo.join(repo.root, sibling))
      expect(siblingText).toBe(target === packet ? goal : before)
      const receipt = yield* repo.exists(repo.join(repo.root, packetSweepHistory))
      expect(receipt).toBe(false)
    })
  )
)
