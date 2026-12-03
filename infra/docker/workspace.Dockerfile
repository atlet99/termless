# Per-user terminal container, started by the runner
FROM node:24-bookworm-slim

# CI passes the current releases: a new version of a tool rebuilds this layer
ARG CLAUDE_CODE_VERSION=latest
ARG OPENCODE_VERSION=latest

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl git less netcat-openbsd openssh-client procps sudo tmux \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" "opencode-ai@${OPENCODE_VERSION}" \
    && claude --version && opencode --version \
    && npm cache clean --force

# sudo works only in the packages profile: elsewhere no-new-privileges disables setuid.
# It keeps the proxy variables so apt can reach the mirrors
RUN printf '%s\n' 'node ALL=(ALL) NOPASSWD:ALL' \
      'Defaults env_keep += "HTTP_PROXY HTTPS_PROXY NO_PROXY http_proxy https_proxy no_proxy"' \
      > /etc/sudoers.d/node \
    && chmod 0440 /etc/sudoers.d/node && visudo -c

# There is no SSH through the egress proxy: plugin marketplaces given as git@ addresses use HTTPS
RUN git config --system url."https://github.com/".insteadOf git@github.com: \
    && git config --system --add url."https://github.com/".insteadOf ssh://git@github.com/

# Users install their own npm packages into $HOME, which is a persistent volume
ENV LANG=C.UTF-8 NPM_CONFIG_PREFIX=/home/node/.local
# docker exec starts with umask 0, which would make every new file world-writable
RUN printf '%s\n' 'umask 022' 'export PATH="$HOME/.local/bin:$PATH"' > /etc/profile.d/termless.sh \
    && printf '%s\n' 'set -g history-limit 10000' 'set -g status off' \
      'set -g set-clipboard on' "set -as terminal-features ',xterm-256color:clipboard'" > /etc/tmux.conf \
    # Written after every command: a crash must not take the shell history with it
    && echo 'PROMPT_COMMAND="history -a"' >> /etc/bash.bashrc

COPY --chmod=0755 infra/docker/ssh-proxy.sh /usr/local/bin/termless-ssh-proxy
RUN printf '%s\n' 'Host *' '  ProxyCommand /usr/local/bin/termless-ssh-proxy %h %p' \
      > /etc/ssh/ssh_config.d/termless.conf \
    && chmod 0644 /etc/ssh/ssh_config.d/termless.conf

# Claude Code merges these hooks with the user's own: they only report the state of a terminal
# Made first: COPY would give a directory it creates the mode of the file
RUN install -d -m 0755 /etc/claude-code
COPY --chmod=0755 infra/docker/claude-status.sh /usr/local/bin/termless-status
COPY --chmod=0644 infra/docker/claude-managed-settings.json /etc/claude-code/managed-settings.json

USER node
WORKDIR /home/node
