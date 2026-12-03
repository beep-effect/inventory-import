---
type: Decision
title: "`from:` is a typed link on goals only; a carried goal adds `carriedFrom:`; elsewhere it is dropped or becomes `about:`"
date: 2026-12-03
state: answered
reversal: "Declare `from:` on every document type again, each with its own kind."
---

Question: what does `from:` mean once links are typed? On `main` at `918786d6` 279 files carry it, and it means three things. On the 47 goals it names the exploration whose decisions the goal logs, or, for three carried goals (`ci-cache`, `package-quality-loop`, `quality-shortlist-build`), the goal it continues. On 126 histories, 23 research reports, one capture and two plans it names the packet the file already sits in; 48 more plans copy their SPEC's value, and one copy disagrees with its SPEC (`goals/ci-cache/PLAN.md`). On 31 references and one note it names another packet.

Answer: a typed link on goals only. On a goal, `from:` points at its exploration, and a carried goal adds `carriedFrom:` naming the goal it continues. On a plan, a history, a research report and a capture it is dropped by one command: the folder says it. On a reference and a note it becomes `about:`. Which exploration each of the three carried goals names is ruled when the goal reaches it. "I chose; the agent recommended the same."

Rationale: a field that says one thing has one inverse, and "the goals of a packet" must count 31 SPECs for ideal-architecture, not the 91 files under `goals/` that carry that value ([report 05](../research/05-a-graph-over-the-real-documents.md), [report 06](../research/06-the-adhd-run.md)). Rejected: typed on every file (a copy that can disagree with its folder stays); goals typed and the rest untouched (three meanings stay on paper).

The dialog gave the second group as 204 files and the third as 31; counted afterwards they are 200 (with the capture) and 32. `goals/README.md` and `explorations/README.md` state today's rule and change with the step that does this.
