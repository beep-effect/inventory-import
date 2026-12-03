---
okf_version: "0.3"
---

# Decisions

The product decisions, in Benjamin's voice: one file a decision, named `<date>-<slug>.md`, with `type: Decision`,
`title`, `date` and `state` (`open`, `answered` or `superseded`) in its frontmatter. `bun run beep decisions list`
prints them under `decisions/`, beside every packet's; no list is kept here. The architecture decisions are in each
exploration's own `decisions/` folder.
