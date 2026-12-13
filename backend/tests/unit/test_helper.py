import json

import pytest

from netsentinel.privileged import helper
from netsentinel.scanning.helper_client import HelperClient

CONFIG = {"cidr": "192.168.56.0/24", "interface": "vboxnet0"}
DIRECT = lambda address: {"dev": "vboxnet0"}


def test_builds_a_fixed_command():
    command = helper.build_command(["syn-os", "192.168.56.20"], CONFIG, DIRECT)
    assert command[0] == "/usr/bin/nmap" and command[-1] == "192.168.56.20" and "-sS" in command


@pytest.mark.parametrize(
    "arguments",
    [[], ["syn-os"], ["syn-os", "192.168.56.20", "--script=x"], ["shell", "192.168.56.20"], ["syn-os", "8.8.8.8"],
     ["syn-os", "192.168.56.255"], ["syn-os", "192.168.56.0/24"], ["udp", "-oN/etc/passwd"], ["--interactive", "192.168.56.20"]],
)
def test_refuses_anything_else(arguments):
    with pytest.raises(helper.Refused):
        helper.build_command(arguments, CONFIG, DIRECT)


@pytest.mark.parametrize("config", [{"cidr": "8.8.8.0/24", "interface": "vboxnet0"}, {"cidr": "10.0.0.0/8", "interface": "vboxnet0"}, {}])
def test_refuses_an_unsafe_configuration(config):
    with pytest.raises(helper.Refused):
        helper.build_command(["udp", "192.168.56.20"], config, DIRECT)


def test_refuses_routed_targets():
    with pytest.raises(helper.Refused):
        helper.build_command(["udp", "192.168.56.20"], CONFIG, lambda a: {"dev": "wlp2s0", "gateway": "192.168.1.1"})


def test_refuses_a_configuration_not_owned_by_root(tmp_path):
    path = tmp_path / "helper.json"
    path.write_text(json.dumps(CONFIG))
    with pytest.raises(helper.Refused, match="root"):
        helper.load_config(str(path))


def test_client_reports_unprivileged_mode_when_not_installed(tmp_path):
    assert HelperClient(str(tmp_path / "absent")).status()["available"] is False
    impostor = tmp_path / "helper"
    impostor.write_text("#!/bin/sh\n")
    assert "root" in HelperClient(str(impostor)).status()["reason"]


def test_a_single_host_configuration_allows_only_that_host():
    config = {"cidr": "192.168.56.102/32", "interface": "vboxnet0"}
    assert helper.build_command(["udp", "192.168.56.102"], config, DIRECT)[-1] == "192.168.56.102"
    with pytest.raises(helper.Refused):
        helper.build_command(["udp", "192.168.56.101"], config, DIRECT)
