---
type: Research
title: "Lane 19: tool count, memory tools, and bash"
description: "Tool count, memory tools, and bash, and what that evidence implies for the pilot read path."
---

# Lane 19: tool count, memory tools, and bash

Read on 9 December 2026 for the question in
[files as the editing surface](../capture/2026-12-09-files-as-the-editing-surface.md).
This lane is the evidence. It does not redesign the packet.
X's API was not available in this session. The last-90-days section uses pages
fetched from the public web, and says so when a post was not opened.

## Verdict

Benjamin's claim holds for this pilot, with a narrow exception.

Coding agents already pay for a shell. Published measurements show selection
accuracy falling once a catalog grows from tens of tools into the hundreds,
and they show large token bills when every tool schema and every intermediate
result sits in the prompt. Memory products do not win the comparison their
marketing implies: on the short LoCoMo conversations, stuffing the text in
the window beat Mem0's own memory on the authors' judge, and Letta's
"filesystem" win was semantic search over an embedded file, not `grep`.
What shipped practice actually uses is a file the person can open
(`CLAUDE.md`, `AGENTS.md`, a wiki page, a skill folder), read with search
the model already knows.

It does not hold as "bash and nothing else". On a structured query over
68,000 JSON files, bash used about seven times the tokens of SQL and was
right about half as often. On SWE-bench-style issue fixing, a Python
code-execution interface matched bash on resolve rate with fewer steps and
fewer tokens, and a handful of structured file tools made weak models more
consistent. Pure keyword search gives up paraphrase: one paper's BM25
filesystem had no forgetting and 15.5% agreement with semantic neighbours.
At about 115,000 tokens of conversation, a temporal graph beat full context
on temporal and multi-session questions and lost on questions the raw
transcript already answered.

For one person, his coding agents, and hundreds to a few thousand claims
with a closed vocabulary, the read path should be rendered Markdown plus
the shell he already has, and the CLI the architecture already specifies
for the questions a current file cannot answer (as-of, and a list that is
a predicate rather than a string). Two extra MCP tools are cheap next to
the failures above. A memory tool, a vector store, and a session-start
injection are the expensive part, and the architecture already refuses the
injection.

## Evidence table

Kind is measured (a stated method and a number read in the source), vendor
claim (the builder's own post or docs), or anecdote (an interview, essay,
or comment with no controlled table).

