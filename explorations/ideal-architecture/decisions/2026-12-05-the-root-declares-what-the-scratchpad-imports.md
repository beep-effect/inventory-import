---
type: Decision
title: "The root declares what the scratchpad imports"
date: 2026-12-05
state: superseded
chose: benjamin
asked: dialog
options:
  - "Root declares them"
  - "Scratchpad is a workspace"
  - "Ignore those names globally"
recommended: "Root declares them"
answer: "Root declares them"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-05-fallow-reads-the-scratchpad-as-its-own-workspace"
---

I was asked how the scratchpad meets Fallow's unlisted-dependency rule, now that Fallow reads the experiments as it
reads a package. Experiments imported 15 packages and libraries that no manifest declared (`@beep/locale` in ten
places, `@beep/browser`, `@inventory/ui`, `react`, `@effect/vitest`, `@alchemy.run/domain` among them). Fallow reads
the scratchpad against the root's package.json, and its per-folder override cannot turn the rule off there.

I chose that the root's package.json declares each package and library an experiment imports, as `workspace:*`,
`catalog:` or the version a package pins, since the root's install is what provides them; the agent recommended the
same. The scratchpad stays no workspace, and its own package.json still holds only the libraries no root entry has.
When an experiment ends, a root entry that only it used goes in the same change, and Fallow names one left behind as
unused. Rejected: making the scratchpad a workspace that declares its own (it reverses the 2026-11-22 rules that it is
no workspace and never declares a library the root has); and ignoring those names in Fallow everywhere, which would
stop it catching a package that forgets one of them.
