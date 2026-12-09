---
type: Decision
title: "A read rule lists the tags it allows"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "List the allowed tags"
  - "Check the commands first"
  - "Keep refusing by fields"
recommended: "List the allowed tags"
answer: "List the allowed tags"
---

# A read rule lists the tags it allows

I chose; the agent recommended the same.

The own-app re-walk after the sign-in change (`goals/app-mapping-tools/history/2026-12-05-trial-7.md`) found that the
member route's rule is a `Read` that lists `body.tag` as a field with no list of values. The guard refused the
messy sample's `DecideGroup` save only because its payload fields were unlisted. A command of that route whose fields
were all listed would pass as a read, even from the sign-in browser.

- **The schema.** A rule may carry an optional allow-list: a discriminator path and the values it allows. It is not
  tied to the word "tag": the same field says which operation names or types a GraphQL endpoint allows, reusing the
  existing GraphQL operation matching where that covers it. The Target schema refuses an allow-list on a rule that
  names no discriminator path.
- **The guard.** On a rule with an allow-list, a request whose discriminator is missing, or holds a value outside the
  list, is refused, and the refusal names the path and the value. It fails closed.
- **The own-app targets.** Both list the member route's query tags only.
- **Attack cases.** A command tag sent with only listed fields is refused, from the sign-in browser too. A query tag
  passes. A missing tag is refused. Each case fails with the guard's check taken out.

Then the re-walk finishes as briefed, and both are recorded in the trial record.

No earlier decision lets a read rule pass any tag, so this one supersedes none.
