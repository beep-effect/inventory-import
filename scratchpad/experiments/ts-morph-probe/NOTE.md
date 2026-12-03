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
links and the checker's errors. `NodeFormat.test.ts` reads the module format TypeScript 6 gives a file.

## What was found

All 1,539 files load and are read, none fails; 435 of 435 exported duals have two or more signatures; 170 of 171
links resolve (the 171st is a URL in `@see`). The only errors are 10 TS1470 on 9 files, since ts-morph gives no file
a module format. Written up in `explorations/documentation/research/13-ts-morph-on-this-project.md`. It ends when
the extractor of doc-standard step 4 is built.
