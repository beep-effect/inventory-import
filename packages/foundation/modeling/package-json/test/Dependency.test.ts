import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as O from "effect/Option"

import { Dependency, isUnresolvedDependency } from "@beep/package-json/Dependency"

describe("Dependency protocol getters", () => {
  it("classifies a range specifier", () => {
    const dep = Dependency.make({ name: "lodash", specifier: "^4.0.0", kind: "Prod" })
    assert.isTrue(dep.isRange)
    assert.isFalse(dep.isWorkspace)
    assert.isFalse(dep.isUnresolved)
    assertSome(dep.protocol, "range")
    assertSome(dep.range, O.getOrThrow(dep.range))
  })

  it("classifies workspace/catalog as unresolved", () => {
    const ws = Dependency.make({ name: "lib", specifier: "workspace:*", kind: "Prod" })
    assert.isTrue(ws.isWorkspace)
    assert.isTrue(ws.isUnresolved)
    assert.isTrue(isUnresolvedDependency(ws))
    const cat = Dependency.make({ name: "effect", specifier: "catalog:", kind: "Dev" })
    assert.isTrue(cat.isCatalog)
    assert.isTrue(cat.isUnresolved)
  })

  it("classifies git, local and tag specifiers", () => {
    assert.isTrue(Dependency.make({ name: "a", specifier: "github:u/r", kind: "Prod" }).isGit)
    assert.isTrue(Dependency.make({ name: "a", specifier: "file:../x", kind: "Prod" }).isLocal)
    assert.isTrue(Dependency.make({ name: "a", specifier: "link:../x", kind: "Prod" }).isLink)
    assert.isTrue(Dependency.make({ name: "a", specifier: "portal:../x", kind: "Prod" }).isPortal)
    assert.isTrue(Dependency.make({ name: "a", specifier: "latest", kind: "Prod" }).isTag)
  })

  it("empty specifier has no protocol", () => {
    const dep = Dependency.make({ name: "a", specifier: "", kind: "Prod" })
    assertNone(dep.protocol)
  })

  it("peer dependencies carry isOptional", () => {
    const peer = Dependency.make({ name: "effect", specifier: "^3.0.0", kind: "Peer", isOptional: true })
    assert.strictEqual(peer.kind, "Peer")
    assert.isTrue(peer.isOptional)
  })
})
