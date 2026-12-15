# PrivMeet docs

PrivMeet is a self-hosted meeting notes app: upload or record a meeting and get back a
transcript with speaker labels, a summary, decisions, action items, search and Q&A. Everything
runs on your own machine. The code lives in `native/server` (the backend), `frontend` (the web
app) and `desktop` (the Tauri app).

This page is the index of the documentation. Every document in the repo is listed below with
what it is for and who reads it, followed by a [glossary](#glossary) of the words the other
documents use without explaining.

## Where to start

| If you are... | Read |
|---|---|
| New to the project | [README.md](../README.md), then [ARCHITECTURE.md](ARCHITECTURE.md) |
| Running PrivMeet on your own machine | [README.md](../README.md) |
| Using the app, screen by screen | [USER_GUIDE.md](USER_GUIDE.md) |
| A quick answer about privacy, hardware, data or file types | [FAQ.md](FAQ.md) |
| Taking over a part of the project | [HANDOFF.md](HANDOFF.md) |
| Planning work, or reviewing a task | [TASKS.md](TASKS.md) |
| Calling the HTTP API | [API.md](API.md) |
| Checking speed, memory or quality numbers | [BENCHMARKS.md](BENCHMARKS.md) |
| Cutting a release | [RELEASING.md](RELEASING.md) |
| Reporting a security problem | [SECURITY.md](../.github/SECURITY.md) |
| Contributing code | [CONTRIBUTING.md](../.github/CONTRIBUTING.md), then [AGENTS.md](../agents/AGENTS.md) |
| Working on one part of the code | [native/README.md](../native/README.md), [frontend/README.md](../frontend/README.md) or [desktop/README.md](../desktop/README.md) |
| An AI coding agent | [AGENTS.md](../agents/AGENTS.md) |
| Looking for the design | [docs/ui/](ui/) and [PLAN.md](PLAN.md) |

## Documents in the repository root

| Document | What it is for | Who reads it |
|---|---|---|
| [README.md](../README.md) | What PrivMeet is, requirements, `docker compose` quick start, the first-run download, GPU use, running without Docker, the hardware tier table, environment variables and troubleshooting. | Anyone installing or running the app. |

## Agent files in `agents/`

The rules for AI coding agents. [agents/README.md](../agents/README.md) maps every agent file, including
the ones each tool needs in its own folder.

| Document | What it is for | Who reads it |
|---|---|---|
| [AGENTS.md](../agents/AGENTS.md) | The rules every AI coding agent follows: the task protocol, branch and commit format, and the project rules for backend, frontend, security and memory. | AI agents, and people reviewing an agent's branch. |
| [.claude/CLAUDE.md](../.claude/CLAUDE.md) | Two lines that pull in `agents/AGENTS.md` and `docs/TASKS.md`, so Claude Code starts with the same rules as every other agent. | Claude Code. |

## Documents in `.github/`

GitHub shows these as the repository's Contributing and Security tabs.

| Document | What it is for | Who reads it |
|---|---|---|
| [CONTRIBUTING.md](../.github/CONTRIBUTING.md) | The workflow for people: pick your own task, branch from `main`, touch only your files, commit format, and how a change is reviewed and merged. | Contributors, before their first branch. |
| [SECURITY.md](../.github/SECURITY.md) | The threat model (single user, no login, localhost only), which versions get fixes, and how to report a vulnerability privately. | Anyone deploying PrivMeet, and security reporters. |

## Documents in `docs/`

| Document | What it is for | Who reads it |
|---|---|---|
| [README.md](README.md) | This index and the glossary. | Everyone, once. |
| [HANDOFF.md](HANDOFF.md) | Where the project stands after 0.1.7, how to run and release it, the known limits, and what each person picks up next. | Anyone taking over a part of PrivMeet. |
| [CHANGELOG.md](CHANGELOG.md) | Notable changes per release, in Keep a Changelog form. | People upgrading, and whoever writes the release notes. |
| [AUTHORS.md](AUTHORS.md) | Who built which part, and the license. | Anyone citing the project. |
| [TASKS.md](TASKS.md) | The plan of record: every task with its owner, branch, files, "Needs" and "Done when", the table of finished tasks, the UI v2 spec, the contracts between frontend and backend, the feature-flag list and the day plan. | The team, and any agent about to start a task. |
| [PLAN.md](PLAN.md) | The original design, written for the Django + Celery backend. The goals and the low-end memory rules still hold; the current design is in `ARCHITECTURE.md`. | Anyone asking why the app is built the way it is. |
| [ARCHITECTURE.md](ARCHITECTURE.md) | The parts of the system (a Mermaid diagram), the path a recording takes through the pipeline, how one heavy model stays in RAM at a time, and the data model. | New contributors, and anyone writing about the project. |
| [TECH_STACK.md](TECH_STACK.md) | Each layer (HTTP server, database, search, jobs, AI) and why it was chosen, with the Python backend beside the Rust one it replaced. | Anyone judging or changing a dependency. |
| [API.md](API.md) | Every HTTP endpoint with its request, response, error codes and feature flag, plus the CSRF rule. | Whoever calls the API from the frontend, the desktop app or a script. |
| [BENCHMARKS.md](BENCHMARKS.md) | Measured numbers: time per pipeline stage, peak memory, WER, speaker count and idle footprint, with the change that produced each row. | Anyone tuning a tier, or checking that a change did not slow the app down. |
| [RELEASING.md](RELEASING.md) | How to cut a release: version bumps, the changelog, the tag, what CI publishes, and the PKGBUILD checksum afterwards. | Whoever releases. Agents prepare it; the person pushes the tag. |
| [USER_GUIDE.md](USER_GUIDE.md) | The app screen by screen for someone using it: Home, New Meeting, Record / Live, the meeting page (Summary, Transcript, Action Items, Notes, Share, Download), Meetings, Templates, Models, Settings, what stays on the machine, and a troubleshooting table. | People using PrivMeet, and anyone demoing it. |
| [FAQ.md](FAQ.md) | Short answers, each linking to the full document: privacy (does audio leave, what a cloud provider sees, telemetry, no login), hardware (will it run, is a GPU needed, why it is slow), data (where it is stored, backup, moving, the Django import, uninstalling) and use (file types, languages, length, fixing names, offline). | People deciding whether to install, and users with one question. |

## Test records in `docs/testing/`

| Document | What it is for | Who reads it |
|---|---|---|
| [testing/README.md](testing/README.md) | The index of the test passes: UI, frontend, desktop, end-to-end, release dry run and the 0.1.6 stress test, each with its owner. | Anyone checking what was tested, or planning the next test pass. |

## Tool and editor configuration in the root

These are not documentation, but they sit in the repository root, so here is what each one is.

| Path | What it is |
|---|---|
| `.claude/commands/start-task.md`, `.opencode/commands/start-task.md` | The `/start-task` command for Claude Code and OpenCode: starts a task from `docs/TASKS.md` by the AGENTS.md protocol. |
| `opencode.json`, `.opencode/plugins/graphify.js` | OpenCode's settings (it reads `docs/TASKS.md`) and the graphify plugin that keeps the code graph current. |
| `.githooks/` | Git hooks (`post-merge`, `post-checkout`) that clear an old Python backend out of a checkout; enable with `git config core.hooksPath .githooks`. |
| `.github/` | The CI, Docker image, installer and site workflows, the pull request template and `release-notes.sh`. |
| `compose.yml`, `compose.gpu.yml`, `Dockerfile`, `.dockerignore`, `.env.example` | The Docker stack: see the README's quick start. |

## READMEs for each part of the code

| Document | What it is for | Who reads it |
|---|---|---|
| [native/README.md](../native/README.md) | The backend crate `privmeet-server`: how to build and run it, its commands (`seed-demo`, `import-django`, `process-file`), the source files, and the environment variables. | Backend work. |
| [frontend/README.md](../frontend/README.md) | The Vite + React + Tailwind app: `npm run dev`, `npm run build`, and where pages, components, `src/ui/` and the API helpers live. | Frontend work. |
| [desktop/README.md](../desktop/README.md) | The Tauri 2 shell and its plain-HTML launcher: the commands it exposes, the compose files it starts, media permissions and packaging. | Desktop work. |
| [site/README.md](../site/README.md) | The project website on GitHub Pages: how it is published, its files, and how its landscapes and themes are generated from the app. | Whoever changes the website. |
| [scripts/README.md](../scripts/README.md) | Every helper script: the stack launchers, the model download, the benchmark and memory tools, and the legacy backend cleanup. | Anyone running the stack without the desktop app, or measuring it. |
| [report/README.md](../report/README.md) | The project report and presentation: which PDF to hand in, the LaTeX sources, and how to build them on Linux and Windows. | Whoever edits or hands in the report. |

## Design sources in `docs/ui/`

These are binary or drawn files, not prose. They are listed here so they can be found.

| File | What it is |
|---|---|
| [mockup.webp](ui/mockup.webp) | The v2 mockup. It is the look for every screen: sidebar, top bar, Home, meeting detail, colours and type. |
| [mockup-v1.webp](ui/mockup-v1.webp) | The old mockup. Used only for the **layout** of screens v2 does not draw (Record / Live, Settings, the Meetings filters). |
| [logo.svg](ui/logo.svg) | The master pixel speech-bubble logo. The desktop icon and the installers are rendered from it. |
| [logo-mockup.png](ui/logo-mockup.png) | The structure reference the logo was drawn from. |
| [logo-texture-ref.jpg](ui/logo-texture-ref.jpg) | The texture reference for the logo. |

## Glossary

Words the documents use without defining them. Each row points at a document that uses the
word in context.

| Term | What it means | Used in |
|---|---|---|
| **tier** | The hardware profile the server picks at startup: `low`, `mid` or `high`, from the RAM and whether an NVIDIA GPU works. It decides the Whisper model, the summary model and the thread count. `TIER=` forces one. | [README.md](../README.md#hardware-tiers), [ARCHITECTURE.md](ARCHITECTURE.md) |
| **diarization** | Working out who spoke when, so each transcript line gets a speaker label. sherpa-onnx does it on the machine; it is off on the low tier because it needs about 0.3 GB more RAM. | [ARCHITECTURE.md](ARCHITECTURE.md), [BENCHMARKS.md](BENCHMARKS.md) |
| **WER** | Word error rate: the share of words a transcript gets wrong against a reference transcript, as a percentage. Lower is better. | [BENCHMARKS.md](BENCHMARKS.md) |
| **RSS** | Resident set size: the physical memory a process is holding right now. It counts a shared page in every process that maps it, so adding up processes overstates the total. | [BENCHMARKS.md](BENCHMARKS.md) |
| **PSS** | Proportional set size: like RSS, but a shared page is divided between the processes that map it, so a sum of PSS values is the real memory cost. | [BENCHMARKS.md](BENCHMARKS.md), [TECH_STACK.md](TECH_STACK.md) |
| **feature flag** | A short name in the `features` list of `GET /api/system/` that marks a capability added after v1. The web app shows a control only when its flag is present, so an older server never offers a button that fails. | [API.md](API.md), [TASKS.md](TASKS.md) |
| **ggml** | The model file format whisper.cpp loads (for example `ggml-base.bin`), including the quantized 8-bit files used to cut memory and time. | [ARCHITECTURE.md](ARCHITECTURE.md), [native/README.md](../native/README.md) |
| **FTS5** | SQLite's full-text search extension. PrivMeet keeps a `segment_fts` table with triggers so meeting and transcript search stays in step with edits. | [TECH_STACK.md](TECH_STACK.md), [ARCHITECTURE.md](ARCHITECTURE.md) |
| **CSRF** | Cross-site request forgery: another site making a write with your cookies. Every write here needs an `X-CSRFToken` header equal to the `csrftoken` cookie, and the server checks `Origin` as well. | [API.md](API.md), [SECURITY.md](../.github/SECURITY.md) |
| **map-reduce** | Summarizing a long transcript in two passes: split it into chunks and summarize each (map), then combine those summaries (reduce), so no single request exceeds the model's context window. | [ARCHITECTURE.md](ARCHITECTURE.md), [PLAN.md](PLAN.md) |
| **Ollama** | The local server that runs the summary model, at `http://127.0.0.1:11434` by default. It is the default provider; a cloud provider is opt-in. | [README.md](../README.md), [ARCHITECTURE.md](ARCHITECTURE.md) |
| **compose override** | A second Compose file merged over `compose.yml` with `-f`. `compose.gpu.yml` gives the server and Ollama the NVIDIA GPU; without it the stack runs on the CPU. | [README.md](../README.md#using-an-nvidia-gpu), [TASKS.md](TASKS.md) |

## Keeping this index current

A new document, or a new README, gets a row here in the same branch that adds it. A document
that is deleted loses its row. Links are relative, so the index works on GitHub and in a local
checkout.