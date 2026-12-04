---
name: ci-claims-match-evidence
subject: "Publication and hosted CI triage claims"
requirement: Tie each claimed pass or diagnosis to evidence from the affected head and base. State the result as unverified when that evidence is missing.
applicability: Pull request bodies, CI triage, and handoffs.
purpose: "Prevent an unrelated local pass from being used to dismiss a hosted failure."
---

A local type-check of a topic branch does not establish why the documentation job failed on its prospective merge. Name the head and base the job used, and the task and diagnostic reproduced on that tree. If only the branch type-check ran, say that the documentation failure remains unverified.
