---
type: Decision
title: "The documentation site reads only the modules it publishes"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Only what it publishes"
  - "The laws' own reading"
  - "Everything, on more runners"
recommended: "Only what it publishes"
answer: "Only what it publishes"
decides: goals/five-minute-jobs
---

# The documentation site reads only what it publishes

## Question

The site's job takes about eight minutes, because it reads all 120 packages before it builds the pages it publishes.
What should it read?

## Answer

Benjamin chose "Only what it publishes"; the agent recommended the same.

The site keeps its own job and its own reading, of the public modules alone. On 6 pages, 12 links to private modules
print as plain text. A link that is truly broken is still refused by the documentation laws, which read every package.

## Options

- **Only what it publishes.** Predicted at about 200 seconds on one runner. Site deploys and previews get faster too.
- **The laws' own reading.** The packages are read once a run and the site's job falls to about 120 seconds, but it
  waits for the laws and for a second runner, and a failed reading stops the build.
- **Everything, on more runners.** The pages stay exactly as they are, for at least one more runner on every run.

## Reversing it

Give the site's model every module again. The pages are built from whatever the model holds.
