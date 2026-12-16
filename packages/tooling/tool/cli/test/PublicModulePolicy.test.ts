/**
 * Exercises the pure public-module planner on exact exports, kind patterns and explicit denials.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Str from "effect/String"

import { planPublicModule } from "../src/commands/CreatePackage/PublicModule.rules.ts"

const library = {
  directory: "packages/foundation/capability/config-file",
  manifest: `{
  "name": "@beep/config-file",
  "exports": {
    "./Legacy": {"types":"./src/Legacy.ts","default":"./src/Legacy.ts"}
  },
  "bin": {"original":"./src/Legacy.ts"},
  "unknown": 9007199254740993,
  "beep": {"family":"foundation","kind":"capability"}
}
`,
  source: "src/ConfigSnapshot.ts",
  files: ["src/ConfigSnapshot.ts", "src/Legacy.ts"],
  consumers: []
}

const domain = {
  directory: "packages/access/domain",
  manifest:
    '{"name":"@inventory/access-domain","exports":{"./*.rules":"./src/*.rules.ts"},"beep":{"family":"context","layer":"domain"}}',
  source: "src/People/Invite.rules.ts",
  files: ["src/People/Invite.rules.ts"],
  consumers: []
}

const web = {
  directory: "packages/access/web",
  manifest:
    '{"name":"@inventory/access-web","beep":{"family":"context","layer":"web","modules":["Existing"]},"exports":{"./package.json":"./package.json"}}',
  source: "src/People/Invite.rules.ts",
  files: [
    "src/People/Invite.rules.ts",
    "src/Existing/Zebra.rules.ts",
    "src/Existing/Apple.rules.ts",
    "src/Existing/internal/private.rules.ts",
    "src/internal/identity.ts"
  ],
  consumers: ["@inventory/access-web/People/Invite.rules"]
}

describe("public module policy", () => {
  it("appends one exact key while preserving authored conditions and unknown fields byte for byte", () => {
    expect(planPublicModule(library)).toEqual({
      manifest: Str.replace(
        '    "./Legacy": {"types":"./src/Legacy.ts","default":"./src/Legacy.ts"}',
        '    "./Legacy": {"types":"./src/Legacy.ts","default":"./src/Legacy.ts"},\n    "./ConfigSnapshot": "./src/ConfigSnapshot.ts"'
      )(library.manifest),
      specifier: "@beep/config-file/ConfigSnapshot",
      extras: []
    })
  })

  it("reuses a conditional alias or an existing domain pattern without rewriting the manifest", () => {
    expect(planPublicModule({ ...library, source: "src/Legacy.ts" })).toEqual({
      manifest: library.manifest,
      specifier: "@beep/config-file/Legacy",
      extras: []
    })
    expect(planPublicModule(domain)).toEqual({
      manifest: domain.manifest,
      specifier: "@inventory/access-domain/People/Invite.rules",
      extras: []
    })
  })

  it("reports the complete sorted widening set and closes each internal folder", () => {
    const plan = planPublicModule(web)
    expect(plan).toEqual({
      manifest:
        '{"name":"@inventory/access-web","beep":{"family":"context","layer":"web","modules":["Existing", "People"]},"exports":{"./package.json":"./package.json", "./*.rules": "./src/*.rules.ts", "./Existing/internal/*": null, "./internal/*": null}}',
      specifier: "@inventory/access-web/People/Invite.rules",
      extras: ["src/Existing/Apple.rules.ts", "src/Existing/Zebra.rules.ts"]
    })
    if ("manifest" in plan) {
      expect(planPublicModule({ ...web, manifest: plan.manifest, consumers: [] })).toEqual({
        manifest: plan.manifest,
        specifier: plan.specifier,
        extras: []
      })
    }
  })

  it("requires a concrete consumer of a reachable file for a new UI pattern", () => {
    expect(planPublicModule({ ...web, consumers: ["@inventory/access-web/People/Missing.rules"] })).toHaveProperty(
      "error",
      expect.stringContaining("concrete import")
    )
    expect(
      planPublicModule({ ...web, consumers: ["@inventory/access-web/Existing/internal/private.rules"] })
    ).toHaveProperty("error", expect.stringContaining("concrete import"))
    expect(planPublicModule({ ...web, consumers: ["@inventory/access-web/Existing/Apple.rules"] })).toHaveProperty(
      "extras",
      ["src/Existing/Apple.rules.ts", "src/Existing/Zebra.rules.ts"]
    )
  })

  it("honors exact and nested denials when measuring or requesting exposure", () => {
    const manifest = Str.replace(
      '"./package.json":"./package.json"',
      '"./package.json":"./package.json","./Existing/*":null'
    )(web.manifest)
    expect(planPublicModule({ ...web, manifest })).toHaveProperty("extras", [])
    expect(planPublicModule({ ...web, manifest, source: "src/Existing/Apple.rules.ts" })).toHaveProperty(
      "error",
      expect.stringContaining("already controls")
    )
    const broadDenial = Str.replace(
      '"./package.json":"./package.json"',
      '"./package.json":"./package.json","./*":null'
    )(web.manifest)
    expect(planPublicModule({ ...web, manifest: broadDenial })).toHaveProperty("error")
  })

  it("rejects forbidden kinds, traversals, internal files and index exports", () => {
    for (const source of ["src/../Invite.rules.ts", "src/People/internal/Invite.rules.ts", "src/index.ts"]) {
      expect(planPublicModule({ ...domain, source, files: [source] })).toHaveProperty("error")
    }
    const source = "src/People/Invite.form.ts"
    expect(
      planPublicModule({ ...web, source, files: [source], consumers: ["@inventory/access-web/People/Invite.form"] })
    ).toHaveProperty("error", expect.stringContaining("cannot open"))
  })

  it("protects existing aliases and refuses stale keys and suffix collisions", () => {
    expect(planPublicModule({ ...library, files: [library.source] })).toHaveProperty(
      "error",
      expect.stringContaining("Stale export key")
    )
    expect(planPublicModule({ ...library, files: [...library.files, "src/ConfigSnapshot.schema.ts"] })).toHaveProperty(
      "error",
      expect.stringContaining("ambiguous alias")
    )
    expect(
      planPublicModule({
        ...library,
        manifest: Str.replace('"./Legacy":', '"./Other":"./src/Legacy.ts","./Legacy":')(library.manifest),
        source: "src/Legacy.ts"
      })
    ).toHaveProperty("error", expect.stringContaining("ambiguous aliases"))
    expect(
      planPublicModule({
        ...library,
        manifest: Str.replace('"./Legacy":', '"./ConfigSnapshot":"./src/Legacy.ts","./Legacy":')(library.manifest)
      })
    ).toHaveProperty("error", expect.stringContaining("already has a different target"))
  })
})
