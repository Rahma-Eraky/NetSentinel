#!/usr/bin/env bash
set -euo pipefail

CIDR="${1:-}"
INTERFACE="${2:-vboxnet0}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE="$ROOT/backend/netsentinel/privileged/helper.py"
TARGET=/usr/local/libexec/netsentinel-helper
CONFIG=/etc/netsentinel/helper.json
RULE=/etc/sudoers.d/netsentinel

if [[ $EUID -eq 0 ]]; then
  echo "Run this as your normal user. It calls sudo itself." >&2
  exit 1
fi
if [[ ! "$CIDR" =~ ^(10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)[0-9.]+/(2[4-9]|3[0-2])$ || ! "$INTERFACE" =~ ^[A-Za-z0-9_.-]{1,15}$ ]]; then
  echo "Usage: $0 <private-cidr /24 or smaller> [interface]" >&2
  exit 1
fi
if [[ ! -x /usr/bin/nmap ]]; then
  echo "Nmap is not installed at /usr/bin/nmap." >&2
  exit 1
fi
if [[ ! "$USER" =~ ^[a-z_][a-z0-9_-]*$ ]]; then
  echo "Unsupported user name." >&2
  exit 1
fi

cat <<PLAN
This will, using sudo:
  1. copy the helper to $TARGET (owned by root, mode 0755)
  2. write $CONFIG allowing only $CIDR on $INTERFACE
  3. write $RULE so that $USER may run only that helper without a password

The helper accepts a profile name and one address inside that scope, nothing else.
PLAN
read -rp "Type yes to continue: " answer
[[ "$answer" == "yes" ]] || { echo "Nothing changed."; exit 0; }

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
printf '{"cidr": "%s", "interface": "%s"}\n' "$CIDR" "$INTERFACE" > "$work/helper.json"
printf '%s ALL=(root) NOPASSWD: %s\n' "$USER" "$TARGET" > "$work/rule"
/usr/sbin/visudo -cf "$work/rule" >/dev/null 2>&1 || sudo visudo -cf "$work/rule"

sudo install -D -o root -g root -m 0755 "$SOURCE" "$TARGET"
sudo install -D -o root -g root -m 0644 "$work/helper.json" "$CONFIG"
sudo install -o root -g root -m 0440 "$work/rule" "$RULE"
sudo -n "$TARGET" check

echo "Installed. Remove it with scripts/uninstall_helper.sh"
