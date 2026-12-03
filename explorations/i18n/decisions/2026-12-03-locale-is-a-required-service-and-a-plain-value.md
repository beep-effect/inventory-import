---
type: Decision
title: "The reader's locale and the file's locale are required services; pure rules take a plain Formatters value"
date: 2026-12-03
state: answered
reversal: "Turn the services into references that default to English; call sites do not change."
---

Question: how the reader's locale reaches the code that words and formats things.

Answer: `ReaderLocale` (what a person reads) and `FileLocale` (how a file wrote its cells) are Effect services a handler must be given, so wording something with no locale does not compile. A pure rule takes a plain `Formatters` value as an argument and stays pure; React reads it from one atom. "I chose; the agent recommended the same."

Rationale: a forgotten locale is a type error, not English shown to a Spanish reader, and the shared pure review stays pure. Rejected: a reference that defaults to English.
