---
type: History
title: Print an exploration’s goals and move their opening records
description: The read-only packet query and the separate migration of inverse lists.
---

`bun run beep docs links explorations/<slug>` prints each goal whose origin names the exploration, with the status on that goal’s specification. The command `bun run beep docs migrate-packet-goals` previews the move. With `--write`, it validates every row, records the opening facts on their goals and replaces the packet lists with a sentence giving the query and a search. Only inverse data already held unchanged on main may await that migration. The command’s generated sweep history makes the ordinary check strict on every packet.

In the rehearsal of the post-origin corpus, the 15 packet queries returned 63 goals, including 36 from ideal-architecture. The migration preserved 21 opening records and the graduation information for seven more goals. The 15 READMEs, 28 specifications and generated history made 44 changed documents. A second run changed zero. The published searches and queries agreed for all 15 packets.
