#!/bin/sh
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

# Tells the web interface what Claude Code is doing in this terminal. Prints nothing: the output
# of some hooks goes into the conversation. Always succeeds: a status must never block the agent.
[ -n "${TMUX_PANE:-}" ] || exit 0
if [ "$1" = clear ]; then
  tmux set-option -u -t "$TMUX_PANE" @agent >/dev/null 2>&1
else
  # The time marks when the state began: repeating it is not news
  case "$(tmux show-options -qv -t "$TMUX_PANE" @agent 2>/dev/null)" in
    "$1 "*) ;;
    *) tmux set-option -t "$TMUX_PANE" @agent "$1 $(date +%s)" >/dev/null 2>&1 ;;
  esac
fi
exit 0
