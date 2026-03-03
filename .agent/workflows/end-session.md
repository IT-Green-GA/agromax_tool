---
description: End a development session, update tracking, and push changes.
---
# End Session

// turbo
1. Check git status
   `git status`

2. Commit WIP changes (if any)
   `git add .; git commit -m "wip: trabajo en progreso"`

// turbo
3. Find session status issue
   `bd list | Select-String -Pattern "estado|session|state"`

4. Update session status (Copy ID from above)
   `bd update <issue_id> --description "<summary_of_work>"`

// turbo
5. Export beads
   `bd export --format jsonl --output .beads/issues.jsonl`

// turbo
6. Commit beads
   `git add .beads/; git commit -m "beads: registro final de sesión"`

7. Push changes
   `git pull --rebase; git push; git status`
