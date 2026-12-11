# Private GitHub and Secret-History Readiness

## Status

Planning and local read-only checks only. No remote repository was found in this workspace session.

## Local results

- `.env*` files are ignored except `.env.example`.
- `.env.example` is allowed to be committed and must remain free of real values.
- The repository working tree contains many untracked workspace files and existing modifications.
- No Git remote was returned by `git remote -v`.

## Owner confirmation required

Confirm:

1. the intended repository is private;
2. organisation/private-repository access is limited to authorised people;
3. branch protection is enabled on `master`;
4. secret scanning and push protection are enabled if the GitHub plan provides them;
5. no collaborator or deployment workflow is trusted without review.

## Secret-history check

Before launch:

1. have the owner confirm repository privacy;
2. review `.env*` ignored paths and tracked files;
3. run an approved secret-history scan;
4. have the owner inspect results privately;
5. rotate any exposed real secret outside chat;
6. do not reveal key values in chat or commit output;
7. do not rewrite history or delete branches without explicit approval.

No history rewrite or secret rotation was performed.

