---
type: Decision
title: "Firecrawl meets source maps through a short tunnel to a static server"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Local tunnel"
  - "Preview built with maps"
  - "Accept as is"
recommended: "Local tunnel"
answer: "Local tunnel, narrowed: a quick tunnel to a static server of the production build's output with its .map files, logging every path, no API, Worker, sign-in or database, open at most 10 minutes"
decides: goals/app-mapping-tools#12
---

# Firecrawl meets source maps through a short tunnel to a static server

I chose the recommendation, narrowed.

## Question

Firecrawl reached preview `pr-1412` with a service token, but that deploy serves no source maps and does not log
static requests by path, so whether Firecrawl asks for a `.map` file was not witnessed. How is the deciding run made?

## Answer

In my words, through the orchestrator: tunnel a static file server that serves only the production build's static
output with its `.map` files and logs every path: no API, no Worker, no dev sign-in, no database behind it. A quick
tunnel with a random address, open for at most 10 minutes, closed and the server stopped right after; the open and
close times and every logged path recorded in trial 6's record. If the app shell needs the API to load its scripts, a
stub answers 404 for `/api/*`. Not the dev build.

## What is given up

For up to ten minutes the app's built static files and their source maps are public at a random address.

## How to reverse

Close the tunnel and stop the server; nothing stays deployed.
