---
type: Decision
title: "The MCP server gives prebuilt briefings and read-only SQL, and takes no writes"
date: 2026-12-03
state: answered
reversal: "Remove the SQL tool and serve briefings only, or add an append-only note tool."
---

Question: what does the MCP server give an agent? Two checked facts ([report 02](../research/02-the-field.md)): the field's working pattern is read-only SQL over the store, and an MCP call often does not say which session is asking. The top-scored idea of the ADHD run was the opposite of a query console: small prebuilt briefings ([report 03](../research/03-the-adhd-run.md)).

Answer: briefings plus read-only SQL. Two kinds of tool: prebuilt briefings per package and per skill (what has gone wrong here before, stamped with when they were built and what they could not see), and read-only SQL over the tables for anything else. No writes. It runs on the agent's machine as a command of our CLI, reading R2. "I chose; the agent recommended the same."

Rationale: a briefing is cheap in an agent's context and cannot be misused; SQL is there for the question nobody precomputed, the out-of-band agent's above all. Rejected: briefings only; reads plus one tool where an agent files a note about its own session (its own account of what failed it, which is self-reported and can be noise or flattery).

What the attack on this direction added: a briefing carries only events with a stated link (a pull request merged as a revert, a decision made against the recommendation, a quality-loop hold), each as a dated event; an inferred link stays out until its precision has been measured. Which briefings a session read is taken afterwards from that session's own tool calls, not from anything the agent copies. A briefing is built from the private store and is never committed ([nothing from sessions in the public repository](2026-12-03-nothing-from-sessions-in-the-public-repository.md)).

Not settled by this: who may run SQL over content, as against over metadata.