| Source | Date | Kind | What was measured | Result | Link |
| --- | --- | --- | --- | --- | --- |
| LongFuncEval | 2025, arXiv:2505.10570 | measured | BFCL tool catalogs grown with context length. Average tool count 49 at 8,192 tokens, 102 at 16,384, 207 at 32,768, 417 at 65,536, 741 at 120,000. AST accuracy, position of the correct tool varied. | Abstract: catalog degradation 7.59% to 85.58% excluding Mistral-large. GPT-4o-2024-11-20 best-to-worst: simple 0.94 to 0.76 (12.88%), live simple 0.82 to 0.60 (10.62%), multiple 0.94 to 0.78 (13.81%). Smaller models drop far more (Llama-3.1-8B simple 0.86 to 0.09, 76.11%). | https://arxiv.org/abs/2505.10570 |
| Scaling Enterprise Agent Routing | 16 Jun 2026, arXiv:2606.17519 | measured | Single-step routing on a deployed catalog, 110 agents, grown from 51 to 584 tools. GPT-5.4, GPT-5.1, Claude Sonnet. | Abstract: F1 drops 16 to 23 points across models. GPT-5.4 implicit-query F1 58.2% at 51 tools to 42.1% at 584. Precision 68% to 60%, recall 55% to 37%. Fixed cohort of 731 queries: 58.2% to 43.3% (14.9 points). Embedding shortlist k=20 reaches 52.5% at 584 tools; BM25 k=20 falls to 32.8%, below flat routing. | https://arxiv.org/abs/2606.17519 |
| RAG-MCP | 6 May 2025, arXiv:2505.03275 | measured | Web-search subset, 20 trials, qwen-max-0125. Blank prompt vs keyword filter vs retrieving one MCP schema. | Table 1: blank accuracy 13.62% at 2,133.84 prompt tokens; keyword 18.20% at 1,646; RAG-MCP 43.13% at 1,084. The stress-test prose says N from 1 to 11,100 while the registry is "over 4,400" servers, and the results sentence is truncated. Those curve figures are not used. | https://arxiv.org/abs/2505.03275 |
| When Tools Get in the Way | 12 Sep 2026, arXiv:2609.14157 | measured | 500 closed-domain questions, 10 domains, 6 models. Same question with no tool, with one unnecessary related tool, and after a prior tool call. Judge: gemini-2.5-flash. One run per item. | Pooled answer rate 98.2% (2,945/3,000) with no tool, 63.5% with the tool available. Gemini 2.5 Flash-Lite 99.4% to 23.4% while calling the tool on 7.8% of trials. Grok 4.1 Fast 99.6% to 100%. A one-sentence scope instruction recovers up to 45.6 points and can reduce use of the tool when it is needed. | https://arxiv.org/abs/2609.14157 |
| The Devil Is in the Interface | 11 Aug 2026, arXiv:2608.11386, COLM 2026 | measured | Six tool architectures with similar capability, three actors, SWE-bench Live subset: 65 instances, 10 rollouts, 11,700 trajectories. Bash-only is the baseline. | Resolve rate stays in a similar range. Atomic tools improve pass^k for every actor, largest for Qwen3-Coder-30B. Summary: Python matches task performance with 41.6% fewer steps and 56.3% lower token use. Per actor, Qwen input tokens 980k to 662k under atomic tools; Sonnet 4.5 2,140k to 2,576k (+20%) and steps 74 to 80. NLSearch, implemented as bash underneath, raises recall of relevant files and adds noise. | https://arxiv.org/abs/2608.11386 |
| Beyond Plain MCP | 14 Nov 2026, arXiv:2611.19123 | measured | Pre-registered. 12 mock servers, 42 tools, up to 1,958 distractors. Three open-weight agents. Sealed split 119 instances, 1,785 serial runs. | Code mode beats plain MCP on utility for Qwen (+0.364) and Nemotron (+0.861), with 70% to 90% fewer tokens. Removing return-shape hints drops code-mode success 22.7 points (Gemma) and 39.5 points (Nemotron). A decision layer in front of code mode is not confirmed. An unbounded fallback made the decision layer 14 times slower at 2,000 tools. | https://arxiv.org/abs/2611.19123 |
| Anthropic, code execution with MCP | 4 Nov 2025 | vendor claim | One worked example: tools presented as files, agent reads the definitions it needs. | "This reduces the token usage from 150,000 tokens to 2,000 tokens, a time and cost saving of 98.7%." A two-hour transcript copied between two tool calls is given as an extra 50,000 tokens. Not a benchmark table. | https://www.anthropic.com/research/code-execution-with-mcp |
| Anthropic, advanced tool use | 24 Nov 2025 | vendor claim | Internal MCP evals and a complex-research token comparison. Five-server example counted by them. | GitHub 35 tools ~26k tokens, Slack 11 ~21k, Sentry 5 ~3k, Grafana 5 ~3k, Splunk 2 ~2k: 58 tools, ~55k tokens. They report 134k tokens of definitions before optimization. Tool search: ~72k for 50+ tools down to ~500 plus ~3k, stated as an 85% reduction (~77k to ~8.7k before work). Opus 4 accuracy 49% to 74%; Opus 4.5 79.5% to 88.1%. Programmatic tool calling: average 43,588 to 27,297 tokens (37%) on complex research tasks; internal knowledge retrieval 25.6% to 28.5%; GIA 46.5% to 51.2%. Tool-use examples 72% to 90% on their parameter task. They say tool search pays when definitions exceed 10k tokens or there are 10+ tools, and is less useful under 10 tools that are all used often. | https://www.anthropic.com/research/advanced-tool-use |
| Anthropic tool-search docs | fetched 9 Dec 2026 | vendor claim | Docs statement, no table beside it. | "Claude's ability to pick the right tool degrades once you exceed 30 to 50 available tools." | https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool |
| Vercel, d0 | 22 Dec 2025 | vendor claim | Internal text-to-SQL agent. Old stack listed 17 named tools. New stack: bash in a sandbox plus ExecuteSQL. 5 queries, Claude Opus 4.5. | Success 4/5 to 5/5. Mean time 274.8s to 77.4s. Mean tokens ~102k to ~61k. Mean steps ~12 to ~7. Worst old run: 724s, 100 steps, 145,463 tokens, failed. Same query on the file agent: 141s, 19 steps, 67,483 tokens, succeeded. They say it worked because the semantic layer was already good documentation. | https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools |
| Braintrust and Vercel, bash vs SQL | 22 Jan 2026 | vendor claim | GitHub issues and pull requests as SQLite, as JSON under bash (`just-bash`), and as file search tools. Experiment names use Claude Sonnet 4.5. `stat` across 68,000 files. | Initial table: SQL 100%, 155,531 tokens, $0.51, 45s. Bash 52.7%, 1,062,031 tokens, $3.34, 401s. Filesystem tools 63.0%, 1,275,871 tokens, $3.89, 126s. They call bash about 7 times the tokens, 6.5 times the cost, and 9 times the duration. After fixes, hybrid bash plus SQLite "consistently hits 100%" and "uses roughly two times as many tokens as pure SQL". Question count for the initial table: not stated. | https://vercel.com/blog/testing-if-bash-is-all-you-need |
| Manus, context engineering | 18 Jul 2025 | vendor claim | Production agent. No accuracy table. | Average input-to-output ratio about 100:1. Claude Sonnet cached input $0.30 per million tokens, uncached $3, a 10 times difference. They tried loading tools on demand and rejected it: tool definitions sit in the prefix, so adding or removing them invalidates the cache, and old observations then refer to missing tools. They keep the tools and mask logits. Filesystem: "unlimited in size, persistent by nature, and directly operable by the agent". A typical task is "around 50 tool calls". `todo.md` is rewritten so the plan stays at the end of the context. | https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus |
| Letta, filesystem on LoCoMo | 12 Aug 2025 | vendor claim | GPT-4o mini, LoCoMo histories placed in files. Tool rule: must start with `search_files` and end with `answer_question`. Files are parsed and embedded. | 74.0%, set against Mem0's reported 68.5% for their graph variant. Letta says Mem0 published MemGPT numbers the MemGPT authors could not reproduce, and that Mem0 did not provide a backfill implementation. No paired Mem0 run in the post. | https://www.letta.com/blog/benchmarking-ai-agent-memory |
| Mem0 paper | 28 Apr 2025, arXiv:2504.19413 | measured | LoCoMo, authors' LLM judge, their system against RAG, full context, LangMem, Zep, OpenAI memory, and older memory systems. Conversations about 26,000 tokens. | Full context still has the highest judge score, "approximately 73%". Mem0 about 67%, Mem0 graph "over 68%". Strongest RAG peaks "around 61%". Abstract: 26% relative judge gain over OpenAI; graph about 2% over base Mem0; 91% lower p95 latency and more than 90% token cost versus full context. Category judge scores, Mem0: single-hop 67.13, multi-hop 51.15, open-domain 72.93, temporal 55.51. Zep wins open-domain at 76.60. OpenAI temporal judge 21.71, which the authors attribute to missing timestamps. The MemGPT row is the one Letta disputes. | https://arxiv.org/abs/2504.19413 |
| Zep paper | 20 Jan 2025, arXiv:2501.13956 | measured | Authors' graph. DMR: 500 conversations, about 60 messages. LongMemEval_s: average about 115,000 tokens, 500 questions, judge prompts from the benchmark, GPT-4o. | DMR, gpt-4-turbo: full conversation 94.4%, Zep 94.8%, reported MemGPT 93.4%. gpt-4o-mini: full 98.0%, Zep 98.2%. LongMemEval_s, gpt-4o: full context 60.2% at 115k tokens and 28.9s; Zep 71.2% at 1.6k tokens and 2.58s. Temporal 45.1% to 62.4%. Multi-session 44.3% to 57.9%. Single-session assistant falls 94.6% to 80.4%. They could not run MemGPT on LongMemEval. | https://arxiv.org/abs/2501.13956 |
| The Price of Meaning | 28 Mar 2026, arXiv:2603.27116 | measured | Five architectures, including a filesystem of JSON records retrieved with BM25 then re-ranked by Qwen2.5-7B. Competitor counts up to 10,000. | BM25: forgetting exponent b=0.000, false alarm 0.000, no spacing effect. Semantic-retrieval agreement 15.5%, correlation with the semantic measure r=0.210. The authors call this immunity bought by abandoning semantic generalisation. Attention memory (same 7B, facts in the window): near-perfect under about 100 competitors, near-zero at 200 or more; logistic n0 about 120, k about 0.03. Those are competitor counts, not tokens. | https://arxiv.org/abs/2603.27116 |
| Anthropic, components of agent memory | 6 Nov 2026 | vendor claim | Internal evals. One comparison is one run each. | Auto memory loads the first 200 lines or 25 KB of `MEMORY.md`. Pokemon, about 10,000 steps: Sonnet 3.7 wrote 413 files in 225 folders and earned one badge; Fable 5 wrote nine files in two folders plus `global.md` and earned four badges. Stainless corpus, about 350,000 files, about 420 million tokens, 25 questions: wiki-only score 13% after 2 dreaming sessions to 48% after 128. Search alone 53%. Search plus wiki 54% growing to 61%. Wiki alone, best, 48%. Search plus wiki saved about 20,000 tokens per question. Merger questions that cross documents: wiki 87%, search 73%. A shared contract table written by several agents kept 41 of 57 graded facts; one agent per contract, quoting terms, kept 57 of 57. One wiki grew larger than the sources. On a task answerable from one document, the wiki "showed no clear gain". | https://www.anthropic.com/research/components-of-agent-memory |
| Claude Code memory docs | fetched 9 Dec 2026 | vendor claim | Product behaviour. | A session starts empty. `CLAUDE.md`, or `AGENTS.md` in its place, is instructions the person writes. Auto memory is notes the model writes. The 200-line cap is stated in the 6 Nov 2026 engineering post, not re-quoted as a separate number from this docs page. | https://code.claude.com/docs/en/memory |
| Boris Cherny, Latent Space | 7 May 2025 | anecdote | Spoken account. He says the comparison was "mostly vibes" plus unspecified internal benchmarks. | Early Claude Code indexed the repo with Voyage embeddings. Agentic glob and grep "outperformed everything. By a lot." Reasons he names: the index drifted, and the index was a security and privacy problem. Cost he names: latency and tokens. | https://lspace.beehiiv.com/p/claude-code |
| Aider repository map | docs fetched 9 Dec 2026 | vendor claim | Design of the map. The 2024 SWE-bench rank quoted on Hacker News was not re-checked. | A tree-sitter map of symbols, ranked on a dependency graph, sent with the chat. `--map-tokens` defaults to 1k. The map grows when no files are in the chat. Not an embedding index. | https://aider.chat/docs/repomap.html |
| Sourcegraph, how Cody understands a repo | page excerpt read 9 Dec 2026; post date not on the excerpt | vendor claim | Product decision, not an accuracy table. | Cody left embeddings. Reasons named: code had to be sent to a third party, the index had to be kept fresh, and a vector database for more than 100,000 repositories was limiting multi-repo context. Replacement: Sourcegraph's own code search. | https://sourcegraph.com/blog/how-cody-understands-your-codebase |
| Amp podcast, episode 3 | 28 Mar 2025 | anecdote | Thorsten Ball and Quinn Slack. No accuracy number. | Amp's code-search agent does keyword search, opens files, globs, and lists directories, then returns a report. Slack says deterministic code search is about 200 milliseconds and that people had come to assume search means embeddings. | https://ampcode.com/podcast/episode-3 |
| Karpathy, LLM Wiki gist | gist undated in the text read; comments through 21 Nov 2026 | anecdote | Pattern, plus one commenter's self-run. | Three layers: immutable raw sources, a markdown wiki the model maintains, and a schema file (`CLAUDE.md` or `AGENTS.md`). He says reading `index.md` then the page "works surprisingly well at moderate scale (~100 sources, ~hundreds of pages)". Past that he points at `qmd`, a local BM25 plus vector CLI that also has an MCP server. A comment dated 15 Nov 2026 reports 1,914 source pages, 77 questions: routing plus vision 0.89, whole document in context 0.88, wiki plus the five cited source pages 0.79, hybrid chunk RAG 0.72, wiki only 0.64. Compile cost "about $1" with gemini-3.1-flash-lite, 403 wiki pages. Another commenter, about 1,200 pages, says the agent queries frontmatter rather than reading `index.md`, and leaves numbers in the source files. | https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f |
| basic-memory README | fetched 9 Dec 2026 | vendor claim | Product description. No accuracy number on the page read. | Markdown on disk is the record. People and agents write the same files. SQLite or Postgres holds hybrid full-text and vector search. MCP tools include search, list, and find. The README advertises progressive tool discovery so agents do not load every tool. | https://github.com/basicmachines-co/basic-memory |
| memsearch README | fetched 9 Dec 2026 | vendor claim | Product description. No accuracy number on the page read. | Markdown files are the source of truth. Milvus is a shadow index that can be rebuilt. Recall is hybrid BM25, dense vectors, and reciprocal rank fusion, in three steps: search, expand, transcript. Plugins for several coding agents. | https://github.com/zilliztech/memsearch |
| Beads README and Yegge's essay | README fetched 9 Dec 2026; essay 13 Oct 2025 | vendor claim and anecdote | Design, plus one story. | Beads is a Dolt-backed issue graph. `bd ready` lists unblocked work. `bd remember` stores a string that `bd prime` injects later. The README says this replaces messy markdown plans. The essay says Amp filed 128 issues from an old TODO list in half an hour. No controlled comparison with grep. | https://github.com/steveyegge/beads/ and https://yegge.ai/essays/introducing-beads-a-coding-agent-memory-system/ |
| OpenViking README | fetched 9 Dec 2026 | vendor claim | Product description. No accuracy number on the page read. | One virtual filesystem, `viking://`, for resources, memories, and skills. Agents use `ls`, `grep`, `read`, and `write`. Each directory can carry an L0 abstract and an L1 overview; L2 is the file, read when needed. | https://github.com/volcengine/OpenViking |
| AgentFS README | fetched 9 Dec 2026 | vendor claim | Product description. No accuracy number on the page read. | A SQLite-backed filesystem for agents. File operations and tool calls are recorded. A snapshot is a copy of the database file. Mountable so the agent can run `git` and `grep` on it. | https://github.com/tursodatabase/agentfs |
| Anthropic skills, inside the code-execution post | 4 Nov 2025 | vendor claim | Design, tied to the filesystem. | A skill is a folder: code the agent saved, plus `SKILL.md`. The model loads the folder when the task matches. Same progressive-disclosure idea as reading one tool file instead of every schema. | https://www.anthropic.com/research/code-execution-with-mcp |

