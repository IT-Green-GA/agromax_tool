---
description: Start a development session by checking beads status and git history.
---
# Start Session

// turbo
1. Check bd status
   `bd status`

// turbo
2. Search for session status issue
   `bd list | Select-String -Pattern "estado|session|state"`

3. View specific issue (Copy ID from above)
   `bd show <issue_id>`

// turbo
4. Check git status and log
   `git status; git log --oneline -n 5`
