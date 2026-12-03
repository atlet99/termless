#!/bin/sh
# ssh goes out the way everything else does: through the proxy named in the environment
proxy=${HTTPS_PROXY#*://}
proxy=${proxy%/}
[ -n "$proxy" ] && exec nc -X connect -x "$proxy" "$1" "$2"
exec nc "$1" "$2"
