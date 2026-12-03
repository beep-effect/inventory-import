---
type: Research
title: "Translation services and pipelines: who turns the English into the other languages"
description: "Read the pricing and documentation pages of twelve translation platforms and raw engines, two machine-translation evaluations and this repository's ontology, model and CLI code; the report compares them on cost, source of truth, glossary, drift detection and lock-in, and lays out four git-first pipelines."
from: explorations/i18n
---

# Translation services and pipelines

This report compares the ways translations get produced and kept current for a team of one owner and many coding
agents, as of 2026-12-03. General Translation is covered briefly; another report in this packet covers it in depth.
Prices were read from each vendor's pricing page where the page rendered; where it did not, the figure comes from a
third-party listing and is marked so. Several pricing pages render their tables with JavaScript, and the fetch tool
read only labels from them; those cells say "Not verified".

## What the repository already has that a pipeline would use

- A model service: `packages/drivers/openrouter/src/OpenRouter.service.ts` gives "one structured answer" from a model
  given an `S.Struct` answer schema, with one retry policy for transient failures. A translation command can ask it for
  a decoded `{ key, text }[]` answer instead of free text.
- A tooling CLI built on effect/cli: `packages/tooling/tool/cli/src/commands/` (Check, Laws, Decisions, Docs, Pr and
  others) and the app's CLI at `apps/inventory/cli/src/commands/`. The commands-only law
  (`docs/standards/commands-only.md`) means any pipeline step, including a vendor CLI call, must be wrapped in an
  `effect/cli` command; a vendor's GitHub Action that runs an inline script would need an exception from Benjamin.
- A controlled vocabulary: the ontology is a TypeScript vocabulary module projected to Turtle, with labels fixed to one
  language (`packages/ontology/src/Project.rules.ts`, `const language = "en"`, citing decision 11). This module is the
  natural term base: every service below that takes a glossary would be fed from it.
- UI words set once: `importWords` in `packages/catalog/web/src/internal/format.tsx`, and failures put into words once
  in `packages/client/src/SayError.rules.ts`. These tables are the first catalogs to extract.
- `Intl.NumberFormat("en-US")` appears in at least twelve files, for example
  `packages/catalog/web/src/ReviewStep.screen.tsx`, `packages/review/src/Region/WorkList.component.tsx` and
  `packages/catalog/domain/src/Review/CellReading.rules.ts`. This is a formatting problem, not a translation one, but
  pseudo-localization (below) is what finds such hard-coded spots.

## The options one by one

### Pricing and source of truth

