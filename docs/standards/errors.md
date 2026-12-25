---
type: Standard
title: An error says what to do next
description: An error says what went wrong and what to do instead, in the person's words, every problem at once, and never shows technical detail.
tags: [ui, import]
status: draft
reach: kit
---

An error is a step in the person's job, not the app's diary. It names what went wrong in their words and what they
can do about it.

- **What went wrong, and what to do instead**: "The file has no SKU column. Add one, or pick the sheet that has it."
  Never a code, a stack trace, an HTTP status, a field path or a provider's own message. `sayError(error)` from
  `@inventory/client/SayError.rules` is the one place a failure becomes words; `modelSentences` are the model's five (the contract's,
  `packages/catalog/contract/src/Answer/AiUnavailable.rejection.ts`, so the server's `AiUnavailable` says the same), `answeredByLine`
  says which path answered. [The form layer](forms.md) says every form problem at once. The pure `review`
  (`packages/catalog/domain/src/Review/Review.rules.ts`) does the same for a file's rows. Check: cause each refusal
  the app has (a wrong file, a viewer pressing Import, the model unavailable) and read every sentence; none uses a
  word the person would not.
- **Every problem is said at once**, not one per attempt: a form names every field that is wrong, a file every row's
  problems with their columns and values; a refused request's `400` lists every wrong field. Check: in the record editor
  (Records page), an empty Name and a price with three decimals are both named after one press.
