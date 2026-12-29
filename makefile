HOST := 127.0.0.1
PORT := 8000
URL  := http://$(HOST):$(PORT)/
JEKYLL := bundle exec jekyll
JEKYLL_SERVE := $(JEKYLL) serve --host $(HOST) --port $(PORT)

.PHONY: test preview build serve open audiobook-affiliate

test:
	@node --test tests/*.test.mjs

preview:
	@$(JEKYLL_SERVE) --open-url

build:
	@$(JEKYLL) build --safe
	@bundle exec ruby tests/analytics.rb
	@bundle exec ruby tests/seo.rb

serve:
	@$(JEKYLL_SERVE)

open:
	@open $(URL)

audiobook-affiliate:
	@node tools/audiobook-affiliate.mjs $(AFFILIATE_PORT)
