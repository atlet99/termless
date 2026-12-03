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

.PHONY: deploy-setup deploy-lint deploy-check deploy
