# Definition of Done

A user story or task is **done** only when every applicable item below is true.
Items marked *(from step N)* apply once that step of the project is in place.

## Code

- [ ] The acceptance criteria of the issue are all met
- [ ] The pre-commit hooks pass: file hygiene, ruff (Python), ShellCheck (shell), Prettier (JS/TS/CSS/HTML) *(from step 6)*; Java formatting is checked in CI *(from step 8)*
- [ ] No secret, password or key in the code or in the Git history (Gitleaks passes) *(from step 6)*
- [ ] Configuration comes from environment variables, never hard-coded URLs or credentials

## Tests

- [ ] Unit tests cover the new logic
- [ ] API tests cover the happy path and the error cases of the acceptance criteria (404, 409, 422, 503…)
- [ ] The end-to-end purchase test still passes *(from step 4)*
- [ ] All tests pass locally and in CI

## Review and merge

- [ ] Work is done on a branch and merged through a pull request that links the issue (`Closes #N`)
- [ ] The CI pipeline is green: lint, tests, build, Trivy scan with no HIGH/CRITICAL vulnerability left unexplained *(from step 8)*
- [ ] The pull request is squash-merged with a Conventional Commits title (`feat:`, `fix:`, `docs:`, `chore:`…)

## Delivery

- [ ] The container image builds, runs as a non-root user and stays under 200 MB *(from step 7)*
- [ ] `docker compose up` still starts the whole shop *(from step 7)*
- [ ] The change is deployed and checked on the target environment (local cluster or AWS) *(from step 9)*
- [ ] Metrics and logs for the new feature are visible in Grafana *(from step 13)*

## Documentation

- [ ] README and `docs/` are updated (new endpoints, variables, commands)
- [ ] Any real problem met during the work is added to the README "Problems I ran into" table, with its fix
- [ ] The issue is closed and its card is in the **Done** column of the project board
