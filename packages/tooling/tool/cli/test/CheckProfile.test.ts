/**
 * The one always-run list and the one documents table (goals/change-classification, step 1): what each holds, that
 * `check changed` takes a change to a tool pin or a patch as a change to every package, that only markdown in the
 * documents folders or at the root is a document, and that no other file of the commands keeps a list of its own.
 *
 * @packageDocumentation
 */
import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import {
  AlwaysRunPath,
  ChangeKind,
  ChangeProfile,
  DocumentsTable,
  alwaysRun,
  alwaysRunLabel,
  alwaysRunMatch,
  documents,
  installChanged,
  isDocument,
  isDocumentIn,
  runsEverything
} from "../src/commands/Check/CheckProfile.schema.ts"
import { Repo } from "../src/Repo.service.ts"

const label = (path: string) => O.getOrElse(O.map(alwaysRunMatch(path), alwaysRunLabel), () => "none")

describe("the always-run list", () => {
  it("holds a file by its exact path, a folder by what is under it, and a manifest in any folder", () => {
    expect(label("turbo.json")).toBe("turbo.json")
    expect(label("vendor/alchemy/a.tgz")).toBe("vendor/")
    expect(label("packages/catalog/domain/package.json")).toBe("a package.json")
    expect(label(".github/workflows/fallow.yml")).toBe(".github/workflows/")
    expect(label("packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts")).toBe(
      "packages/tooling/tool/cli/src/commands/Check/"
    )
  })
  it("holds nothing that only looks alike", () => {
    for (const path of ["docs/turbo.json", "vendorish/a", "packages/a/package.json5", "goals/x/PLAN.md"]) {
      expect(label(path), path).toBe("none")
    }
  })
  it("reads the root manifest as what every install reads, before the rule for every manifest", () => {
    expect(O.map(alwaysRunMatch("package.json"), (entry) => entry.kind)).toEqual(O.some("install"))
    expect(O.map(alwaysRunMatch("apps/inventory/package.json"), (entry) => entry.kind)).toEqual(O.some("rules"))
  })
  it("every folder entry ends with a slash, so a folder never holds a neighbour that starts alike", () => {
    for (const entry of A.filter(alwaysRun, AlwaysRunPath.guards.Folder)) {
      expect(Str.endsWith("/")(entry.path), entry.path).toBe(true)
    }
  })
})

describe("what check changed takes as a change to every package", () => {
  it("is each thing every install reads: the tool pins, bun's settings, a patch and a kept package among them", () => {
    for (const path of [
      "package.json",
      "bun.lock",
      "tsconfig.base.json",
      "turbo.json",
      ".bun-version",
      ".tool-versions",
      "bunfig.toml",
      "packages/patches/effect@4.1.7.patch",
      "vendor/alchemy/a.tgz"
    ]) {
      expect(installChanged([path]), path).toBe(true)
    }
  })
  it("is not what only decides a skip: turbo already selects a workspace by its own manifest", () => {
    expect(installChanged(["packages/review/package.json", ".github/workflows/ci.yml", "docs/ui.md"])).toBe(false)
    expect(installChanged([])).toBe(false)
  })
})

describe("what a document is", () => {
  it("is markdown under docs/, goals/ or explorations/, or at the root", () => {
    for (const path of ["docs/ui.md", "goals/ci-speed/PLAN.md", "explorations/README.md", "CLAUDE.md", "README.md"]) {
      expect(isDocument(path), path).toBe(true)
    }
  })
  it("is not markdown inside a package or an app, nor any other folder", () => {
    for (const path of ["packages/review/README.md", "apps/inventory/README.md", ".claude/agents/qa.md"]) {
      expect(isDocument(path), path).toBe(false)
    }
  })
  it("is not a code-shaped file in a documents folder, nor data a task reads", () => {
    for (const path of [
      "goals/x/census.ts",
      "explorations/erp-ontology/terms.yaml",
      "docs/tsconfig.json",
      "explorations/erp-ontology/q.rq",
      "docs/notes.mdx",
      "goals/x/README"
    ]) {
      expect(isDocument(path), path).toBe(false)
    }
  })
  it("is not a document a package task reads", () => {
    const table = DocumentsTable.make({ ...documents, readByTasks: ["docs/standards/idioms.md"] })
    expect(isDocumentIn(table)("docs/standards/idioms.md")).toBe(false)
    expect(isDocumentIn(table)("docs/standards/imports.md")).toBe(true)
  })
})

describe("a change's kind", () => {
  it("runs every job when it could not be read, touches the list or holds an unknown path, and only then", () => {
    const { Unreadable, Rules, Unknown, Documents, Code } = ChangeKind.cases
    expect(runsEverything(Unreadable.make({ why: "no merge base" }))).toBe(true)
    expect(runsEverything(Rules.make({ file: "bun.lock", entry: "bun.lock", kind: "install" }))).toBe(true)
    expect(runsEverything(Unknown.make({ file: "vitest.shared.ts" }))).toBe(true)
    expect(runsEverything(Documents.make({ files: 2 }))).toBe(false)
    expect(runsEverything(Code.make({ files: 2 }))).toBe(false)
  })
  it.effect("decodes a profile and refuses a job the workflows do not have", () =>
    Effect.gen(function* () {
      const profile = yield* S.encodeEffect(ChangeProfile)(
        ChangeProfile.make({
          job: "fold",
          change: ChangeKind.cases.Documents.make({ files: 1 }),
          run: false,
          sentence: "skips"
        })
      )
      expect(S.decodeOption(ChangeProfile)(profile).pipe(O.isSome)).toBe(true)
      expect(S.decodeUnknownOption(ChangeProfile)({ ...profile, job: "lint" }).pipe(O.isSome)).toBe(false)
    })
  )
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

layer(here)("on this repository", (it) => {
  it.effect("each file and folder on the list is here, so a renamed path never leaves the list silently", () =>
    Effect.gen(function* () {
      const repo = yield* Repo
      for (const entry of alwaysRun) {
        if (AlwaysRunPath.guards.Named(entry)) continue
        const found = yield* repo.exists(repo.join(repo.root, entry.path))
        expect(found, entry.path).toBe(true)
      }
    })
  )
  it.effect("the commands keep no list of their own", () =>
    Effect.gen(function* () {
      const repo = yield* Repo
      const folder = repo.join(repo.root, "packages/tooling/tool/cli/src/commands/Check")
      for (const name of ["CheckAffects.schema.ts", "CheckAffects.command.ts", "CheckChanged.command.ts"]) {
        const text = yield* repo.text(repo.join(folder, name))
        expect(Str.includes('"bun.lock"')(text), name).toBe(false)
        expect(Str.includes("CheckProfile.schema.ts")(text) || name === "CheckAffects.command.ts", name).toBe(true)
      }
    })
  )
})
