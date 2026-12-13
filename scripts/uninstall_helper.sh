#!/usr/bin/env bash
set -euo pipefail
read -rp "Remove the NetSentinel helper, its configuration and sudo rule? Type yes: " answer
[[ "$answer" == "yes" ]] || { echo "Nothing changed."; exit 0; }
sudo rm -f /etc/sudoers.d/netsentinel /usr/local/libexec/netsentinel-helper /etc/netsentinel/helper.json
sudo rmdir /etc/netsentinel 2>/dev/null || true
echo "Removed."
