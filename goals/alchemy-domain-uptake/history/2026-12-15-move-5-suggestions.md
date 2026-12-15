---
type: History
title: "Move 5, the suggestion pass, 2026-12-15"
description: "Suggest fixes becomes a press on the import that starts one pass: a saga that takes one call, asks the model through a declared system, stores what passes the guard and records its end on the import. The held request and its endpoint are gone."
---

# Move 5: the suggestion pass

One lane of move 5, for the items catalog-35, catalog-39, catalog-40, usage-07, web-34, tests-30, tests-31 and
tests-32, under decisions 43 (a pass starts on the person's press) and 44 (one pass takes one call of the day's 40)
and Benjamin's two answers of 2026-12-15: a command no person pressed acts as the member who pressed, with the role
they had at the press; and a second press while a pass on that import runs is refused with words and takes no call.
**Nothing was run on the workstation: no test, no type-check, no law, no prover. Hosted CI is the check, and nothing
below was seen on screen.**

## What a press does now

- **The press** is `RecordSuggestion` on `Import`, served by `CatalogMemberApi` (its input is the import's id; the
  editor role is checked in `decide`). `SuggestionRecorded` carries who pressed, their name and role at the press,
  the pass's number and the opening it was made in.
- **One pass at a time.** `Open` holds `passAt` (the pass that runs, 0 for none) and `lastPass` (what the last one
  did, as one text). A press while `passAt` is set is refused `SuggestionsStillRunning`: "Suggestions are already
  being worked out for this file." The transition `OnlyOnePassRunsAtATime` is the rule the prover reads; its line
  and that of the `sometimes` rule `ASuggestionPassCanEnd` were added to `Catalog.lock.json` by hand, and the path
  counts in `Import.prove.test.ts` for `RecordSuggestion` and `EndSuggestionPass` are not measured. CI prints the
  real ones.
- **The reaction.** The policy `SuggestOnAsk` starts the saga `SuggestionPass`, keyed by the import's id and the
  event's place, so a redelivery is the same run. The pass acts as the member who pressed (`actingAs`), with no
  system role.
- **The pass** has three steps, each recorded once: work out what to propose, write it, end the pass on the import.
  It asks `Suggester.status`, takes one call through `CallAllowance.take` only when a model will be asked (under the
  run's own key, so a step tried again takes no second call), asks `Suggester.suggest` once, and passes every answer
  through the guard of `Suggest.rules.ts`. With nothing open, no model, a day that is used up or a model that fails,
  the rules answer and the lines say why, as before. `EndSuggestionPass` records `SuggestionPassEnded` with the
  outcome (`PassOutcome`: `Done` with what was made, who answered and the lines; or `Failed` when the store was not
  reached), and clears `passAt`.
- **The declared systems.** `Suggester` and `CallAllowance` are `Domain.ExternalSystem`s. `Suggester` has three
  adapters: `SuggesterOff` and `suggesterScripted` in memory, and `SuggesterViaAnswerer`, which the model's Worker
  runs over OpenRouter from its own settings (`SuggesterFromSettings`). `CallAllowance` is `CallAllowanceOverUsage`
  on the Worker: it sends the usage model's `TakeCall` with the take's key as the command id.
- **The screen** sends the press and follows `ImportStatus.watch`: the view's computed `suggesting` holds the button
  busy, and when the count of passes asked for is met and none runs, the outcome line is read from `lastPass` and
  the review is read again. The held request `suggestFixes` is gone.

## What was removed

`POST /imports/:id/suggest` with `SuggestOutcome` and `SuggestRejection`, the handler's `suggest`,
`ImportCommands.recordSuggestion` and the site's `recordSuggestion` through the binding, `RecordSuggestion` on
`CatalogServerApi`, the suggest path of the address limit, and the two slow tests of the endpoint. A kept endpoint
would have started a second pass or spent a call the rule above does not guard.

## Tests written, none run

- Stories in `Review.story.test.ts` assert the press and the pass's end; `Catalog.verify.test.ts` stubs the two
  systems.
- `SuggestionPass.api.test.ts` (tests-30): through `CatalogMemberApi` on the memory host, one press takes one call as
  the presser and asks the model once; a second press while the pass runs is refused with no call taken and the next
  one after the end is a pass of its own; a used-up day and a failing model are answered by the rules.
- `apps/model/test/Suggester.adapters.test.ts` (tests-31): one suite of the `Suggester`'s promises over every
  adapter. The OpenRouter adapter runs on the driver's scripted model, reached through `CatalogTest`.
- `apps/model/test/SuggestionPass.story.test.ts` (tests-32): a story of the pass with the model behind the real
  OpenRouter adapter and a canned reply, each call asserted in order.

The split holds as everywhere: the proof covers what must never happen (two passes at once on an import); the
stories and Api tests hold that each valid press is taken.

## Not built, and why

- **catalog-44** (the table assistant's model call as a declared system): `POST /assistant/view` stays plain HTTP
  and what a model's tools may read is decision 50, so the `Answerer` port stays for it.
- **A test of the screen** (web-34 has none of its own) and **a slow test of a pass on D1**: the endpoint's slow
  tests went with the endpoint and nothing replaced them.
- **The `docs-reviewed.json` ledgers** were not regenerated for the new and changed exports.

## Left for Benjamin

- A pass that dies outright leaves `passAt` set, so every later press on that import is refused. What ends it is
  his decision.
- The model's Worker now holds the OpenRouter key, in every stage that sets a model.
- The address limit no longer counts suggestion presses; the day's allowance still caps them.
- The outcome line now shows on every page that watched the pass end, whoever pressed.
- His refusal sentence is stored with a full stop, as every other sentence of the screen is.
- The scripted twins say a bad answer may be tried again and the OpenRouter driver says it may not; the suite of
  tests-31 holds only what both agree on.

## After his answers of 2026-12-15

He answered the first four lines above, each as recommended; the last two were not asked. Three need no code. The
fourth is built:

- **A pass that never reports back ends ten minutes after the press.** The policy `SuggestionDeadline` schedules
  `ExpireSuggestionPass` on each press, under one fixed command id, as the member who pressed. The command is new
  because only a command with no rejection can be scheduled, and `EndSuggestionPass` has rejections. Where the pass
  has ended, or the import is no longer open, it records nothing. The pass it ends reads "No suggestions were made."
- **Two rules of the import changed their text in the lock**, so that a command that refuses nothing can still be
  judged: `AViewerChangesNothing` and `OnlyItsOwnOrganizationChangesAnImport` leave the deadline's command out, and
  the new rule `ADeadlineEndsOnlyThePassItWasSetFor` says what it may change. A lock change is his to overrule.
- **Stories**: a press whose pass never reports is ended at ten minutes and the next press is taken; a pass that
  reports first leaves the deadline nothing to do.
- **Removed**: the server Api's session that read an acting agent from a header (the answer of 2026-12-03), which
  no caller sent once the pass moved into the model, and the `imports.suggest` path of the app-map's fixture.

None of this was run: the lock's texts and the prove test's path counts were written by hand.
