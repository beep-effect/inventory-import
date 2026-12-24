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
The browser's other stream sources start at one. All stream rows use the recorder's monotonic clock in
seconds at observation time. The owner delivers events through a handle bound to the original document.
Closing a page, replacing its document or detaching its frame releases the peer. A same-document history
change keeps the handle valid. A closing socket drains its pending replies before removing the binding
entry. A page may wrap or replace the stand-in without obtaining a native socket. A page-initiated close
uses the closing handshake. Losing the document or context terminates the peer immediately.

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

The sign-in trial exercises redirects between two origins, a CORS preflight, a favicon and a download.
The transport trial grants local network access to both browsers. It runs the same script on the same
fixture page and in an isolated world with and without the proxy. Each hostname and transport gets
separate TCP and UDP counters. The test requires successful control connections for native WebSocket
on both loopback and the mapped hostname, and no new arrivals on the guarded listeners.

The transport trial uses the live console. In the hosted “Slow tests and the data grid” job, look in
`@beep/app-map:test:slow` for `Browser transport observations`. Each JSON line identifies the guarded
or unguarded browser and the page or isolated world. It lists constructor outcomes and TCP or UDP
arrivals by host and transport after removing the listener self-checks. Without a positive control,
zero guarded arrivals cannot establish that the proxy stopped WebSocketStream,
WebTransport, TURN over UDP or TCP, preconnect or prefetch. A browser may suppress speculative requests
or lack a constructor. No claim of isolation covers those cases without the corresponding positive
observation. These trials cover only the tested Chrome version and give no operating-system isolation.

The subscription trial runs the same handshake on Node and Bun. The lifecycle trial checks navigation,
frame removal, page closure, malformed commands and commands from another frame. The recorded-stream
trial reads the file produced by capture, checks source zero in both directions and excludes a second host.
The attack trial checks a live read, a subscription, blocked frames and the former mock's native handles.
Each new case still needs a passing hosted run.

The first implementation inferred an inherited document's origin from its parent and skipped intermediate
ancestors when selecting cookies. A sibling can initiate a blank navigation and an intermediate frame can
be cross-site. The owner now refuses blank and srcdoc initiators. It omits partitioned cookies and sends
only SameSite=None cookies when any ancestor has a different hostname or scheme from the destination.
The credential trial covers sibling navigation and a same-host frame nested under another host.
Sandboxed opaque origins, browser-specific cookie exceptions and user-agent overrides lack parity evidence.
The reported buffered amount measures bytes waiting for the binding. Kernel buffering remains unobserved.
