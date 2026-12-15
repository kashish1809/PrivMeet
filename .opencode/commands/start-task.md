---
description: Start a PrivMeet task, e.g. /start-task T2.3 Kashish or /start-task U1.1 Vinayak
---

The person asked to start task: $ARGUMENTS

Follow the "Task protocol" in agents/AGENTS.md exactly:
1. Confirm who the person is (Vinayak, Kashish, Karthik or Harsha) and that the task is theirs.
2. Read the task in docs/TASKS.md. Check that every "Needs" task is merged into main.
3. Create the task's branch from fresh main. Never push.
4. Do the task, touching only its listed files. Check it against "Done when".
5. Commit only: at least 4 commits, one per logical step, each with a subject and a body saying what changed, why and how it was checked (AGENTS.md step 7). No co-author or AI attribution.
6. Report the branch, every commit hash with its subject, and what you verified.
