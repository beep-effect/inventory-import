---
type: History
title: "knowledge-substrate-ports, the census at planning"
description: The thirty-six packages measured at beep-effect 4ea81404b8e when the goal was planned, with their wave, size, workspace imports and npm dependencies.
---

# The census at planning

This census was measured on 2026-12-09 against beep-effect at `4ea81404b8e`. It reads each package's
`package.json` dependencies and peer dependencies and counts the lines of its `src` and `test` TypeScript. It is a
starting point. Step 2's census lists every file.

The closure of everything the brief names comes to fifty-six beep-effect packages. Twenty are not listed below:

- Already here: `@beep/schema`, `@beep/utils` and the redesigned `@beep/identity`.
- Ported by `goals/modeling-ports`: rdf, jsonc, jsonl, semver, glob, npm-spec, sbom, github-commands, toml, yaml,
  spdx, text, package-json and the rest of its twenty. `text` is partly listed here, under wave A.
- Kept out by decision: beep-effect's `@beep/observability`, `@beep/colors`, `@beep/runtime-env` and `@beep/data`.

| Wave | Package | Upstream path | Source lines | Test lines | Source files | Workspace imports | npm dependencies |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| A | `text` | `packages/foundation/modeling/text` | 3908 | 2878 | 16 | identity, jsonc, schema | - |
| A | `annotation` | `packages/foundation/modeling/annotation` | 3840 | 3410 | 11 | identity, jsonc, rdf, schema, text | - |
| A | `epistemics` | `packages/foundation/modeling/epistemics` | 8342 | 4151 | 44 | annotation, identity, jsonc, rdf, schema, text, utils | @noble/hashes |
| B | `file-processing` | `packages/foundation/capability/file-processing` | 6242 | 1628 | 36 | identity, schema, text, utils | - |
| B | `mcp-kit` | `packages/foundation/capability/mcp-kit` | 4818 | 2311 | 13 | identity, schema | - |
| B | `walker` | `packages/foundation/capability/walker` | 1701 | 2219 | 6 | glob, identity, schema | - |
| B | `semantic-web` | `packages/foundation/capability/semantic-web` | 1986 | 860 | 8 | identity, rdf, schema, utils | - |
| B | `nlp-processing` | `packages/foundation/capability/nlp-processing` | 16505 | 3395 | 63 | identity, jsonc, observability, schema, text, utils | - |
| B | `langextract` | `packages/foundation/capability/langextract` | 5571 | 2728 | 28 | annotation, identity, jsonc, schema, text, utils | - |
| B | `config-file` | `packages/foundation/capability/config-file` | 4385 | 6159 | 15 | identity, jsonc, schema, toml, utils, walker, yaml | - |
| B | `xdg` | `packages/foundation/capability/xdg` | 1783 | 1947 | 7 | config-file, identity, schema, utils, walker | - |
| C | `commands` | `packages/drivers/commands` | 4303 | 3588 | 9 | identity, schema, utils | - |
| C | `exiftool` | `packages/drivers/exiftool` | 2269 | 970 | 5 | commands, identity, schema, utils | - |
| C | `github` | `packages/drivers/github` | 17543 | 16382 | 36 | identity, schema, semver, utils | @noble/hashes, @octokit/core, @octokit/plugin-paginate-rest, @octokit/types, tweetnacl, universal-github-app-jwt |
| C | `libpff` | `packages/drivers/libpff` | 3334 | 2409 | 7 | file-processing, identity, schema, utils | - |
| C | `n3` | `packages/drivers/n3` | 489 | 207 | 3 | identity, rdf, schema, utils | n3 |
| C | `wink` | `packages/drivers/wink` | 6075 | 1402 | 21 | identity, nlp-processing, observability, schema, text, utils | wink-eng-lite-web-model, wink-nlp, wink-nlp-utils |
| C | `nlp-mcp` | `packages/drivers/nlp-mcp` | 4530 | 1107 | 9 | file-processing, identity, jsonl, mcp-kit, nlp-processing, schema, utils, wink | @effect/platform-node |
| D | `doc-text` | `packages/drivers/doc-text` | 629 | 787 | 3 | file-processing, identity, schema, utils | fflate, mammoth, saxes, unpdf |
| D | `tika` | `packages/drivers/tika` | 1603 | 2000 | 9 | file-processing, identity, schema, utils | - |
| D | `firecrawl` | `packages/drivers/firecrawl` | 695 | 198 | 5 | identity, schema | - |
| D | `git` | `packages/drivers/git` | 15289 | 13067 | 13 | identity, schema, utils | - |
| D | `oxigraph` | `packages/drivers/oxigraph` | 481 | 105 | 4 | identity, rdf, schema, semantic-web, utils | oxigraph |
| D | `shacl` | `packages/drivers/shacl` | 657 | 187 | 4 | identity, rdf, schema, semantic-web, utils | @rdfjs/data-model, @rdfjs/dataset, shacl-engine |
| D | `rdf-canonize` | `packages/drivers/rdf-canonize` | 252 | 396 | 3 | rdf, schema, semantic-web, utils | rdf-canonize |
| D | `anthropic` | `packages/drivers/anthropic` | 988 | 263 | 6 | identity | @effect/ai-anthropic |
| D | `openai` | `packages/drivers/openai` | 512 | 506 | 5 | identity | @effect/ai-openai |
| E | `github-actions` | `packages/drivers/github-actions` | 17523 | 20699 | 41 | github, github-commands, glob, identity, npm-spec, sbom, schema, utils, walker | @azure/storage-blob, @effect/platform-node |
| F | `tesseract` | `packages/drivers/tesseract` | 605 | 322 | 3 | file-processing, identity, schema, utils | - |
| F | `poppler` | `packages/drivers/poppler` | 420 | 218 | 4 | file-processing, identity, schema, utils | @noble/hashes |
| F | `pdf-tools` | `packages/drivers/pdf-tools` | 2414 | 2185 | 8 | commands, identity, schema, utils | pdf-lib |
| F | `ffmpeg` | `packages/drivers/ffmpeg` | 6015 | 2985 | 6 | file-processing, identity, schema, utils | - |
| F | `m365` | `packages/drivers/m365` | 6629 | 3195 | 8 | identity, schema, utils | @azure/msal-node, @azure/msal-node-extensions |
| F | `m365-mcp` | `packages/drivers/m365-mcp` | 6667 | 4820 | 20 | data, identity, jsonl, m365, mcp-kit, schema, utils, xdg | @effect/platform-node |
| F | `hubspot` | `packages/drivers/hubspot` | 1142 | 430 | 4 | identity, schema, utils | - |
| F | `box` | `packages/drivers/box` | 21716 | 1553 | 10 | identity, schema, utils | @effect/platform-node-shared, box-node-sdk |
| F | `phoenix` | `packages/drivers/phoenix` | 2450 | 576 | 6 | identity, schema, utils | @arizeai/phoenix-client |

The `text` row is the whole upstream package. Wave A ports only the modules that modeling-ports does not bring and
that annotation, epistemics, file-processing, nlp-processing and langextract import, among them `Occurrence`,
`OffsetUnit`, `SourceTextIdentity`, `TextAnchor`, `VerifiedTextAnchor` and `LocatorMap`.

## Found while measuring

- This repository's `@beep/observability` is a different package from beep-effect's. Only nlp-processing (its
  `NlpProcessing.instruments.ts` and `internal/observability.ts`) and wink (`WinkObservability.ts`) import
  beep-effect's.
- m365-mcp's only `@beep/data` import is `lookup` from `@beep/data/MimeTypes`, in `OutboxAttachmentSource.ts`.
- The brief said `n3` and `oxigraph` were already catalog packages here. They are not. Of the npm dependencies
  above, only `@noble/hashes`, `@effect/platform-node` and `@effect/platform-node-shared` are in the root catalog.
- `create-package` offers no `capability` kind, so one was decided for.
