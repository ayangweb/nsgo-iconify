# Development helpers for this repository. Run `make` to list the targets.

GO ?= go
PNPM ?= pnpm
EXAMPLE_DIR := examples/go
EXAMPLE_BIN := examples/go/bin/iconify-example
WEBSITE_DIR := website

.DEFAULT_GOAL := help

.PHONY: help example example-build clean website website-dev website-install \
	website-data website-build website-start website-typecheck website-lint \
	website-test website-test-e2e website-check

help: ## Show the available targets
	@grep -hE '^[a-zA-Z0-9_-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  %-20s %s\n", $$1, $$2}'

# examples/go is its own Go module, so both targets run from that directory.
example: ## Run the icon-set showcase window (every integrated collection)
	@cd $(EXAMPLE_DIR) && $(GO) run .

example-build: ## Build the showcase binary to examples/go/bin
	@mkdir -p $(dir $(EXAMPLE_BIN))
	@cd $(EXAMPLE_DIR) && $(GO) build -o "$(CURDIR)/$(EXAMPLE_BIN)" .

website: website-dev ## Run the website development server

website-install: ## Install website dependencies from the lockfile
	@cd $(WEBSITE_DIR) && $(PNPM) install --frozen-lockfile

website-dev: ## Export icon data and run the website development server
	@cd $(WEBSITE_DIR) && $(PNPM) dev

website-data: ## Export website icon data from the local packs
	@cd $(WEBSITE_DIR) && $(PNPM) data

website-build: ## Export icon data and build the production website
	@cd $(WEBSITE_DIR) && $(PNPM) build

website-start: ## Preview the production website after website-build
	@cd $(WEBSITE_DIR) && $(PNPM) start

website-typecheck: ## Check website TypeScript types
	@cd $(WEBSITE_DIR) && $(PNPM) typecheck

website-lint: ## Lint the website
	@cd $(WEBSITE_DIR) && $(PNPM) lint

website-test: ## Run website unit and integration tests
	@cd $(WEBSITE_DIR) && $(PNPM) test

website-test-e2e: ## Run browser tests after website-build (requires Chromium)
	@cd $(WEBSITE_DIR) && $(PNPM) test:e2e

website-check: website-typecheck website-lint website-test ## Run website types, lint, and unit tests

clean: ## Remove the built showcase binary
	@rm -rf $(EXAMPLE_BIN)
