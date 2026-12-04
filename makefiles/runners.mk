# Copyright 2026 Abdurakhman Rakhmankulov
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
# http://www.apache.org/licenses/LICENSE-2.0
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

##@ Deployment (Ansible, see docs/deployment.md)

PYTHON ?= python3.13
VENV := runners/.venv
IN_RUNNERS := cd runners && PATH="$(CURDIR)/$(VENV)/bin:$$PATH"

$(VENV)/.installed: runners/requirements.txt runners/requirements.yml
	$(PYTHON) -m venv $(VENV)
	$(VENV)/bin/pip install --quiet -r runners/requirements.txt
	$(IN_RUNNERS) ansible-galaxy role install -r requirements.yml -p .ansible/roles --force
	$(IN_RUNNERS) ansible-galaxy collection install -r requirements.yml -p .ansible/collections --force
	@touch $@

deploy-setup: $(VENV)/.installed  ## Create runners/.venv with Ansible and its roles

deploy-lint: deploy-setup  ## Lint the Ansible role
	$(IN_RUNNERS) ansible-lint site.yml

deploy-check: deploy-setup  ## Dry run against the server from .env
	$(IN_RUNNERS) ansible-playbook site.yml --check --diff $(ARGS)

deploy: deploy-setup  ## Deploy to the server from .env
	$(IN_RUNNERS) ansible-playbook site.yml $(ARGS)

admin-hash:  ## Prepare the hash of INITIAL_ADMIN_PASSWORD (.env) for the server
	@pnpm --filter @termless/auth build >/dev/null
	@pnpm exec tsx hack/admin-hash.ts .env

admin-password:  ## Copy the server's administrator password to the clipboard
	@echo 'grep ^INITIAL_ADMIN_EMAIL= /opt/termless/.env' | sh hack/remote.sh root
	@echo 'grep ^INITIAL_ADMIN_PASSWORD= /opt/termless/.env | cut -d= -f2- | tr -d "\n"' \
		| sh hack/remote.sh root | pbcopy
	@echo "Password copied"

# The only copy that survives the loss of the server. It holds users' files: keep it private
server-backup:  ## Back up the server and download the copy to backups/server/
	@umask 077; mkdir -p backups/server; \
	partial=backups/server/.partial.tar; \
	echo 'cd /opt/termless && BACKUP_PREFIX=auto-pull- BACKUP_KEEP=1 sh hack/backup.sh backup >&2 && cd backups && tar -cf - "$$(ls -1d auto-pull-* | sort | tail -n 1)"' \
		| sh hack/remote.sh root >$$partial \
	&& tar -tf $$partial >/dev/null \
	&& target=backups/server/$$(date +%Y%m%d-%H%M%S).tar \
	&& mv $$partial $$target && echo "Saved to $$target"

watch:  ## Check the server once and take a copy of its backup when the last one is a day old
	@sh hack/watch.sh

watch-install:  ## macOS: do that every 15 minutes and say when the server is down
	@sh hack/watch.sh install

watch-remove:  ## Stop watching
	@sh hack/watch.sh remove

watch-test:  ## Self-check of hack/watch.sh
	@sh hack/test-watch.sh

ship:  ## Push, wait for the images of this commit, deploy
	@test -z "$$(git status --porcelain)" || { echo "Commit first"; exit 1; }
	@git push
	@sha=$$(git rev-parse HEAD); id=''; \
	for attempt in $$(seq 30); do \
		id=$$(gh run list --workflow images.yml --commit $$sha --json databaseId -q '.[0].databaseId'); \
		[ -n "$$id" ] && break; sleep 5; \
	done; \
	gh run watch $$id --exit-status --interval 20
	@$(MAKE) deploy

.PHONY: deploy-setup deploy-lint deploy-check deploy admin-hash admin-password server-backup watch watch-install watch-remove watch-test ship
