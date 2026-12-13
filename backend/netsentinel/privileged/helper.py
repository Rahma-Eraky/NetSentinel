#!/usr/bin/python3 -I
import ipaddress
import json
import os
import stat
import subprocess
import sys

CONFIG_PATH = "/etc/netsentinel/helper.json"
NMAP = "/usr/bin/nmap"
IP = "/usr/bin/ip"
PRIVATE_BLOCKS = tuple(ipaddress.ip_network(n) for n in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))
COMMON = ("-Pn", "-n", "--reason", "-T3", "--max-retries", "2", "--max-rate", "500", "--host-timeout", "300s", "--noninteractive", "-oX", "-")
MODES = {
    "syn-os": ("-sS", "-sV", "-O", "--top-ports", "1000"),
    "udp": ("-sU", "-sV", "--version-light", "--top-ports", "20"),
}


class Refused(Exception):
    pass


def load_config(path=CONFIG_PATH):
    info = os.stat(path)
    if info.st_uid != 0 or info.st_mode & (stat.S_IWGRP | stat.S_IWOTH):
        raise Refused("configuration must be owned by root and writable only by root")
    with open(path, encoding="utf-8") as handle:
        return json.load(handle)


def route_of(address):
    result = subprocess.run([IP, "-json", "route", "get", address], capture_output=True, text=True, timeout=5, env={})
    routes = json.loads(result.stdout or "[]") if result.returncode == 0 else []
    return routes[0] if routes else {}


def build_command(arguments, config, router=route_of):
    if len(arguments) != 2 or arguments[0] not in MODES:
        raise Refused("usage: helper <syn-os|udp> <address>")
    mode, text = arguments
    try:
        address = ipaddress.IPv4Address(text)
        network = ipaddress.IPv4Network(config["cidr"], strict=True)
        interface = str(config["interface"])
    except (ValueError, KeyError, TypeError):
        raise Refused("invalid address or configuration") from None
    if network.prefixlen < 24 or not any(network.subnet_of(block) for block in PRIVATE_BLOCKS):
        raise Refused("configured scope is not a private network of /24 or smaller")
    if address not in network or (network.prefixlen < 31 and address in (network.network_address, network.broadcast_address)):
        raise Refused("address is outside the configured scope")
    route = router(str(address))
    if route.get("dev") != interface or "gateway" in route:
        raise Refused("address is not directly connected through the configured interface")
    return [NMAP, *MODES[mode], *COMMON, "-e", interface, str(address)]


def main(arguments):
    try:
        config = load_config()
        if arguments == ["check"]:
            print(json.dumps({"ready": os.path.exists(NMAP), "cidr": config["cidr"], "interface": config["interface"]}))
            return 0
        command = build_command(arguments, config)
    except (Refused, OSError, ValueError, KeyError) as error:
        print(f"refused: {error}", file=sys.stderr)
        return 2
    os.execve(command[0], command, {"PATH": "/usr/bin", "LC_ALL": "C"})


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
