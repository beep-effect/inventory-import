---
status: open
started: 2026-12-03
template: probe
libraries: 
---

# ts-morph-probe

Can ts-morph 28 (TypeScript 6) read this TypeScript 7 workspace: exports, JSDoc, overloads and the symbol of each {@link}?

## What was tried

`TsMorphProbe.ts` opens each package's TypeScript project (and the projects it references) with ts-morph 28.0.0 and
reads every own `src` file, the kit's hashed files left out: exports, doc blocks, call signatures, exported duals,
links read to their declaration (through `getAliasedSymbol` for an imported name) and the checker's errors.
`test/NodeFormat.test.ts` reads the module format TypeScript 6 gives a file. Both tests fail on what they claim: a file
that fails, a dual with one signature, an unexpected unresolved name, an imported link not read to its declaration,
a file of an ES module package that is not read as an ES module.

## What was found

All 1,540 files load and are read, none fails; 435 of 435 exported duals have two or more signatures; 170 of 171
links are read to a declaration, 5 of them through an import alias to another file (the 171st is a URL in `@see`).
The only errors were 10 TS1470 on 9 files, since ts-morph 28 gave no file a module format. ts-morph 29.1.0 takes the
format from the nearest `package.json`: the CLI's files are read as ES modules, and `Hook.task.ts`, the one of the nine
in the CLI, has no TS1470. Written up in `explorations/documentation/research/13-ts-morph-on-this-project.md`. It ends
when the extractor of doc-standard step 4 is built.
