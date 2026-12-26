# Dorothy Windows Community Port P2 (local candidate)

## Attribution and exact bases

Original Dorothy: Charlie85270/Dorothy, MIT license (copyright/license retained).
Community Windows contribution: Mickael POULHAZAN (@MPoulhazan), upstream pull request [#64](https://github.com/Charlie85270/Dorothy/pull/64). This local derivative incorporates the PR's actual Git diff, not a rewrite from scratch.

- User fork security baseline: Takeichi121/Dorothy v1.2.10, `787568d5bba83b8ef35baa9ac29912d8eecc44cf`.
- PR merge base: `470b8ac71c51a5f1634672d5b430f190cfb65646`.
- PR head: `75a85bc4fc8c333103722e6230835b062a4f5664`.
- Exact PR 13 files, 335 inserts/374 deletes; open/unmerged, not an official Windows release.
- PR code portion (eleven non-manifest files) applied cleanly unchanged initially; original 889/889 tests passed. Its manifest/lock was older: initially retained all original 1.2.10 resolution versions and integrity hashes, including Electron 45.0.0 and Electron Builder 26.15.3, current Node 24 baseline; moved already-pinned cross-env 7.0.3 to explicit development dependency only. No downgrade to Electron 33 or 1.2.9.

## What changed versus PR #64

Integrated actual PR shell/PTY/platform-adapter methods, path delimiter behavior, Windows CLI lookup, tests and cross-env development script. The PR does not by itself package/run the Windows GUI safely. Local P2 extends the adapter foundation with explicit absolute Windows system where.exe, filtering unsafe relative/current-directory matches, checking Git Bash file and name, avoiding duplicate PATH and current-directory fallback; Windows path assembly deduplicates drive directories case-insensitively. New external shell interpolation, command execution/skill installs remain disabled on Windows until an integration safety review. The original Mac/Linux path retains the same runtime entry file (through a platform guard).

**Product scope is the Windows program itself**, original interface without connecting any provider or AI agent. P2 intentionally does NOT activate agent execution despite incorporating the provider portability code as future source foundation. The root Electron entry and dev/start/build/pack scripts fail closed on Windows to prevent accidental startup of the upstream provider backend. The Windows desktop package is the isolated nested windows-preview folder, built from upstream dashboard components, no preload/IPC bridge, no agent/MCP/bot/CLI credential needs, no scheduler/updater, custom local app protocol, empty synthetic read-only fixture and blocked mutations/outbound network. Do not treat this as a full working native agent orchestrator.

Reuses the separately tested P1/R3 desktop shell and R3 native smoke diagnostics (rather than duplicating it), preserving no-provider startup and original interface. CI candidate is explicitly separate: windows/p2-community-port branch or workflow_dispatch; never publish a release, Windows x64 portable unsigned artifact only after native UI proof. No CI/push performed for P2. No actual Windows executable/native launch verified here.

## Test / gated release

On authorized Windows x64 (only after approval): root npm ci --ignore-scripts --no-audit --no-fund; in windows-preview npm ci, npm test, npm run export:ui, then npm start. Build with npm run pack:win; do not bypass SmartScreen or OS security checks. CI tests the pinned runtime, original dashboard render and Settings click, no provider bridge, blocked writes, unpackaged and packaged screenshot+nonce diagnostics. Failures upload sanitized diagnostics only; no executable on failure.

Local evidence: v1.2.10 manifest/lock integrity preservation verified; original PR baseline 889/889; P2 final test/TS/static results tracked separately. Windows resolver tests use mock platform/filesystem and child-process lookup (no actual agent/CLI), UI diagnostics use mocks and real local subprocess path argument preservation. Native Windows runtime remains UNVERIFIED. Do not attach real credentials, repositories, or providers to this candidate.


## Separate build-time security amendment (P2 secure candidate)

The untouched P2 baseline initially failed Next.js security guard after compiling and generating 20/20 pages because the inherited Next.js was 16.4.3. The official December 15, 2026 Vercel security release identifies 16.5.2 as the patched Active LTS release: https://nextjs.org/blog/december-2026-security-release . No warning suppression, hidden upgrade command, or guard bypass was used. In this separate local candidate, direct Next dependency is pinned to 16.5.2 and the lock file regenerated using normal npm with lifecycle scripts disabled. Updated Next/SWC/sharp-linked dependencies only, including platform-specific binaries and the new safe-image-optimization optional modules. Electron 45 and all unrelated direct dependencies remain unchanged. Desktop is still static-only/no network; this security amendment does not enable server or provider features.
