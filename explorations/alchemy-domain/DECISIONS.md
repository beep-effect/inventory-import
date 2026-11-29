---
type: Decisions
title: Decisions
description: Alchemy domain decisions. The open questions, one decision each, in the order the brief asks them, and the answered ones with the options he rejected and how to reverse them.
---

# Decisions

> Frozen on 2026-11-29: this log takes no further entry. A new decision is its own file in the folder `decisions/` beside
> this file, named `<date>-<slug>.md`; `bun run beep decisions move` moves an entry a branch added here. The reason is in
> `explorations/merge-conflicts/decisions/2026-11-29-old-logs-frozen.md`.

Open questions are listed first, with the numbers [the brief](BRIEF.md) gives them, in the order they must be asked.
Each is put to Benjamin with its options, the recommended one first; nothing below is decided until he answers, and
no recommendation here is his. Answered decisions move under "Answered" with the date, the answer and how to reverse
it.

## Open

Decisions 1 to 40 shape the first moves. Decisions 41 to 62 can wait for the move that needs them. "Changes" names the
earlier answers that remove or change an option. Decisions 1 to 8, 10 to 23, 25 to 40 and 57 to 59 were answered on
2026-11-22 and are under "Answered"; 9 and 41 fell away with his answer to 7 and were not asked; 37 was answered twice
that day, and "Start empty" replaced "Adopt at first touch". **Of decisions 1 to 40 only 21a is open**: a point under
decision 21, asked when move 6 opens. 14a, 14b and 34a were answered later the same day and are under "Answered", and
so are the points under decisions 8 and 14 and the check of who may change a row or a group. 24 stands on his earlier
infra answer, I8 ("Close sign-up; I add accounts", 2026-11-19), and was not asked again: it is not open. Decisions 42
to 56 and 60 to 62 are asked each when its move opens, as he chose on 2026-11-22. 56 was answered on 2026-11-29,
when move 3 opened, and is under "Answered". The numbers of the others stay as the
brief gives them.

**Several people on one import are no longer asked about.** Since his standing answer of 2026-11-22 ("Keep it, stop
asking me", under "Answered"), a question about several people at once, a screen that is behind, or two decisions
meeting is not put to him: it is decided by the rule "a press from a screen that is behind is never silently dropped or
applied, it is held and shown", when its move opens, and added to the list "Decided by the rule, for him to overrule"
(under "Answered"). None of decisions 42 to 62 is of that kind: what a page shows, which vendor, which key and the rest
stay his questions.

The unnumbered point on `staging` is answered: every push to `main` that passes CI deploys a `staging` stage by
itself, and that stage is wiped and rebuilt freely, like a preview's (his answer of 2026-11-26, "Wiped like a preview",
made standing on 2026-11-29, under "Answered"). So on staging and the previews move 7's `Usage`, moved onto an empty
store on Effect Cluster's pool, starts its day's count again, and move 8's suggestions, moved into an object of their
own, start empty; neither needs a carry-over step there. Production is a deploy he keeps: if it holds a day's count or
an open import by then, whether either is carried across is his, asked when move 7 or move 8 opens.

| # | Question | Recommended in the brief | Changes | Where it is argued |
| --- | --- | --- | --- | --- |
| 21a | With Better Auth's organization writes closed, sign-up no longer founds an organization: does the operator found each one with `FoundOrganization` on `AdminApi`, for an account that exists, and who is its actor before any member row exists? (Asked when move 6 opens.) | | 21 | [the brief](BRIEF.md), decision 21 |
| 42 | What answers the Items page? | A query that answers today's page | | [query](research/concepts/query.md) |
| 43 | Do suggestions start by the person's press, or by themselves? | By the press, as today | | [policy](research/concepts/policy.md) |
| 44 | How many calls may one pass take from the 40 a day? | One, as today | | [saga](research/concepts/saga.md) |
| 45 | What do confidence scores decide? | The guard's word stands; the probability is shown beside it | | [confidence scores](research/concepts/confidence-scores.md) |
| 46 | Which route do scores take? | `@effect/ai-typesafe` with the key he reserved (reverses infra I5) | | [confidence scores](research/concepts/confidence-scores.md) |
| 47 | Does a scoring call count against the 40 a day? | Yes | | [confidence scores](research/concepts/confidence-scores.md) |
| 48 | Which mails does the app send? | Reset, a notice to a person added, and the two import notices to the person (reverses infra I6) | | [Resend](research/concepts/resend.md) |
| 49 | Is confirming the address turned on? | Off, as today | 48 | [Resend](research/concepts/resend.md) |
| 50 | What may the assistant's tools and an MCP server read? | Reads only, of what the person's role may read | | [agent tools and MCP](research/concepts/ai-and-mcp.md) |
| 51 | Who may call the MCP server? | Admins | | [agent tools and MCP](research/concepts/ai-and-mcp.md) |
| 52 | What does a notice to the team's channel contain? | Counts and the person's name; no file name | | [distilled clients](research/concepts/distilled-clients.md) |
| 53 | Which channel gets notices? | One per organization, set by its admin | | [distilled clients](research/concepts/distilled-clients.md) |
| 54 | What is GraphQL used for? | A driver that reads Cloudflare's analytics, an admin panel, the command line through it | | [graphql](research/concepts/graphql.md) |
| 55 | What does Alchemy Git hold? | A mirror, and a history of each organization's confirmed imports | | [Alchemy Git](research/concepts/alchemy-git.md) |
| 60 | May a person link Discord to their account? | From a signed-in session only | 23 | [Discord sign-in](research/concepts/discord-sign-in.md) |
| 61 | Which stages offer Discord? | Production and previews | 23 | [Discord sign-in](research/concepts/discord-sign-in.md) |
| 62 | What does a person read when a Discord sign-in fails? | The app's own sentence | 23 | [Discord sign-in](research/concepts/discord-sign-in.md) |

## Answered

### 2026-11-28: where a file lives

Question: the brief and the uptake goal's inventory were written before the module kinds were decided
(`explorations/module-taxonomy`); where they and that exploration's brief disagree, which governs? Answer: "Taxonomy
for where, domain brief for what". module-taxonomy decides a file's ending, home, exports and how it is imported;
this brief decides which blocks exist, their rules and the order of moves. Rationale: recommended; the inventory
named `.store.ts` 109 times and `.event.ts` never, and no file of this packet named module-kinds. Rejected: "Rewrite
the domain brief's sketches" (the largest edit, and a second signature) and "Ask each time" (a question on most of
move 3's 72 items). With it he chose how the inventory is brought across ("Rule now, renames now, re-read per
move") and how the two goals divide ("New goal moves, uptake builds"); both are decision 19 of
[module-taxonomy](../module-taxonomy/DECISIONS.md). Reverse: take the "Homes" note out of the brief and the
constraint out of the goal's SPEC; no code changes by that alone.

### 2026-11-19 — the packet

Question: where does the material on `@alchemy.run/domain` live, and what is it for? Answer: its own exploration
packet in the repository, beside `ideal-architecture`, for agents to reference and possibly to become agent skills
later; the app is where he explores the library in full before porting beep-effect to it. His words are in
[CAPTURE.md](CAPTURE.md). Rejected: one long research report inside `ideal-architecture`. Reverse: move the pages; the
concept pages are written to be lifted into a skill's `references/` folder unchanged. The options he saw are not on
record here, nor is a recommendation.

### 2026-11-19 — use, not borrow

Question: does the app use the library, or take its ideas? Answer: "Not borrow use.", and "if possible find a way to
make use of ever single thing". (The packet's working rule from that, not his words: the default for every concept
is to use it, and "cannot yet" needs the exact blocker and what removes it.) This reverses the 2026-11-18 decision
"core" in [ideal-architecture](../ideal-architecture/DECISIONS.md), where it is recorded as "core, reversed". Reverse:
a new decision by him.

### 2026-11-19 — a save that changes nothing

Asked on today's contract, by dialog; built in commit `7b09ee4`. Question: how does the screen tell that a
save changed nothing? Answer: "Answer says 'no change'". It was the recommended option. The save's answer
says whether it changed anything, and the screen asks for the picture when it did not. Rejected: "Leave it until the
domain model"; "Always re-read after a save".

In the model (trial 13): an act that would leave its row as it is records nothing, and its receipt has no events, which
the screen reads as "no change" (`AnActThatChangesNothingLeavesTheImport`, `…LeavesTheRow`, proved). The question he
answered named "rows somebody else had just decided the same way"; what that leaves the second person with is decision 3.
Reverse: a new decision by him.

### 2026-11-19 — a confirm made on a draft somebody else has changed

Asked on today's contract, by dialog; built in commit `42c8303`. Question: what does Confirm do when the
other person has decided a row this screen has not shown yet? Answer: "Refuse, show, confirm again". It was the
recommended option. If the draft has moved on nothing is written, the screen shows what changed with its new totals, and
the person confirms again. His rule: nothing is confirmed that was not on screen, and nobody's decision is overwritten
at Confirm. Rejected: "Their decision stands"; "As today: your screen wins".

In the model (trial 13): the import numbers every change. The confirm names the last change its screen has received with
none before it missing, the change its plan was built at, and what its button said; the import takes it only when both
numbers are its last, the plan does what was shown, and no group act is being sent (`AConfirmNamesEveryChange`,
`APlanIsOfEveryChange`, `APlanDoesWhatWasShown`, `NothingEndsAReviewWhileAGroupIsSent`, proved). In the model he later
chose (the seventh round, `review15`) a group is one act and is never "being sent": the first three rules are proved
there too, and the fourth is not in it. The rule for the number a screen may name ran as a property, on a copy of the
rule written in the test and not on the screen's code. That the screen sends Confirm only after its own acts came back,
and that the handler builds the plan from rows written up to that change, are tests to write: not run. Reverse: a new
decision by him.

### 2026-11-20 — rows that wait unsaved when the page is reloaded

Asked on today's review saving, by dialog; built in commit `fa83274`. Question: a save failed, rows wait
unsaved, and the person reloads: what becomes of them? Answer: "Keep them and send them". It was the recommended option.
The waiting rows come back after a reload marked not saved yet and are sent again; the browser asks before the page is
left while rows wait. His rule: a decision the person made is either on the server or still waiting, never neither.
Rejected: "Warn before leaving only"; "Drop them and say which".

In the model: the queue of the person's acts the server has not answered is kept in the saved progress, each act with
its step and command id, so a resend answers the first receipt. Reverse: a new decision by him.

### 2026-11-20 — rows that wait unsaved when somebody else confirms the import

Asked on today's review saving, by dialog; built in commit `fa83274`. Question: rows wait unsaved and
someone else confirms the import: what becomes of them? Answer: "Name the rows, then drop them". It was the recommended
option. Nothing is sent to the closed import; the result says which rows the person had decided that were not part of
the confirm, with what they had decided. Rejected: "Drop them without a word".

In the model: the queue sends nothing once the import is confirmed, and an act already on its way is refused with
`NotOpen` (`ARowIsDecidedOnlyOnAnOpenImport`, proved). The naming is the screen's. Reverse: a new decision by him.

### 2026-11-20 — an accept that waits while its field's column is matched again

Asked on today's review saving, by dialog; built in commit `fa83274`. Question: what happens to that
accept? Answer: "Server refuses, screen says so". It was the recommended option. An accept made on an older
matching is not applied, the row shows the new proposal as open, and the screen says which accepts were taken back.
Rejected: "Screen drops it only"; "As today".

In the model (trial 13): every act names the import's matching it was made on, and is refused with `MatchedSince` if any
column was matched since (`AnActIsMadeOnTheMatchingNow`, proved); the screen sends it again without the parts whose
field was matched since. Each part of a decision's text keeps the matching it was made on, and the import's events hold
every field's column at every match, so every reader can tell whether a stored part still holds (tested, not run).
Reverse: a new decision by him.

### 2026-11-20 to 2026-11-22 — his later answers on saving the review

Asked by dialog on today's contract and built in today's code, after commit `d7594bd`. Each is recorded in full in
`explorations/ideal-architecture/DECISIONS.md`, the entries that begin "atoms,". Each was the recommended
option. What each asks of the model is in the brief, "His answers, carried into the model". Reverse each: a new decision by
him.

