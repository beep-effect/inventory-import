import { assert, it } from "@effect/vitest"

import { GitHubTokenError } from "@beep/github-actions/GitHubToken"

it("an expired token explains its expiry and why later phases cannot mint a replacement", () => {
  const error = GitHubTokenError.make({ reason: "Expired", expiresAt: "2026-10-09T00:00:00Z" })
  assert.strictEqual(
    error.message,
    "The installation token persisted by an earlier phase expired at 2026-10-09T00:00:00Z. An installation token lives about an hour and no later phase can re-mint one, so a long-running phase must provision its own."
  )
})
