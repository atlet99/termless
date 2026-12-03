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

# ssh goes out the way everything else does: through the proxy named in the environment
proxy=${HTTPS_PROXY#*://}
proxy=${proxy%/}
[ -n "$proxy" ] && exec nc -X connect -x "$proxy" "$1" "$2"
exec nc "$1" "$2"
