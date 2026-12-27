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

How exact that line must be depends on what was found:

- Another owner, nobody, or a place that could not be read: it names the folder of the repository or a place in it, not
  a folder around it. A line that names a remote the verdict itself recorded counts too, but not for an unread place,
  and not for one that was gone and whose remote only an earlier run knew.
- Only gone, with nothing else found: a line around it is enough. Nothing contrary is known, and nobody can name
  hundreds of deleted worktrees one by one.
- A line that was taken out, moved or renamed, or that names another owner, lets nothing in.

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
2. A line of another owner that names the place ends the doubt of an unread or gone place in favor of that owner, and
   never as Benjamin's or nobody's. The session then stays that owner's after the line is taken out again. The
   orchestrator first wanted the doubt back at that point, and withdrew it for this case: a session opened a file in a
   folder that is gone, a client's line named that folder, the line was taken out and a line of Benjamin's named the
   folder around it. With only the doubt back, that last line would capture the client's session.
3. All lines that held the place when it was judged are kept, not only the deepest. A verdict that a line lifted stays
   in `learnt.json` and is judged against the list of every run, so it holds again once the line is taken out.
4. Where another owner was found at a repository with several remotes, a new line for one of them is enough only if the
   list gives Benjamin all of them. For a repository of nobody's, one is enough.

For the session of point 2 that follows a changed list:

- The client is on the list no more: the session is held and counted, and goes to no store.
- The line was a typing mistake: a line of Benjamin's that names the place itself lets the session in. `agents owners`
  counts such sessions and names each place on his machine.
- The line moves from one client to another: two clients were said for one session, so it goes to sort.

A session can thus stay placed with a client who is on the list no more. Step 10 sends to client stores, and its sender
takes only the clients that the list names on that day.

Five more points came from the test on machines made by chance. The agent settled them and told the orchestrator:

- A session is Benjamin's only when more of its lines ran in his folders than in all others together. Before, private
  folders and nobody's were compared with his one at a time. A session with two lines at home and two in nobody's
  folders then became his when one of those folders turned out to be private.
- A line that names a folder with a client's remote as his says the same of a clone made from that folder, if the line
  was there when the clone was first judged. A line that comes later has to name the clone.
- A line that ends the doubt which a private copy raised is remembered by its hash. The doubt stays ended while that
  line stands, also after the copy is deleted, and comes back once the line is taken out.
- A session used a gone place, and only an earlier run knew the repository there. That is more than "only gone" where
  its remote is not Benjamin's: a new line for that remote does not let the session in, since another folder may have
  stood there in between, and a line around the place does not either. The line has to name the place. Where the
  remote is his, a line around it is enough, so his own deleted worktrees need no line each.
- A line of his that names a folder exactly at the first look counts as his word, also where the folder could not be
  read. No verdict is made then. If the line is taken out later, the session is judged by what stands there on that
  day: his own clone leaves it his, and anything else holds it back.

One case stays open, and the README names it. A private copy used a folder that no line spoke of then. A later list
gives the folder or its remote to a client, after the copy was deleted or another folder came to that path. To find it,
the paths and remotes that every private session used would have to be kept. Hashes would not do, because a line of the
list can hold a star. The agent left it open, since that would undo what is kept secret of private sessions for a case
in which the copy itself is never captured.

A changed rule in the code does not lift a verdict either. A verdict holds for the lines it was found on, so a fork and
a copy have it too. The first session of a new project that has no remote and is on no list stays held when the remote
comes, and later sessions of that project are his. `agents owners` counts the sessions that only nobody's folder holds
and names those folders on this machine. After the first real run that count goes to the orchestrator. If it is large,
Benjamin is asked about the exception with the number. `--learn-anew` is no way to lift one verdict, because it forgets
the signs of every client at once.
