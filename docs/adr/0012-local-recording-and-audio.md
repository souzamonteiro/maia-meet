# ADR 0012 — Local camera/screen recording and microphone noise suppression

Date: 2026-09-26

## Reference review

The user requested comparison with two sibling applications. Inspected:

| Repository | Commit | Relevant source | License |
|---|---|---|---|
| `/home/roberto/projects/camerarecorderwebapp` | `7aeba71e783c2668d109090a97aeb81c39d0888a` | `www/index.html`: microphone constraints, RNNoise processor, recording stream | Apache-2.0 root license |
| `/home/roberto/projects/screenrecorderwebapp` | `d81cb7e4afb8c64b6cd58ff6c746dc8349177e07` | `www/index.html`: `getScreenStream`, audio mix and RNNoise processor | Apache-2.0 root license |

These were source inspections, not runtime certification of the reference apps.
No code, WASM, models, fonts or icons were imported from them. Both optionally
load RNNoise WASM and use `createScriptProcessor(512, 1, 1)` on the main thread.
Copying that approach into an active WebRTC call would require additional latency,
scheduling, sample-rate, CPU and resource-lifecycle verification. A future RNNoise
adapter should use an AudioWorklet and have measured call/recording parity before
it is offered as a replacement for browser processing.

## Decision

- A dedicated `LocalRecording` object owns each capture/recorder session and
  closure-local output chunks. Call camera/microphone tracks are borrowed and
  are never stopped by recording cleanup. Separate display capture avoids
  changing the call's shared-screen sender or implicitly publishing recordings.
- The source selector remains disabled during capture/start/finalization. Pending
  picker requests can be cancelled; a stream returned after cancellation is
  immediately released. Capture `ended`, explicit stop and leaving the room
  finalize the recorder. Cleanup releases only owned tracks and Web Audio nodes.
- Screen capture requests optional audio. Current microphone plus returned screen
  audio are mixed into one recorder track with a dedicated AudioContext, without
  connecting that graph to speakers. Microphone mute remains effective. This
  does not add remote participant streams or promise system-audio availability.
- Probe supported MediaRecorder MIME types, favor VP8/Opus WebM and retain the
  actual output MIME/extension (including MP4 fallback). Save filenames identify
  camera versus screen. No upload or server-side recording is added.
- Request native echo cancellation and noise suppression on microphone acquisition
  and device replacement when supported. Live noise-suppression changes use an
  explicit constraint and verify `getSettings()`; failure is visible and does
  not replace call tracks. RNNoise is deferred for the reasons above.
- Small original inline SVG icons accompany the existing EN/PT/ES labels. Text
  updates target the button label, preserving icons, event handlers and accessible
  names. State changes use crossed-out mic/camera icons or a stop symbol.

Standards consulted: [Screen Capture](https://www.w3.org/TR/screen-capture/)
(user-selected surfaces and optional audio), [Media Capture and Streams](https://www.w3.org/TR/mediacapture-streams/)
(supported constraints and effective track settings).

## Limits

Recorder chunks remain in browser memory until stop, so long recordings depend on
available memory. A newly enabled microphone is not added to an already-running
recording; restart to include it. Recording an entire meeting requires choosing
its tab with tab audio where supported, not just choosing the screen's pixels.
Native noise-suppression acceptance is not evidence of acoustic effectiveness;
no controlled RNNoise comparison or latency benchmark was performed.
