LEVEL ?= minor

# JavaScript configuration
JS := bun
PM := bun
RUN := bunx

# Make configuration
SHELL := /bin/bash

all: dist check

clean:
	rm -rf packages/*/build
	rm -rf packages/*/coverage
	rm -rf node_modules/.cache packages/*/node_modules/.cache

distclean: clean
	rm -f *.tgz
	rm -rf packages/*/dist
	rm -rf packages/*/types
	rm -rf packages/scripts/tsconfig
	rm -rf node_modules packages/*/node_modules

dist: build
	$(PM) run --workspaces --if-present dist

bump:
	for dir in packages/*/; do \
		(cd "$$dir" && bun pm version $(LEVEL) --no-git-tag-version) \
	done
	$(JS) tools/sync-versions.js
	$(PM) install

publish: all
ifdef CI
	$(JS) tools/publish.js
else
	npm pack --workspaces
endif

check: coverage
	$(PM) run --workspaces --if-present lint
	$(PM) run --workspaces --if-present check-types
	$(PM) run lint
	$(PM) run check-types
	$(PM) run format

fix:
	$(PM) run --workspaces --if-present lint:fix
	$(PM) run lint:fix
	$(PM) run format:fix

test: build
	$(PM) run --workspaces --if-present test

coverage: build
	$(PM) run --workspaces --if-present test:coverage

watch: build
	$(PM) run --parallel --workspaces --if-present test:watch

build: prepare
	$(PM) run --workspaces --if-present build

prepare: version
ifdef CI
	$(PM) ci
else
	$(PM) install
endif

version:
	@echo "Use runtime $(JS) version $(shell $(JS) --version)"
	@echo "Use package manager $(PM) version $(shell $(PM) --version)"
	@echo "Use package runner $(RUN) version $(shell $(RUN) --version)"

.PHONY: \
	all clean distclean dist \
	bump publish \
	check fix \
	test coverage watch \
	build prepare version
