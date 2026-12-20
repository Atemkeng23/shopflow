Microservices e-commerce : FastAPI catalog, Spring Boot orders, PostgreSQL, Redis.
Built step by step to practice My DevOps (Docker, CI/CD, AWS, Terraform, Ansible, Kubernetes, monitoring).


## Repository layout

- `services/` — catalog-api, orders-api, web
- `infra/` — Terraform and Ansible
- `k8s/` — Kubernetes manifests and Helm chart
- `docs/` — architecture and project docs
  git add README.md
  git commit -m "docs: add initial README"
  git push
  Pour l'instant il est en anglais, comme le demande l'étape 16. On l'enrichira à chaque étape.

2. La pull request n'est pas encore mergée. origin/main est toujours sur b1a98e3. Ouvre la PR chore/repo-structure → main sur GitHub, merge-la, puis remets ton dépôt local à jour :
   git switch main
   git pull
   git branch -d chore/repo-structure
