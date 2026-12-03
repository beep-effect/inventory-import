---
type: Research
title: "What practitioners say on x.com, June to December 2026"
description: "Posts on Vault-LD, YAML-LD, Open Knowledge Format, DOT-LD, lat.md, IWE and typed Markdown found by Grok 4.7's X search on 2026-12-03, each with its address: who uses what, the criticisms of OKF and of the linked-data route, and what was looked for and not found."
from: explorations/knowledge-format
---

# What practitioners say on x.com

Grok 4.7 searched x.com on 2026-12-03 for posts from 2026-06-01 on. Each search returns at most ten posts, so this
is what those searches found, not everything said. Every post below has its address; I did not open them myself.
A first Grok lane had no X search and read two timelines on a mirror; what only it found is marked "mirror".

## Where the conversation is

**Vault-LD is carried by two accounts and a conference.** @Connected_Data announced it on 2026-07-06
([post](https://x.com/Connected_Data/status/2074078911927902423)): frontmatter read as YAML-LD against one shared
context, two scripts that round-trip, a profile for lifting OKF bundles. @TheYotg reposted it the next day and
again in its autumn issue on 2026-11-16
([post](https://x.com/TheYotg/status/2122289366034714689)). Tony Seale presented it at Connected Data London on
2026-11-12, billed as "what a year of running an AI-native business this way has taught him, including why every
class in an ontology has a cost" ([post](https://x.com/Connected_Data/status/2107546029952233711)). No post by
Tony Seale or by The Knowledge Graph Guys themselves was found, and no post by anyone who says they use it.

**OKF is where the adoption is.** Since Google's announcement on 2026-06-16
([post](https://x.com/GoogleCloudTech/status/2067012903337664886)), named products say they read or write it:
OpenKnowledge's plugin ([post](https://x.com/nickgomez/status/2090852084371611965)), OpenWiki 0.4.0 at LangChain
([post](https://x.com/colifran_/status/2093005626188177725)), ochakai, which shipped OKF 0.3 support on 2026-12-03
([post](https://x.com/na0fu3y/status/2128373010243699043)), Raintree Standards, which keeps each rule's
applicability and completion evidence in OKF ([post](https://x.com/raintree_tech/status/2094176679665279089)), and
Memanto ([post](https://x.com/DanKornas/status/2094413379116909043)).

**"Markdown with YAML-LD headers" is named as a direction.** A roundup of Connected Data London on 2026-11-17 says
"Markdown with YAML-LD headers is emerging as a messaging format", and tracks SHACL 1.2
([post](https://x.com/Connected_Data/status/2122678664303087896)). No post was found that describes SHACL shapes
or SKOS concepts kept over Markdown frontmatter in a working repository.

**DOT-LD** appears once, as a masterclass blurb
([post](https://x.com/Connected_Data/status/2112257002407600181)). **lat.md** appears in a Vercel Labs shipping
list (a graph view and a static export, [post](https://x.com/ctatedev/status/2116945207967261176)). **Mosaix** was
not found on X at all.

## The criticisms of OKF

1. **It is the container, not the knowledge.** @rohit4verse, 2026-06-13: a new source can contradict an old claim
   and OKF "stores both and never says which wins"; a timestamp does not retire a dead fact; "OKF standardized the
   filing cabinet. the librarian is still yours to build"
   ([post](https://x.com/rohit4verse/status/2065816216388899143)). Ladislav Prskavec said the same at length on
   2026-07-16: `type` is unregistered, links are untyped, broken links are allowed, and two conformant bundles
   share almost no meaning; he would use OKF as an export, not as the knowledge base
   ([article](https://www.prskavec.net/post/a-knowledge-format-is-not-a-knowledge-base/), found by the first lane).
2. **Too small to be the standard; keep the schema check as a separate contract.** @suwa_sh, 2026-12-02: OKF is
   the minimal form of typed Markdown in git, it is too early to make it a production standard, and what he would
   adopt is the git ledger with schema validation beside it
   ([post](https://x.com/suwa_sh/status/2128113687605002671),
   [post](https://x.com/suwa_sh/status/2128113690025091184)).
3. **It ships without tools.** @ClassicGamerTWR wrote his own server because "they don't have tools out of the box"
   ([post](https://x.com/ClassicGamerTWR/status/2085542569010680096)).

The author of the strictest OKF layer, Gaetan Semet (`okf-schema`, Markdown OKF-Schema Studio), prefers an OKF
bundle to wiki links and a vault ([post](https://x.com/gsemetfr/status/2126656554615165194)).

## The criticisms of the linked-data route

1. **Definitions did the work, not axioms.** Andrea Splendiani's experiment, as summarised by @Connected_Data on
   2026-11-18: on a small genealogy task plain definitions helped, an ontology gave the right count, "axioms alone
   were not enough, and the natural-language definitions inside ontologies did most of the work", models of 4B to
   8B could not use the added semantics, and with a capable model the format mattered little. The same summary
   says a knowledge graph with an ontology was the most consistent, and OKF ranked highest among ways of annotating
   data directly ([post](https://x.com/Connected_Data/status/2123016410901147975)). The write-ups were not opened.
2. **More structure made the agent worse.** Gaetan Semet, 2026-11-05, on his own agent setup: "the most rules and
   structure I set, the less efficient it becomes", so he stripped them
   ([post](https://x.com/gsemetfr/status/2118412808962687275)). This is about rules given to an agent, from someone
   who builds schema tools.
3. **Agents should not walk the graph themselves.** @iwe_md, 2026-09-01: "agents hate walking graphs"; the cost
   appears when the traversal is in the agent's loop and not in the tool
   ([post](https://x.com/iwe_md/status/2094748528438284708)). This argues for a query command that returns the
   answer, which is the fourth must-have.

No post was found that says JSON-LD or SHACL in Markdown frontmatter is too heavy in those words, and no first-hand
report of a team that moved to Vault-LD or to OKF and had it break.

## What people who run such folders report

- **One fact, one file, with a type, and no standard.** @gheware_rajesh: a Markdown file per fact, frontmatter of
  name, type and a one-line description; the agent reads the descriptions to choose what to load
  ([post](https://x.com/gheware_rajesh/status/2122343174844903698)). @gimalay (IWE): filtering on type and status
  before reading descriptions kept the folder cheap past a few hundred files
  ([post](https://x.com/gimalay/status/2122485652411343296)).
- **The format is not the gap; trust is.** @jacksunny18: "The markdown wiki is easy to write and hard to trust, and
  the gap is not the format": with no discipline and no expiry a stale entry reads like a fresh one
  ([post](https://x.com/jacksunny18/status/2122368819645849817)).
- **A second writer brings merge conflicts.** @EdgeOfSource: Markdown memory works until a second agent must edit
  it ([post](https://x.com/EdgeOfSource/status/2122421785685545220)). This repository's answer is already one fact
  to a file.
- **A wiki an agent compiles is not the same twice.** @TheYotg, 2026-08-12: the same folder compiled twice gave two
  link structures ([post](https://x.com/TheYotg/status/2087485014401232903)). An edge a person or a check wrote in
  a field does not have this problem; an edge an agent infers from prose does.
- **A glossary as SKOS at the repository root.** @tombielecki has an agent compile a project's terms into a SKOS
  vocabulary in Turtle ([post](https://x.com/tombielecki/status/2117663935105221037)): hand-prompted, not
  generated from a source.

## What this changes

- The field has not settled. OKF has the adoption and none of the strictness; Vault-LD has the model and no
  reported user; the people who run such folders mostly use a type, a status and one file a fact, and check it
  themselves.
- The two things said most often by people with experience are the two this repository already does: one fact to a
  file, and a check of its own. Nobody was found who had the four must-haves from a format alone.
- The strongest caution against the ontology route is about cost per class, from its own author ("every class in an
  ontology has a cost") and from the Splendiani experiment: the definition a person can read does most of the work.

## Not found, and not verified

- Any post by Tony Seale, The Knowledge Graph Guys, Adam Rendek or Ora Lassila.
- Any post about Mosaix, about `vault-ld.org` by address, or about SHACL or SKOS kept in Markdown frontmatter.
- Tony Seale's "year of running a business" on Vault-LD: only the session blurb says it.
- That Neo4j's `ki` added OKF support: only @TheYotg says it.
- The posts themselves: Grok returned their text and addresses, and I opened none.
