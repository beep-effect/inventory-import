---
type: Decision
title: "A verdict on a session stays until the list names the place"
date: 2026-12-26
state: answered
chose: orchestrator
asked: delegated
options:
  - "It stays until a line of the list names the place"
  - "The same, but nobody's folder that still stands unchanged is judged again"
  - "Each run judges by the folders of today"
recommended: "The same, but nobody's folder that still stands unchanged is judged again"
answer: "It stays until a line of the list names the place"
decides: goals/agent-threads#7
governs:
  - packages/tooling/tool/agent-record/src/HeldVerdicts.rules.ts
  - packages/tooling/tool/agent-record/src/LearntSessions.rules.ts
  - packages/tooling/tool/agent-record/src/PrivateSigns.rules.ts
---

# A verdict on a session stays until the list names the place

**Question.** A run found that a session used a client's folder, nobody's, or one that could not be read or was gone. A
later run finds something else at the same path, or a changed list. May the session become Benjamin's by that?

**Answer.** Only by a new line of the list of owners that says the place is his. The orchestrator chose this and refused
the exception below. Benjamin has not confirmed it yet.

There are two ways, in one function (`makeDepthsOn`) that the session's own path, a clone, a copy, a fork and the doubt
of a private copy all use:

- A new line of his names every place the verdict is about: the folder of the repository of that place, or a place in
  it, with links resolved, and at least as deep as any line of another owner that spoke there.
- The place was only gone and nothing is known of it: no other owner, nothing unread, and no repository that any run
  remembers there, unless every remote it had is his. A line around it is then enough. Nobody can name hundreds of
  deleted worktrees one by one. A remembered repository without a remote counts as something known. So does each
  repository further out, up to and including the first that still stands.

A line that was taken out, moved or renamed, or that names another owner, lets nothing in.

**What was dropped.** The first form of this rule had more ways, and two reviews found nine cases in which a session of
another owner got out. Six of them came through these ways:

- A line that names a remote which the verdict recorded. It could name a remote that only an earlier clone at that path
  had, or Benjamin's own inner repository where the verdict came from the client's around it. A remote serves new
  sessions and lets in nothing that is held.
- A place that could not be read, and could be read later by way of the folder it was cloned from.
- A line of any owner that ended the doubt about a place that was unread or gone. A line that lists a place as private
  did so too, though it does not say whose files stood there.

The price is that Benjamin names a folder where a remote was enough before. `agents owners` prints the folder as the
line must name it. This can be loosened later, in a change of its own.

**Rationale.** Four reviews of the capture each found a new way for a client's session to get out, and all were of one
kind: the folders looked different later. Two more reviews found the same by way of the list, because the first form of
this rule dropped a verdict as soon as the list said anything different of the place. A client's folder that was moved
together with its line then let the session go. A session held back can be let in by one line of the list. One let out
cannot be taken back.

The refused exception was for a folder that was only nobody's, with no repository or no remote. It would have been
judged again where the path leads to the same place and the very same folder stands there, by its device, number and
time of creation. Its one wrong case is a folder of loose client files, emptied and then used for a clone of Benjamin's.

**What follows.** The agent read four things into the rule, and the orchestrator accepted them:

1. A verdict covers the folders inside the judged place, for the same session. The judged place is the folder of the
   repository where there was one. A path that stands today in a repository of its own inside that place is another
   place, but a verdict on that very path still holds.
2. A client's line that names the place ends the doubt of an unread or gone place in favor of that client, and never as
   Benjamin's or nobody's. A line that lists the place as private adds that sign and leaves the doubt. The session then
   stays that owner's after the line is taken out again. The orchestrator first wanted the doubt back at that point, and
   withdrew it for this case: a session opened a file in a folder that is gone, a client's line named that folder, the
   line was taken out and a line of Benjamin's named the folder around it. With only the doubt back, that last line
   would capture the client's session.
3. All lines that held the place when it was judged are kept, not only the deepest. A verdict that a line lifted stays
   in `learnt.json` and is judged against the list of every run, so it holds again once the line is taken out.
4. Where a gone place had a repository with several remotes, a line around it is enough only if the list gives Benjamin
   all of them, and no line gives one of them to somebody else.

For the session of point 2 that follows a changed list:

- The client is on the list no more: the session is held and counted, and goes to no store.
- The line was a typing mistake: a line of Benjamin's that names the place itself lets the session in. `agents owners`
  counts such sessions and names each place on his machine.
- The line moves from one client to another: two clients were said for one session, so it goes to sort.

A session can thus stay placed with a client who is on the list no more. Step 10 sends to client stores, and its sender
takes only the clients that the list names on that day.

Five more points came from the test on machines made by chance. The agent settled them and told the orchestrator:

- A session that ran in his folders and in nobody's is his only when more of its lines ran in his. A tie is not enough.
  One line in a folder listed private keeps the whole session private, which
  [Benjamin chose](2026-12-27-one-line-in-a-private-folder-keeps-a-session-private.md).
- A line that names a folder with a client's remote as his says the same of a clone made from that folder, if the line
  was there when the clone was first judged. A line that comes later has to name the clone.
- A line that ends the doubt which a private copy raised is remembered by its hash. The doubt stays ended while that
  line stands, also after the copy is deleted, and comes back once the line is taken out.
- A session used a gone place, and only an earlier run knew the repository there. That is more than "only gone", unless
  every remote the repository had is Benjamin's, so the line has to name the place. His own deleted worktrees need no
  line each.
- A line of his that names a folder exactly at the first look counts as his word, also where the folder could not be
  read. No verdict is made then. If the line is taken out later, the session is judged by what stands there on that
  day: his own clone leaves it his, and anything else holds it back.

The orchestrator decided one more point on 28 December, and Benjamin has not confirmed it either. A line that calls a
place private can hide that a client's sign stands there: a remote of the clone, a remote of the folder it was cloned
from, a remote that a run remembers, or a client's line around the private one. A session that only opened a file at such
a place is in doubt, under a number of its own, and goes to no client. The private line does not end that doubt. Only
the two ways above or a client's line do. So the session is private and to sort, and taking the private line out later
does not make it Benjamin's. A session that ran there stays private, as before. One that ran in his own clone inside
such a place is in doubt too, because no line calls that clone private.

One case stays open, and the README names it. A private copy used a folder that no line spoke of then. A later list
gives the folder or its remote to a client. By then the copy was deleted, another folder or another remote came to that
path, or the folder was deleted inside one that is listed as Benjamin's. To find it, the paths and remotes that every
private session used would have to be kept. Hashes would not do, because a line of the list can hold a star. The agent
left it open, since that would undo what is kept secret of private sessions for a case in which the copy itself is never
captured.

A changed rule in the code does not lift a verdict either. A verdict holds for the lines it was found on, so a fork and
a copy have it too. The first session of a new project that has no remote and is on no list stays held when the remote
comes, and later sessions of that project are his. `agents owners` counts the sessions that only nobody's folder holds
and names those folders on this machine. After the first real run that count goes to the orchestrator. If it is large,
Benjamin is asked about the exception with the number. `--learn-anew` is no way to lift one verdict, because it forgets
the signs of every client at once.
