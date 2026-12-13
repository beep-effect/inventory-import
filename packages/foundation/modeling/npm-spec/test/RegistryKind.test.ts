import { assert, describe, it } from "@effect/vitest"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"

import { classifyRegistry, registryDisplayName, registryHost, registryShortLabel } from "@beep/npm-spec/RegistryKind"

describe("classifyRegistry", () => {
  it("classifies the public npm registry, with or without a scheme or path", () => {
    assert.strictEqual(classifyRegistry("https://registry.npmjs.org"), "Npm")
    assert.strictEqual(classifyRegistry("https://registry.npmjs.org/"), "Npm")
    assert.strictEqual(classifyRegistry("registry.npmjs.org/"), "Npm")
    assert.strictEqual(classifyRegistry("https://npmjs.org"), "Npm")
  })

  it("classifies GitHub Packages and JSR", () => {
    assert.strictEqual(classifyRegistry("https://npm.pkg.github.com"), "GithubPackages")
    assert.strictEqual(classifyRegistry("https://jsr.io"), "Jsr")
  })

  it("classifies anything else as Custom", () => {
    assert.strictEqual(classifyRegistry("https://artifactory.example.com/api/npm/repo"), "Custom")
    assert.strictEqual(classifyRegistry("https://verdaccio.internal:4873"), "Custom")
  })

  it("treats an absent registry as Npm — no registry configured means the default", () => {
    assert.strictEqual(classifyRegistry(undefined), "Npm")
    assert.strictEqual(classifyRegistry(""), "Npm")
  })

  it("does NOT match a lookalike domain", () => {
    assert.strictEqual(classifyRegistry("https://evil-npmjs.org"), "Custom")
    assert.strictEqual(classifyRegistry("https://notnpmjs.org/"), "Custom")
    assert.strictEqual(classifyRegistry("https://npmjs.org.attacker.test"), "Custom")
  })

  it("matches genuine subdomains", () => {
    assert.strictEqual(classifyRegistry("https://registry.npmjs.org"), "Npm")
    assert.strictEqual(classifyRegistry("https://mirror.jsr.io"), "Jsr")
  })

  it("is case-insensitive on the host", () => {
    assert.strictEqual(classifyRegistry("https://REGISTRY.NPMJS.ORG"), "Npm")
  })

  it("classifies an unparseable value as Custom rather than throwing", () => {
    assert.strictEqual(classifyRegistry("::::"), "Custom")
  })
})

describe("registryHost", () => {
  it("answers the host, port included, because a custom registry on a port must stay distinguishable", () => {
    assert.strictEqual(registryHost("https://registry.example.test:4873/"), "registry.example.test:4873")
  })

  it.live(
    "stays linear on a pathological path, with no regex backtracking",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const pathological = `evil.test/${Str.repeat(20000)("/")}`
      const started = yield* Clock.currentTimeMillis
      assert.strictEqual(registryHost(pathological), "evil.test")
      assert.isBelow((yield* Clock.currentTimeMillis) - started, 250)
    })
  )

  it("strips the scheme and path from a value that does not parse as a URL", () => {
    assert.strictEqual(registryHost("registry.example.test/some/path"), "registry.example.test")
  })
})

describe("the label projections", () => {
  it("collapses the well-known registries to their short names", () => {
    assert.strictEqual(registryShortLabel("https://registry.npmjs.org"), "npm")
    assert.strictEqual(registryShortLabel("https://npm.pkg.github.com"), "github")
    assert.strictEqual(registryShortLabel("https://jsr.io"), "jsr")
  })

  it("spells the well-known registries out as display names", () => {
    assert.strictEqual(registryDisplayName("https://registry.npmjs.org"), "npm")
    assert.strictEqual(registryDisplayName("https://npm.pkg.github.com"), "GitHub Packages")
    assert.strictEqual(registryDisplayName("https://jsr.io"), "JSR")
  })

  it("falls back to the host for a custom registry", () => {
    assert.strictEqual(registryShortLabel("https://registry.example.test"), "registry.example.test")
    assert.strictEqual(registryDisplayName("https://registry.example.test"), "registry.example.test")
  })

  it("treats an absent or empty registry as the public npm registry", () => {
    assert.strictEqual(registryDisplayName(undefined), "npm")
    assert.strictEqual(registryDisplayName(null), "npm")
    assert.strictEqual(registryDisplayName(""), "npm")
    assert.strictEqual(registryShortLabel(""), "npm")
  })

  it("does not label a look-alike host as a well-known registry", () => {
    assert.strictEqual(registryShortLabel("https://evil-npmjs.org"), "evil-npmjs.org")
    assert.strictEqual(registryDisplayName("https://evil-npmjs.org"), "evil-npmjs.org")
  })
})
