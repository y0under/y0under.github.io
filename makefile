HOST := 127.0.0.1
PORT := 8000
URL  := http://$(HOST):$(PORT)/
JEKYLL := bundle exec jekyll
JEKYLL_SERVE := $(JEKYLL) serve --host $(HOST) --port $(PORT)

.PHONY: test build serve open

test:
	@$(JEKYLL_SERVE) --open-url

build:
	@$(JEKYLL) build --safe

serve:
	@$(JEKYLL_SERVE)

open:
	@open $(URL)
