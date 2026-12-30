## Summary

<!-- What changes and why, in a few bullet points. -->

<!-- Link the issue: "Closes #N" closes it on merge, "Refs #N" only links it. -->
Refs #

## Validation

<!-- How you proved it works: suites run (with counts), manual checks, screenshots.
     For a refactor: the same suites pass before and after. -->

## Definition of Done

See [docs/definition-of-done.md](../blob/main/docs/definition-of-done.md).

- [ ] The acceptance criteria of the linked issue are met (and ticked in the issue)
- [ ] Tests added or updated; every affected suite passes locally
- [ ] No secret in the diff (keys, passwords, `.env` values, tokens)
- [ ] Configuration comes from environment variables, nothing hard-coded
- [ ] Docs updated (README, `docs/`, and "Problems I ran into" if something went wrong)
- [ ] The PR title follows Conventional Commits: it becomes the commit message on `main`