- **A refused Save puts focus on the first marked box** (Benjamin, 2026-11-29, decision "where focus goes when a form
  refuses a save"), in the order the boxes are on screen, whether the form's own check or the server refused it; a
  problem said only of the form moves no focus. Every form on `@inventory/form` does it (`focusFirstMarked`). Check:
  in Add person, press Add with the Email box empty and type at once: the letters land in Email.
- **Problems in a person's data are data**: they come back as data the screen shows on their rows, never as a request
  error (an import's upload steps answer 200 with a `StagingOutcome`, and its review gives every row its reason).
  Request errors stay for what is not the person's data: signed out, not allowed, a record that is gone, the server
  broken. Check: an import with bad rows answers 200 and lists each row's reason. A file that cannot be read or staged
  is a `FileProblem` (`packages/catalog/contract/src/Staging/values/FileProblem.value.ts`: its kind, what is wrong, what to do), from the browser's reader and
  from the server alike. A server step that stages a file answers 200 with `StagingOutcome(made)`, a `Schema.Result` of
  what it made or the `FileProblem`, and its endpoint's errors keep only what is not the file. Copy the endpoints and
  their handler from the import's upload steps (`packages/catalog/domain/src/Import/Imports.handler.ts`), and the screen from the Upload step
  (`packages/catalog/web/src/Upload/UploadStep.screen.tsx`: `fileProblemTitle(kind, "items")` gives the heading, “This file has no items” for an empty file. The problem and what to do follow). Check: a bad
  file sent to the step answers 200 with `"_tag":"Failure"` holding the `FileProblem`, and the screen says what is
  wrong, then what to do.
- **The model's failures have plain sentences**: no key, a key refused or out of credit (not "try again": it says AI
  is not available on this copy), too many requests, too slow, an answer that could not be used (`kind` on
  `AiUnavailable`). Each says what the app did instead (the rules path), and the provider's own text
  goes to the log only.
  Check: with an invalid key, the screen shows the sentence, and the log line has the provider's text.
- **An error never leaks what is sensitive**: no key, cookie, header, path, query or other organization's data, on
  screen or in the response. Check: read the response body of each refusal above.
- **An interrupt says nothing** (Benjamin, 2026-11-29): Cancel on an upload, or leaving a page mid-request, is not a
  failure. No words, no toast, no error log line. A screen reads a cause through `failureOf(cause)` (what there is to
  say, none for an interrupt), `sayCause(cause, { fields })` (its words) both from `@inventory/client/SayError.rules`, or `toastCause(cause, { lead })`, from
  `@inventory/client/Toast.browser`. Check: `bun run beep laws squash` refuses `Cause.squash` outside a test; press Cancel on an
  upload and read no error words.
- **A defect reads as a server error does**: "Something went wrong on our side. It may not have gone through. Reload
  the page to see what is stored before trying again." A defect in the browser may also mean the action did not go
  through, so it never says "try again" first. Its text and stack never reach the screen: in development the whole
  cause goes to the console, and a deployed page's console says only that there was a defect, its tag and its
  reference. Check: `packages/client/test/SayError.test.ts`, "saying a cause".
- **A failure on our side has a reference, on a line of its own** (Benjamin, 2026-11-29): under the sentence,
  "Reference" and the whole trace id, 32 characters, in a toast and in an alert alike (`referenceLine(said)` for a
  text, `ReferenceLine` from `@inventory/ui/ReferenceLine.component` for a screen). Only the "on our side" sentence carries one:
  a refusal, a file problem and the model's sentences never do. A handler that dies answers 500 with the request's
  trace id in the `x-reference` header (`RequestReference` in `apps/inventory/src/server/Telemetry.layer.ts`), and its
  defect line in the log holds the same id as `reference`; a defect in the browser opens a trace of its own when it
  is reported, and that id is on the screen and in the console line. Where there is no trace there is no line, never
  a made-up id. Check: `apps/inventory/test/server/Reference.test.ts` (a dying handler's header and its log line agree;
  a 403 has no header), `packages/client/test/Reference.test.ts` and `apps/inventory/test/web/Telemetry/failures.test.ts`; force
  a defect, read the id on screen and find it in the log.
- **The browser's console says Warn and Error in every stage, in words only** (Benjamin, 2026-11-29): a deployed
  page writes one line for a failure that was said (Warn, "A failure was said", with the failure's tag) and one for a
  defect (Error, "A defect in the browser", with its reference), never the failure object, a row's content or a
  person's text (`quietConsole` and `browserReporter` in `apps/inventory/src/web/Telemetry/Failures.layer.ts`). In
  development the readable logger prints the whole cause as before. With telemetry on, the same lines and the
  defect's span go to `/api/otlp`. Check: `apps/inventory/test/web/Telemetry/failures.test.ts`.
- **Browser code runs on the page's runtime** (Benjamin, 2026-11-29): never `Effect.runFork`, `runPromise`,
  `runSync` or their kin on Effect's default runtime, where a log line meets no logger of ours and a defect no
  reporter. An atom's runtime, `appRuntime`, or `pageRuntime()` (`@beep/browser/PageRuntime`, the one holder
  every package reads, installed once by `web.main.tsx`). The one exception is the reader worker, which has no page.
  Check: `bun run beep laws runs`, which reads `@beep/browser` too.
- **A cause is made text by `Formatter.format`** (`effect/Formatter`), never `String(cause)` or `${cause}`: an object
  would read "[object Object]" and a nested cause would be lost. For an Effect `Cause`, `Cause.pretty(cause)`, or pass
  the cause itself to `Effect.logError`. Check: `bun run beep laws cause-string`.
- **Nothing is dropped in silence** (Benjamin, 2026-11-29): a failure the code lets go on purpose names its log level,
  `Effect.ignore({ log: "Warn", message: "what was dropped" })`: Warn where the person loses something, Debug where
  nothing is lost. Where the person should know, it is said on the screen instead: a chosen file the browser would
  not keep is said in the Upload step beside the file's name for as long as it is true, in `sayError`'s words
  (`fileNotKept`), and logged at Warn. Check: `bun run beep laws swallow` refuses a bare `Effect.ignore`,
  `Effect.ignoreCause` and `.catch(() => {})`; with IndexedDB refused, choose a file and read the line.
- **A crash leaves one record, with its stack**: a reader-worker crash, `worker.onerror`, a request to an app whose
  layer did not build and a CLI failure at its root each write one record holding the whole cause, `Cause.pretty` with
  its stack, and never two. The reader worker posts the cause to the page (`Crashed`), and the page writes it with
  `Effect.logError("The file reader stopped", cause)`; the Worker's entry answers 500 with the security headers and an
  empty body, and logs "The app could not answer" with the cause (`unanswered` in `apps/inventory/src/server/App.layer.ts`);
  the CLI prints `sayEnding(cause)` (`packages/tooling/tool/cli/src/Ending.rules.ts`) and `runMain` prints nothing.
  Check: `packages/catalog/web/test/Reading/ReaderWorker.test.ts`, `packages/catalog/web/test/Upload/UploadOwner.test.ts` ("an upload
  whose reader failed"), `apps/inventory/test/server/Crashes.test.ts` and `packages/tooling/tool/cli/test/Ending.test.ts`.
- **A stack crosses only between our own ends**: a defect carried from the reader worker to the page, the cause of a
  wrapped driver error that is only logged, and a cause kept for the console are `S.Defect({ includeStack: true })`.
  A schema encoded into an HTTP response body keeps `S.Defect()` or no defect at all, so no body ever holds a stack,
  a file path or a defect's text. Check: `apps/inventory/test/server/Crashes.test.ts` sends a request whose handler
  dies and reads the body; `rg 'includeStack: true'` names only page-internal and server-side schemas.
- **A newer version and a moved file are said, never read as a bug**: a chunk of the page's code that did not load
  (a deploy replaced it) is `ChunkNotLoaded` (`loadChunk` from `@inventory/client/Chunk.browser`) and reads "A newer version is
  out. Reload to carry on." with a Reload button, and the page never reloads by itself; a chosen file that can no
  longer be read is `FileMoved` (`fileBytes` from `@inventory/client/File.browser`) and reads "The file was moved or changed,
  choose it again." Both words are in `sayError` (`newerVersion`; its button is `reloadAction` in `@inventory/client/Toast.browser`). A screen that is its own chunk is
  declared once at the top of its module as `loadChunk(() => import("…")).pipe(Effect.map((module) => module.Screen))`
  and drawn as `<LazyScreen screen={…} props={{ … }} />` from `@inventory/catalog-web/Catalog/LazyScreen.component`
  (with a `key` of its own where one slot draws one screen or another), never `React.lazy`: one that did not load
  draws `NewerVersion` in its place, not a blank page. A chunk fetched ahead is `prefetchChunk(load)` (`@inventory/client/Chunk.browser`), never `void import(…)`: one
  that does not load is logged at Debug, and no rejection goes unhandled. `React.lazy` stays only where a package
  cannot import both the client and the UI: the two data-table filters in `packages/foundation/ui-system/ui` and the
  review's phone drawer.
  Check: `packages/client/test/SayError.test.ts` ("a chunk of the page's code that did not load, and a file moved on
  disk"), `packages/catalog/web/test/Reading/ReaderWorker.test.ts` and `packages/catalog/web/test/Catalog/LazyScreen.test.ts`;
  `rg 'React\.lazy\(' apps packages --glob '!**/test/**'` names only those three calls, and the same search for
  `void import\(` names no code.
- **A routine refusal is one log line with no stack** (Benjamin, 2026-11-29): a 403, a 404 or a 409 is the app
  working, not a bug. Every error class with a 4xx `httpApiStatus` declares its level, `[ErrorReporter.severity]`:
  Warn for a 409 and a 429, Info for the rest. The server's reporter (`apps/inventory/src/server/Observability.layer.ts`,
  `logReporter`) writes it as "Refused POST /api/v1/people: Forbidden", with `error.type` and the actor and
  organization ids, never its `reason` (which can name a person) and never a stack; only a defect carries one. Check:
  `bun run beep laws reporting` refuses a 4xx class that does not declare it; `apps/inventory/test/server/RefusalLines.test.ts`
  sends a 403 and a 409 and reads one line each.
- **A defect is a broken invariant, and `Effect.die` takes an `Invariant`** (`@inventory/kernel/Invariant`), never a
  text: `Effect.die(Invariant.make({ message: "item count returned no row" }))`. Its line has a tag to search by, and
  its message says what broke, never row content or a secret. Anything the person is meant to read is a typed failure
  instead. Check: `bun run beep laws die` refuses `Effect.die` given a string or a template, tests included.
- **A failure is a defect only where right code or a good deploy rules it out** (decided for Benjamin by the
  orchestrator, 2026-12-01; goals/reference-grade, step 6): a broken invariant, encoding or decoding a value our own
  code made, or a setting missing at start. Every other failure a person can meet is a typed failure the screen words
  through `sayError`, never a bare 500: a storage error, an outside system's (the model's Worker, a platform call), a
  stored row that no longer decodes, outside input, a refusal the domain declares, a timeout. An allowed defect is
  named at its place: the error caught by its tag and answered with
  `Effect.die(Invariant.make({ message: "the import's own columns did not encode" }))`, never `Effect.orDie` or
  `Effect.orDieWith`, which make every failure of an effect a defect without saying which. The message says what
  broke, never the caught error's text, which can hold a row's content. Check: `bun run beep laws or-die` refuses both in
  code that is not a test; its ledger (`ledgers/or-die.json`, in each package) held 158 places in 56 files on
  2026-12-01 and only falls.
- **A write not sent after a switch of organization is a refusal** (Benjamin, 2026-11-29): `NotSentElsewhere` is in
  the write atoms' failures, said in its own words ("You opened another organization before it was saved, so nothing was changed…"), and is
  never a defect, so the browser does not report it as a bug. Check: `packages/client/test/SignedIn.atoms.test.ts` and
  `apps/inventory/test/web/Shell/session.test.ts`, "a write she pressed for the organization she left".
- **Who is not signed in says why** (Benjamin, 2026-11-29): `NotSignedIn` keeps its tag and gains a `cause`, "no
  session" or "another member" (a page opened for somebody else than the browser's session now). Its log line carries
  `app.not_signed_in.cause`, and the person reads "You are signed in as someone else in this browser. Reload to carry
  on as them." for the second. Check: `packages/client/test/SayError.test.ts`, "says who is not signed in by its
  cause".
- **A stale page says so before it reloads** (Benjamin, 2026-11-29): a page opened for one member, once the browser's
  session is somebody else's or has ended, shows that sentence over the page with a Reload button and stays as it is
  until the person presses it (`stalePage` and `reloadStalePage` in `@inventory/access-web/Session/Session.atoms`, drawn by
  `StalePage` in the app's frame). Until then it asks and writes nothing as whoever is signed in now. The person's own
  sign-out, sign-in as another account and switch of organization still go at once. Check:
  `apps/inventory/test/web/Shell/session.test.ts`, "says so first, and is left only when the person presses Reload"; change
  the session in another tab, press a page, and read the sentence.
- **A confirm or take-back that fails on our side leaves an Activity entry** (Benjamin, 2026-11-29): "Import failed,
  nothing was written" or "Take-back failed, nothing was changed", with the file's name, who tried and the reference
  (the request's trace id, `Activity.reference`; none when no span is there), and no count. A failure on our side
  writes it: a defect, or storage that could not be reached (`StorageUnavailable`). Every other typed failure is a
  refusal the person reads (not allowed, the import gone or no longer open, busy, a row the review refused, a draft
  moved on) and leaves no entry, and an interrupt is not a failure. The entry is written
  after the failed write and on its own (`ImportStore.failed`), so the write's rollback cannot take it along, and only
  while nothing the attempt sent is stored, checked in the same statement: a batch is all or nothing, but its answer
  is decoded after it ran, so a write can die after it landed, and then its own "Imported items" line says what it
  did. A confirm the app had accepted before the write failed leaves no entry (Benjamin, 2026-12-25): it is finished
  for the person and answered as the import it makes, and only the log says that its request failed. A take-back the
  app had accepted is finished the same way, and one whose answer was lost is sent once more under the same id first,
  so the app's own record answers it. Where it still cannot be told whether the app accepted the press, there is no
  entry either: the request fails as a read that did not go through. Any other failure still goes to the person and
  the log as it was; an entry that cannot be written is logged at Warn and never replaces it. Check:
  `apps/inventory/test/server/FailedWrites.slow.test.ts` breaks a confirm's and a take-back's D1 batch part-way, and
  after it landed, and each is finished with no entry;
  `apps/inventory/test/server/TakeBackBatch.slow.test.ts` refuses a take-back's second write too;
  `apps/inventory/test/server/WorkerFaults.slow.test.ts` fails a confirm before it was accepted, and a take-back's
  send before and after; `packages/catalog/domain/test/Endpoints.test.ts` leaves a take-back's entry where the app has
  no record of the import, or was never asked;
  `packages/catalog/host/test/TakeBack.slow.test.ts` reads a take-back's entry back from D1, and finds none once the
  take-back is stored;
  `packages/catalog/domain/test/FailedWrites.test.ts` leaves the entries over the twins, with a refusal and an entry
  that cannot be written.
