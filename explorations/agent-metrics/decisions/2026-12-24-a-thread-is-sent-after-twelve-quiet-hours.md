---
type: Decision
title: "A thread is sorted and sent after twelve quiet hours"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-threads#2
options:
  - "After 12 quiet hours"
  - "At once, move if needed"
  - "At once to private, then sort"
recommended: "After 12 quiet hours"
answer: "After 12 quiet hours"
---

# A thread is sorted and sent after twelve quiet hours

**Question.** How long does a thread wait before it leaves the machine? Some open a client's files late, so a thread
sent at once can start in the wrong store.

**Answer.** I chose; the agent recommended the same. A thread is judged and sent whole once nothing was added to it for
twelve hours. A thread that never rests is judged and sent once a day. A thread whose owner changes afterwards is moved
without asking me.

**Rationale.** Counted on one machine's Claude Code sessions: sent within minutes, about 37 in 100 client sessions would
have started in another store; after twelve quiet hours, about 3 in 100. Waiting 48 hours was no better than 12. No wait
makes the move unnecessary, so the move is built too.

The collector still runs at least every hour. Until a thread is sent, this machine holds the only copy, so the promise of
[the stores are the backup](2026-12-24-the-stores-are-the-backup.md) starts twelve hours after the last line, or a day
after the first unsent one.

**Rejected.** At once, moved if needed (the start of about one client thread in three would sit in my store until the
next run). At once to private and then sorted (every thread is written twice, and my own store waits for the private
one).
