# Development helpers for this repository. Run `make` to list the targets.

GO ?= go
EXAMPLE_DIR := examples/go
EXAMPLE_BIN := examples/go/bin/iconify-example

.DEFAULT_GOAL := help

.PHONY: help example example-build clean

help: ## Show the available targets
	@grep -hE '^[a-zA-Z0-9_-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  %-14s %s\n", $$1, $$2}'

# examples/go is its own Go module, so both targets run from that directory.
example: ## Run the icon-set showcase window (every integrated collection)
	@cd $(EXAMPLE_DIR) && $(GO) run .

example-build: ## Build the showcase binary to examples/go/bin
	@mkdir -p $(dir $(EXAMPLE_BIN))
	@cd $(EXAMPLE_DIR) && $(GO) build -o "$(CURDIR)/$(EXAMPLE_BIN)" .

clean: ## Remove the built showcase binary
	@rm -rf $(EXAMPLE_BIN)
