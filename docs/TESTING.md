# Testing Strategy

> Current runtime: small-room WebRTC mesh. See [running and testing Meet](../deploy/README.md)
> and [ADR 0010](adr/0010-small-room-mesh-runtime.md). The SFU sections below describe
> the target architecture and acceptance criteria, not completed functionality.

## Layers

1. **Unit tests** — RTP/RTCP parsing, sequence arithmetic, packet classification, state machines, JSON validation.
2. **Protocol tests** — recorded/generated RTP and RTCP vectors; malformed packet corpus.
3. **Browser interoperability** — automated Chromium sessions publishing/subscribing through Maia SFU.
4. **Network impairment** — latency, jitter, packet loss, reordering and bandwidth limits using Linux traffic control/netem.
5. **Load tests** — synthetic publishers/subscribers and packet forwarding throughput.
6. **Security tests** — fuzz parsers and signaling inputs; dependency scanning; sanitizer builds.

## Required development builds

- compiler warnings enabled and treated seriously;
- AddressSanitizer/UndefinedBehaviorSanitizer CI target;
- debug logging with participant/transport/SSRC correlation IDs;
- release build with assertions appropriate to production boundaries.

## First acceptance test

Three Chromium clients join the same room. Each publishes microphone and camera. Each client receives the other two participants with intelligible audio and moving video for at least 30 minutes without process restart or unbounded memory growth.

## Client localization and footer

From `signaling/`:

```sh
npm test
CHROME_PATH=/usr/bin/google-chrome npm run test:browser
npm run test:deployment
```

The browser test requires Playwright, as described at the top of
`signaling/test/browser.mjs`; `PLAYWRIGHT_MODULE` may point to an existing local
installation. It starts an isolated signaling service under `/maia-meet/` and
uses synthetic camera/microphone streams. No installed service is modified.

Verified on 2026-09-26:

- Eight unit/integration tests pass: locale selection and regional fallback,
  consistent catalog placeholders, safe user-text interpolation, translated
  server/browser errors, HTTP and signaling lifecycle at root and Apps paths,
  and interactive configuration.
- The Chrome browser journey passes: Portuguese browser detection; English,
  Portuguese and Spanish controls; saved selection surviving reload; language
  changes with blocked local storage; translated notifications; mobile footer
  visibility without horizontal overflow; exact footer target and safe link
  attributes.
- During a live meeting, switching language preserves peer connections, video
  elements, track identities, mute/camera state, recording state and unsent chat
  input. Screen-share/recording labels and accessibility attributes change with
  the locale. Messages containing markup-like text and dollar signs remain
  literal and unchanged.
- Existing mesh acceptance still passes: three clients exchange audio/video,
  screen sharing and late join, chat, leave/rejoin, denied/pending device
  permissions, receive-only participants and an invitation opened in a second
  tab. Recording downloads successfully while exercising language changes.
- `npm run test:deployment` passes local generated Nginx HTTPS, redirect,
  client/assets and WSS room-join checks.
- `cmake --build build/sfu --parallel 2`, JavaScript syntax checks and
  `git diff --check` pass. No native source changed.

The browser run used the existing Playwright installation at
`/home/roberto/projects/maia-reel/node_modules/@playwright/test/index.mjs` and
Chrome at `/usr/bin/google-chrome`. Lobby, mobile and meeting screenshots were
visually reviewed in `/tmp/maia-meet-{lobby,mobile,room}-pt.png`.

Firefox/Safari language-layout verification was not performed. No production
publication was performed; these changes are local client files and tests.

## Camera/screen recording, noise suppression and icons — 2026-09-26

`npm --prefix signaling test` passed all eight tests. JavaScript syntax checks,
`git diff --check` and `cmake --build build/sfu --parallel 2` passed.
The Chrome browser suite passed with `CHROME_PATH=/usr/bin/google-chrome` and
`PLAYWRIGHT_MODULE=/home/roberto/projects/maia-reel/node_modules/@playwright/test/index.mjs`.

Additional browser checks in `signaling/test/recording-checks.mjs` cover:

- Actual screen recording download and independent decode: 320×180 blue source,
  center RGB `[34,68,237]`, and a detectable 660 Hz captured-audio tone.
- Recording while sharing a different screen preserves original call senders and
  the live shared-screen track. Stopping releases recording capture tracks.
- Browser capture ending finalizes a download; missing display audio is nonfatal.
- Permission denial and cancellation while capture selection is pending recover
  the UI and release any late-returned stream.
- A receive-only viewer with no camera/microphone records a screen; leaving the
  meeting finalizes the file and stops the capture.
- Noise suppression controls agree with reported microphone settings. Chrome can
  refuse a live change, so the control restores the reported state and explains
  the limitation rather than claiming the requested effect was applied.
- Recording controls fit at 390×844. Existing EN/PT/ES, live recording, screen
  sharing, three-peer audio/video, chat, permissions and invitation journeys pass.

Visually reviewed `/tmp/maia-meet-recording-options.png`. Synthetic screen capture
replaces the OS picker in automation; real picker and tab/system-audio availability
still depend on the browser/OS. No acoustic noise-removal benchmark was performed.
Changes are local; production installation was not executed.
