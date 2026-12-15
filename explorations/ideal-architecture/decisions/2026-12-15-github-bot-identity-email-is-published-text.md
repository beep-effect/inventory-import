---
type: Decision
title: "github's BotIdentity email is published text, an SF-2 exception"
date: 2026-12-15
state: answered
decides: goals/knowledge-substrate-ports#6
chose: benjamin
asked: dialog
options:
  - "Add the exception"
  - "Redact the field"
recommended: "Add the exception"
answer: "Add the exception"
---

# github's BotIdentity email is published text, an SF-2 exception

I chose; the agent recommended the same.

## Question

Wave C, github: `BotIdentity.email` in `src/GitHubApp.service.ts` holds a bot's public no-reply commit address, such
as `41898282+github-actions[bot]@users.noreply.github.com`, and writes the `Signed-off-by: name <email>` line. The
SF-2 law (`schema-types:check`) redacts every schema field named `email`, and its list already excuses the
package.json author emails and the SBOM contact email as published text. Add a fourth entry, or redact the field?

## Answer

Add the exception. The SF-2 list gains one place for `packages/drivers/github/src/GitHubApp.service.ts`, with the
reason that GitHub's public bot no-reply address is published commit metadata, not a credential. `BotIdentity` and
its sign-off line stay as upstream has them.
