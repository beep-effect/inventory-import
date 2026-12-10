import { assert, describe, it } from "@effect/vitest"
import * as Result from "effect/Result"

import { CachingPackageManager, PackageManagerCache } from "@beep/npm-spec/PackageManagerCache"

const HOME = "/srv/ci"
const WIN_HOME = "D:\\Profile\\ci"

const dir = (manager: CachingPackageManager, platform: string, home: string = HOME): string =>
  PackageManagerCache.defaultDirectory(manager, { platform, home })

describe("PackageManagerCache facts table pinned cell by cell", () => {
  it("names the five rows — the yarn pair split because the majors disagree", () => {
    assert.deepStrictEqual([...CachingPackageManager.literals], ["npm", "pnpm", "yarn-classic", "yarn-berry", "bun"])
    assert.strictEqual(PackageManagerCache.Manager, CachingPackageManager)
  })

  it("pins the npm row: ~/.npm on Posix, LocalAppData npm-cache on Windows", () => {
    assert.strictEqual(dir("npm", "linux"), "/srv/ci/.npm")
    assert.strictEqual(dir("npm", "darwin"), "/srv/ci/.npm")
    assert.strictEqual(dir("npm", "win32", WIN_HOME), "D:\\Profile\\ci\\AppData\\Local\\npm-cache")
  })

  it("pins the pnpm row: the storeDir default chain, and macOS is NOT the Linux path", () => {
    assert.strictEqual(dir("pnpm", "linux"), "/srv/ci/.local/share/pnpm/store")
    assert.strictEqual(dir("pnpm", "darwin"), "/srv/ci/Library/pnpm/store")
    assert.strictEqual(dir("pnpm", "win32", WIN_HOME), "D:\\Profile\\ci\\AppData\\Local\\pnpm\\store")
  })

  it("pins the yarn-classic row: v1's user-dirs cache locations", () => {
    assert.strictEqual(dir("yarn-classic", "linux"), "/srv/ci/.cache/yarn")
    assert.strictEqual(dir("yarn-classic", "darwin"), "/srv/ci/Library/Caches/Yarn")
    assert.strictEqual(dir("yarn-classic", "win32", WIN_HOME), "D:\\Profile\\ci\\AppData\\Local\\Yarn\\Cache")
  })

  it("pins the yarn-berry row: the global folder's cache, one path for all of Posix", () => {
    assert.strictEqual(dir("yarn-berry", "linux"), "/srv/ci/.yarn/berry/cache")
    assert.strictEqual(dir("yarn-berry", "darwin"), "/srv/ci/.yarn/berry/cache")
    assert.strictEqual(dir("yarn-berry", "win32", WIN_HOME), "D:\\Profile\\ci\\AppData\\Local\\Yarn\\Berry\\cache")
  })

  it("pins the bun row: under the user profile on every platform, never AppData", () => {
    assert.strictEqual(dir("bun", "linux"), "/srv/ci/.bun/install/cache")
    assert.strictEqual(dir("bun", "darwin"), "/srv/ci/.bun/install/cache")
    assert.strictEqual(dir("bun", "win32", WIN_HOME), "D:\\Profile\\ci\\.bun\\install\\cache")
  })

  it("sends an unrecognized platform to the Linux/XDG family rather than refusing", () => {
    assert.strictEqual(dir("npm", "freebsd"), "/srv/ci/.npm")
    assert.strictEqual(dir("pnpm", "openbsd"), "/srv/ci/.local/share/pnpm/store")
  })

  it("the manager literal schema decodes its rows and refuses a bare `yarn`", () => {
    assert.strictEqual(Result.getOrThrow(CachingPackageManager.decodeResult("yarn-berry")), "yarn-berry")
    assert.throws(() => Result.getOrThrow(CachingPackageManager.decodeUnknownResult("yarn")))
  })
})