Cline's indexer was not opened. Cursor's Memories screen was not re-opened;
nothing below depends on it. Cloudflare's Code Mode post is cited by
Anthropic as the same idea; no number was taken from it. Later Mem0 and Zep
marketing pages quote higher scores on newer models. Those pages were not
used. The papers above are the numbers.

## Findings

**L19-1. Selection gets worse as the catalog grows, and the measured range
is tens to hundreds of tools, not two or three.** LongFuncEval puts 49 tools
in 8,192 tokens and 741 tools in 120,000, and even GPT-4o loses 10 to 14
points from its best cell to its worst. The enterprise routing study, on a
real catalog, drops GPT-5.4 from 58.2% to 42.1% between 51 and 584 tools.
Anthropic's docs put the onset at 30 to 50 tools, without a public table.
Their own guidance says tool search is the wrong spend under 10 tools that
are used every time.

**L19-2. The token cost people quote is usually schemas plus intermediate
results, and the famous 98.7% is one example.** Anthropic's five-server
sketch is about 55,000 tokens for 58 tools before the user speaks, and they
say they have seen 134,000. The 150,000-to-2,000 figure is the same post's
worked example of reading two tool files instead of a whole tree, not a
mean over a benchmark. The later measured programmatic-calling drop on
complex research tasks is 43,588 to 27,297 tokens, 37%. RAG-MCP's published
table cuts a prompt from 2,134 tokens to 1,084 and raises accuracy from
13.62% to 43.13% on 20 trials. That is a real accuracy gap in a small
setup. It is not evidence of a 100,000-token MCP tax.

