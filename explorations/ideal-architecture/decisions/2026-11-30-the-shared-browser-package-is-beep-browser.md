---
type: Decision
title: "the shared browser package is @beep/browser"
date: 2026-11-30
state: answered
---

[Shared browser code lives in one foundation package](2026-11-29-shared-browser-code-lives-in-one-foundation-package.md),
made by [create-package's foundation kind browser](2026-11-29-create-package-offers-a-foundation-kind-browser.md) in
`packages/foundation/browser/<name>` as `@beep/<name>`; its name was the goal's to propose, with `@beep/page` as the
sketch. Asked by dialog on 2026-11-30 with `@beep/page` first; he answered "I'm not sure I like that what do you
think?". The agent's view, given in a second dialog: "page" already means a screen in this app (`ItemsPage`,
`AppPage`, `pages/`); `@beep/dom` says too little, since the package also holds storage, the page-wide runtime and
`perKey`; what it is, is the browser's APIs as calls that answer an Option or an Effect, which is what a
`.browser.ts` file holds; beep-effect names its foundation packages with one short noun. He chose the option the
agent then recommended.

- Question: what is the shared browser package called?
- Answer: "@beep/browser (Recommended)": `packages/foundation/browser/browser`. The same word as the kind and the
  file ending. The cost is a repeat: the folder says browser twice, and an import reads
  `@beep/browser/Storage.browser`.
- Rationale: named for the environment, nothing new to learn. Rejected: `@beep/platform-browser` (mirrors Effect's
  `@effect/platform-browser`, longer, and may suggest it wraps that package); `@beep/page` (the clash with a
  screen); `@beep/dom`.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 7.
- Reverse: rename the package before another package imports it; after, every import line follows.
