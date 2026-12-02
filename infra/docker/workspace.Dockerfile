# Per-user terminal container, started by the runner
FROM node:24-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl git less openssh-client tmux \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g @anthropic-ai/claude-code opencode-ai \
    && claude --version && opencode --version

# Users install their own npm packages into $HOME, which is a persistent volume
ENV LANG=C.UTF-8 NPM_CONFIG_PREFIX=/home/node/.local
RUN echo 'export PATH="$HOME/.local/bin:$PATH"' > /etc/profile.d/termless.sh \
    && echo 'set -g history-limit 10000' > /etc/tmux.conf

USER node
WORKDIR /home/node