**L19-3. An unused tool can still change the answer, and the effect is the
model's, not a law.** On 500 questions the models already answered, one
related tool in the prompt dropped the pooled answer rate from 98.2% to
63.5%. Flash-Lite barely called the tool and still collapsed. Grok 4.1 Fast
did not. A single sentence saying the tool is optional recovered most of
the loss and sometimes made the model skip the tool when it was required.
For a pilot that adds two read commands, the relevant control is that
sentence, not a ban on tools.

**L19-4. Bash is a strong default on a repository, and a weak default on a
structured query.** Vercel's d0, five queries, went from a 17-tool agent to
bash plus SQL and from 4/5 to 5/5, with mean tokens about 102,000 to 61,000.
A month later, on JSON files of GitHub issues, bash scored 52.7% at about
1.06 million tokens and SQL scored 100% at 155,531. The hybrid that greps
to check a SQL answer was the one they kept, at about twice SQL's tokens.
The COLM tool-architecture study finds the same split in a different
direction: bash-only matches the other interfaces on resolve rate, while
expressing the same actions as Python costs fewer steps and fewer tokens,
and packaging `grep` and `edit` as named tools makes a weak coder more
repeatable and a strong coder slightly more expensive.

**L19-5. Code mode saves tokens when the tool is a script with a declared
return shape. A router in front of it did not clearly pay.** On the
pre-registered MCP study, code mode cut tokens 70% to 90% and raised utility
for two of three open-weight agents. Stripping the return-shape hints cost
up to 39.5 points of success. Adding a small model to pick tools first was
not significant after correction. Manus tried the dynamic catalog and went
the other way: keep every definition, mask the ones that do not apply, so
the prefix stays cacheable. Cached Sonnet input at the price they quote is
one tenth of uncached input. A knowledge tool whose schema appears and
disappears mid-session fights that.

