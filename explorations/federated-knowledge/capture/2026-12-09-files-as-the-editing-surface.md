---
type: Capture
title: Files as the editing surface
description: Benjamin's words asking whether agents and people can edit the knowledge base as plain Markdown with bash and a text editor while the immutable event log stays the record.
---

# Files as the editing surface

Benjamin, 2026-12-09, while the six peer lanes (research 09 to 14) were landing:

> So one of the primary strengths of coding agents is their efficient use of `bash`. I've seen many of studies
> which show that adding so many extra tools & in particular memory tools actually slows down or increases the
> token consumption of agents. To me an ideal world of sorts which I believe I've explored in beep-effect [the
> list below].
>
> Essentially using a core ast one could allow agents to use bash and their normal coding tools to edit markdown
> documents but still perform this event CQRS style event store. I don't know how practical or feasable it is but
> I think it worth exploring because then someone could use a simple text editor to edit & change the knowledge
> base while still preserving the immutable event log with eventual consistency by using a notion style block
> architecture of sorts. Might be dreaming to big here what do you think? Can you launch some sessions to fold
> this into the exploration packet?

## The beep-effect work he named

He pasted an earlier answer listing where beep-effect explored this. The paths are in the beep-effect repository
and in his knowledge vault, named here as plain text:

| Date | Where | What it covered |
| --- | --- | --- |
| Aug 25, Oct 9 | `explorations/knowledge-endgame` (parked) | Packets, the nightly research routine, corpus ingestion and project knowledge graphs under ontologies made for agent work; one model producing documentation, linked data, indexes and agent tools. |
| Nov 6 to 9 | vault `11-6-26-agent-memory`, then `goals/agent-memory-store` (active) | An immutable event log for operator agent memory, with Markdown files and indexes generated from it. |
| Nov 6 | `explorations/research-library-ontology` and its three goals (completed) | Source, version, capture, artifact bytes, citation occurrence, and a finding tied to a source span. |
| Nov 6 | `explorations/packet-archive-and-alpha-harvest` | Keeping finished packets and recovering reusable findings from them. |
| Nov 8 | `goals/text-knowledge-stack-rebuild` (completed) | Identifying text, anchoring annotations and claims to it, RDF exchange, agent access. |
| Nov 6 | `explorations/semantic-agent-graph-stack` | Ontology, knowledge graph, memory graph, context graph and GraphRAG compared; graduated to `outbox-draft-basis`. |
| earlier | `goals/knowledge-surface-automation`, `explorations/agent-memory-tiers-bitemporal-edges` | Agent-facing knowledge artifacts under automated checks; bitemporal product memory. |

The document he would reopen beside `knowledge-endgame` is the vault's "Local-First, Community-Enabled,
Ontology-Grounded Deep Research for Humans and Agents".

## The question, restated

1. **Read path.** Can an agent read the knowledge base with `grep`, `cat` and `git` over rendered Markdown, with no
   memory tool in its context, and do as well as with the planned reads?
2. **Write path.** Can an edit made to those files with any editor be turned, through a Markdown syntax tree of
   identified blocks, into commands on the event log, so the log stays immutable and the files catch up?
3. **Evidence.** What do the studies say about tool count and memory tools against bash and files, in tokens, time
   and task success?
4. **Fit.** Which of the packet's thirty-two decisions does this touch, and at which goal would it enter?

Research 17 to 22 answer these.

## Later the same day: a synced local folder and a web portal

After research 18, 19 and 22 had reported, Benjamin added:

> So one aspect of this system that I'm envisioning is a local fs that agents can read which is constantly synced
> for close to realtime updates but also a web portal into the knowledge base with the same capabilities to read &
> write (which we will think about later) but I like this idea of it being multiplayer for agents & humans.

And on git, just before:

> Obviously just using git behind the scenes sounds like a very easy architectural lift. Is it over engineered if
> we go the Event Sourced CQRS route or do they play together as opposed to fight. The one thing I think we would
> loose is the sync or "realtime" (emphasis on quotes) but a hack might be possible with a local service that would
> simply constantly fast forward but then we have PR, conflicts and other things to deal with.

