# Agent files

The rules and settings for the AI coding agents that work in this repository. Each tool looks for its
files in a fixed place, so they are spread over a few folders; this page says where each one is.

| File | What it is | Read by |
|---|---|---|
| [AGENTS.md](AGENTS.md) | The rules every agent follows: the task protocol, branches and commits, the project rules, running locally | every agent, through the two files below |
| [../.claude/CLAUDE.md](../.claude/CLAUDE.md) | Two imports: `agents/AGENTS.md` and `docs/TASKS.md` | Claude Code |
| [../.claude/commands/start-task.md](../.claude/commands/start-task.md) | The `/start-task` command | Claude Code |
| [../opencode.json](../opencode.json) | OpenCode's settings: its instructions are `agents/AGENTS.md` and `docs/TASKS.md` | OpenCode |
| [../.opencode/commands/start-task.md](../.opencode/commands/start-task.md) | The `/start-task` command | OpenCode |
| `../.opencode/plugins/graphify.js` | Keeps the code graph current after edits | OpenCode |

`opencode.json` stays in the repository root because OpenCode reads its project settings only from
there. A tool that only looks for `AGENTS.md` in the root (Codex and the like) has to be pointed at
`agents/AGENTS.md` by hand.

The task list the agents work from is [docs/TASKS.md](../docs/TASKS.md).
