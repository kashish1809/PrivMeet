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
| Planning work, or reviewing a task | [TASKS.md](TASKS.md) |
| Calling the HTTP API | [API.md](API.md) |
| Checking speed, memory or quality numbers | [BENCHMARKS.md](BENCHMARKS.md) |
| Cutting a release | [RELEASING.md](RELEASING.md) |
| Reporting a security problem | [SECURITY.md](../SECURITY.md) |
| Contributing code | [CONTRIBUTING.md](../CONTRIBUTING.md), then [AGENTS.md](../AGENTS.md) |
| Working on one part of the code | [native/README.md](../native/README.md), [frontend/README.md](../frontend/README.md) or [desktop/README.md](../desktop/README.md) |
| An AI coding agent | [AGENTS.md](../AGENTS.md) |
| Looking for the design | [docs/ui/](ui/) and [PLAN.md](PLAN.md) |

## Documents in the repository root

| Document | What it is for | Who reads it |
|---|---|---|
| [README.md](../README.md) | What PrivMeet is, requirements, `docker compose` quick start, the first-run download, GPU use, running without Docker, the hardware tier table, environment variables and troubleshooting. | Anyone installing or running the app. |
| [AGENTS.md](../AGENTS.md) | The rules every AI coding agent follows: the task protocol, branch and commit format, and the project rules for backend, frontend, security and memory. | AI agents, and people reviewing an agent's branch. |
| [CLAUDE.md](../CLAUDE.md) | Two lines that pull in `AGENTS.md` and `docs/TASKS.md`, so Claude Code starts with the same rules as every other agent. | Claude Code. |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | The workflow for people: pick your own task, branch from `main`, touch only your files, commit format, and how a change is reviewed and merged. | Contributors, before their first branch. |
| [SECURITY.md](../SECURITY.md) | The threat model (single user, no login, localhost only), which versions get fixes, and how to report a vulnerability privately. | Anyone deploying PrivMeet, and security reporters. |
| [CHANGELOG.md](../CHANGELOG.md) | Notable changes per release, in Keep a Changelog form. | People upgrading, and whoever writes the release notes. |
| [AUTHORS.md](../AUTHORS.md) | Who built which part, and the license. | Anyone citing the project. |

## Documents in `docs/`

| Document | What it is for | Who reads it |
|---|---|---|
| [README.md](README.md) | This index and the glossary. | Everyone, once. |
| [TASKS.md](TASKS.md) | The plan of record: every task with its owner, branch, files, "Needs" and "Done when", the table of finished tasks, the UI v2 spec, the contracts between frontend and backend, the feature-flag list and the day plan. | The team, and any agent about to start a task. |
| [PLAN.md](PLAN.md) | The original design, written for the Django + Celery backend. The goals and the low-end memory rules still hold; the current design is in `ARCHITECTURE.md`. | Anyone asking why the app is built the way it is. |
| [ARCHITECTURE.md](ARCHITECTURE.md) | The parts of the system (a Mermaid diagram), the path a recording takes through the pipeline, how one heavy model stays in RAM at a time, and the data model. | New contributors, and anyone writing about the project. |
| [TECH_STACK.md](TECH_STACK.md) | Each layer (HTTP server, database, search, jobs, AI) and why it was chosen, with the Python backend beside the Rust one it replaced. | Anyone judging or changing a dependency. |
| [API.md](API.md) | Every HTTP endpoint with its request, response, error codes and feature flag, plus the CSRF rule. | Whoever calls the API from the frontend, the desktop app or a script. |
| [BENCHMARKS.md](BENCHMARKS.md) | Measured numbers: time per pipeline stage, peak memory, WER, speaker count and idle footprint, with the change that produced each row. | Anyone tuning a tier, or checking that a change did not slow the app down. |
| [RELEASING.md](RELEASING.md) | How to cut a release: version bumps, the changelog, the tag, what CI publishes, and the PKGBUILD checksum afterwards. | Whoever releases. Agents prepare it; the person pushes the tag. |

## READMEs for each part of the code

| Document | What it is for | Who reads it |
|---|---|---|
| [native/README.md](../native/README.md) | The backend crate `privmeet-server`: how to build and run it, its commands (`seed-demo`, `import-django`, `process-file`), the source files, and the environment variables. | Backend work. |
| [frontend/README.md](../frontend/README.md) | The Vite + React + Tailwind app: `npm run dev`, `npm run build`, and where pages, components, `src/ui/` and the API helpers live. | Frontend work. |
| [desktop/README.md](../desktop/README.md) | The Tauri 2 shell and its plain-HTML launcher: the commands it exposes, the compose files it starts, media permissions and packaging. | Desktop work. |

## Design sources in `docs/ui/`

These are binary or drawn files, not prose. They are listed here so they can be found.

| File | What it is |
|---|---|
| [mockup.webp](ui/mockup.webp) | The v2 mockup. It is the look for every screen: sidebar, top bar, Home, meeting detail, colours and type. |
| [mockup-v1.webp](ui/mockup-v1.webp) | The old mockup. Used only for the **layout** of screens v2 does not draw (Record / Live, Settings, the Meetings filters). |
| [logo.svg](ui/logo.svg) | The master pixel speech-bubble logo. The desktop icon and the installers are rendered from it. |
| [logo-mockup.png](ui/logo-mockup.png) | The structure reference the logo was drawn from. |
| [logo-texture-ref.jpg](ui/logo-texture-ref.jpg) | The texture reference for the logo. |