On the shape "files are a projection, an edit is only ever a proposal, optimistic concurrency against a named base
revision", he said: "I think this is right & what was arrived at in some of those beep-effect packets if I remember
right." That is a leaning, not yet a recorded decision.

## 2026-12-10: strictness by kind of knowledge

After reading an explainer that set a CRDT against proposals, Benjamin challenged it:

> Well hold on lets challenge this for a second. A while ago I watched this talk on youtube by Lamis Mukta. On
> memory & dreaming where she described one of the features of a leading memory system being that agents can
> freely read & write to their memory. I think that the degree of strictness in this knowledge base should be
> considered & evaluated on different levels or kinds of memory / knowledge

The talk is "Learning while you sleep: Beyond memory to dreaming", AI Native DevCon, June 2026
(<https://www.youtube.com/watch?v=tTcxVv8HHNw>). Read from its subtitle file, it says:

- Memory as a file system of Markdown that agents search with bash and grep, with autonomy when they write.
- Permissions over a range: organization-wide, carefully curated knowledge an agent should probably only read,
  down to an agent's own scratchpad it may write, "and all the way in between".
- Concurrency by a hash taken before drafting an edit and checked before writing; on a mismatch the agent
  re-reads and retries.
- Versions with rollback, and provenance: which session, which agent or person.
- Dreaming, out of band: an orchestrator proposes changes to the memory store with example transcripts and how
  common the pattern is, and a person accepts or rejects them.

So the talk's own top tier is changed by proposal, and its bottom tier is written freely. The question for this
packet is which kinds of knowledge it holds, how strict each is, and which the pilot builds.

On a four-row table of kinds (scratchpad, an agent's own memory, shared notes and drafts, claims of record), he
added:

> It seems to me like the layer of agent memory type of knowledge has the out of band "dreaming" this is where
> the recursive or self improving harness can come into play.

And, on dreaming being a process that may write the stricter kinds only by proposal:

> All this said that is not to assume that 'dreaming' as it were couldn't be ran over company docs as proposals
> for edits that help the broader set of more privileged documents improve over time

## 2026-12-10: decisions and traces

> So it might be relevant here. One thing we know we will want is to track decisions like Palantir does. Agent
> traces & reasoning are important for enterprise explain-ability this is true for not just agents but also human
> decisions.

He then pointed at his own essay, `THE_AGENTIC_YOYO.md` at the root of beep-effect
(<https://github.com/beep-effect/beep-effect/blob/main/THE_AGENTIC_YOYO.md>), as hinting at similar themes. Four of
its points bear on this packet:

- An agent's work does not count until it returns to the source, and how fast it returns is a property of the
  system. A finished, unverified change is a "sleeper".
- A journal with no word for an event lies by omission: a lease died and nothing recorded it, and a replay of the
  modeled law against the journal is what found it.
- An admission law for the model itself: no concept enters unless a question that must be answered requires it.
- A ratification is bound to the exact bytes of the proposal it accepted, and a term may be ratified with its
  doubt attached.

## 2026-12-10: decision models and model routing

> So here are a couple of concepts & tools which we haven't folded into the broader design that I think relevant:
>
> - Decision models for example Jev from typesafe.ai (<https://docs.typesafe.ai/llms-full.txt>)
> - Model routing (Not all tasks require fable)

## 2026-12-10: evidence, and the cost of a person's time

On the claim that guidance other agents load needs a person's acceptance first:

> Do we think or know they are right? What studies & evals exist for us to get the right answer?

And on the counter-case (reviewers approve without reading at volume; an automatic gate may do as well; review
afterwards with rollback may be enough for one person):

> And think about scaling this. Human time is the most expensive.

On where an agent's own memory lives, answering outside the options offered:

> We want to collect the data for deeper analysis this is important for this whole system. Duckdb is useful here.

On the research lanes: "I wouldn't rely on muse to much. Not as good a model as opus, fable or gemini neon."
