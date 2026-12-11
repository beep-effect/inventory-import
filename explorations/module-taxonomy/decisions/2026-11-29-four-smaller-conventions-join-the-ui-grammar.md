---
type: Decision
title: "four smaller conventions join the ui-grammar goal: props types, event props, test folders, words"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/eventPropsCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/internal/propsTypesCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/internal/wordsCode.ts
---

Raised by the reading of the UI packages made on 2026-11-29 for Benjamin's question on their consistency. Each was
found uneven and none is needed for the rest to work: 73
components type their props inline and about 21 name a type `XProps`; 36 `on<X>` prop names exist, and on
`ReviewRegion` `onState` and `onAct` take atoms, not functions; 9 of `packages/catalog/web`'s 45 test files are
named for a source file and 36 for a behaviour; the ending `...Words` covers about 15 tables, about 20 functions and
3 schemas. Asked by dialog as one question with any number of answers. He chose all four.

- Question: which of these smaller naming conventions should the same goal settle?
- Answer: all four.
  - Props types: an exported component's props are a named type `<Component>Props` in the same file.
  - Event props: a prop named `on<X>` is always a function; a prop that takes an atom is named for the atom. So
    `ReviewRegion`'s `onState` and `onAct` are renamed.
  - Test files follow the modules: a test sits in `test/<Module>/` beside the module it tests; its own name may
    still say the behaviour.
  - Words: `...Words` is a table of constants in a `.data.ts` file; a function that builds a sentence is named
    `...Sentence` and lives in a `.rules.ts` file.
- Rationale: each is a rule a law can read from names or paths, and each is renames and moves only.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: drop the rule from the law; the names may stay.
