---
type: History
title: The recorder owns page sockets
description: The capture transport, its limits and the trials that exercise the December 24 decision.
---

# The recorder owns page sockets

[The decision](../../../explorations/app-mapping-tools/decisions/2026-12-24-the-guard-opens-page-sockets.md)
keeps the existing upgrade, frame and pacing rules. Playwright installs a binding before the document script.
The binding accepts only four commands. Each socket ID belongs to its sending frame. The page has no owner
socket, credentials or native constructor inside its stand-in. The binding is callable by page code, so the
owner validates every message, including messages that bypass the stand-in.

The recorder opens the connection after admission. It reads cookies for the destination from the browser
context, including HttpOnly cookies, and supplies the document origin, Chrome user agent and protocols.
The platform's NodeWS adapter exposes negotiation and close events needed by the page. A failed handshake
produces an error followed by an abnormal close. Stream recording takes the owner's frames as source zero.
The browser's other stream sources start at one. The owner delivers events through a handle bound to the original document.
Closing a page, replacing its document or detaching its frame releases the peer. A same-document history
change keeps the handle valid.

## Why Chrome gets a refusing proxy

DevTools request interception cannot hold a native socket handshake in an isolated world. Capture already
answers HTTP requests through the owner's request client. Both capture launches therefore give Chrome a
loopback proxy that closes every connection, including loopback destinations. The recorder holds the port
until Chrome exits. The proxy has no direct fallback. Chrome can try background requests without ending the
recording. Only Chrome's launch arguments change. The host proxy, saved profile settings and Playwright
request client receive no proxy configuration from the recorder.

Read-only recording and tests continue to release allowed HTTP requests in Chrome. Their document guard
closes socket attempts with policy code 1008 and reports them without opening a peer. The locked test
worker permits the fixed binding only while installing the guard. Worker targets retain their own constructor
refusals.

## Evidence and limits

The sign-in trial exercises redirects between two origins, a CORS preflight, a favicon and a download. The
transport trial checks real TCP and UDP listeners, a mapped hostname, loopback, page and isolated worlds,
speculative links, WebSocket, WebTransport and TURN over UDP and TCP. A browser may suppress speculative
traffic or lack WebSocketStream. Zero arrivals alone cannot prove which suppression mechanism acted.
Chrome flags and these trials are specific to the tested browser. They give no operating-system isolation.

The subscription trial runs the same handshake on Node and Bun. The attack trial checks a live read,
a subscription, blocked frames and access to the former mock's native handles. These are CI trials.
A passing run is required before treating any of these cases as verified.

Cookie selection is conservative. Partitioned cookies are omitted and hosts with different names or schemes
receive only SameSite=None cookies. An inherited blank frame uses its parent URL for origin. Sandboxed opaque
origins, browser-specific cookie exceptions and user-agent overrides lack parity evidence. The page reports
bytes waiting for the binding, not the kernel send queue. A service relying on any of these differences needs a separate fixture.