**L19-6. Memory-benchmark arguments are mostly unpaired vendor numbers, and
full text wins when it fits.** Mem0's paper, on about 26,000-token
conversations, gives full context the highest judge score, about 73%, with
Mem0 near 67% at much lower latency. Zep's paper, on 60-message chats, is a
tie with full context (94.8% against 94.4% on gpt-4-turbo). On
LongMemEval_s, about 115,000 tokens, Zep's retrieved 1,600 tokens beat full
context 71.2% to 60.2%, helped temporal questions (45.1% to 62.4%), and
hurt single-session assistant questions (94.6% to 80.4%). Letta's 74.0%
beats a reported 68.5% that matches Mem0's graph judge score, but the agent
was forced to call embedded `search_files`. Letta's own conclusion is that
the harness matters more than the store, and that they could not reproduce
Mem0's MemGPT number. Treat any ranking of Mem0, Zep, and Letta on LoCoMo
as three vendors, three harnesses.

**L19-7. Keyword search over files does not forget, and it does not
paraphrase.** In The Price of Meaning the BM25 filesystem has a forgetting
exponent of zero and a false-alarm rate of zero, and agrees with semantic
nearest neighbours 15.5% of the time. The enterprise routing study finds the
practical version: BM25 over similarly worded tool descriptions scores
32.8% where flat prompting scores 42.1% and an embedding shortlist scores
52.5%. Grep is the right instrument when the string is in the file (a work
item id, a closed reason code). It is the wrong instrument when every
candidate shares the same words, or when the question shares none with the
record.

