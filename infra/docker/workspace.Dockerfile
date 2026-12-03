# Per-user terminal container, started by the runner
FROM node:24-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl git less openssh-client procps sudo tmux \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g @anthropic-ai/claude-code opencode-ai \
    && claude --version && opencode --version \
    && npm cache clean --force

# sudo works only in the packages profile: elsewhere no-new-privileges disables setuid.
# It keeps the proxy variables so apt can reach the mirrors
RUN printf '%s\n' 'node ALL=(ALL) NOPASSWD:ALL' \
      'Defaults env_keep += "HTTP_PROXY HTTPS_PROXY NO_PROXY http_proxy https_proxy no_proxy"' \
      > /etc/sudoers.d/node \
    && chmod 0440 /etc/sudoers.d/node && visudo -c

# Users install their own npm packages into $HOME, which is a persistent volume
ENV LANG=C.UTF-8 NPM_CONFIG_PREFIX=/home/node/.local
# docker exec starts with umask 0, which would make every new file world-writable
RUN printf '%s\n' 'umask 022' 'export PATH="$HOME/.local/bin:$PATH"' > /etc/profile.d/termless.sh \
    && printf '%s\n' 'set -g history-limit 10000' 'set -g status off' > /etc/tmux.conf

USER node
WORKDIR /home/node