| Option | Free tier | First paid tier | Source of truth | Source |
| --- | --- | --- | --- | --- |
| General Translation | Starter $0, "limited free usage, then charged only for what you use"; size of allowance not stated | Enterprise, custom | Hosted, synced to git through its CLI and GitHub integration | https://generaltranslation.com/pricing |
| Lingo.dev | Sandbox $0 + usage, 100K output tokens a day, 7-day retention | Production $99/mo + usage, 5M output tokens a day, 30-day retention; $2 per million output tokens infrastructure, LLM cost passed through at 0% markup, $0.01 per quality-check run | Git: the CLI writes catalogs in the repository and keeps `i18n.lock` | https://lingo.dev/en/pricing |
| Languine | Free: 500 keys, 5 documents | Pro from $19/mo: 3,000 translated keys, 25 documents; billed per key per language | Git: CLI and GitHub Action write files | https://languine.ai/en/pricing |
| Tolgee Cloud | Free: 3 seats, 30,000 hosted words (base language plus every translation counted), MT included | Translate €58/mo, Optimise €133/mo, Manage €373/mo (billed annually) | Hosted database; CLI pulls and pushes files | https://tolgee.io/pricing |
| Tolgee self-hosted | Core free; advanced features "need a licensed plan", price on request | Not listed | Your own server | https://docs.tolgee.io/platform/self_hosting/licensing |
| Crowdin | Free plan exists; Pro about $59/mo with 60K hosted words per third-party listings; one change log reports a November 2026 repricing (Pro $50 to $75, Free 60K to 40K words). Not verified on crowdin.com, whose tables did not render | Team about $179/mo (third-party) | Hosted, with repository sync | https://crowdin.com/pricing; https://frontdeskreview.com/software/localization-software/crowdin/; https://pricingsaas.com/companies/crowdin/diffs/2026W47 |
| Lokalise | No free plan; 14-day trial | Explorer $149/mo, Growth $379/mo, Advanced $1,049/mo | Hosted | https://lokalise.com/pricing |
| Phrase Strings | 14-day trial | Freelancer about $27/mo billed annually; higher tiers $525 and $1,245/mo (third-party; not verified on phrase.com) | Hosted | https://costbench.com/software/localization/phrase-strings/; https://phrase.com/pricing/ |
| Transifex | None found | From $120 to $150/mo depending on source (vendor claim and third parties disagree). Not verified | Hosted | https://www.g2.com/products/transifex/pricing; https://www.vendr.com/marketplace/transifex |
| Weblate hosted | Libre plan free for public libre projects (160k-string limits) | 10k hosted strings €47/mo; 160k €114/mo; hosted strings = source strings x (languages + 1) | Git: Weblate works on a repository clone | https://weblate.org/en/hosting/ |
| Weblate self-hosted | Free, GNU GPLv3+; optional support €53 or €106/mo | — | Git, on your own server | https://weblate.org/en/hosting/ |
| inlang (Paraglide, Sherlock, Fink, CLI) | Open source; CLI machine translation uses an inlang-hosted service when no key is set, or Google/DeepL with your key | Not found | Git: `project.inlang/settings.json` plus message files in the repository | https://inlang.com/m/3i8bor92/app-inlang-ideExtension; https://unpkg.com/@inlang/cli@3.2.0/README.md |
| SimpleLocalize | Community €0: 500 keys, 1 member, 10 languages | Developer €12/mo (2,000 keys), Team €35/mo (6,000 keys), Business €99/mo (15,000 keys) | Hosted; GitHub App and Actions | https://simplelocalize.io/pricing/ |
| DeepL API | API Free 500,000 characters/month; Pro $5.49/mo + $25 per million characters. One June 2026 source says Free and Pro closed to new sign-ups and were replaced by Developer and Growth ($32.50/mo, $27.50 per million overage). Not verified on deepl.com | see left | Engine only | https://www.g2.com/products/deepl-api/pricing; https://simplelocalize.io/blog/posts/ai-machine-translation-cost-comparison/ |
| Google Cloud Translation | 500,000 characters/month free (NMT) | NMT $20 per million characters; Translation LLM $10 per million in and $10 per million out; glossary creation not charged (cached pages disagree on tiers) | Engine only | https://cloud.google.com/translate/pricing |
| Amazon Translate | 2M characters/month for 12 months | $15 per million characters; Active Custom Translation $60 per million | Engine only | https://aws.amazon.com/translate/pricing/ |
| Self-built (effect/cli + model service) | Model tokens only, through the OpenRouter driver already in the repository | Token cost of the chosen model; no seat or word fee | Git | `packages/drivers/openrouter/src/OpenRouter.service.ts` |

The application's catalogs are small: a few hundred UI strings, failure messages and ontology labels. At that size
every option's free or first tier covers the volume; the decision turns on source of truth, glossary and drift
checks, not on price. Inference, not measured: no catalog exists yet to count.

### Glossary, translation memory and context

| Option | Glossary / term base | Translation memory | Context for translators | Human review | Source |
| --- | --- | --- | --- | --- | --- |
| General Translation | "Keyword Glossary" on both plans | Not verified | Not verified | Professional human review on Enterprise | https://generaltranslation.com/pricing |
| Lingo.dev | Glossary, brand voice and rules unlimited on all plans; glossary coverage report Enterprise only | Lockfile reuse of unchanged strings; no TM in the classic sense found | Not verified | Per-word human review billed with markup | https://lingo.dev/en/pricing |
| Languine | "Terminology management", "context memory", overrides | "Context memory" (nature not described) | Not verified | Not described | https://languine.ai/en/pricing |
| Tolgee | Glossaries on paid plans | Not stated on the pricing page; Not verified | In-context editing in the running app and screenshots are Tolgee's known features; Not verified on a page read here | Tasks, review states on paid plans | https://tolgee.io/pricing |
| Crowdin, Lokalise, Phrase, Transifex | Glossary and TM listed (Lokalise also "Shared Glossary", "Custom AI profiles (RAG)") | Yes | Screenshots and in-context tools are standard in these suites; per-plan availability Not verified | Full proofreader workflows | https://crowdin.com/pricing; https://lokalise.com/pricing |
| Weblate | TBX is a supported file format; glossary component | Yes (built in) | Source-string comments and screenshots: Not verified on a page read here | Reviewer role, "Needs editing" state | https://docs.weblate.org/en/latest/formats.html |
| inlang | No glossary found | No | Message descriptions saved to `project.inlang/descriptions.json` and shown to tools | Fink web editor | https://inlang.com/m/3i8bor92/app-inlang-ideExtension |
| SimpleLocalize | Glossary listed; per-plan availability Not verified | Not verified | Not verified | Not verified | https://simplelocalize.io/pricing/ |
| DeepL API | Glossaries (API plan limits Not verified; the consumer Team plan allows 5 glossaries of 1,000 entries per pair) | No | No | No | https://www.deepl.com/en/pro-api |
| Google / Amazon | Glossary (Google), custom terminology (Amazon); price for terminology not listed | No | No | No | https://cloud.google.com/translate/pricing; https://aws.amazon.com/translate/pricing/ |
| Self-built | Whatever the command sends: the ontology's per-locale preferred labels as a fixed term list in the prompt, then checked after the answer | git history is the memory | The key's description from the schema annotation, and the screen it appears on | Pull request review | — |