| Question | Answer | Rejected |
| --- | --- | --- |
| A Replace or a Keep-stored, and the SKU column is matched again | Server refuses, says so | Keep it as made |
| A keep of one of two rows, and the SKU column is matched again | Server refuses, says so | Keep it as made |
| A Replace or a Keep-stored, and another column is matched again | Refuse if it changes the row | Refuse every one; Keep it as made |
| A fix the person undid, and its field's column is matched again | Server refuses, says so | Keep it as made |
| A field matched by hand to the column it already reads: what is taken back? | Only when it changes. A field displaced by another's match counts as moved | Any pick by hand |
| A Replace or Keep-stored on an import matched before moves were kept | Take it back, say so | Keep it as made |
| A Replace or Keep-stored already saved on such an import, its field not matched again (2026-11-22) | Leave as made: the next match of that same field takes it back and names it | Take them all back once |
| A row that waited was decided otherwise since | Hold it, show both, ask | Send it, last press wins; Drop hers, name it |
| What a refused save does to waiting rows | Keep them, say why, until decided again or dismissed; signed out counts as waiting | Name them once, drop; As built |
| Two tabs of one person | Each tab keeps its own; a tab takes up only a gone tab's rows | One list, merged by row |
| A refused row beside a closed tab's decision of the same row | Keep both, she picks | Name once, then drop |
| A tab the browser discarded: is it gone? | Yes, and it says so | Only after a while |
| Import while a row is held | Wait until she picks; one press settles many | Import, theirs stands |
| Import while a row is refused | Wait, like a held row | Import and name it |
| Who is shown what a match took back? | Yes, everyone, until each dismisses it | Only who was there |

"Hold it, show both, ask" is about a row that waited. Whether it holds for a row that did not is decision 2.

### 2026-11-22 — decisions 1, 2, 3 and 6 of the brief

Asked by dialog from the brief as it stood. Each question and its options are the brief's. Of each: I chose; the agent
recommended the same. Of 2, 3 and 6, which are about several people at once or a screen that is behind: he picked the
recommended option, later the same day said he had not had the picture of who Ana, Dana and Carl were, and they stand as
consequences of the rule he then chose (the entry "several people on one import: the standing rule", below). Reverse
each: a new decision by him.

| # | Question | Options, the recommended one first | Answer |
| --- | --- | --- | --- |
| 1 | How does the app take what exists only on the library's `main`? | Pin one commit's preview build, with its tarballs kept in the repository; vendor the built source of one commit; follow the head of `main`, re-pinned at least weekly; wait for the release that has them | "Pin a commit, keep tarballs" |
| 2 | Two people decide the same row in the same moment. What does the second one see? | The same as for a row that waited: theirs is held, the row shows both with whose is whose, they pick one, and Confirm waits until they do; acts merge by field; the later act wins | "Same: hold, show both" |
| 3 | A person saves, for a row, the decision someone else already made there. Is it theirs too? | No: it changes nothing, and the answer says so, naming whose it is; yes: it is recorded over the other's as their own | "No, it stays Dana's" |
| 6 | The stored items changed since the screen was drawn, so Confirm would do something else than its button says. What happens? | It is refused, the screen shows the new counts, and the person confirms again; as today: it is confirmed, and the result says what it did | "Refuse, show, confirm again" |

