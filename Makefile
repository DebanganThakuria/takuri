# Takuri developer commands. Run `make` or `make help` for the list.
# Everything here is a thin wrapper over the npm scripts in package.json.

.DEFAULT_GOAL := help
.PHONY: help install dev build release mcp preview check lint fix format typecheck test coverage e2e e2e-ui monkey perf screenshots clean

help: ## Show this list
	@awk 'BEGIN {FS = ":.*##"} /^[a-zA-Z0-9_-]+:.*##/ {printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Install exact, locked dependencies
	npm ci

dev: ## Run the app at http://localhost:5173 with hot reload
	npm run dev

build: ## Build the static site into dist/
	npm run build

release: ## Build the release files, Takuri.html and takuri-mcp.mjs, and print their checksums
	npm run build:single
	npm run build:mcp
	cd release && shasum -a 256 Takuri.html takuri-mcp.mjs

mcp: ## Build takuri-mcp, the assistant bridge, into release/takuri-mcp.mjs
	npm run build:mcp

preview: build ## Serve the production build locally
	npm run preview

check: ## Lint, formatting, types and unit tests (what CI runs first)
	npm run check

lint: ## Lint with oxlint; warnings fail
	npm run lint

fix: ## Auto-fix lint issues and format everything
	npm run lint:fix
	npm run format

format: ## Format with Prettier
	npm run format

typecheck: ## Type-check the app, tests and configs
	npm run typecheck

test: ## Unit tests
	npm run test

coverage: ## Unit tests with a coverage report in coverage/
	npm run test:coverage

e2e: ## End-to-end tests in a real browser (PW_CHANNEL=chrome uses installed Chrome)
	npm run e2e

e2e-ui: ## End-to-end tests in Playwright's interactive UI
	npm run e2e:ui

monkey: ## Long random-UI fuzz run: 10 seeds of 1,000 actions each
	npm run monkey

perf: ## Performance budgets on a 210,000-word novel with a 6x slower CPU
	npm run perf

screenshots: ## Regenerate the README screenshots from the sample story
	npm run screenshots

clean: ## Remove build output and test reports
	rm -rf dist release coverage test-results playwright-report node_modules/.tmp