The controlled-vocabulary requirement (a term such as "Unit of measure" must read the same in the UI, a failure and
the ontology label) is met only when one list of approved translations is fed to every engine and checked after it.
A glossary sent to an LLM is guidance, not a guarantee: Intento's 2025 report found requirement-aware set-ups
(terminology among them) cut errors from about 10 to 15 per text to 0 to 2, and that a translator, reviewer and
post-editor agent chain did best on average (https://inten.to/the-state-of-translation-automation-2025/; vendor
reported, full report not read). The check after translation (every glossary term in the source appears as its
approved translation in the target) is what makes it a guarantee; no vendor page read here describes such a gate
except Lingo.dev's Enterprise "glossary coverage reporting" (https://lingo.dev/en/pricing).

### File formats

| Option | JSON / ICU | XLIFF | PO | Markdown | RDF/Turtle or arbitrary structured data | Source |
| --- | --- | --- | --- | --- | --- | --- |
| Weblate | JSON, nested JSON, i18next v4, Format.JS JSON, ARB | 1.2 and 2.0 | Yes | Markdown and MDX | No Turtle; YAML, TOML, CSV, TBX | https://docs.weblate.org/en/latest/formats.html |
| Lingo.dev, Languine, General Translation | JSON and framework formats; Markdown documents | Not verified | Not verified | Yes (Languine "documents") | No Turtle found | https://lingo.dev/en/pricing; https://languine.ai/en/pricing |
| Tolgee, Crowdin, Lokalise, Phrase, Transifex, SimpleLocalize | JSON, ICU, XLIFF, PO are standard in this class; exact lists Not verified | — | — | Crowdin and Phrase handle documents; others Not verified | No Turtle found | — |
| inlang | Plugins per format (i18next, Paraglide's inlang message format) | Not verified | Not verified | No | No | https://inlang.com/m/3i8bor92/app-inlang-ideExtension |
| Raw engines and self-built | Any: the caller decides | — | — | — | Yes, since the caller maps structure to strings | — |

No service read here translates Turtle. The ontology's labels should therefore not be translated in the Turtle at
all: per-locale labels belong in the TypeScript vocabulary module (or a catalog it reads), and the projection writes
one `skos:prefLabel` per language tag. This keeps "all Turtle is generated" true and makes the ontology one more
catalog of keyed strings. Inference from `packages/ontology/src/Project.rules.ts` and the generated-files header it
writes ("GENERATED by bun run ontology:write ... Do not edit.").

### LLM quality for short UI strings and terminology

- In WMT25's general task, Gemini 2.5 Pro and GPT-4.1 ranked at the top among general-purpose LLMs on automatic
  metrics, and the organizers said the human evaluation supersedes those rankings; one system that topped the
  automatic metrics did considerably worse with humans (https://arxiv.org/pdf/2508.14909v1;
  https://aclanthology.org/2025.wmt-1.22). DeepL's placement was not found.
- Intento reports LLMs were 89% of top performers in 2025, up from 55% in 2024 (vendor reported;
  https://inten.to/the-state-of-translation-automation-2025/).
- WMT25 ran a terminology task in which most systems used an LLM (https://aclanthology.org/2025.wmt-1.30.pdf;
  not read in full).
- No evaluation found measures short UI strings (two- to five-word buttons and column headers) specifically. Gap. The
  known failure of short strings is ambiguity ("Open" as verb or adjective, "Count" as noun or verb), which only a
  description per key resolves. Inference.

### Data handling

- Lingo.dev retains data 7 days (Sandbox) or 30 days (Production); SOC 2 reports and EU/US residency are Enterprise
  only (https://lingo.dev/en/pricing).
- DeepL says Pro content is stored only as technically needed and "never used to train DeepL's AI models"; the Free
  tier's training status could not be read from the page (https://www.deepl.com/en/pro-api). Not verified for the API
  Free tier.
- General Translation's pricing page gives no retention or training terms; SOC 2 and ISO 27001 are Enterprise only
  (https://generaltranslation.com/pricing).
- Tolgee lists ISO 27001 and GDPR on Enterprise (https://tolgee.io/pricing). Self-hosted Weblate or Tolgee keeps every
  string on your own server.
- The strings here are product UI and an ERP vocabulary, not client data, so data handling is a weak constraint.
  Customer-entered values (item names in a file) must never enter a translation pipeline. Inference.

### Lock-in

| Option | What you take with you |
| --- | --- |
| Git-native tools (Lingo.dev, Languine, inlang, Weblate, self-built) | The catalog files are already in the repository; the tool can be dropped and the files stay |
| Hosted TMS (Crowdin, Lokalise, Phrase, Transifex, SimpleLocalize, Tolgee Cloud, General Translation) | Exports of strings are standard; translation memory, review history, screenshots and glossary live in the vendor and need an export (TMX, TBX) |
| Runtime SDK coupling (General Translation's `<T>` components, Tolgee's in-context SDK, Paraglide's compiled functions) | Call sites in the code change if the library changes; this is the larger lock-in than the service |

## How drift is caught

| Mechanism | Where it exists | What it does | Source |
| --- | --- | --- | --- |
| Source hash lockfile | Lingo.dev `i18n.lock` | SHA-256 of each source string; a changed source is retranslated; `run --frozen` makes no changes and fails CI when anything is missing or outdated. Version 0.136.0 changed the baseline behaviour after false `--frozen` failures | https://lingo.dev/en/cli/fundamentals/i18n-lock-lockfile; https://docs.lingo.dev/setup/cicd |
| Fuzzy flag | gettext PO; Weblate "Needs editing" | A changed `msgid` marks the old translation fuzzy and keeps the previous msgid for the translator | https://docs.weblate.org/en/latest/formats.html |
| Lint and check | inlang `inlang check` (lint rules reported removed in CLI v3 by a third-party summary) | Missing and empty messages | https://inlang.com/m/3i8bor92/app-inlang-ideExtension; https://deepwiki.com/opral/inlang/3.1-cli-commands |
| Self-built law | none yet | Each translated entry stores the hash of the English it was made from; `bun run check` fails when a locale lacks a key or a stored hash differs from the current English; the fix command retranslates only those | Proposal |
| Pseudo-localization | Lingui `pseudoLocale` (compiled from messages); `pseudo-localization` (DOM or strings, CLI); `pseudolocale`; `i18next-pseudo` | Accents and lengthens every catalog string, so any string still plain English on screen was hard-coded, and expansion shows overflow; German and Finnish run 30 to 40% longer than English | https://lingui.js.org/guides/pseudolocalization; https://www.npmjs.com/package/pseudo-localization; https://dev.to/anton_antonov/pseudo-localization-for-automated-i18n-testing-31 |

Pseudo-localization fits this repository's "Look at it" rule (`CLAUDE.md`): a headless-browser walk of each screen
in a pseudo locale such as `en-XA` turns "find every hard-coded string" into a screenshot read, and it would also show
the `Intl.NumberFormat("en-US")` call sites, since numbers would stay in US form while text changed. Generating the
pseudo locale needs no service at all: it is a pure function over the English catalog. Inference.

## Pipelines that fit a git-first, law-checked, agent-driven repository

Each flow runs from "developer writes an English string" to "a Spanish speaker reads it". In all four, the English
catalog, the glossary (projected from the ontology vocabulary module) and every locale's catalog are files in git,
and `bun run check` holds a law for missing keys and stale hashes.

### A. Self-built: an effect/cli command and the model service

1. An agent adds a key to the English catalog with a description (from the schema annotation where the string is a
   schema's title or description).
2. `bun run beep i18n translate` (a new `*.command.ts` in `packages/tooling/tool/cli/src/commands/`) finds keys whose
   locale entry is missing or whose stored source hash differs, and asks the OpenRouter model service for a decoded
   `S.Struct` answer per batch, with the glossary and descriptions in the prompt.
3. The command checks every glossary term landed as its approved translation and that ICU placeholders match; a
   failure is a tagged error said by the command, not a silent write.
4. It writes `es-ES` and `es-MX` catalogs with the source hash per entry; the agent commits them.
5. The pull request shows the diff of the Spanish; a reviewer (Benjamin, or a Spanish-speaking reviewer through GitHub)
   comments; CI runs the missing-and-stale law.
6. Merge; the app loads the catalog for the reader's locale; a Spanish speaker reads it.

Cost: tokens only. Owns everything, including the glossary check no vendor sells below enterprise. Missing: a
translator-friendly editor, translation memory beyond git, screenshots.

### B. Lingo.dev CLI as the engine, the repository's law as the gate

1. Developer adds the English key.
2. An effect/cli command wraps `lingo.dev run` (commands-only law), with the glossary exported from the ontology into
   Lingo.dev's glossary and a bring-your-own model key.
3. Lingo.dev writes the locale files and updates `i18n.lock`; the agent commits both.
4. CI runs `lingo.dev run --frozen` (wrapped) plus the repository's own law.
5. Pull request review, merge, reader sees Spanish.

Cost: Sandbox free at this volume (https://lingo.dev/en/pricing). The lockfile gives drift detection for free; the
glossary coverage check is Enterprise only, so step 3's glossary check would still be the repository's own.

### C. Git-backed TMS for human review: Weblate (self-hosted or hosted) or Tolgee

1. Developer adds the English key and pushes.
2. Weblate pulls the repository, marks new and changed strings, pre-fills them with machine translation (DeepL or an
   LLM with the glossary loaded as TBX).
3. A Spanish-speaking reviewer edits in Weblate's web editor, with descriptions and screenshots; changed English
   marks the old Spanish "Needs editing".
4. Weblate opens a pull request with the reviewed catalog; the repository's law runs in CI.
5. Merge; reader sees Spanish.

Cost: self-hosted Weblate is free under GPLv3+ (a server to run); hosted from €47/mo
(https://weblate.org/en/hosting/). Tolgee Cloud's free tier (30,000 hosted words) is the hosted alternative with
in-context editing, at the price of a hosted source of truth synced by CLI (https://tolgee.io/pricing). Worth it only
once a human translator exists.

### D. General Translation (gt CLI, Locadex agent)

1. Developer writes English, wrapped in General Translation's components or keyed through its CLI.
2. Its CLI or Locadex agent translates with the keyword glossary and opens a pull request through the GitHub
   integration.
3. The repository's law runs in CI; review in the pull request; merge.

Cost: Starter $0 with usage billing (https://generaltranslation.com/pricing). Benjamin already has an account. The
lock-in is in the runtime components if they are adopted; the companion report covers the rest.

## Gaps

- Crowdin, Phrase and Transifex prices could not be read from the vendors' own pages; the figures are third-party.
- DeepL's current API plan names are disputed between sources (classic Free/Pro or Developer/Growth).
- Lingo.dev's compiler and the Languine licence were not read. Languine's current activity could not be confirmed.
- General Translation's usage rates page returned 404; its free allowance and data terms are unknown here.
- No evaluation of LLM translation of short UI strings was found.
- Tolgee's translation memory and in-context editing were not confirmed on a page read in this session.

## What this leaves for Benjamin to decide

1. **Where is the source of truth for translations?**
   - Git only: catalogs and glossary as files, every change a pull request (recommended: matches commands-only, the
     check laws and agent-driven work; any service can still be put in front later).
   - A hosted TMS synced to git (Tolgee Cloud, Crowdin, General Translation's platform).
   - A self-hosted TMS on a server of his (Weblate, Tolgee).
2. **What produces the first translation?**
   - A self-built effect/cli command over the existing OpenRouter model service, with a glossary check after the
     answer (recommended: tokens-only cost, owns the controlled-vocabulary guarantee, no exception to commands-only).
   - Lingo.dev's CLI wrapped in a command, keeping its `i18n.lock`.
   - General Translation's CLI and Locadex, using the existing account.
   - DeepL or Google as a raw engine with their glossaries.
3. **Where does the controlled vocabulary's translation live?**
   - Per-locale preferred labels in the ontology's TypeScript vocabulary module, projected into the Turtle and
     exported as the glossary for every engine (recommended: one list, already law-checked and generated, and the
     FOLIO-style one-label-per-language-tag view falls out of it).
   - A separate glossary file (TBX or CSV) beside the catalogs, which the ontology reads.
   - The vendor's glossary, edited in its web interface.
4. **Who reviews Spanish before it ships?**
   - Machine translation plus a pull request read by Benjamin or an agent reviewer, with a human Spanish reviewer
     added per locale when a customer needs it (recommended: nothing waits on a translator who does not yet exist; the
     law guarantees glossary terms and placeholders).
   - A human reviewer for every change from the start (pipeline C).
   - No review.
5. **How are hard-coded strings and stale translations found?**
   - A stored source hash per entry checked by `bun run check`, plus a generated pseudo locale walked in the headless
     browser (recommended: both are pure functions over files already in git, and the walk fits the "Look at it" rule).
   - The chosen vendor's own mechanism (Lingo.dev `--frozen`, Weblate fuzzy states).
   - The hash law only, with no pseudo locale.
