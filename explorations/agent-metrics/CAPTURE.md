---
type: Capture
title: Capture
description: Benjamin's words on a coding-agent metrics and eval system for this repository, verbatim.
---

# Capture

Benjamin, 2026-12-03:

> In beep-effect we have a relatively sophisticated ai-metrics & eval system that has been created in order to
> measure coding agent performance & collect data we can use to improve the effectiveness of coding agents working
> in that repository. I want to create such a system in this repository but I want to redesign it from first
> principles & build it with the assumption that we could collect such information from other team mates people
> working with coding agents on various harnesses & providers on a team. We also want to consider the best way for
> us to collect, store & save this information. I think duckdb is a given. We want to consider as well the best way
> from first principles for us to structure, organize & model coding agent behaviour, transcripts, tool calls, skill
> usage, exploration & goal packet execution etc. In beep-effect we use [duckdb](https://duckdb.org/llms.txt) &
> [pheonix](https://arize.com/docs/phoenix/llms.txt)
>
> I've cloned the source code of these project in:
>
> - `~/YeeBois/references/duckdb`
> - `~/YeeBois/references/pheonix`
>
> For reference respectively.
>
> We should evaluate these choices & design our system such that the deployed system(s) of record are agnostic &
> decoupled from the specific implementations of these tools.
>
> A long time has passed since I first setup the metrics stack in beep-effect & I'm going to assume that new, better
> or more promising projects, backends & tools exist for us that we haven't yet looked at so we will want to run a
> `/deep-research` & `/adhd` run to evaluate the best possible options for our usecases which I'll list bellow.
>
> Goals:
>
> - An MCP server for which we can connect agents to
> - An out of band agent to act upon data we collect every so often
> - self improving codebase / harness where from data collected, evals, reflections, CI/CD data etc. we can use to
>   improve the effectiveness of coding agents working in this repository.
>
> use /grill-with-docs to ask me clarifying questions, align with me & lock in decisions. We'll want to use multiple
> providers & harnesses to do the reseach & adhd runs & synthesize the results into final decisions in a new
> exploration packet.

The Phoenix checkout is at `~/YeeBois/references/phoenix`.

Benjamin, 2026-12-03, while the research lanes ran:

> models, effort levels, ultra code, fast mode, tool calls, reasoning, harness, we want all of the data.
