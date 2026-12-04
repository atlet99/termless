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

##@ Local stack and browser checks

LOCAL_PORT ?= 8080
E2E_PORT   ?= 8090

# $(call stack,<project>,<env file>,<port>)
stack = COMPOSE_PROJECT_NAME=$(1) TERMLESS_ENV_FILE=$(2) COMPOSE_ENV_FILES=$(2) LOCAL_PORT=$(3) \
	COMPOSE_FILE=docker-compose.yml:docker-compose.local.yml
LOCAL := $(call stack,termless-local,.env.local,$(LOCAL_PORT))
E2E   := $(call stack,termless-e2e,.env.e2e,$(E2E_PORT))

local-up: TERMLESS_ENV_FILE := .env.local
local-up:  ## Build and start a local stack (own .env.local, localhost only)
	$(generate_env)
	@$(LOCAL) docker compose up -d --build --wait --wait-timeout 300
	@$(MAKE) --no-print-directory images-clean
	@echo "http://localhost:$(LOCAL_PORT) — $$(grep '^INITIAL_ADMIN_EMAIL=' .env.local | cut -d= -f2), password: make local-password"

local-password:  ## Copy the local administrator password to the clipboard
	@grep '^INITIAL_ADMIN_PASSWORD=' .env.local | cut -d= -f2- | tr -d '\n' | pbcopy
	@echo "Password copied"

local-down:  ## Stop the local stack, keeping its data
	@$(LOCAL) sh hack/local.sh stop

local-reset:  ## Remove the local stack with all its data
	@$(LOCAL) sh hack/local.sh erase

e2e: TERMLESS_ENV_FILE := .env.e2e
e2e:  ## Browser checks on a fresh throwaway stack; everything is closed and removed afterwards
	$(generate_env)
	@pnpm exec playwright install chromium
	@$(E2E) sh hack/local.sh erase
	@# The trap also removes the stack when the run is interrupted
	@trap '$(E2E) sh hack/local.sh erase; $(MAKE) --no-print-directory images-clean' EXIT; trap 'exit 130' INT TERM; \
	$(E2E) docker compose up -d --build --wait --wait-timeout 300; \
	E2E_URL=http://localhost:$(E2E_PORT) \
		E2E_PASSWORD="$$(grep '^INITIAL_ADMIN_PASSWORD=' .env.e2e | cut -d= -f2-)" \
		pnpm exec playwright test

# Only this project's: a rebuilt image leaves its predecessor without a name, a deployment leaves tags.
# An image a container still uses stays. The build cache is shared with other projects and is kept
images-clean:  ## Remove this project's replaced and shipped images
	@for ref in $$(docker image ls --filter 'reference=127.0.0.1:*/termless/*' --format '{{.Repository}}:{{.Tag}}'); do \
		docker image rm $$ref >/dev/null; done
	@docker image prune --force --filter label=org.opencontainers.image.source=https://github.com/atlet99/termless

.PHONY: local-up local-password local-down local-reset e2e images-clean
