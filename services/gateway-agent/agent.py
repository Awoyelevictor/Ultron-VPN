#!/usr/bin/env python3
"""Restricted ULTRON VPN gateway agent.

Only executes fixed WireGuard peer operations. Never invokes a shell and never
accepts arbitrary commands from the control plane.
"""
import base64
import ipaddress
import json
import os
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

API_BASE = os.environ["ULTRON_API_BASE"].rstrip("/")
AGENT_TOKEN = os.environ["ULTRON_AGENT_TOKEN"]
WG_INTERFACE = os.getenv("ULTRON_WG_INTERFACE", "wg0")
CLIENT_POOL = ipaddress.ip_network(os.getenv("ULTRON_CLIENT_POOL", "10.77.0.0/16"))
WG_BIN = os.getenv("ULTRON_WG_BIN", "/usr/bin/wg")
STATE_FILE = os.getenv("ULTRON_STATE_FILE", "/var/lib/ultron-vpn-agent/peers.json")
POLL_SECONDS = int(os.getenv("ULTRON_POLL_SECONDS", "5"))
HEARTBEAT_SECONDS = int(os.getenv("ULTRON_HEARTBEAT_SECONDS", "30"))

_api = urllib.parse.urlparse(API_BASE)
if _api.scheme != "https" and _api.hostname not in {"localhost", "127.0.0.1", "::1"}:
    raise RuntimeError("ULTRON_API_BASE must use HTTPS")
if _api.username or _api.password or _api.query or _api.fragment:
    raise RuntimeError("ULTRON_API_BASE must not contain credentials or query parameters")
if not AGENT_TOKEN.startswith("uvpn_agent_") or len(AGENT_TOKEN) < 40:
    raise RuntimeError("ULTRON_AGENT_TOKEN is invalid")
if CLIENT_POOL.version != 4:
    raise RuntimeError("ULTRON_CLIENT_POOL must be an IPv4 network")


