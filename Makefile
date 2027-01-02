# admin-console developer commands. `make help` lists them.
# Needs Node 26 (.nvmrc) and a POSIX shell: on Windows, Git Bash or WSL.

SHELL := sh

# ---- Settings: override on the command line ---------------------------------

# The image's name, and the most it may weigh to download, in MB.
IMAGE        ?= admin-console
IMAGE_MAX_MB ?= 12
# Set to --with-deps to install the browser's system libraries too (CI).
PLAYWRIGHT_DEPS ?=
# Where the services publish the OpenAPI documents resources/api copies.
SERVICES_URL ?= https://raw.githubusercontent.com/switchyard-hq
API_COPIES    = team-manager usage-ledger knowledge-base agent-runner

.PHONY: help all install fmt lint test test-e2e generate check-contracts build docker clean

# ---- Everyday ---------------------------------------------------------------

help: ## List the targets.
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | sed 's/:.*## /\t/'

all: lint test build ## Everything a PR needs, no Docker.

install: ## Install the dependencies exactly as package-lock.json pins them.
	npm ci --ignore-scripts --no-audit --no-fund

fmt: ## Format the code.
	npm run format

lint: install ## Lint, Prettier, typecheck, and check the API types match resources/api.
	npm run lint
	npm run format:check
	npm run typecheck
	npm run gen:api
	git diff --exit-code -- src/api

test: ## Unit tests with coverage (fails under 80%); lcov in coverage/.
	npm run test:coverage

test-e2e: ## Browser tests (Playwright) on the production build; CONSOLE_URL=... ADMIN_TOKEN=... for a stack.
	npx playwright install chromium $(PLAYWRIGHT_DEPS)
	npm run e2e

generate: ## Generate src/api/*-schema.d.ts from resources/api.
	npm run gen:api

check-contracts: ## Check resources/api matches the services' OpenAPI documents.
	@published=$$(mktemp); trap 'rm -f "$$published"' EXIT; \
	for service in $(API_COPIES); do \
		curl -fsS --retry 3 --retry-all-errors -o "$$published" "$(SERVICES_URL)/$$service/main/api/openapi/$$service.json" \
			|| { echo "could not download $$service's api/openapi/$$service.json"; exit 1; }; \
		diff -u "$$published" "resources/api/$$service.json" \
			|| { echo "resources/api/$$service.json differs from $$service's api/openapi/$$service.json"; exit 1; }; \
	done; echo "API copies match"

# ---- Build ------------------------------------------------------------------

build: ## Build the static console into dist/.
	npm run build

docker: ## Build the image; fail if it is over IMAGE_MAX_MB.
	docker build -t $(IMAGE) .
	@size=$$(docker save $(IMAGE) | gzip -c | wc -c); \
	echo "image $(IMAGE): $$((size / 1000000)) MB to download (budget $(IMAGE_MAX_MB) MB)"; \
	test $$size -le $$(($(IMAGE_MAX_MB) * 1000000))

clean: ## Remove build and test output.
	rm -rf dist coverage test-results playwright-report
