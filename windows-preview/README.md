# Dorothy Windows Desktop Preview P1

Source: Takeichi121/Dorothy commit 787568d5bba83b8ef35baa9ac29912d8eecc44cf, MIT. This is a native Windows x64 Electron desktop shell around the upstream static dashboard and original UI components. It is an offline **UI-only preview**, not the full orchestration backend. No CLI, Claude, Git Bash, AI login, API key, backend server, scheduled task, MCP, bot, updater, or agent is required or shipped. Provider-dependent controls display upstream empty/offline states and do not execute real work. The separate experimental session POC is not included in this candidate.

## Build / native verification
From a fresh checkout on authorized Windows x64:
- Root: npm ci --ignore-scripts --no-audit --no-fund
- windows-preview: npm ci --no-audit --no-fund; npm test; npm run export:ui
- npm start (launch the app; dashboard should work without any installed provider).
- npm run pack:win (unsigned portable EXE, not published). Keep OS security checks enabled. The script refuses Linux/macOS builds.
- CI candidate at .github/workflows/dorothy-windows-manual-preview.yml: explicit branch windows/p1-ui-preview or workflow dispatch, standard Windows runner, read-only repo permission, pinned npm locks, no persistence of checkout credentials, no real agent/data. It regenerates the dashboard from a disposable copied staging source, opens unpackaged and packaged native UI, tests dashboard/Settings navigation, local fixture and blocked write request, captures screenshot and fresh nonce JSON, produces SHA256 + 3-day-retention unsigned portable artifact. Not run yet; no EXE/native Windows runtime verified.
- No root or Mac/Linux main entry point changed. UI export stages a copy of source, removes backend API routes and proxy/icon only in that copy, adds global offline label and resolves the preview-only Agents hydration disagreement. Original source remains intact.
- Static output is generated, not committed or included in patch/source ZIP. Package includes out/ only after successful export.
- Electron app://dorothy origin resolves only files under bundled out/ and denies symlink escape; exact GET/HEAD /api/claude returns empty synthetic JSON. Other API routes and every mutation rejected, no preloads or IPC bridge, no external network (CSP + session filter), no permissions, download, new external windows, or redirects. No files read outside output except Electron app runtime, isolated app config, and explicitly generated smoke evidence.
- The current test result is from Linux build, Node protocol tests, and local browser fixture. It is not Windows runtime proof. A real runner result and actual device acceptance of the unsigned EXE are required before claiming native Windows support.

## First actual Windows acceptance
Launch on Windows x64, confirm the original view and offline banner with no CLI/login installed, open Dashboard/Agents/Kanban/Projects/Settings, verify no external requests or agent actions, close/reopen, verify no account prompts or resident daemon, record native screenshots and binary SHA. User can decide separately whether to implement an actual provider backend in a later milestone; not part of this P1.