What each leaves unproved is in the brief under its number: for 2, that the queue holds the act and Confirm waits; for
3, that the screen says whose the row is, and, under decision 7's later answer (a group is one unit), that "No, it stays
Dana's" and "Answer says 'no change'" hold only when the screen sends `covered: false` and leaves out of a group the
rows that already hold what it gives: no rule checks `covered`, and with it set a repeat is recorded as the sender's
unless the act also says it leaves the row reading as it reads (`asItReads`, under his later answer "No change, Ana's
undo applies", below) (the brief, decisions 3 and 7; not run); for 6, what the two digests cover. That condition was not
put to him with decision 7.

### 2026-11-22 — decisions 4, 13, 15 and 16 of the brief

A second round of the same dialog. From this round on, the question and options in each table are the brief's wording,
and the answer is the label he picked in the dialog. Of each: I chose; the agent recommended the same. Of 13, 15 and 16,
which are about a screen that is behind: he picked the recommended option, later the same day said he had not had the
picture of who Ana, Dana and Carl were, and they stand as consequences of the rule he then chose (the entry "several
people on one import: the standing rule", below). Reverse each: a new decision by him.

| # | Question | Options, the recommended one first | Answer |
| --- | --- | --- | --- |
| 4 | Where do review decisions live? | The import's lifecycle as one instance, one instance per decided row, and every act a decision across both; the same instances, with a row taking its own commands and no decision across; one instance per import | "Import + rows, acts across both" |
| 13 | An act made before a confirm arrives after the import was opened again. Is it taken? | No: it is refused and the screen names the row, as for a closed import; yes: it is recorded on the row | "No, name it and drop it" |
| 15 | Is a column match refused when its sender has not seen the last one? | Yes: refused, the screen shows the column as it is now, and they choose again; as today: the last match wins | "Yes, refuse and show" |
| 16 | Is Remove refused when its sender has not seen the import's last change? | Yes, and while a group is being sent; as today | "Yes, refuse and show" |

What he was told with decision 4: 93 rules are proved, of the trial's model and not of the app; an act is about 4 requests
between objects and 131 to 151 ms on the mean in local workerd; acts go through the import one after another, so a group
of 6,000 rows is 13 to 15 minutes, worked out from that and not measured; one object for each decided row is kept for
ever.

### 2026-11-22 — decisions 5, 10 and 12 of the brief, and 7 put to a trial first

A third round of the same dialog. Of each of the three: I chose; the agent recommended the same. Reverse each: a new
decision by him.

| # | Question | Options, the recommended one first | Answer |
| --- | --- | --- | --- |
| 5 | Do a confirm and a take-back stay one write? | The confirm and the take-back become facts on the import, and their writes land after; each stays one D1 write, and the import does not record the confirm | "Yes, fact first, writes after" |
| 10 | How deep does an undo reach on one row? | Every step, exactly, with everything below the first level sealed into one text; every step, with the undo sent by the server alone; every step, held in the row's state as a list; one level | "Every step, sealed history" |
| 12 | Can an undo reach past a confirm that stands? | No, for both: it is refused as decided before the last confirm; no for a row the confirm imported, yes for one it did not; yes: the decision is taken back and the item keeps the value | "No, refused for both" |

The label "Yes, fact first, writes after" picks the first option of 5: neither the confirm nor the take-back stays one
D1 write. With decision 5 he was told that it reverses the app's written rule that a confirm and a take-back are each
one atomic write, and that `docs/standards/undo.md` and `CLAUDE.md` are rewritten in the move that makes it so.

Decision 7, how an act on a group of rows is carried, was asked in the same round and was not answered then. Put to him
first, and recommended in the dialog, was to run the one-unit design as a trial before deciding; the brief as written
then recommended one act per row. He saw three options: "Trial the one-unit design first", "One act per row" and "One
unit, untested", and chose the trial. The reason he was given: one act per row is proved and takes 13 to 15 minutes for
6,000 rows, worked out, with Confirm waiting; the one-unit design had never been run, so its standing under Verify was
unknown. Decision 7 stayed open until that trial reported, and decisions 8, 9 and 41 with it; 7 and 8 were answered
after it (the entry "decisions 7 and 8 of the brief, after the one-unit trial").

### 2026-11-22 — decisions 11, 14, 17 and 19 of the brief

A fourth round of the same dialog. Of each: I chose; the agent recommended the same. Of 11 and 14, which are about
several people at once: he picked the recommended option, later the same day said he had not had the picture of who Ana,
Dana and Carl were, and they stand as consequences of the rule he then chose (the entry "several people on one import:
the standing rule", below). Reverse each: a new decision by him.

| # | Question | Options, the recommended one first | Answer |
| --- | --- | --- | --- |
| 11 | A decision its maker took back lies under another's. When that one is undone, does it come back? | Yes: an undo puts back exactly what was under it, whose it was; no: what its maker took back while it lay under is passed over | "Yes, exactly what was under" |
| 14 | What is a keep of one of two rows, when someone decides the other row meanwhile? | The keep is one act on the kept row, and `review` leaves its rivals out by rule; one decision across the rows that share the SKU; as today, row by row | "One act on the kept row" |
| 17 | Is an item an aggregate whose rules Verify holds? | Yes: every item is its own instance, its record held as text; no: items stay rows that one batch writes per confirm | "Yes, each item an object" |
| 19 | What happens when a confirm's write keeps failing? | The import stays confirmed and the write keeps being retried; after it has failed for a set time, the server opens the import again | "Stay confirmed, keep retrying" |

His answer to 11 holds for single-row acts; for a group its maker took back, see the entry "an undo after a group, and
an undo behind a group" below.

With decision 17 he was told: ten rules are proved, of the trial's model; items arrive over minutes, and the Items page
can show part of an import; 38,750 items take 194,000 to 271,000 requests, worked out and not measured; one object per
item is kept for ever. Decision 14 was put to him as not run: it needs its trial before anything about it is called
proved. Decision 24 was not asked: his infra answer I8 stands.

### 2026-11-22 — decisions 18, 20 to 23, 25 to 27, 29 to 31 and 34 of the brief

Further rounds of the same dialog. Of each: I chose; the agent recommended the same. Reverse each: a new decision by him.

| # | Question | Options, the recommended one first | Answer |
| --- | --- | --- | --- |
| 18 | What does a confirm write, and from what? | A plan staged in D1, built at the import's last change; the events carry the rows, in parts of 1,000, sent by a saga | "A plan staged in the database" |
| 20 | Which record of who is a member, with which role, is the record? | An `Organization` aggregate and one `Member` instance per member are the record; Better Auth's table stays the record; the record as in the first option, and the session reads the role from a view of it | "Organization + Member objects" |
| 21 | Are Better Auth's own writes to `member` closed? | Closed; sent through commands by a hook on Better Auth's writes | "Close them" |
| 22 | What does a removed person's open page receive? | Nothing more: every pushed change is checked against the member record; what is pushed until the socket drops | "Nothing more" |
| 23 | Is a Discord sign-in with an unverified email accepted? | Refused: the account is not created; accepted as the account's address | "No, refuse it" |
| 25 | When do the 40 model calls come back? | At 00:00 UTC each day; 24 hours after each was used, as today | "At midnight UTC" |
| 26 | Where does the model-call allowance live? | An aggregate per organization; an entity on Effect Cluster's pool; a Drizzle table in one object per organization | "An aggregate per organization" |
| 27 | Which model runs on which host? | `Catalog` and `Access` on Durable Objects, `Usage` on the Cluster pool; everything on Durable Objects; `Access` on the pool; Effect Cluster on Postgres runners | "Usage on Cluster, rest on DOs" |
| 29 | What is deployed: one Worker or two? | A second, Effect-native Worker beside the site's; one Effect-native Worker that hosts the model, serves the API and serves the screens | "Two Workers" |
| 30 | What does `bun run dev` start? | `alchemy dev` for both Workers and the screens' server beside it; the model in memory under `vite` | "alchemy dev + the screens" |
| 31 | Do the screens call the model's Api, or stay on `/api/v1`? | They call the model's Api; they stay on `/api/v1` | "Call the model's API" |
| 34 | Where does Verify run, and what fails the build? | The decisions' and aggregates' proofs in `bun run check`, each model's search in `check:full` and CI; all of it in `check:full` and CI only; all of it in `bun run check` | "Proofs in check, search in check:full" |

With decision 20 he was told that a session's role lags the record for a moment, until its row lands. Decision 22 was
put to him as not run. With decision 27 he was told that the Cluster pool is reached through a public gateway behind
one token, which cannot be turned off, and that a value kept there is at most 2 MiB. With decision 30 he was told the
four points not verified: two Workers and Vite side by side, the D1 migrations, objects that survive a restart, and the
session cookie on a forwarded request.

### 2026-11-22 — decisions 28, 32, 33 and 36 to 40 of the brief

Further rounds of the same dialog. Of each: I chose; the agent recommended the same. Reverse each: a new decision by him.

| # | Question | Options, the recommended one first | Answer |
| --- | --- | --- | --- |
| 28 | What runs on the Cluster pool as a cron or a singleton? | A cron that closes each organization's day of model calls into a history, and a singleton that keeps the operator's live total; the cron only; neither: "cannot yet" written down | "A history cron + a live total" |
| 32 | Where do an aggregate's blocks live? | In the context's `model` package, one folder per aggregate; everything in `contract`; leave the blocks split and wait for the prover | "In each model package" |
| 33 | Are domain blocks built with `new`? | `new` in files that hold a `decide`; `new` for every domain class; `.make` everywhere | "`new` only in decide files" (reversed the same day: "decision 33 reversed", below) |
| 36 | Who writes each audit line, and what answers the Activity page? | The `activity` table stays the trail; a stream per model | "The activity table stays" |
| 37 | How do rows already stored arrive in the model? | Adopt at first touch; adopt everything at a deploy; start empty | "Adopt at first touch" |
| 38 | What does Remove do once decisions are events? | The import is marked removed and its rows in D1 are deleted, the events stay; the app also deletes the objects' storage | "Mark removed, events stay" |
| 39 | What is kept for ever? | Kept, as the library keeps it, an operator's command deleting an organization's objects when it leaves; the app deletes a member's email when they are removed | "Keep, delete when an org leaves" |
| 40 | In what order do the moves happen? | The review's model in memory, then the host with the smallest slice, then the import's write side; people first on the host; the import's write side first on the host | "Review in memory, then host" |

Decision 28 was put to him as not run. With decision 32 he was told that his answer of 2026-11-18 on the kernel's
`CurrentActor` stands, and that the model's is a second declaration of the same name. With decision 39 he was told that
a removed person's email stays in the events until their organization leaves.

Decision 37 was put to him with adoption by an `Adopt…` command. Its answer, "Adopt at first touch", was replaced later
the same day by "Start empty" (the entry "rows already stored: start empty", below); it is no longer the plan.

### 2026-11-22 — decision 35 of the brief, 57 to 59, and the rest at their move

The last round of the same dialog. Of each: I chose; the agent recommended the same. Reverse each: a new decision by him.

| # | Question | Options, the recommended one first | Answer |
| --- | --- | --- | --- |
| 35 | How does a stored state or event change shape? | By rule; always wipe | "By rule" |
| 57, 58, 59 | Three things from your "use every single thing" list can't be used yet, each for a stated reason. The brief counts one as done only once you accept it. Rivet: no Rivet control plane or pool runs on Cloudflare. CI on Alchemy Git: the package has no runner. Workflow files through the GitHub provider: nothing in the provider writes repository contents. Which do you want built anyway, rather than written down as "cannot yet"? (more than one could be chosen) | None: accept all three; Rivet; a CI runner for Alchemy Git; GitHub contents resource | "None: accept all three" |

Decisions 57, 58 and 59 were asked as one question. Each is accepted as "cannot yet", with what would remove its blocker
as the brief states it: for 57 a Rivet control plane the Worker can reach and a pool outside Cloudflare, for 58 a runner
the project builds, for 59 a resource over the contents API.

Decisions 41 to 56 and 60 to 62 were put to him together, and his answer was "At their move": he does not want them
now, and each is asked when its move opens. They stay under "Open". Decision 41 was among them and then fell away
with his answer to 7. The options he saw for that answer are not on record here.

### 2026-11-22 — decisions 7 and 8 of the brief, after the one-unit trial

Asked again by dialog once the one-unit design had run (trials 15 to 17 of the trial page). Of each: I chose; the agent
recommended the same. Both are about several people at once: he picked the recommended option, later the same day said
he had not had the picture of who Ana, Dana and Carl were, and they stand as consequences of the rule he then chose (the
entry "several people on one import: the standing rule", below). The recommendation for 7 had been one act per row
before the trial and changed with it. Reverse each: a new decision by him.

| # | Question | Options, the recommended one first | Answer |
| --- | --- | --- | --- |
| 7 | How is an act on a group of rows carried? | The group is decided as one unit; one act per row under the group's step, sent by a saga; both, a group under some size row by row and a larger one as a unit | "One unit per group" |
| 8 | Which group may be taken back? | Only the import's last group act; any group of one's own | "Only the last group act" |

What he was told with decision 7: 123 rules are proved, of the trial's model; one act for 6,000 rows took a median of
214 ms in local workerd; Confirm never waits for a group; a colleague's act made before the group reached their screen
is refused and shown again, on any row; Verify cannot check that the rows a group names are the ones the fix fits, and a
property over 50,000 generated sequences holds the reading of a row through its groups; the screen and the stored rows
that read through groups are not run. He later answered otherwise on the colleague's act: a waiting act on a row the
group does not touch is sent again by itself, and one on a row it touches is held and shown with both (the entry "a keep
and its rivals, a group taken back over a changed row, waiting acts, and where the search runs"). With decision 8 he was
told the one case in which taking back an earlier group is not exact: an accept pressed because that group had made the
proposal stays accepted.

What "the last group act" means, as it was put to him with decision 8: the last group still in force. "Ana's undo is
refused and says Dana's group came after. She can undo once Dana has undone hers, or decide those rows again." So undo
walks back through the groups: when the last group in force is taken back, the one before it is the last in force
again. The model of that is the trial page's sixth round (`review14`: `OnlyTheLastGroupInForceIsTakenBack`,
`ThenTheOneUnderItIsTheLastInForce`, proved).

The 214 ms was, each time, the first group act on a fresh import, on the model before the last-group rule (`review12`,
trial 17).

Decisions 9 (who may stop a group act) and 41 (how long a group act may take before it is decided as one unit) fell away
with his answer to 7 and were not asked: a group is one act.

Before these questions he was also told that the 93 rules of the final model stand but none of them says that an act is
taken, and that the 131 to 151 ms an act given with decision 4 was measured only on a row's first act.

### 2026-11-22 — what the proofs cover, and what the tests cover

Question: "Verify proves what must never happen. It does not prove that a valid act is actually recorded: a model that
recorded nothing would pass every rule. Today that half is held by tests: the stories, and 8 of 8 deliberately broken
variants each failing their rule. Is that enough?" Answer: "Yes, tests hold it, said plainly". I chose; the agent
recommended the same. The proofs cover what must never happen; the stories cover that each valid act is taken; the
documents and any page that shows the proofs say exactly that split. Rejected: "Trial a rule for it first". Reverse: a
new decision by him.

The eight broken variants named in the question (of `review12`) each removed a refusal and were caught by the prover
(`NotProved`): they show that the proofs break when a check is removed, which is the half of what must never happen. A
variant that records nothing proved every rule and was caught only by a story. On the model he chose (the trial page's
seventh round, `review15`) that each valid act is taken is held by its 46 stories, each of the eleven commands taken in
a story with its events asserted; on `review14`, before the no-change answer, each of its 11 mutants whose act records
nothing breaks no rule and fails at least one story.

### 2026-11-22 — an undo after a group, and an undo behind a group

Asked by dialog after his answers to 7 and 8. Of each: I chose; the agent recommended the same. Both are about several
people at once: he picked the recommended option, later the same day said he had not had the picture of who Ana, Dana
and Carl were, and they stand as consequences of the rule he then chose (the entry "several people on one import: the
standing rule", below). Reverse each: a new decision by him.

Question: his answer to decision 11 used the example of Ana leaving 12 rows out in one act, Dana typing a quantity on
row 14, Ana undoing, then Dana undoing, and he chose "Row 14 is left out again, as Ana had it", before choosing one unit
per group. With a group as one unit, Ana's act is a group, and once she has taken it back it gives no row anything, so
in that example row 14 ends undecided. Which is it? Options: "Undecided: Ana took it back (Recommended)"; "Left out
again, as Ana had it" (each row keeping its own copy of the group's decision underneath). Answer: "Undecided: Ana took
it back". A group its maker took back stays taken back for every row; undo stays exact for single-row acts, where it
puts back exactly what was under, with whose it was. That holds of the group's patch: a row someone changed over the
group keeps what its own decision holds, the group's effect included, until that decision is undone, so in the example
row 14 keeps it between Ana's undo and Dana's, as he chose later ("Row 14 stays whole", below); a press there that
changed nothing is nobody's ("No change, Ana's undo applies", below).

Question: the model refuses a colleague's decision on any row when a group landed that their screen had not received,
but not their undo of a row. Should the undo be refused too? Options: "Yes, refuse and show (Recommended)"; "No, let the
undo through". Answer: "Yes, refuse and show": the undo is refused, the screen shows the group, and they press undo
again if they still mean it.

### 2026-11-22 — the pin, the names, and what holds the rules' standing

Further answers by dialog on the same day. Reverse each: a new decision by him.

- **The pin.** The library's `main` is pinned at `734c27a`, 67 commits past the `dbfd0dd` every trial on the trial page
  ran on; no trial ran on `734c27a`. On it the model he chose is built and merged into main (`0c4c5e5`). Counted in `packages/catalog/model` at `53654e6`: its lock keeps 162 rules, 143 of the kinds a proof
  covers, 8 across instances and 11 "can happen"; 63 stories; 184 mutants. That the 143 are proved, the 8 searched and the 11
  reached is by the build's own report. The per-row model is on a branch of its own, not on main, as the fallback
  (96 proved, 3 searched, by the build's own report).
  His
  words: "All I know is I want the latest version of alchemy. We will likely need to update effect & alchemy again
  before Wednesday comes." How often it moves, under decision 1: "In the repo, re-pin only when needed"; one pin's
  builds are 38.7 MB in the repository, measured. The options put with it, as the architecture's record gives them ([its
  DECISIONS.md](../ideal-architecture/DECISIONS.md), "Alchemy, where the pinned build is kept and how often it moves"):
  the files in the repository, moved only when needed; the files as release assets on GitHub; in the repository, moved
  often. Which was recommended is not on record here.
- **What is kept of what is deployed.** His words: "We can always tear down & redeploy from scratch. The idea is that we
  get our ideal version built. I don't care about anything we've deployed yet we can start from scratch so that we have
  the best names & things." So the rule that a model, an aggregate or an event is never renamed binds only from the
  first deploy he keeps. Adoption of rows already stored (decision 37) was dropped later the same day: "Start empty".
- **Names.** Not his answer: proposed, and open until the first hosted deploy he keeps stores an event under them. The
  aggregates are `Import`, `Row` and `Group`, in the model `Catalog` with `CatalogApi`. The trial page's `ImportLife`,
  `RowUnit`, `GroupUnit`, `Review` and `ReviewApi` are these.
- **A rule that each command can happen.** Question: the library now has `sometimes` rules, which the search answers
  "reached" or "unreached"; does each command get one, beside the stories? Answer: "Yes, one per command". On main the
  lock keeps the eleven, one for each command (counted here); that each is reached is by the build's own report; not
  run on any trial model.
  Options, as the architecture's record gives them: "Yes, one per command"; "Stories only" (put to him as a search,
  not a proof). Which was recommended is not on record. I chose.
- **What holds the standing of each rule.** Answer: "The library's lock file": the library's `lock` option records each
  rule's standing, in place of a list written by hand, once it is shown to catch a rule that slipped. Not yet run.
  Options, as the architecture's record gives them: "The library's lock file"; "Both"; "Keep the hand-written list".
  Which was recommended is not on record. I chose.
  Corrected later the same day: at the pin the lock keeps each rule's text, not its standing; his answer then, "Lock
  plus the library's proved list", is under "the lock file corrected, a press that changes nothing, a keep after an
  earlier decision, a waiting undo" below.
- **What is shown on Wednesday 2026-11-25.** Answer: "Chosen design, parked one as fallback": the model with a group as
  one unit is the one built for `main`; the per-row model stays on a branch as what is shown if the chosen one is not
  merged by Tuesday evening. As the architecture's record has it: if the chosen model is not checked and merged by the
  evening of 2026-11-24, he shows Verify on the per-row model from a local branch on his own machine, not in this
  repository, and says plainly that it is the alternative he did not choose; that branch is kept running on the pinned
  build and gets nothing else. The options he saw are not on record, nor is a recommendation. I chose.
- **Where decision 34's search runs in CI** (34a): answered later the same day, under "a keep and its rivals, a group
  taken back over a changed row, waiting acts, and where the search runs" below.

For Wednesday neither the options he saw nor a recommendation is on record; for the other two, no recommendation is.

### 2026-11-22 — a keep and its rivals, a group taken back over a changed row, waiting acts, and where the search runs

Further answers by dialog on the same day. Of each but 34a: I chose; the agent recommended the same. Of 34a: I chose;
which was recommended is not on record. Of the four that are about several people at once (14a, 14b, the group undo
over a changed row, waiting acts): he picked the recommended option, later the same day said he had not had the
picture of who Ana, Dana and Carl were, and they stand as consequences of the rule he then chose (the entry "several
people on one import: the standing rule", below). Reverse each: a new decision by him.

**Deciding a rival** (14a under decision 14). Question: rows 4 and 10 share a SKU; Ana keeps row 4, which leaves row 10
out by rule; Dana, seeing that, decides row 10 herself anyway; does her decision win over the keep? Options: "Yes, and
a clash is shown again" (Recommended); "No, the keep holds" (her act refused with "row 4 was kept by Ana"). Answer:
"Yes, and a clash is shown again": row 10 takes her decision; if that leaves two kept rows with one SKU, the review
flags the clash again as needing a decision, and neither row imports until someone settles it. An accepted fix on the
rival is not such a decision (his later answer "No, row 10 stays out", under "the four answers settled under the
rule", below).

**Two keeps at once** (14b under decision 14). Question: in the same moment Ana keeps row 4 and Dana keeps row 10,
neither having seen the other's; as modelled both are taken and both rows end up left out, which neither chose.
Options: "Both kept, clash shown again" (Recommended); "Second keep refused" (a rule reading both rows, not run); "Both
left out, as modelled". Answer: "Both kept, clash shown again": both keeps are recorded, the review sees two kept rows
with one SKU and flags the clash, naming both people; no row is left out that nobody chose to leave out. The question
and its third option are recorded as he saw them; "as modelled" there is only half true: `review14` takes both keeps as
row acts, and the leave-out of both rows was the brief's written rule for `review`, which no model contains and which
did not run.

So under decision 14 a decision someone makes on a rival after the keep wins over the keep, with a clash shown when it
would import both rows with one SKU, and two keeps of one SKU are a clash, not two leave-outs. An accept made on a
rival after the keep does not count as such a decision (his later answer "No, row 10 stays out"). That
changes the rule `review` applies to rivals; it is in no model and not run. His later answer, "As today, never
overwrite a choice" (under "the lock file corrected, a press that changes nothing, a keep after an earlier decision, a
waiting undo" below), is of the other order, a rival decided before the keep: one whose decision made before the keep
is only accepted fixes, a person's or a group's, is left out by the keep; one kept or edited before it is not
overwritten, and the clash is shown.

**Group undo, changed row.** Question: Ana accepts a fix for 12 rows; Dana types a quantity on row 14 on top of it; Ana
undoes her group; the model leaves row 14 with Dana's whole decision, the group's fix included, where today's app strips
the group's fix. Options: "Row 14 stays whole" (Recommended); "Strip the group's part". Answer: "Row 14 stays whole":
her decision stands as she made it, and the screen names it ("Row 14 was changed by Dana and stays"). So where the
reading of a row through its groups differs from today's `act` on such a row, the model's reading is the one chosen;
today's `act` changes at the move that puts the review on the model.

**Waiting acts and a group.** Question: he had been told, with decision 7, that a colleague's group makes every act from
a screen that has not received it "refused and shown again, on any row"; the brief says a waiting act on a row the
group does not touch is sent again by itself, and one on a row it touches is held and shown with both. Which? Options:
"Yes: resend untouched, hold touched" (Recommended); "Show every refused act again". Answer: "Yes: resend untouched,
hold touched". Not run.

**Where each model's search runs in CI** (34a under decision 34). Question: where in CI does each model's search run?
Answer: "Own job + nightly, no new infrastructure". Rejected: "Also replay from your remote cache"; "Full copy of
beep-effect's tiers". Which of the three was recommended is not on record here.

Two notes:

- Founding an organization (21a under decision 21) stays open, to be asked when move 6 opens, as he chose for the
  decisions that wait for their move. Nothing is recommended beyond his earlier infra answer I8, "Close sign-up; I add
  accounts".
- He was not told, when he answered decision 39 (what is kept for ever), that each act on a group is an object kept for
  ever, taken back or not, with its rows' text. He is to be told.

### 2026-11-22 — the lock file corrected, a press that changes nothing, a keep after an earlier decision, a waiting undo

Further answers by dialog on the same day. Of each: I chose; the agent recommended the same. Of the three that are about
several people at once (the press that changed nothing, the keep after an earlier decision, the waiting undo): he picked the recommended option, later the same day said he had not had the
picture of who Ana, Dana and Carl were, and they stand as consequences of the rule he then chose (the entry "several
people on one import: the standing rule", below). Reverse each: a new decision by him.

**Lock file.** A correction of his answer "The library's lock file" (under "the pin, the names, and what holds the
rules' standing" above), which stays recorded as it was. Question: he had chosen the library's lock file to hold each
rule's standing; at the pin `734c27a` the lock keeps each rule's text, not its standing, so a rule that slips from
proved to checked with its text unchanged passes the lock, and the library holds standing with `require.proved`, a list
of rule names. Options: "Lock plus the library's proved list" (Recommended); "Lock plus our own list"; "Lock only".
Answer: "Lock plus the library's proved list": the lock catches a rule removed or reworded; `require.proved` fails the
build when a named rule is no longer proved; no hand-written assertions.

What follows from it, as the library at the pin and the model on main show it:

- The lock and `require` are options of Verify's reports only: `Verify.report` and `Verify.model` over a model, and
  `Verify.aggregate`. `Prove.report` (an aggregate) and `Prove.decisionReport` (a decision) take the source file, and
  for an aggregate the decisions that record on it; neither takes a lock or a list.
- In `bun run check` the `prove` task runs five tests: the import's own 37 rules for each of its seven commands under
  `Prove.report(Import)`, and each of `Deciding`, `Undoing`, `DecidingGroup` and `UndoingGroup` under
  `Prove.decisionReport`. Each fails on any rule its report does not give as proved, whatever its name, with what the
  solver found. A decision's test holds its count of paths, that every state it leaves fits its aggregate's schema,
  that some state lets it record, and that the prover read every check. Which rules there
  are is not checked there: in `bun run check` a rule that slips is caught by the report itself, and a rule taken out of
  a decision or renamed is not caught; the lock catches it, in `check:full`, CI's `proofs` job and the nightly run. The
  lists of rule names written by hand (`packages/catalog/model/test/rules.ts`) are on the per-row model's branch only,
  a branch of its own, not on main.
- The lock acts in `check:full`, CI's `proofs` job and the nightly run, where `Catalog.verify.test.ts` runs
  `Verify.report` over `Catalog` with `lock: "./Catalog.lock.json"` and fails on a rule the lock holds differently or a
  rule relocked. On main that test passes `require.proved` with every rule the lock keeps of the kinds a proof covers:
  143 at `53654e6` (122 transitions, 19 invariants, 2 relations, counted in `Catalog.lock.json`), in place of the assertion by
  kind it had before.
- The check that every decision recording on a row or a group states that aggregate's rules on who may change it
  that can fail in it (three for an undo, two for an act): on main each of the four decision proofs calls
  `missingRules` (`packages/catalog/model/test/proving.ts`), which fails, naming the decision, when one leaves out one
  of them. It was removed with the hand-written lists and then
  restored; his answer did not name it, and he was asked later the same day: "Keep it, named as ours" (under "the four
  answers settled under the rule", below).

**Press that changed nothing.** Question: Ana's group leaves 12 rows out; Dana presses something on row 14 that changes
nothing, because the row already reads that way through the group; Ana undoes her group; as written, row 14 stays left
out and the screen says Dana changed it. Options: "No change, Ana's undo applies" (Recommended); "Dana's press stands".
Answer: "No change, Ana's undo applies": Dana's press is answered "no change" and is not recorded as hers, as decision 3
has it; after Ana's undo row 14 is undecided like the other 11. "Row 14 stays whole" holds only for a press that changed
the row. So a row's act carries what its sender says of the reading (`asItReads`: the act leaves the row reading as it
reads now through its groups), as it carries `covered`, and such an act records nothing. The trial model `review15`
makes that change, its results on the trial page's seventh round, and takes that exit only after the checks of the
decision the sender saw on the row and of the matching, so a press from a screen that missed a later decision there,
or one made on an older matching, is refused and held, as decision 2 has it, not answered "no change". No rule holds
that order. Its saw half is held by one story ("a press over a group from a screen that missed a later decision on the
row is refused and held, not answered no change") and its matching half by another ("a press over a group made on an
older matching is refused and held, not answered no change"), each shown by its own mutant, which the prover still
proves: with the exit put back ahead of the check of what the sender saw, every rule is still proved and both stories
fail; with it moved between the two checks, every rule is still proved and only the matching story fails. On
`review15` the row's act has 284 paths and 135 rules are proved, with 46 stories. No rule checks what the sender says.
In this repository, at `53654e6`, `Deciding.decision.ts` has the same exit, taken after the checks of the decision the
sender saw and of the matching. Both halves have their story in `test/Group.story.test.ts` ("a press from a screen
that is behind is held, not lost as no change", Carl's; "a covered press made on an older matching is held too") and
their mutant (`row-covered-early`, the exit ahead of the check of what the sender saw; `row-covered-before-matching`,
the exit between the two checks).

**Keep vs earlier** (decision 14a's other order, under decision 14). Question: row 10 already had a decision before Ana
keeps row 4: does the keep leave it out? Options: "As today, never overwrite a choice" (Recommended); "Any earlier
decision is a clash". Answer: "As today, never overwrite a choice": a rival whose decision was only accepted fixes, by a
person or by a group, is left out by the keep, as today; a rival someone deliberately kept or edited is not overwritten:
the clash is shown, naming both people, and neither row imports until it is settled. It is the other order from 14a
above, a rival decided before the keep, and leaves 14a as it was for a decision made after the keep; an accept made on
a rival after the keep does not count there ("No, row 10 stays out", below). It changes the rule `review` applies
to rivals (decision 14 of the brief has the three cases). In no model and not run.

**Waiting undo.** Question: when a colleague's group lands, what happens to a waiting undo on a row the group does not
touch? Options: "Sent again by itself" (Recommended); "Ask to press undo again". Answer: "Sent again by itself"; only an
undo on a row the group touched is held and shown. So his earlier "Yes, refuse and show" for an undo behind a group
(under "an undo after a group, and an undo behind a group" above) asks the person to press undo again only on a row the
group touched. Not run.

### 2026-11-22 — rows already stored: start empty

This replaces decision 37's answer. His words, the same day: "Who is Carl, Dana & Ana I'm not sure who these 'people'
are so I've been hitting recommended answers this whole time. Is this somehow related to existing data or something?
This can all be thrown away as far as I'm concerned if so." Earlier that day he had said: "We can always tear down &
redeploy from scratch... I don't care about anything we've deployed yet we can start from scratch so that we have the
best names & things."

Question: "Rows the current app has already stored (imports, items, organizations): should the new model carry them
over, or start with nothing? Nothing is deployed anywhere, so today that data exists only in local development
databases." Options: "Start empty (Recommended)": no carry-over is built; a fresh database starts on the new model;
local development data is reset. "Carry it over". Answer: "Start empty (Recommended)". I chose; the agent recommended
the same.

What it replaces, kept as history. Decision 37 was answered first "Adopt at first touch" (under "decisions 28, 32, 33
and 36 to 40" above). He was then asked which mechanism adopts stored data, and picked "The library's import
(Recommended)"; the other options were "An Adopt command, proved" and "Try both in move 3, then ask". "Start empty"
replaced both answers the same day. Neither is the plan.

What it means: the new model's migrations create its tables on an empty database; the seeds (the test accounts, the
seeded organization's reference data) are written for the new model; local development data is reset with
`bun run db:reset`; no carry-over code or test exists. No `Adopt…` command, no rewritten rule for adoption, no use of the
library's `import` for it. Reverse: a new decision by him, before the first deploy he keeps holds data. It is about
the rows the current app stored before the model: a stage's own events, and the rows the model writes from move 3 on,
stay across later moves' deploys on that stage, and a move's migrations add its tables beside them (the brief, "What
each move needs from Benjamin, by hand").

### 2026-11-22 — several people on one import: the standing rule

Question: "Several people reviewing the same import at the same time is what most of my recent questions were about,
and what the Alchemy model proves rules for. How much of that do you want?" Options: "Keep it, stop asking me
(Recommended)": what is built and proved stays; for remaining edge cases one rule is applied without asking him: a
press from a screen that is behind is never silently dropped or applied, it is held and shown; what was decided that
way is listed so he can overrule any of it; the answers he already clicked stand as that rule's consequences. "One
person at a time". "Keep it, walk me through it". Answer: "Keep it, stop asking me (Recommended)". I chose; the agent
recommended the same.

His standing decision. The rule: "a press from a screen that is behind is never silently dropped or applied, it is held
and shown". What is built and proved stays. Every edge case among several people from now on is settled by it without
asking him, and listed under "Decided by the rule, for him to overrule", below. His earlier answers of 2026-11-22 of
that kind stand as the rule's consequences: each entry above says so. Questions of another kind (what a page shows, who
founds an organization, which vendor, which key) are still his. Reverse: a new decision by him, or any line of the list
overruled.

### 2026-11-22 — the four answers settled under the rule

Asked by dialog the same day. Of each: I chose; the agent recommended the same. The first three are about several
people at once: of each, he picked the recommended option, later the same day said he had not had the picture of who
Ana, Dana and Carl were, and they stand as consequences of the rule he then chose. The fourth is not about several
people. Reverse each: a new decision by him.

**A stale press that matches what the row holds** (found while building the model). Question: "Carl's screen is behind:
Dana undid her last decision on row 14, so the row again holds her earlier fix F1 and Ana's group covers it. Carl, not
having seen the undo, presses F1 on the row. The model answers 'no change' and drops the press. Should a stale press
that happens to match what the row holds be dropped or held?" Options: "Hold it when behind (Recommended)": the early
'no change' is given only when the sender has seen the row's latest decision, or the row's own decision is newer than
the last group; otherwise the press is refused and shown. "Keep 'no change' as decided". Answer: "Hold it when behind
(Recommended)". It narrows his answer of 2026-11-19, "Answer says 'no change'", as the model read it ("no change,
whoever decided it and whether or not the sender has seen it"), for this one case. Built at `53654e6`: from a screen
that has not seen the row's decision, `Deciding` answers a press its sender says no group covers "no change" only when
the row's own decision is newer than the last group; otherwise it refuses with `DecidedSince`, or `PutBackSince` when
what the sender saw was taken back, and Carl's press is refused `PutBackSince` and held. The story is "a press that
matches what the row holds is held when its screen is behind a group" (`test/Group.story.test.ts`), with the mutants
`row-same-behind` and `row-same-untouched-behind`. Not in the trial model `review15`; no trial numbers on `dbfd0dd`;
that its proofs pass is by the build's own report.

**A warning before a group's undo** (under decision 8). Question: "Ana is about to undo her group. Her screen already
holds a later decision by Dana on row 14 of that group, which the undo will leave in place. Does the screen warn Ana
before the undo, or only say so after?" Options: "Say it after only (Recommended)"; "Warn before, when known". Answer:
"Say it after only (Recommended)". The screen says "Row 14 was changed by Dana and stays" once the undo has landed, and
gives no warning before. Not run.

**An accepted fix on a rival after a keep** (under decision 14). Question: "Ana keeps row 4 of two rows sharing a SKU,
which leaves rival row 10 out. Afterwards someone accepts a suggested fix on row 10 (not a deliberate keep or edit).
Does that accept count as a decision that wins over the keep?" Options: "No, row 10 stays out (Recommended)": an
accepted fix on a rival is treated the same whenever it was made; only a deliberate keep or edit after the keep wins
over it and shows the clash. "Yes, it wins and clashes". Answer: "No, row 10 stays out (Recommended)". In no model and
not run.

**Our check of whose act a decision records.** Question: "You answered 'no hand-written assertions' ... One check of
ours remains, restored without asking you: each decision that records on a row or group must state the three
who-may-change rules. Does it stay?" Options: "Keep it, named as ours (Recommended)"; "Remove it". Answer: "Keep it,
named as ours (Recommended)". I chose; the agent recommended the same. So "no hand-written assertions" means no
hand-written list of rule names or standings; this one check, `missingRules` in `packages/catalog/model/test/proving.ts`,
called by each of the four decision proofs on main, is kept and named as ours.

### Decided by the rule, for him to overrule

Each edge case among several people that the rule "a press from a screen that is behind is never silently dropped or
applied, it is held and shown" settles, one line each: the case; what the rule gives; where it is built or will be.
Overrule any line by saying so.

- A stale press whose text matches what the row holds, from a screen that missed the row's latest decision, on a row
  whose own decision is not newer than the last group; refused and held with both, not answered "no change"; built in
  `Deciding` (`packages/catalog/model/src/Review/Deciding.decision.ts`) at `53654e6`, with the story "a press that
  matches what the row holds is held when its screen is behind a group" and the mutant `row-same-behind`.
- The same text made again on a newer matching than the row's decision; a change, recorded on the matching now (a
  press made on an older matching is refused `MatchedSince`); built in `Deciding` (`onItsMatching`) at `53654e6`, with
  the story "the same decision made again on a newer matching is a change, and made on the older one it is refused" and
  the mutants `row-same-matching` and `row-same-unseen-matching`.
- A press whose sender saw a decision that was taken back since, so an older one is there again; refused
  `PutBackSince`, naming whose decision is there again, and held with both like `DecidedSince`, the screen saying the
  decision it showed was taken back, not that someone decided since; built in `Deciding` at `53654e6`, with the story
  "when the decision its sender saw was taken back and an older one is there again, the refusal says so" and the
  mutants `row-putback` and `row-putback-covered`; the queue's handling, move 3.
- A row's undo of a decision that a later group in force covers, by its sender's word; refused `GroupedAfter`, naming
  the import's last group in force, as a group's undo under a later group is, and taken once that group is taken back;
  built in `Undoing` (`UndoRowStep.ARowsUndoSaysNoLaterGroupCoversIt`, the sender's `covered`) at `53654e6`, with the story "a decision a
  later group covers is not taken back from under it" and the mutant `undo-covered`.
- A covered press sent twice (the same step, sender and text), its first answer lost; written once, the second answered
  with nothing new recorded and not refused with the sender's own decision; built in `Deciding` at `53654e6`, with the
  story "a covered press sent twice is written once and answered the same" and the mutant `row-resend-covered`.
- A press from a screen that has not received an undo landed on the row, a late copy of the very press taken back
  among them; refused `UndoneSince`, naming who took it back and which change, and held, not written over what the undo
  put back; built in `Deciding` (`sawUndone`) at `53654e6`, with the stories "a press drawn before an undo is not
  written over what the undo put back" and "a press sent again after its sender took it back is not written a second
  time" and the mutant `row-undone`; the queue's handling, move 3.
- A row's undo pressed on a screen that has not received a match; refused `MatchedSince` and held, as a row's act is,
  and taken once made on the matching now; built in `Undoing` (`madeOn`) at `53654e6`, with the story "a row's undo
  pressed on a screen that has not received a match is refused and held, and taken once it has" and the mutant
  `undo-madeon`.
- A row's undo from a screen that has not received an undo landed on the row: another person decided over the
  sender's decision and took that back, so the row holds the sender's decision again as that screen shows it; refused
  `UndoneSince`, naming who took that undo and which change, and held, as a row's act is, and taken once the screen has
  it; built in `Undoing` (`sawUndone`, `UndoRowStep.AnUndoIsMadeOnAScreenThatHasTheRowsLastUndo`) after `4ffd798`,
  with the story "a row's undo from a screen that has neither another person's decision over its sender's nor that
  person's undo is held, not applied" and the mutant `undo-undone`.
- A press or an undo sent twice, its first answer lost, with another person's act landing between (a match for a
  press; a group act, or a confirm and a reopening, for an undo); answered as the first time, with nothing new
  recorded; a press sent twice after a group act landed is still refused `GroupedSince` until the screen has it, and
  sent again then on a row no group covers it is refused `DecidedSince`, naming the sender's own decision, unless the
  queue knows its own act from the stream first (move 3's work, not built; a case in Proof 3; no story); built
  in `Deciding` and `Undoing` at `53654e6`, with the stories "a press sent twice with a match landing between is
  answered as the first time", "an undo sent twice is answered as the first time when a group act landed between" and
  "an undo sent twice is answered as the first time when the import was confirmed and opened again between", and the
  mutants `row-resend-matched`, `undo-resend-grouped` and `undo-resend-reopened`.
- A group's undo from a screen that has not received every change of the import; refused `ReviewMovedOn`, naming the
  import's last change, and held, as a group's act is, and taken once the screen has every change; taken, it takes
  back only its sender's own act and touches no row, so a row another person decided since keeps that whole decision
  ("Row 14 stays whole"). The check is of the whole import, since the model keeps no reading of a group's rows: a
  change on a row outside the group holds the undo too. Built in `UndoingGroup` (`seen`,
  `UndoGroup.AGroupsUndoIsMadeOnEveryChange`) after `d075922`, with the story "a group's undo from a screen that is
  behind on the rows is held, and taken once the screen has them, touching none" and the mutant `gundo-seen`. This
  line said before that such an undo is taken; that was not the rule's doing and is withdrawn.
- A group's undo while the undoer's screen holds a later decision on one of its rows; no warning before, the screen
  names the row after the undo lands ("Row 14 was changed by Dana and stays"); the Review step's screen, move 3.
- A suggested fix accepted on a rival row after a keep; the rival stays out, as an accept made before the keep; only a
  deliberate keep or edit after the keep wins and shows the clash; `review`'s rule for rivals, move 3.

### 2026-11-22 — decision 33 reversed: the prover reads `.make`

Asked again after the rule "no `@effect-diagnostics` comment in any file" met the eight files decision 33 had excepted
(five of the review's model, three of the patches' tests), each with the one line that turns `newSchemaClass` off.

| Question | Options, the recommended one first | Answer |
| --- | --- | --- |
| The prover knows an event or a rejection only by `new`, and the rule against diagnostic comments has no exception. What happens to the eight files with a `decide`? | Teach the prover `.make`, in the repository's patch to it, proved with mutants like the rest of the patch; keep these 8 as exceptions; `new` everywhere, no comment | "Teach the prover .make" |

I chose; the agent recommended the same. Reverse it: a new decision by him.

Built 2026-11-23 in `packages/patches/alchemy-domain/03-a-schemas-own-guards.patch`: `X.make(fields)` of an event or a
rejection is read as the instance `new X(fields)` builds, held by the mutant `make-is-not-new`. The review's model and
the patches' test aggregates build with `.make`, no file of either holds a diagnostic comment, and the scratchpad's
`verify` template and its check lost the exception with them. The five proofs pass with the path counts their tests
state.

### 2026-11-25 — a change number's 0 for "none" stays in the model's state

Asked after the model's invariants were rewritten to say their claim (`746c6ab7`): the 0 in a group's `undoneAt`
that says "not taken back" is absence written as a value, which SF-3 refuses elsewhere. It is one of a family in the
same model: `under`, `topGroup`, `lastGroup`, `confirmedAt` and a row's `Level.change`.

| Question | Options, the recommended one first | Answer |
| --- | --- | --- |
| What happens to the 0 in a group's `undoneAt`? | Keep 0, read through `inForce` in the model file; an `Option` on `undoneAt` only; an `Option` for all five, as a goal | "Keep 0, read via inForce" |

I chose; the agent recommended the same. Reverse it: a new decision by him, for all five at once, with an experiment
in the scratchpad first: the prover's library reads `Option.isSome`, `match` and `exists`, and no state of this model
has held an `Option` yet.

Built in `packages/catalog/model/src/Catalog.model.ts`: `inForce` is the one place the model's invariants read the 0.
The rules of `Group` and of the two decisions that record on it still compare `undoneAt` with 0 as written: the
prover reads their code, and a helper there was not tried.

### 2026-11-26 — Foldkit is not used

Said by him, unasked, while the sweep for where the library's blocks replace hand-written code was being set up:
"No need for foldkit". Question: is `@alchemy.run/domain/Foldkit` among the things the app uses? Answer: no. It is the
one named exception to "make use of ever single thing" (2026-11-19). The brief's row gave it one admin page, "Model
calls today", built as a Foldkit program at move 7; that page, if it is built, is a React screen on the app's atoms
following `AllowanceToday`, as every other screen is ([the Foldkit page](research/concepts/foldkit.md) says what a
client that is not Foldkit uses). No options were put to him and no recommendation was given. Reverse: a new decision
by him.

### 2026-11-26 — The brief is signed

Said by him after the goal [alchemy-domain-uptake](../../goals/alchemy-domain-uptake/SPEC.md) was handed to him, whose
PLAN named the unsigned brief as its one blocker: "I've approved". Question: is the brief signed, so that the build
past the review's model on main may start? Answer: yes. The moves start in the brief's order; each move's open
decisions (42 to 56, 60 to 62, 21a) are still put to him when the move opens, and every deploy stays his. No options
were put to him and no recommendation was given. Reverse: a new decision by him.

### 2026-11-26 — Move 1's three open points

Put to him after move 1 was pushed (pull request 32), through `/grill-me`.

| Question | Options, the recommended one first | Answer |
| --- | --- | --- |
| How far does the file-ending law (`laws block-files`) reach? | Hold all kinds: an aggregate, a decision, a model and a command sit in a file with their own ending too, and a contract package declares no block of the library outside its reserved endings; model packages only; leave it at the eleven kinds with a listed ending | "Hold all kinds" |
| `src/**/*.rules.ts` became an input of the model's four tasks because `Review/ItemsOfRow.context.ts`, a handler's context, imports five rule files. Which way out? | Rename the context to an ending the proofs do not read and drop `*.rules.ts` from the four tasks; name the five files only; keep every rule file as an input | "Rename the context" |
| How do the tutorial's parts 2 and 3 stand until a view and a policy exist? | Expected to fail (`it.effect.fails`), red the day the block lands; red from today; removed until their move | "Expected to fail" |

I chose; the agent recommended the same, all three. Rejected: a law that stops at model packages or at the eleven
kinds (a misplaced aggregate or command would be left to review); the five rule files named one by one, or all
seventeen kept as inputs (a proof run after an edit to a rule no `decide` reads); tutorial tests red from today (the
branch could not merge before move 5) or removed (nothing would say they are owed). Reverse: a new decision by him.

The context's new ending, asked next: `.reference.ts` (`Review/ItemsOfRow.reference.ts`: it is a `Context.Reference`
with a default, the only one in the repository), against `.port.ts` (it has a default and no adapter) and folding it
into `Review.rules.ts` (a rules file would import `effect/Context`). I chose; the agent recommended the same.

### 2026-11-26 — Move 2 opens: the pin, and where its code lives

The pin first. Said by him when move 2 opened: "do the re-pin". `@alchemy.run/better-auth` is a root of the pin from
that day, at the same commit, `e1c3e6d` (19 packages). `@alchemy.run/test` is not: the registry builds no such
package, and it stays npm's build in `apps/inventory`, as he chose for the harness.

Then four questions, put to him before any code of the move.

| Question | Options, the recommended one first | Answer |
| --- | --- | --- |
| Which package holds the `Usage` model? | A context of its own, `packages/usage` (`model` now, `host` when it is hosted); a second model inside `packages/access/model` | "packages/usage" |
| Where does the model's Worker live? | A second app, `apps/model`, with one new row in the boundaries law so `packages/infra` may declare it; a second entry inside `apps/inventory`; a host package under `packages/` | "A second app, apps/model" |
| What does `bun run dev` run once there are two Workers? | Vite as today, the models in memory inside the site's Worker, with `bun run dev:alchemy` beside it for the Durable Objects host; `alchemy dev` with state in memory (decision 30 as first answered); `alchemy dev` with a local state file | "Keep Vite; dev:alchemy beside it" |
| How is the mutants runner shared by a second model? | One shared Python script given the package folder; a rewrite as `bun run beep mutants <package>` in the repository's Effect CLI; a copy of `run.py` in each package | "Rewrite in the Effect CLI" |

I chose; the agent recommended the same for the first three. On the mutants runner I chose against the
recommendation: it is rewritten in the CLI, beside the laws, not kept as Python. The rewrite keeps the catalog's 192
mutant keys under its listing, and the nightly calls the new command. Decision 30's answer for `bun run dev` is
replaced by the third row. Rejected: `Usage` inside the access model's package (move 7 hosts it apart); the Worker as
a second entry of the site's app or as a library package; a local database and secret lost on every start of
`bun run dev`; two copies of one runner. Reverse: a new decision by him.

### 2026-11-26 — Move 2, second round: who asks, staging, what a call keeps, the count

| Question | Options, the recommended one first | Answer |
| --- | --- | --- |
| The site's Worker sends `TakeCall` over the service binding. How does the model's Worker know who is asking? | The site's Worker forwards the person's cookie and page-member header, and the model's Worker reads the session itself; the site's Worker sends the member it resolved, trusted because only the binding reaches that Api | "Forward the cookie" |
| Is the staging deploy one I keep from move 2? | Wiped like a preview until I say otherwise; kept from move 2 | "Wiped like a preview" |
| What does `CallTaken` keep? | The organization, the day, the member's id and the purpose (view, check or suggest); the organization and the day only | "Org, day, who, purpose" |
| Is the day's count (`AllowanceToday`) shown at move 2, and who may read it? | No screen yet, and the read admits every member of the organization, viewers included; a line beside the table assistant for every member; admins only, first shown at move 7 | "No screen yet; any member may read" |

I chose; the agent recommended the same, all four. So: one session read more for each model call, and Better Auth on
the model's Worker; the names `Usage`, `Allowance` and `CallTaken` stay proposals until a deploy I keep; nothing a
`modelCall` row records today is lost in the event; and nothing a person sees changes at move 2. A count on a screen
is a new number and sentence, asked when a screen needs it. Rejected: an actor taken on the caller's word; names
fixed by the first staging deploy; a call recorded without who took it; a new line on screen in this move. Reverse:
a new decision by him.

### 2026-11-26 — Move 2, third round: the old table, pushed reads, the session's port

| Question | Options, the recommended one first | Answer |
| --- | --- | --- |
| What happens to the `modelCall` table once the model counts the calls? | Kept, unread and unwritten, until move 7, and dropped then by a numbered migration; dropped now by a migration, which deletes its rows on production and staging; removed from `0001` only | "Keep it, unused, until move 7" |
| How does "this page is one member's" hold for a pushed read, which cannot carry the page-member header? | The page's member id in the socket's address, checked against the cookie by the site's Worker before it forwards; the page closes its reads when another tab says who is signed in changed, and nothing more; the member in every view's key | "Member id in the socket's address" |
| How long may an open pushed read go before it is judged again? | The earlier of the session's end and one minute; of the session's end and five minutes; the session's own end only | "One minute at most" |
| Where do the one session lookup and the member check live, so every model can use them? | A port in the kernel, implemented once in `access/host`; `apps/model` builds every model's Session Layer from `access/host`; an exception in the boundaries law | "A port in the kernel" |

I chose; the agent recommended the same, all four. So no stored row is deleted at move 2; a pushed read that
reconnects under another person's cookie is refused and the page asks to load again; a revoked session stops
receiving within a minute; and the boundaries law stays as it is. Rejected: deleting the record of who used a call
before I have said whether it matters; a push for one account reaching another account's page; a revoked session
that keeps receiving for days; contexts coupled through one host. Reverse: a new decision by him.

### 2026-11-26 — Move 2, fourth round: the deploy token, the deploy's wait, telemetry, the harness test

| Question | Options, the recommended one first | Answer |
| --- | --- | --- |
| The model's Worker brings the library's Backfill, which runs on a Cloudflare Workflow, and production's deploy token names no such permission. How is the token made ready? | The permission is added to the GitHub stack's code and to `beep infra setup`'s check of my preview token, and I apply the stack before move 2's first deploy; nothing until a deploy is refused and names the group | "Add the permission first" |
| The library waits up to 30 minutes for a new view to be filled and GitHub ends a deploy job after 20. Which gives way? | The three deploy jobs get 45 minutes; `backfillTimeout` of about 12 minutes; both left as they are | "Deploy jobs to 45 minutes" |
| Which stages does the model's Worker send its own spans and metrics from? | The same rule and collector as Cloudflare's own telemetry (staging and prod when the address is set, locally through `bun run telemetry`); previews too; not wired at move 2 | "Same rule, same collector" |
| How does the harness test of the allowance reach `TakeCall`, which only the service binding serves, and where does it live? | Beside the stack test in `apps/inventory/test/stack`, sent to the local address `alchemy dev` gives the model's Worker; through the site's Worker as a page does; in `apps/model` with a harness of its own | "Beside the stack test" |

I chose; the agent recommended the same, all four. Applying the GitHub stack stays mine. The exact name of
Cloudflare's permission for Workflows was not checked when I was asked: it is read from the provider before the
stack's code changes. Rejected: a first deploy that fails halfway; a fill cut off with no word of why; preview
traffic at the collector; a second package that declares the harness. Reverse: a new decision by him.

Not asked, with the reason. What identifies a model call in the vocabulary (the ratified term `ModelCall` names the
`modelCall` table's key): the table stays until move 7, so the term is true until then.

### 2026-11-26 — Move 2: which Worker builds Better Auth on Alchemy's package

Asked once the pinned `@alchemy.run/better-auth` had been read: its `BetterAuth` needs Alchemy's runtime context and
an Alchemy resource for its secret (`src/BetterAuth.ts`), so it runs only inside an Alchemy Worker, and the site's
Worker is a plain `fetch` that keeps `/api/auth/*` (decision 31). Options, the recommended one first: the model's
Worker only, as a second construction from the one options module, with the package's own migration turned off and
the site's secret passed in, while the site's Worker keeps `betterAuth()`; the site's Worker rebuilt as an Alchemy
Worker; only the model's Worker builds it and sign-in is forwarded across the binding. Answer: "Model's Worker only".
I chose; the agent recommended the same. This narrows my answer of the same day that `@beep/better-auth` is "built on
Alchemy's `BetterAuth`": that holds for the model's Worker. Same tables, secret and cookie, so one sign-in covers
both Workers. Rejected: reversing the site's plain Worker, or decision 31's list of what stays on it. Reverse: a new
decision by him.

### 2026-11-27 — Move 2, after the first slices were built: the limit's home, a gap in the library, a taken id

| Question | Options, the recommended one first | Answer |
| --- | --- | --- |
| The limit of 40 calls a day and the three purposes of a call live in access's contract, which the `Usage` model may not import. Where does the one copy live? | A new `packages/usage/contract`, which also takes the `ModelAllowance` gateway at the hosted half; the kernel; each context keeps its own copy | "packages/usage/contract" |
| Verify gives every command of a found sequence the same time and replays it as a story that starts on 2026-01-01, so a model whose `decide` reads the clock fails the replay. How is the gap handled? | A repository patch with its own test, dropped when the library fixes it; the test keeps starting each replay at the epoch; reported upstream only | "A repository patch" |
| What does staging an import under an id another organization already used answer? | Today's "No import with that id in your organization."; "already staged" | "Today's not-found sentence" |

I chose; the agent recommended the same, all three. Rejected: a number and a list of one context in the kernel, or
three copies no check compares; a test that rests on the solver picking the epoch; telling a member plainly that
another organization's import exists. Reverse: a new decision by him.

Decided by the rule, for him to overrule. A live read that lost its connection is said with today's "The server
could not be reached..." and an undeclared failure with today's "Something went wrong on our side...": no new words
(the brief's no-go). In the catalog's model the role is checked before the organization, as today's handlers do
(`requireRole("editor")`, then the import is looked up), so a viewer of another organization reads the sentence
about their own role.

### 2026-11-27 — Move 2, after the second round: the limit's copies, the ontology mark, Usage's refusal

| Question | Options, the recommended one first | Answer |
| --- | --- | --- |
| The boundaries law lets neither access's contract, access's model nor the catalog's in-memory ports read `packages/usage/contract`, so the limit of 40 and the three purposes are still written in three places. What holds the copies together until the old allowance is deleted? | A test in a package that may read all three; a new row of the law that opens the usage contract to every contract and model; the kernel holds them | "Compare test" |
| The usage contract's `ModelCallPurpose` carries the mark of `inv:ModelCallPurposeScheme` and only access's copy is enrolled. Where is the mark enrolled? | Both copies; the usage contract's only; access's only | "Enrol both" |
| What does `Usage` answer a take, or a read of the day's count, that names another organization? | 404, as the catalog answers another organization's import; 403 `NotYourOrganization` | "404, like the catalog" |

I chose; the agent recommended the same, all three. The test is `apps/inventory/test/server/ModelCallCopies.test.ts`,
since only an app may read every context; it and access's enrolment go when the old allowance does. The refusal is
`AllowanceNotFound`, with no sentence of its own: no screen reads the count at move 2, and the site's Worker always
names the actor's own organization. Rejected: the first contract every context may read; a copy the scheme's gate
does not check; two answers for one kind of mistake. Reverse: a new decision by him.

Decided by the rule, for him to overrule. The member's id is the last segment of the live read's address (the
library adds `?read=` itself, so it cannot be a query field); the site's Worker reads it there at web-02.

### 2026-11-27 — Move 2, after the third round: the deploy token, the database's home, host-06

| Question | Options, the recommended one first | Answer |
| --- | --- | --- |
| The provider's catalog has no permission group named for Workflows, and Cloudflare's reference accepts "Workers Scripts Write", which the deploy token holds, on the four Workflows calls a backfill makes. What does the token get? | Nothing more, confirmed by the first deploy that starts a backfill; "Workers Admin" as well; a name I read from the live list | "Leave it as it is" |
| Both Workers bind one D1 database. Where is it declared? | `packages/infra`, as today; `apps/model`, which infra imports | "Stay in packages/infra" |
| INVENTORY's host-06 says `bun run dev` starts both Workers under `alchemy dev`, which my answer "Keep Vite; dev:alchemy beside it" ended. How does it read? | "`bun run dev:alchemy` starts both Workers", the model's on its own local address; the same with no local address for the model's Worker | "Restate for dev:alchemy" |

I chose; the agent recommended the same, all three. This replaces "add the Workflows permission in code first" of
2026-11-26: there is no such group to name. If the first deploy that starts a backfill is refused, the permission is
added then and I apply the stack. Under `dev:alchemy` the model's Worker answers on localhost:1338, its server
prefix too; deployed it has no address of its own (`workersDev: false`). Rejected: a wider permission the reference
does not ask for; moving a declared database; a harness that can reach the model's Worker only through the site's.
Reverse: a new decision by him.

### 2026-11-27 — Move 2: how long the model's Worker keeps receipts (host-07)

**Asked:** the library keeps a command's receipt 30 days by default, and delivery marks and cancelled schedules 7
days. I was told a receipt is kept for ever, and the kept queue of presses rests on it. How long are receipts kept?
**Options:** receipts for ever, the other two at the library's 7 days; the library's defaults; one year. Answer:
"Receipts forever". I chose; the agent recommended the same. One `retention` value, `receipts: "forever"`, is passed
by every model in the model's Worker, so a kept press is never applied twice however old it is; each record's object
grows by one row an act and is not trimmed. Rejected: a window after which a press is decided again, which would
need a second decision on what an older press does. Reverse: a new decision by him.

Built 2026-11-27 (`apps/model/src/Retention.ts`). The library takes `retention` on the platform, not on a model's
Layer (`layerDurableObjects({ retention })`), and every model of the Worker is provided that one platform, so the one
value is given once and holds for all of them. A test reads it through the library's own `retentionWindows`. Not
checked: a receipt older than 30 days on a deploy.

### 2026-11-27 — Move 2: after the fourth round (the model's Worker reads the session, the site forwards)

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| The used-up sentence changed with the model's UTC day; the new words came from the agent's task text. Which does a person read? | "The day's 40 AI calls are used. They come back at midnight UTC."; "They come back tomorrow."; the old "They come back over the next day." | "Midnight UTC" |
| What does a removed member's allowance read, and live read, answer? | The same 404 another organization's member gets (`AllowanceNotFound`, no sentence); a rejection of its own with words of mine | "Same 404" |
| The day's count is now a network hop away. When the model's Worker cannot be reached, do the assistant, the suggestions and the AI check answer by their rules? | Keep the server error, as when the database count failed; answer by the rules with a new sentence | "Keep the error" |
| Under `bun run dev` (Vite, models in memory) a live read through the site's route does not work; calls do. No screen reads one yet. | Calls only for now, live reads under `dev:alchemy`; fix it now; screens ask again every few seconds under Vite | "Calls only, for now" |

I chose; the agent recommended the same, all four. On the fourth I first picked "Fix it now" in the dialog and
corrected it in my next message: "I meant your recommended on the last one". So `bun run dev` keeps calls only, live
reads are developed under `bun run dev:alchemy`, and it is decided again when the first screen needs one (the
allowance on screen, move 7). Rejected: a removed person told anything about the organization; an AI call that could
go uncounted; work on a path no screen uses yet. Reverse: a new decision by him.

Also decided the same day, from a review comment on pull request 56 (recorded in the root `DECISIONS.md`): a server
error reads "It may not have gone through. Reload the page to see what is stored before trying again.", for the
app's requests and the model's calls: "New words, both".

### 2026-11-28 — Move 2: after the fifth round (the slow count's words, a refused read, the session's client half, telemetry in dev)

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| A read or a write that waited for its view and ran out of time (`ConsistencyTimeout`) read as the server-error sentence. What does a person read? | Its own words; keep the server-error sentence | "Own words" |
| A one-off read of the usage model refused "not signed in": is it sent once more after the page signs in again, as a 401 from the site is? | Send it again (built); only show it refused | "Send it again" |
| Is the usage model's `Session` `requiredForClient`, so a client cannot be built without its half? | Yes, required; no, leave it optional | "Yes, required" |
| Under `bun run dev:alchemy`, do the two Workers send telemetry? | Off; on when a collector address is set | "Off" |

I chose; the agent recommended the same, all four. The words are recorded in the root `DECISIONS.md`: the built
sentence says to reload and look before trying again, where the dialog's example said "Try again in a moment", because
a command that timed out was already stored. `Session` is `requiredForClient`: the page's half is `UsageSessionClient`,
and a client whose calls each say who acts (the site's gateway, which hands on the cookie per call; a test) takes
`SessionSaidPerCall`, which adds nothing. That half is a pass-through, so on the gateway the requirement guards the
type and not the cookie; moving the cookie into the half is not built. Telemetry in dev was already off (a personal
stage's plan sends nowhere), so nothing changed. Rejected: a sentence that invites a second press; a client built
with nobody named; spans sent from a developer's machine. Reverse: a new decision by him.

### 2026-11-28 — The library's fixes: where they live, and what goes upstream

Asked when the pin moved to `32b476f`, the head of the library's `main` that day, with all five patches to
`@alchemy.run/domain` carried to it. Benjamin has a fork of the library, `beep-effect/alchemy`.

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| Where do the five fixes live while the library has not merged them? | The fork holds one branch per fix, the source of its pull request, and this repository keeps the library's own build with the patches; install the fork's builds, packed and kept by us; patches only, no fork | "Fork for PRs, patches here" |
| What is sent to the library for the five defects? | An issue for each, and a pull request for the three small fixes (01, 04, 06), the two that change what the prover models (03, 05) offered in their issues; an issue and a pull request for each; issues only | "5 issues, 3 PRs now" |
| Does he read them before they are filed? | Filed once each reproduction has failed on the library's head, read after; drafts first; the smallest as a sample | "File them, I read after" |
| Is the library asked for builds of `main` that stay up? | Yes, a sixth issue; no, wait for a release | "Yes, a sixth issue" |

I chose; the agent recommended the same, all four. The kept files in `vendor/alchemy` stay until a release, or a build
that is kept, has what the model uses: decision 1 stands. A patch is dropped when its fix is in the pinned build, which
`bun run beep patches prove` says by name. Each patch's `Upstream` line takes its issue's address. Rejected:
installing bytes that are ours and not the library's, with a build of 19 packages at every move; 950 lines sent
before the library's authors have said how the prover should read a schema; a fix kept here that the library never
hears of. Reverse: a new decision by him.

### 2026-11-29 — Move 3 opens: which goal goes first, the confirm's call, decision 56, what `bun run dev` runs

Asked when move 3 opened, after its 72 items were read against the code
([research 09](research/09-move-3-against-the-code.md)).

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| Every one of move 3's seven first items edits a file an open step of module-kinds-everywhere also moves. Which goal goes first on the catalog's model, its contract and `packages/review`? | The uptake builds catalog-04, catalog-11 and web-16 now, and the rest of the first layer waits for module-kinds' steps 13, 14, 16 and 7; module-kinds first; the uptake's whole first layer now | "Uptake's three now" |
| Which call does a browser make for Confirm, Take back and Remove? | Three `/api/v1` endpoints whose handlers read D1 and send the command through the server Api; the handlers in the model's Worker; member commands and a reaction | "Three /api/v1 endpoints" |
| Decision 56: is an unused confirm plan swept, and by what? | An Effect workflow on the Worker that has D1; only the model's blocks (a scheduled `ForgetPlan`); no sweep at move 3 | "A workflow with D1" |
| What does `bun run dev` run from move 3? | Both Workers under `alchemy dev`, if its local Durable Object storage survives a restart; Vite with local D1 reset at each start; Vite with a store of our own for the memory host | "Both Workers, alchemy dev" |

I chose; the agent recommended the same, all four. catalog-02, catalog-14, web-17, web-22 and the `reply` on the four
act commands wait for module-kinds' steps 13, 14, 16 and 7, so no file is named or moved twice. Decision 31's list of
what stays HTTP gains Confirm, Take back and Remove, with smaller payloads (what the screen received and shows, and a
command id); `RecordSuggestion` is on the server Api until move 5. How long an unused plan is kept is asked when
catalog-25 is built. Whether `alchemy dev` keeps its Durable Objects across a restart is checked before `bun run dev`
changes, and the question comes back to me if it does not. Rejected: a file moved twice; hand-written handlers in the
model's Worker; commands and events the brief does not have; a command, an event and a lock change for a sweep; a
local database lost at every start; a store kept by us outside the library. Reverse: a new decision by him.

### 2026-11-29 — Move 3, second round: the Result step meanwhile, the name on a line, four names, typed values

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| What does the Result step say while a confirm's items are still being written (decision 17 left it unwritten), and a take-back's? | "Writing your items" with no counts until the last item, then every number read from what is stored; the stated counts at once; counts that climb | "No counts until written" |
| Whose name is on a line once events carry only a member's id? | The projection reads the name when it writes and stores it in today's columns; the name in every event; the columns dropped and the member joined at read | "Read at write" |
| Four blocks the brief does not name: a second saga `TakeBackItems`, a projection `ImportBatches`, a query `TakeBackPreview`, an address per model (`/api/model/<model>/member`, usage's moved under it). As named? | All four as named; fewer blocks (`DraftRows` handles the batches, the preview is fields of `ImportResultCounts`); one by one | "All four as named" |
| A stored decision's `edits` get one order so the same edits in any order are one decision (web-16), which reorders the typed values in the left-over line. Which order? | The item's field order; alphabetical by key; typed order as today, web-16 closed for `edits` | "The item's field order" |

I chose; the agent recommended the same, all four. The first, second and fourth are product decisions and are in the
root `DECISIONS.md` too. The four names are added to [the brief](BRIEF.md), under "Sketch". catalog-26 (the name
joined at read) stays held. Rejected: a number on screen that what is stored could contradict; a person's name in
the record for ever; a rebuild of `DraftRows` that could run a confirm's batch again; an order of typed values that
follows internal keys. Reverse: a new decision by him.

### 2026-11-29 — Move 3, third round: the refusals' words, a keep's rivals, a pick that changes nothing, a position the file lacks

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| How are the sentences for the model's 25 refusals written (Q3)? | Today's sentences where a refusal maps, one table of drafts for the rest that he reads once; the general failure sentence for now; he writes them | "One table, read once" |
| What do a kept row's rivals say, and what does the toast count (Q4)? | The reason names the kept row, N counts the rivals the rule leaves out; the toast loses its count | "Reason names the kept row" (the first option: N counts the rivals left out) |
| A hand pick of the column a heading already gave (Q5)? | Nothing recorded; keep the choice and its Activity line | "Nothing recorded" |
| A match that names a column position the file lacks (Q5)? | Read as "none" wherever the columns' text is read; the match through a server handler | "Read as none" |

I chose; the agent recommended the same, all four. Each is in the root `DECISIONS.md` too. The table of drafts is put
to me before any sentence of it reaches a screen. Rejected: a person held by a refusal and told only that something
failed; a toast with no number; "by hand" in the columns' stored text; a pick that waits on a D1 read. Reverse: a new
decision by him.

### 2026-11-29 — Move 3, fourth round: after a keep's rivals were seen on screen, and a held take-back

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| What does a row left out by a keep of its rival offer? | "see row N" and "Type another SKU", no "Put back"; "Put back" as well; the expander only | "Type another SKU, see row N" |
| Is "copy" the toast's word, when every same-SKU pair of the sample differs in other values? | "Row kept, 1 other row left out"; keep "copy"; "copy" only when identical | "1 other row left out" |
| Does the Left out view show each row's reason? | Yes, as All does; leave as is | "Show the reason" |
| Is a take-back held while a confirm's items are written sent by itself afterwards? | The person presses again; sent by itself | "The person presses again" |

I chose; the agent recommended the same, all four. Each is in the root `DECISIONS.md` too. The fourth settles the
draft of `ItemsStillBeingWritten` in [research 11](research/11-the-refusals-words.md). Rejected: "Put back" meaning
two things; a toast that calls a different row a copy; a reason found only under All; a take-back that happens before
the person has seen the result. Reverse: a new decision by him.

### 2026-11-29 — Move 3, fifth round: the `Item` aggregate's two answers

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| A take-back asks to restore or remove an item that is not stored. What does the model answer? | Accepted, nothing written, reply `Kept`, as a changed item gets; refused `ItemNotFound` | "Accept, reply Kept" |
| Are "not stored" and "another organization's item" one refusal or two? | One, `ItemNotFound`; two rejections | "One, ItemNotFound" |

I chose; the agent recommended the same, both. The first changes what catalog-14 was built on (a refusal, the
trial's choice): `RestoreItem` and `RemoveItem` of an item that is not stored are accepted, write nothing and reply
`Kept`, so a take-back's saga (catalog-18) never fails on one. `ItemNotFound` stays for `ReplaceItem` and for a key
of another organization. Rejected: a saga that has to read a refusal as "nothing to do"; an answer that tells a
caller a SKU exists in another organization. Reverse: a new decision by him.

### 2026-11-29 — Move 3: catalog-02 before module-kinds' step 23

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| Step 23 of module-kinds-everywhere (48 values into `values/` files) is open on files catalog-02's new encoders read. Which goes first? | The uptake's catalog-02; step 23 | "Uptake's catalog-02 first" |

I chose; the agent recommended the same. catalog-02 adds new files only and lands on pull request 119; step 23, which
waits on shape-rules' step 4, then rewrites its import paths with the rest. Reverse: a new decision by him.


### 2026-11-29 — Move 3: layer 1 before module-kinds' step 23, a pull request per item

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| Layer 1 of move 3 adds blocks to `packages/catalog/model` and edits its ports, where module-kinds' step 23 (48 values into `values/` files) is still open. Which goes first? | Layer 1, a pull request per item; layer 1 on one branch; step 23 first | "Layer 1, a PR per item" |

I chose; the agent recommended the same. Each item of layer 1 is built on its own branch and merged when it is done,
so step 23, which waits on shape-rules' step 4, can start in any gap between items and then rewrites the new files'
import paths with the rest. Rejected: one long branch that step 23 would wait behind; holding the uptake until
step 23 is in main. Reverse: a new decision by him.

### 2026-11-29 — Move 3: what a match does to a group in force (catalog-08)

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| A group in force has a patch on a field that a later match moves to another column. What happens to the group? | The moved field's parts out of force on each of its rows, named as taken back to everyone, the rest stands; the whole group taken back; the group untouched | "Out of force, named" |

I chose; the agent recommended the same. It is the line the inventory put on the list "Decided by the rule, for him
to overrule", asked before it was built because it changes the "taken back" counts. Built in the reader
(`Import/Rematch.rules.ts`) and, at catalog-09, `DraftRows`. A group made on an older matching is still refused
`MatchedSince`. Rejected: taking back parts a match never touched; a value chosen for the old column standing over the
new one without a word. Reverse: a new decision by him.

### 2026-11-29 — staging is rebuilt freely

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| Is `staging` kept across deploys like production, or torn down and rebuilt freely like a preview? Moves 7 and 8 need it. | Rebuilt freely, like a preview; kept, like production | "Rebuilt freely, like a preview" |

I chose; the agent recommended the same. It makes standing my answer of 2026-11-26 ("Wiped like a preview until I say
otherwise"), which the Open section still listed as unanswered. Staging holds test accounts only and no model key, so a
wipe loses only test data, and moves 7 and 8 need no carry-over code for it. Production stays asked when those moves
open. Rejected: a carry-over step rehearsed on a stage whose data nobody keeps. Reverse: a new decision by me, before
the first staging deploy that holds something I want kept.

### 2026-11-29 — `bun run dev` keeps its state in an encrypted file

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| Move 3's answer put `bun run dev` under `alchemy dev` if its local Durable Object storage survives a restart. The trial of 2026-11-26 (goals/alchemy-uptake, "The `alchemy dev` trial") already shows that in memory nothing survives, and that in a passphrase-encrypted state file the items and sessions do, with the local sign-in secret still in plain text in `.alchemy/`'s `Website.json`. What does `bun run dev` run from move 3? | `alchemy dev` with the encrypted state file; `alchemy dev` in memory; Vite as today, the models in memory | "alchemy dev, encrypted state file" |

I chose; the agent recommended the same. It answers the condition of my move 3 answer and replaces my answer of
2026-11-26, "Keep Vite; dev:alchemy beside it". The secret is a throwaway local one in a git-ignored folder, as
`.dev.vars` holds it today, so nothing is worse than today. The dev stack (`packages/infra/src/InventoryDev.stack.ts`)
takes the state file, serves on 5173 and declares what `.dev.vars` gives (the model key, `AI_ENABLED=false`, the
telemetry address), and `scripts/migrate-local.mjs` goes; where the passphrase lives is proposed when it is built.
Rejected: a restart that empties the database and signs everyone out; a Vite server whose models forget an open
import while D1 keeps its rows. Reverse: a new decision by me, or Alchemy sealing a Worker's binding records, which
changes only the price.

### 2026-11-29 — Move 3: a text a command carries that does not read (catalog-09)

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| The commands take their texts (a row's flags, a group's patch and rows, the columns) as any string. Should a command refuse one it cannot read? | Refuse at the command, each field typed by its one encoder; record it and read it as an act never made; the server's handler only | "Refuse at the command" |

I chose; the agent recommended the same. Each command's text field is typed by catalog-02's encoder (`ColumnsText`,
`Flags`, `Patch`, `Rows`), so a text that does not read fails before the rule runs and nothing is recorded. No screen
sends one, so no sentence changes. Built after catalog-09 as its own pull request, with one relock. Until then
`DraftRows` keeps reading an unreadable text as an act not made. Rejected: an event that holds a text nobody can read;
a model that a test or a tool can still feed one. Reverse: a new decision by him.

### 2026-11-29 — Move 3: how the stream of an import's acts knows its organization (catalog-10)

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| `ImportActs` refuses a member of another organization on every read, but of its entries only `GroupDecided` names an organization, and an import with no entry yet has none. How does its check learn the import's organization? | A port the stream's Layer asks by key, answered from the import's row `DraftRows` keeps; each entry carries `organizationId` | "A port, by key" |
| `SuggestionRecorded` has no change number. Is it an entry of `ImportActs`? | Not an entry, suggestions read with the review (`ImportReview`, catalog-12); an entry, shown live | "Not an entry" |

I chose; the agent recommended the same, both. The stream's `validate` reads the import's organization through a port
by its key, so no stored event changes and an import with no entry yet is judged too; in layer 2 the port reads
`importDraft` in D1. The stream holds only acts with a change number, so a screen knows by the numbers when it missed
one; a colleague's open screen sees a new suggestion when it reads the review again. Rejected: `organizationId` on
nine events (the lock and every stored event change, and the empty key still needs the port); entries without a
change number. Reverse: a new decision by him.

### 2026-11-29 — Move 3, sixth round: Redo from the server, the seeded items, the order of accepted fixes

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| Q11. Once a person's undo history comes from the server (`MySteps`, catalog-13), what does Redo offer? | The same rule, the steps undone since the person's last new decision, read from the server, newest first, 50 a page; no Redo after a refresh; a new decision no longer empties it | "Same rule, from server" |
| Q13. How do the seeded organization's reference items arrive in the new model? | A seed step sends `CreateItem` through the server Api after the migrations; no reference items at move 3 | "Seed sends CreateItem" |
| Q12. Is accepting the same proposals in another order still a change? | Leave `accepted` and `reverted` unsorted at move 3 and sort only `edits`; sort them, so another order is no change | "Leave unsorted now" |

I chose; the agent recommended the same, all three. Q11: Redo survives a refresh and shows on another device, and a
redo is the undone step sent again as a new `DecideRow` or `DecideGroup`, so it never reaches rows another person put
back since; unblocks catalog-13, web-20 and web-23. Q13: the seed is written for the new model (decision 37), so each
reference item is an `Item` the import's "Already there" sees, and the other organization stays empty; unblocks
catalog-14's and catalog-15's seed, host-16 and tests-25. Q12: two people accepting the same fixes in another order
both record a change and the row is the later one's; `edits` alone is sorted; unblocks web-16's two lists. Rejected:
a Redo lost on refresh; a Redo that reaches older steps on rows changed since; reference rows with no item behind
them; widening "no change" now. Reverse: a new decision by him.

### 2026-11-29 — Move 3: a Redo names what it redoes (catalog-13)

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| Q11's "same rule, from the server" meets a case the stored acts cannot tell apart: after undoing B then A, a Redo of A leaves B offered, while a fresh decision identical to A empties Redo; both are recorded as the same new decision. What does the model do? | A Redo sends the change it puts back and the recorded act keeps it; any decision, a Redo included, empties Redo | "Redo names what it redoes" |

I chose; the agent recommended the same. `DecideRow` and `DecideGroup` take an optional change the act redoes, and the
act the import records keeps it, so `MySteps` reads a redo apart from a fresh decision and today's rule holds exactly:
after a Redo of A, B is still offered; after a fresh decision, Redo is empty. The commands' inputs change, so the lock
is redone once. Found by the catalog-13 lane before it built anything. Rejected: a Redo that empties the rest of Redo,
which loses what today's screen offers. Reverse: a new decision by him.

### 2026-11-29 — Move 3: Redo after a confirm (catalog-13)

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| A person undoes a step, the import is confirmed, later reopened, and she has made no new decision since. Does Redo offer the step undone before the confirm? | Empty after a confirm, on every device, as today's confirm clears the saved review; kept across the confirm | "Empty after a confirm" |

I chose; the agent recommended the same. A confirm ends Redo for the review before it; after a reopen, `MySteps`
offers for Redo only what the person undid in the reopened review. Undo past a standing confirm is unchanged
(decision 12). Found by the catalog-13 lane. Rejected: a Redo that reaches across a confirm. Reverse: a new decision
by him.
