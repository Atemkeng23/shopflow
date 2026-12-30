# Repository rulesets

GitHub settings kept as code: the JSON here is what is applied to the repository, so a
change to the rules goes through a pull request like any other change.

| File | Applies to | Rules |
|---|---|---|
| `protect-main.json` | the default branch (`main`) | pull request required (merge commits only, conversations resolved), no direct push, no force push, no deletion. No bypass, admins included. |

Approvals are set to 0 because the project has a single maintainer, and GitHub does not let
authors approve their own pull requests. Required status checks are added with the CI (step 8).
Repository settings allow merge commits only and use the pull request title as the merge commit
title. Keep PR titles in Conventional Commits format for release tooling.

## Apply or update

```bash
# create
gh api -X POST repos/Atemkeng23/shopflow/rulesets --input .github/rulesets/protect-main.json
# update (id from: gh api repos/Atemkeng23/shopflow/rulesets)
gh api -X PUT repos/Atemkeng23/shopflow/rulesets/<id> --input .github/rulesets/protect-main.json
```
