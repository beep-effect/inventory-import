---
type: Decision
title: "ImportReview carries each row's own decision under its groups, and the groups in force, so a screen folds its first read and the acts after it with ReviewFold"
date: 2026-11-29
state: answered
reversal: "Drop the two fields from ImportReview's answer, and have the screen read ImportReview again whenever a GroupCounted undo names a group at or before its place."
---

Question: tests-18 found that a screen's first `ImportReview` read and the `ImportActs` entries after it do not meet
when a group in force at the read is undone later. Example: row-1 decided at change 1, a group over row-1 and row-2
at change 2, the first read, then `UndoGroup`. The stream gains a `GroupCounted`, but nothing in it says row-1 goes
back to its change-1 decision. How does a screen fold it?

Answer: `ImportReview`'s answer also carries each row's own decision under its groups, and the groups in force. The
screen folds the first read plus the later entries with the model's own `ReviewFold`: one fold, no second review.
"I chose; the agent recommended the same."

Rationale: the screen and the server then run one fold over the same facts, as the import's rules ask (the server
runs the same pure review function as the preview). Rejected: reading `ImportReview` again after such an undo (a
read per undo, and the screen's state between the undo and the answer is a guess); a new kind of `ImportActs` entry
carrying the rows' decisions after a group undo (a second shape of the same fact, and decision 35 would apply to it).
