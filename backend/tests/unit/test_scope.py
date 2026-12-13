import pytest

from netsentinel.config import Settings
from netsentinel.scope.policy import ScopeViolation, build_scope, parse_targets, preflight
from tests.conftest import FakeNetwork

SETTINGS = Settings()


@pytest.mark.parametrize(
    "cidr",
    [
        "8.8.8.0/24", "1.1.1.0/24", "127.0.0.0/24", "169.254.0.0/24", "100.64.0.0/24", "172.32.0.0/24",
        "192.168.0.0/16", "10.0.0.0/8", "0.0.0.0/0", "192.168.56.5/24", "192.168.56.0", "192.168.56.0/255.255.255.0",
        "::1/128", "192.168.56.0/24; rm -rf /", "--script=evil", "lab.local/24", "",
    ],
)
def test_refuses_unsafe_or_malformed_scopes(cidr):
    with pytest.raises(ScopeViolation):
        build_scope(cidr, "vboxnet0", SETTINGS)


@pytest.mark.parametrize("interface", ["wlp2s0", "docker0", "eth0", "vboxnet0 -sS", "-vboxnet0", ""])
def test_refuses_interfaces_outside_the_allow_list(interface):
    with pytest.raises(ScopeViolation):
        build_scope("192.168.56.0/24", interface, SETTINGS)


def test_expands_the_whole_scope_without_network_and_broadcast():
    targets = parse_targets(build_scope("192.168.56.0/24", "vboxnet0", SETTINGS), None)
    assert len(targets) == 254
    assert targets[0] == "192.168.56.1" and targets[-1] == "192.168.56.254"


@pytest.mark.parametrize(
    "target",
    ["192.168.1.1", "8.8.8.8", "192.168.56.0", "192.168.56.255", "192.168.56.999", "192.168.56.20 -oN /tmp/x",
     "192.168.56.20;id", "$(id)", "-iL/etc/passwd", "192.168.56.0/24", "localhost", "192.168.056.020"],
)
def test_refuses_targets_outside_scope_or_not_plain_addresses(target):
    with pytest.raises(ScopeViolation):
        parse_targets(build_scope("192.168.56.0/24", "vboxnet0", SETTINGS), [target])


def run_preflight(network):
    return preflight(build_scope("192.168.56.0/24", "vboxnet0", SETTINGS), network)


def test_preflight_passes_on_an_isolated_connected_segment():
    result = run_preflight(FakeNetwork())
    assert result.ready and result.sensor_ip == "192.168.56.1"


@pytest.mark.parametrize(
    "network",
    [
        FakeNetwork(up=False),
        FakeNetwork(address="192.168.1.110/24"),
        FakeNetwork(route={"dev": "wlp2s0", "gateway": "192.168.1.1"}),
        FakeNetwork(route={"dev": "vboxnet0", "gateway": "192.168.56.2"}),
        FakeNetwork(gateway="192.168.56.2"),
    ],
    ids=["link-down", "wrong-address", "routed-elsewhere", "via-gateway", "has-default-route"],
)
def test_preflight_blocks_unsafe_network_states(network):
    assert not run_preflight(network).ready


def test_a_single_host_scope_is_usable_from_a_sensor_outside_it():
    scope = build_scope("192.168.56.102/32", "vboxnet0", SETTINGS)
    assert parse_targets(scope, None) == ["192.168.56.102"]
    assert preflight(scope, FakeNetwork()).ready
    with pytest.raises(ScopeViolation):
        parse_targets(scope, ["192.168.56.103"])


def test_a_scope_wider_than_the_sensor_segment_is_blocked():
    scope = build_scope("192.168.56.0/24", "vboxnet0", SETTINGS)
    assert not preflight(scope, FakeNetwork(address="192.168.56.1/28")).ready
