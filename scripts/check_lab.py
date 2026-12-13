#!/usr/bin/env python3
import re
import subprocess
import sys

ISOLATED = {"hostonly", "intnet"}


def vboxmanage(*arguments: str) -> str:
    result = subprocess.run(["VBoxManage", *arguments], capture_output=True, text=True, timeout=30)
    return result.stdout if result.returncode == 0 else ""


def adapters(name: str) -> tuple[list[tuple[str, str]], str]:
    info = dict(line.split("=", 1) for line in vboxmanage("showvminfo", name, "--machinereadable").splitlines() if "=" in line)
    found = [(key[3:], value.strip('"')) for key, value in info.items() if re.fullmatch(r"nic\d", key) and value.strip('"') != "none"]
    return found, info.get("VMState", '"unknown"').strip('"')


def main(names: list[str]) -> int:
    unreadable = 0
    if not names:
        registered = re.findall(r'^"(.+)" \{', vboxmanage("list", "vms"), re.MULTILINE)
        unreadable = registered.count("<inaccessible>")
        names = [n for n in registered if n != "<inaccessible>"]
    if not names:
        print("No virtual machines could be read.")
        return 2
    exposed = False
    if unreadable:
        print(f"{unreadable} registered machine(s) are inaccessible to VirtualBox and were not checked.\n")
    for name in names:
        found, state = adapters(name)
        print(f"{name} ({state})")
        if not found:
            print("  could not read any adapter")
            exposed = True
        for number, kind in found:
            safe = kind in ISOLATED
            exposed = exposed or not safe
            print(f"  adapter {number}: {kind:10} {'isolated' if safe else 'NOT ISOLATED, disable before scanning'}")
    print("\nResult:", "at least one machine can leave the lab network." if exposed else "all adapters are host-only or internal.")
    print("This script only reads settings. It changes nothing.")
    return 1 if exposed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