def request(path, method="GET", payload=None):
    body = None if payload is None else json.dumps(payload).encode("utf-8")
    headers = {"Authorization": f"Bearer {AGENT_TOKEN}", "Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(API_BASE + path, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as error:
        if error.code == 204:
            return 204, None
        raise


def run_wg(*args):
    return subprocess.run(
        [WG_BIN, *args],
        check=True,
        capture_output=True,
        text=True,
        timeout=10,
    ).stdout


def validate_public_key(value):
    if not isinstance(value, str):
        raise ValueError("invalid_public_key")
    decoded = base64.b64decode(value, validate=True)
    if len(decoded) != 32 or base64.b64encode(decoded).decode("ascii") != value:
        raise ValueError("invalid_public_key")
    return value



def load_peer_state():
    try:
        with open(STATE_FILE, "r", encoding="utf-8") as handle:
            data = json.load(handle)
        if not isinstance(data, dict):
            return {}
        return {
            key: value for key, value in data.items()
            if isinstance(key, str) and isinstance(value, str)
        }
    except FileNotFoundError:
        return {}


def save_peer_state(state):
    directory = os.path.dirname(STATE_FILE)
    os.makedirs(directory, mode=0o700, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix=".peers-", dir=directory)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            json.dump(state, handle, separators=(",", ":"))
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(temporary, 0o600)
        os.replace(temporary, STATE_FILE)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def restore_peers():
    state = load_peer_state()
    for public_key, address in state.items():
        try:
            validate_public_key(public_key)
            parsed = ipaddress.ip_address(address)
            if parsed.version != 4 or parsed not in CLIENT_POOL:
                continue
            run_wg(
                "set", WG_INTERFACE, "peer", public_key,
                "allowed-ips", f"{parsed}/32",
                "persistent-keepalive", "25",
            )
        except Exception as error:
            print(f"peer_restore_failed: {type(error).__name__}", flush=True)

def allocated_addresses():
    output = run_wg("show", WG_INTERFACE, "allowed-ips")
    used = set()
    for line in output.splitlines():
        parts = line.split()
        if len(parts) < 2:
            continue
        for item in parts[1].split(","):
            try:
                network = ipaddress.ip_network(item, strict=False)
                if network.version == 4:
                    used.update(network.hosts() if network.prefixlen < 31 else [network.network_address])
            except ValueError:
                continue
    return used


def allocate_ipv4(public_key):
    state = load_peer_state()
    existing = state.get(public_key)
    if existing:
        parsed = ipaddress.ip_address(existing)
        if parsed.version == 4 and parsed in CLIENT_POOL:
            return str(parsed)
    used = allocated_addresses()
    used.update(ipaddress.ip_address(value) for value in state.values())
    gateway_address = CLIENT_POOL.network_address + 1
    for candidate in CLIENT_POOL.hosts():
        if candidate == gateway_address:
            continue
        if candidate not in used:
            return str(candidate)
    raise RuntimeError("client_address_pool_exhausted")


def handle_job(job):
    job_id = job.get("id")
    kind = job.get("job_type")
    payload = job.get("payload") or {}
    try:
        if kind == "peer_add":
            public_key = validate_public_key(payload.get("wireguard_public_key"))
            address = allocate_ipv4(public_key)
            run_wg(
                "set", WG_INTERFACE, "peer", public_key,
                "allowed-ips", f"{address}/32",
                "persistent-keepalive", "25",
            )
            state = load_peer_state()
            state[public_key] = address
            try:
                save_peer_state(state)
            except Exception:
                run_wg("set", WG_INTERFACE, "peer", public_key, "remove")
                raise
            request(f"/v1/agent/jobs/{job_id}/result", "POST", {
                "success": True,
                "assigned_ipv4": address,
            })
        elif kind == "peer_remove":
            public_key = validate_public_key(payload.get("wireguard_public_key"))
            run_wg("set", WG_INTERFACE, "peer", public_key, "remove")
            state = load_peer_state()
            state.pop(public_key, None)
            save_peer_state(state)
            request(f"/v1/agent/jobs/{job_id}/result", "POST", {"success": True})
        elif kind == "health_check":
            run_wg("show", WG_INTERFACE)
            request(f"/v1/agent/jobs/{job_id}/result", "POST", {"success": True})
        else:
            request(f"/v1/agent/jobs/{job_id}/result", "POST", {
                "success": False,
                "error_code": "unsupported_job_type",
            })
    except Exception as error:
        code = str(error).split()[0][:80] or "gateway_operation_failed"
        request(f"/v1/agent/jobs/{job_id}/result", "POST", {
            "success": False,
            "error_code": code,
        })


def egress_probe():
    try:
        req = urllib.request.Request("https://api.ipify.org", headers={"User-Agent": "ULTRON-VPN-Gateway-Agent"})
        with urllib.request.urlopen(req, timeout=5) as response:
            value = response.read(64).decode("ascii").strip()
        return response.status == 200 and ipaddress.ip_address(value).version == 4
    except Exception:
        return False


def heartbeat():
    try:
        run_wg("show", WG_INTERFACE)
        interface_up = True
    except Exception:
        interface_up = False

    # Deliberately fail closed: an independent external UDP probe is not yet
    # deployed. A locally bound UDP socket is not proof of public reachability.
    request("/v1/agent/heartbeat", "POST", {
        "agent_version": "0.1.0",
        "wireguard_interface_up": interface_up,
        "udp_reachable": False,
        "egress_probe_ok": egress_probe(),
    })


def main():
    restore_peers()
    last_heartbeat = 0
    while True:
        now = time.monotonic()
        if now - last_heartbeat >= HEARTBEAT_SECONDS:
            try:
                heartbeat()
            except Exception as error:
                print(f"heartbeat_failed: {type(error).__name__}", flush=True)
            last_heartbeat = now

        try:
            status, payload = request("/v1/agent/jobs/next")
            if status == 200 and payload and payload.get("job"):
                handle_job(payload["job"])
        except Exception as error:
            print(f"poll_failed: {type(error).__name__}", flush=True)
        time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