**L19-8. The durable memory vendors and labs actually hand an agent is a
file, with a small injected header.** Claude Code loads instructions from
`CLAUDE.md` or `AGENTS.md`, and loads only the first 200 lines or 25 KB of
the model's own `MEMORY.md`. Anthropic's November 2026 post is explicit
that injecting more burns tokens, that a wrong note is then present every
session, and that longer instruction files reduce adherence. On their
420-million-token corpus, a dreamed wiki helped search (53% to as high as
61%) and lost to search when used alone (48%). On a merger question that
needed several documents, the wiki beat search 87% to 73%. On a question
one document could answer, it did not help. The wiki is a map. The file
remains the answer.

**L19-9. Agentic grep replaced embeddings inside the coding tools, and the
public record is experience, not a table.** Boris Cherny says early Claude
Code used a local vector index and that glob and grep won "by a lot", and
he says the comparison was mostly vibes. Cody's engineering post says they
dropped embeddings because of privacy, staleness, and the cost of a vector
database past 100,000 repositories. Amp's builders describe a search
sub-agent that greps, opens files, and globs. Aider sends a 1,000-token
symbol map from the syntax tree, not a vector hit. None of these is a
SWE-bench ablation with a published delta. The COLM study is the controlled
one: a natural-language search tool implemented as bash underneath explores
more files and does not lift resolve rate.

**L19-10. The file-as-interface systems report a record you can open, and
almost none report a win on a shared benchmark.** Karpathy's pattern is
sources, a markdown wiki, and a schema file, with the index enough at about
100 sources. basic-memory, memsearch, and OpenViking all say the Markdown
is the record and the index is secondary (SQLite, Milvus, or directory
summaries). AgentFS says the filesystem is a SQLite file so a snapshot is
`cp`. Anthropic's skills are folders with `SKILL.md`. A gist comment, not a
paper, found a compiled wiki at 0.64 against 0.89 for retrieval on 77
precise questions, and 0.79 once the cited source pages were added back.
Beads is the dissent: a queryable issue graph, `bd prime` injecting
memories, and an essay that says markdown plans are what the graph
replaces. That dissent is aimed at task state, which is what this pilot
stores.

**L19-11. Concurrent writers lose facts when they summarise the same block,
and keep them when each writer quotes one source.** On Anthropic's contract
wiki, several agents writing one shared table kept 41 of 57 graded facts.
One agent per contract, quoting the terms, kept 57 of 57. Manus's reason
for files is the complementary one: dropping a page from the window is safe
if the path remains, and rewriting `todo.md` puts the goal back in recent
attention. Neither result is a markdown-to-event-log compiler. Both say the
bytes that matter should stay verbatim and addressable.

**L19-12. The last 90 days, on the public web, repeat the file pattern and
do not add a new measurement that reverses it.** From 10 September 2026 to
9 December 2026 the pages opened here are Anthropic's 6 November memory
post, the November comments on Karpathy's gist (including the 77-question
self-run), the 12 September tool-availability paper, and the 14 November
code-mode paper. The first says a wiki plus search can save about 20,000
tokens a question on a 420-million-token corpus and that the injected layer
must stay small. The gist comment says a wiki alone drops the precise
number. The two papers say an unused tool can suppress answers, and that
code against stubs with return shapes beats stuffing every MCP schema in
the prompt. No X posts were read: this session had no X client. Investor
essays that paraphrase the same posts were not used as evidence.

