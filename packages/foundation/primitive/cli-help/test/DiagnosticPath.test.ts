import { describe, expect, it } from "@effect/vitest"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"

describe("diagnostic paths", () => {
  it("names the file under the repository independently of where the command started", () => {
    const file = import.meta.filename
    expect(diagnosticPath({ text: file, file })).toBe(
      "./packages/foundation/primitive/cli-help/test/DiagnosticPath.test.ts"
    )
  })

  it("rewrites each copy of the home prefix and preserves another folder with a similar name", () => {
    const home = "/synthetic/home with $ and [brackets]"
    const file = home + "/certificate.pem"
    const sibling = home + ".backup/key"
    expect(diagnosticPath({ text: `${file} was unreadable (open '${file}'). See ${sibling}.`, file, home })).toBe(
      `~/certificate.pem was unreadable (open '~/certificate.pem'). See ${sibling}.`
    )
  })
})
