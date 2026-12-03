---
type: Decision
title: "the decision an unsafeAssert approval names must contain the file's path and the exact reason"
date: 2026-12-03
state: answered
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-03-an-unsafe-assert-approval-names-its-decision#an answered decision of any subject lets an entry in"
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Assertions.check.ts
superseded_by:
  - "explorations/identity/decisions/2026-12-03-the-one-claims-approval-names-its-file-and-reason#the identity decision gains a line"
---

Raised by the sceptic's review of the fix that
[an unsafeAssert approval names its decision](2026-12-03-an-unsafe-assert-approval-names-its-decision.md) asked for.
As built, the law took any tracked decision file with `state: answered`: an entry that cited an unrelated answered
decision passed, and so did one citing a decision file written in the same change by whoever added the entry. A
decision written in the same change has to keep working, since a decision file is written the moment Benjamin
answers, so the law cannot tell his answer from another file by when it was made. He was asked by dialog, with the
recommended option first, and chose it.

- Question: must the decision an approval names be about that approval?
- Answer: "Bind to file and reason (Recommended)". The cited decision's text must contain the path of the source
  file that holds the call and the exact reason string of the entry. An entry whose decision names neither, or only
  one, is refused with the sentence to add. The option also said that the identity decision
  ([annotate's one claim is an unsafeAssert](../../identity/decisions/2026-12-03-annotates-one-claim-is-an-unsafe-assert.md))
  gains a line naming `packages/foundation/modeling/identity-next/src/Identity.ts` and its reason word for word, in
  the pull request of the identity goal's step 1.
- Rationale: an answered decision serves only a file it names and a reason its text contains, and review reads the
  rest; a file made up to pass has to spell the claim out, where a reviewer reads it. Rejected: "Bind, and hold the
  count" (the decision would carry a number the law parses, one more format to keep) and "Keep it as built" (review
  alone catches a reused or self-written decision).
- Reverse: take the two comparisons out of the law; an answered decision of any subject lets an entry in again.
- Lands with: the pull request that fixes the assertion law.