## Counter-evidence

**Scale of a tool catalog, not of a claim file.** Embedding shortlists
recover about 10 points of routing F1 at 584 tools, and BM25 over those
tool descriptions does worse than showing the model the list. That is an
argument for retrieving among hundreds of similar tools. It is not an
argument for embedding a few thousand claim files whose names differ.

**Scale of one document.** Mem0's full-context baseline wins their judge at
about 26,000 tokens. Zep's full-context baseline wins or ties at about 60
messages and loses at about 115,000 tokens, by 11 points overall on gpt-4o,
while using 115,000 tokens against 1,600. A claim file for one step is far
under the first threshold. Pasting every claim in the pilot is how you
walk into the second. The threshold between them was not measured on this
repository.

**Paraphrase and multi-hop.** BM25's 15.5% semantic agreement is the clean
statement that grep misses a question with no shared words. Zep's
multi-session gain (44.3% to 57.9%) and temporal gain (45.1% to 62.4%) are
the clean statement that a store which keeps valid time beats a window once
the window is 115,000 tokens and the question is "which version". The same
system lost 14 points on questions the transcript already contained. A
time-aware read is a specialised tool. It is a poor replacement for the
text.

**Structured aggregation.** Bash over 68,000 JSON files, 52.7% and about
1.06 million tokens, against SQL at 100% and 155,531 tokens. The pilot's
"how many steps are blocked, by reason" question is this shape if it is
answered by scanning files. It is a cheap SQL or a fold over the log if
the fields are columns. The COLM study's Python result (41.6% fewer steps,
56.3% lower tokens, similar resolve rate) says the model should be allowed
to write a short program over the files rather than be given twenty named
tools. It does not say the program beats a query that already knows the
schema.

**Attention inside one window.** The Price of Meaning attention run falls
off a cliff near 100 to 200 competing facts in one prompt, on a 7B model.
That number is competitors, not tokens, and it is one model. It is a reason
not to paste the catalog into the prompt. It is not a budget for this
system.

**Permissions.** Cody's post and Cherny's interview both name the index as
a privacy problem: the embedding store is a second copy that must be
authorised. The pilot has one person and his agents, so a second reader
with a different scope is not in the measurements that would force a
permission-aware index. A file the agent can `cat` is a file every agent
on that machine can `cat`. The host check on the CLI is the permission
boundary the architecture already puts in the host. This lane did not find
a measured threshold, in claims or in files, where that stops being enough
for one operator.

**Concurrent writers.** The 41-of-57 fact loss is the measured failure of
several agents summarising one page. Git merge of Markdown is not measured
here. Beads exists because its author does not trust markdown plans under
many agents; the evidence he publishes is a story about 128 issues, not a
conflict rate.

**Agents with no shell.** Every coding-agent result above assumes a
terminal. A chat agent with only MCP tools cannot `grep` a directory it
cannot see. The pilot's people, in the packet, are Benjamin and his coding
agents. A shell-less client is a later reader, and the two-tool MCP is the
cheap bridge, not a memory product.

## What it means for the pilot

The architecture already exposes two reads, `GetWorkItem` and
`ListMyProposals`, on a read-only MCP, and the same reads as CLI commands
`get-work-item` and `list-my-proposals` behind `bun run beep knowledge`.
It already says nothing is injected at session start, through hooks or
memory files
([architecture](../design/01-architecture.md),
[propose by CLI](../decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md),
[read only when asked](../decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md)).
The evidence agrees with that surface and adds a file projection beside it.

Render each accepted claim as one Markdown file the agent can `grep` and
`cat`, containing the fields and not a prose summary. Point the agent at
the directory in the same way `CLAUDE.md` points at a repo. Do not load the
directory into the prompt. Do not add a memory tool. The CLI the design
already has is the tool for an as-of read and for a list that is not a
string match. An agent with a shell runs that CLI. An MCP server with those
two tools is optional and small. Eight always-loaded read tools would still
sit under Anthropic's "less useful below 10" line, and would still be a
schema the model must select among. Two, or zero beyond the shell, matches
the measurements better.

Token arithmetic, with the assumptions marked. None of these is a
measurement of this repository's claims.

- A coding agent already has a shell. Rendering files adds no tool schema.
- Anthropic's five-server example is about 55,000 tokens for 58 tools,
  roughly 950 tokens a tool if spread evenly. That average is theirs, not
  a measurement of `GetWorkItem`. Two tools at that average are about 1,900
  tokens of schema on a fresh prefix. Tool search's own overhead, in their
  post, is about 500 tokens before any discovered tool. Under ten tools
  they say not to bother.
