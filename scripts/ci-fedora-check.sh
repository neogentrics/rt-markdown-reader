#!/usr/bin/env bash
# CI, inside a clean Fedora container only: install the rpm with nothing added by hand and start it, then
# start the AppImage on a system without libfuse2. Started means the app's own window page is loaded.
set -euo pipefail
dir=$1

starts() {   # starts <command...>: the window's page shows up on the debugging port
  rm -f /tmp/app.log
  xvfb-run -a "$@" --no-sandbox --remote-debugging-port=9222 >/tmp/app.log 2>&1 &
  local pid=$!
  for _ in $(seq 60); do
    if curl -fs http://127.0.0.1:9222/json 2>/dev/null | grep -q 'index.html'; then
      kill "$pid" 2>/dev/null || true; pkill -f remote-debugging-port || true; sleep 3; return 0
    fi
    sleep 1
  done
  cat /tmp/app.log; return 1
}

echo "--- rpm: dnf brings everything it needs"
dnf install -y "$dir"/*.rpm
command -v git
exe=$(rpm -ql "$(rpm -qp --qf '%{NAME}' "$dir"/*.rpm)" | grep -m1 -E '^/opt/[^/]+/neo-markdown-reader$')
if ldd "$exe" | grep 'not found'; then echo "missing libraries"; exit 1; fi
# Only the test's own tools: a virtual screen (a desktop has a real one).
dnf install -y xorg-x11-server-Xvfb xorg-x11-xauth procps-ng curl
starts "$exe"
echo "ok - the installed rpm starts"

echo "--- AppImage without libfuse2"
dnf install -y fuse3   # fusermount3, part of every Fedora desktop; not in the bare container
if ldconfig -p | grep -q 'libfuse\.so\.2'; then echo "libfuse2 is here, so this proves nothing"; exit 1; fi
chmod +x "$dir"/*.AppImage
starts "$dir"/*.AppImage
echo "ok - the AppImage starts without libfuse2"
