---
type: Decision
title: "formatter options: what oxfmt does beyond import order"
date: 2026-11-29
state: answered
---

I asked which oxfmt options would make the code easier to read. The agent and GPT-6.2 Astra each tried every option
of oxfmt 0.80.0 that `.oxfmtrc.json` does not set, on copies of main at `a9299bb1` (1,569 files, all clean before).
Import order was not asked again: it is IM-1, and pull request #192 adopts it. Four questions. I chose; the agent
recommended the same each time. Astra recommended the same on three and against on the Tailwind one.

- Where do wrapped operators start the line (`experimentalOperatorPosition: "start"`)? Options: "Rules files only
  (Recommended)"; "Everywhere"; "Nowhere". Answer: an override for `packages/**/domain/src/**/*.rules.ts` and
  `packages/**/domain/src/**/*.transition.ts`, 16 files, where a wrapped condition is a business rule and a leading
  `&&` or `||` says what each clause is. Everywhere was 201 files, most of them concatenated description strings, and
  Astra saw a domain-wide rewrite break 13 exact-text mutation targets; the scoped one broke none. The option is
  experimental, so its output is looked at again in each pull request that upgrades oxfmt.
- Does oxfmt sort Tailwind class names (`sortTailwindcss`)? Options: "On, as a guard (Recommended)"; "Skip it".
  Answer: on, with the theme stylesheet named (`packages/ui/src/theme.css` today) and `cn` and `cva` as functions.
  With the theme named, none of our own files change; the nine copied registry components that would are ignored as
  copied code. From then on `format:check` holds the order of every new class string. Astra recommended skipping it:
  no visible change, a slower format run (about 1.1 s in the agent's trial) and a path to the theme to keep right.
- Are the scripts of each `package.json` sorted by name (`sortPackageJson.sortScripts`)? Options: "Sort them
  (Recommended)"; "Leave the order". Answer: sorted, five files, keys and values unchanged, so a command sits beside
  its `:check` and `:fix`. The root's grouping by hand is given up.
- Does oxfmt format doc comments (`jsdoc`)? Options: "Leave it off (Recommended)"; "Trial on one package"; "Turn it
  on". Answer: off. It changed 913 files, capitalised tag values (`@category constructors` to `Constructors`) and
  joined separately indented command examples into one paragraph, on its most conservative settings too (401 files).
  ID-2's law goes on holding the module header. Asked again only when an oxfmt version keeps examples as written.

Not adopted, by the same trials and without a question, since both recommended against: `objectWrap: "collapse"` (434
files; a schema's fields on one line), `singleAttributePerLine` (120), `bracketSameLine` (89), `quoteProps:
"consistent"` (45), `arrowParens: "avoid"` (785), a narrower `printWidth` and `trailingComma: "all"`.

Order: #192 first, with its exact oxfmt pin; then each option in its own pull request from main, nothing else in it.

Reverse: remove the key from `.oxfmtrc.json` and run `bun run format`; no code depends on any of the three.