- Manus, at the Sonnet price they quote, pays $0.30 per million cached
  input tokens and $3 uncached. A stable two-tool prefix is cacheable. A
  memory tool whose contents or schema change during the session invalidates
  the prefix from that point, which is the failure they redesigned around.
- Do not paste the corpus. Mem0's full-context win is at about 26,000
  tokens. Zep's full-context loss is at about 115,000 tokens, where 1,600
  retrieved tokens scored 71.2% against 60.2%. If a claim file were 300
  tokens, an assumption, then 100 claims are 30,000 tokens and 1,000 claims
  are 300,000. The first is already the size at which full context won a
  different benchmark. The second is past the size at which it lost. Grep
  returns one file. The model pays for that file.
- An index of one line per claim is the Karpathy pattern, which he says
  holds near 100 sources. At 1,000 lines, if a line were 30 tokens, another
  assumption, the index is 30,000 tokens. That is a file the agent reads
  when it asks, not a header on every coding turn. Anthropic caps the
  injected header at 200 lines or 25 KB because a longer one is both a token
  cost and a weaker instruction.
- One as-of question is one CLI call. Its payload is the versions of one
  work item, not the catalog. That is the query class where Zep's temporal
  fields moved accuracy (45.1% to 62.4% on a different task) and where a
  current Markdown file is silent unless the history is in the file.
- A count or a sum across claims is the Braintrust shape, where bash burned
  about a million tokens. If the pilot asks "how many steps are blocked",
  that question belongs on the CLI or a short program over the files, not
  on seventeen tools and not on a vector index.

The write path, a person's edit of Markdown becoming a command on the
immutable log, is not a result in any of these sources. The nearest
measurements say: quote the fields, do not let several writers summarise
the same block, and regenerate the file from the log. `sed` over a free
page is how the 16 missing contract facts happened. A rigid block the
folder can round-trip is a later experiment. It is not required for the
read path above.

## Open questions for Benjamin

**1. What does an agent read in goal 2?**

- Files for the current claim, plus the CLI for as-of and for lists. Do not
  mount a knowledge MCP in the pilot. Recommended. The agents in the pilot
  have a shell, the studies say two extra schemas are cheap but not free,
  and the CLI is already the propose door. A current file cannot answer
  "what did we know on 2 December".
- Files, the CLI, and the two MCP reads already drawn. Same facts, a second
  door for a client with no shell. The schema cost is the small one in the
  arithmetic above. It is worth it when such a client exists.
- MCP only, no rendered files. An editor and `grep` then do not see the
  knowledge base. That gives up the result this lane was asked to test.
- Files only, history written into the Markdown so as-of is `git` or a
  version heading. Works while each file stays short. No source here
  measured the length at which agents stop reading the history section.

**2. Who is allowed to change the Markdown?**

- The file is a projection. A person or an agent changes a claim through
  the CLI, and the fold rewrites the file. Recommended. It keeps the log
  immutable, and it matches the only concurrent-writer number in this lane:
  quoting one source kept 57 of 57 facts, and a shared summary kept 41.
- A watcher turns a structured block edit into a command, and rejects a
  block it cannot parse. This is the editing surface you described. It is
  unmeasured. A failed parse leaves the file and the log apart until
  someone notices.
- Git history is the log. A current file's history is not valid time plus
  recorded time. The pilot's question needs both clocks.
- Agents edit the pages freely and a later job reconciles. That job is the
  shared summary that dropped 16 of 57 facts.

**3. When does grep stop being enough?**

- Count misses on questions you actually ask. Add a BM25 command over the
  files when a miss is a paraphrase, not a wrong path. Recommended. Nothing
  here measured this corpus. Karpathy's index anecdote is about 100
  sources. The pilot may pass that and still be a small repo to a coding
  agent. BM25 will not answer a question with no shared words (15.5%
  agreement on the paper's lure set).
- Ship a local BM25 CLI with the first rendered tree. Small, and it matches
  what memsearch and `qmd` put under the files. It is a second index to
  keep fresh, which is the failure Cody and Cherny named for embeddings.
- Ship hybrid vectors now. The coding-agent record in this lane dropped
  embeddings for code. The routing paper wants them only at hundreds of
  near-duplicate tools.
- Paste accepted claims into the prompt when the agent asks. Full context
  won a 26,000-token benchmark and lost a 115,000-token one. A growing
  pilot walks from the first to the second with no new decision.
