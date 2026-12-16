import { assert, describe, it } from "@effect/vitest"

import { GitCommand } from "@beep/git/GitCommand"

describe("GitCommand coverage", () => {
  it("the static command container remains constructible to JavaScript reflection", () => {
    const container: object = Reflect.construct(GitCommand, [])
    assert.strictEqual(Reflect.getPrototypeOf(container), GitCommand.prototype)
    assert.deepStrictEqual(GitCommand.show("HEAD", "file").command.args, ["show", "HEAD:file"])
  })
})
