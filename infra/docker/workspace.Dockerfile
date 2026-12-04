# Per-user terminal container, started by the runner
FROM node:24-bookworm-slim

# CI passes the current releases: a new version of a tool rebuilds this layer
ARG CLAUDE_CODE_VERSION=latest
ARG OPENCODE_VERSION=latest

# Kept in separate layers: a new release of an AI tool downloads only its own layer.
# build-essential and Python headers: npm and pip packages with native parts compile in a terminal
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
      ca-certificates curl git git-lfs openssh-client netcat-openbsd sudo tmux procps lsof \
      build-essential pkg-config python3 python3-dev python3-venv \
      ripgrep fd-find bat fzf jq tree htop less nano vim-tiny \
      file patch rsync zip unzip xz-utils sqlite3 \
    && rm -rf /var/lib/apt/lists/* \
    # Debian renames these two
    && ln -s /usr/bin/fdfind /usr/local/bin/fd \
    && ln -s /usr/bin/batcat /usr/local/bin/bat \
    # pnpm and yarn in the versions a project asks for
    && corepack enable

COPY infra/docker/install-tools.sh /tmp/install-tools.sh
RUN sh /tmp/install-tools.sh && rm /tmp/install-tools.sh

RUN npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" "opencode-ai@${OPENCODE_VERSION}" \
    && claude --version && opencode --version \
    && npm cache clean --force

# sudo works only in the packages profile: elsewhere no-new-privileges disables setuid.
# It keeps the proxy variables so apt can reach the mirrors
RUN printf '%s\n' 'node ALL=(ALL) NOPASSWD:ALL' \
      'Defaults env_keep += "HTTP_PROXY HTTPS_PROXY NO_PROXY http_proxy https_proxy no_proxy"' \
      > /etc/sudoers.d/node \
    && chmod 0440 /etc/sudoers.d/node && visudo -c

RUN git config --system init.defaultBranch main \
    && git config --system core.pager delta \
    && git config --system interactive.diffFilter 'delta --color-only' \
    && git config --system delta.navigate true

# Users install their own npm packages into $HOME, which is a persistent volume
# Runtimes installed with mise (docs/terminals.md) are found by shells and by the AI tools alike
ENV LANG=C.UTF-8 NPM_CONFIG_PREFIX=/home/node/.local COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    PATH=/home/node/.local/share/mise/shims:/home/node/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
# docker exec starts with umask 0, which would make every new file world-writable
RUN printf '%s\n' 'umask 022' 'export PATH="$HOME/.local/share/mise/shims:$HOME/.local/bin:$PATH"' > /etc/profile.d/termless.sh \
    && printf '%s\n' 'set -g history-limit 10000' 'set -g status off' \
      'set -g set-clipboard on' "set -as terminal-features ',xterm-256color:clipboard'" \
      # A viewer with a larger window sees blank space around the terminal, not dots
      "set -gw fill-character ' '" > /etc/tmux.conf \
    # Written after every command: a crash must not take the shell history with it
    && echo 'PROMPT_COMMAND="history -a"' >> /etc/bash.bashrc

COPY --chmod=0755 infra/docker/ssh-proxy.sh /usr/local/bin/termless-ssh-proxy
# A host seen for the first time is remembered; a changed key is still refused
RUN printf '%s\n' 'Host *' '  ProxyCommand /usr/local/bin/termless-ssh-proxy %h %p' \
      '  StrictHostKeyChecking accept-new' \
      > /etc/ssh/ssh_config.d/termless.conf \
    && chmod 0644 /etc/ssh/ssh_config.d/termless.conf

# Claude Code merges these hooks with the user's own: they only report the state of a terminal
# Made first: COPY would give a directory it creates the mode of the file
RUN install -d -m 0755 /etc/claude-code
COPY --chmod=0755 infra/docker/claude-status.sh /usr/local/bin/termless-status
COPY --chmod=0644 infra/docker/claude-managed-settings.json /etc/claude-code/managed-settings.json

# opencode merges this configuration with the user's own
RUN install -d -m 0755 /etc/opencode
COPY --chmod=0644 infra/docker/opencode-status.js infra/docker/opencode-config.json /etc/opencode/
ENV OPENCODE_CONFIG=/etc/opencode/opencode-config.json

USER node
WORKDIR /home/node
