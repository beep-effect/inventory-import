---
name: select-paths-with-path-filter
subject: "Selecting files by a combination of include and exclude patterns."
requirement: "Use PathFilter for a root-relative filesystem selection when the patterns make the policy easier to read or share."
applicability: "Owned TypeScript operating on filesystem paths. Keep simple suffix tests and short fixed predicates when clearer. Preserve root, dots, subtree behavior and literal path segments."
purpose: "Put the selection policy in one place and keep traversal behavior predictable."
---

Selecting Markdown under docs while excluding its qa and session folders is a path policy. Match paths relative to docs, and set dot explicitly when the original selection included hidden files.
