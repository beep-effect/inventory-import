---
type: Decision
title: "No trace viewer runs all the time; a command exports a session into one started when wanted"
date: 2026-12-03
state: answered
reversal: "Keep a viewer up and load the record into it on a schedule."
---

Question: is a trace viewer kept as a standing service? In beep-effect, Phoenix's sessions, datasets and experiments went largely unused and its span queries hung at volume ([report 01](../research/01-what-exists.md)); a person still needs a way to read one session.

Answer: no standing viewer. Nothing runs all the time. A command exports one session, or a day, from the record into a viewer started locally when wanted (Phoenix, or another: the export is standard OpenTelemetry). Phoenix on dankserver is left as it is for beep-effect. "I chose; the agent recommended the same."

Rationale: it makes a viewer a view of the record and never a store, which is the decoupling the capture asks for: the export is the only place a viewer's vocabulary (OpenInference, the OpenTelemetry GenAI names, both still at Development status) appears. It costs a command where there was a bookmark. Rejected: Phoenix kept up on Postgres and fed from R2 (a service and a loader for the part that went unused); Langfuse as a team viewer (the strongest one checked, and four stores to run).

Reopened when: a second person joins and wants to browse sessions without a command.
