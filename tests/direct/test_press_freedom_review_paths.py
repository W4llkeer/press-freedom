import hashlib
import json
import re

import pytest


CONTRACT = "press-freedom.py"


def sha(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def source(publisher_id: str, url: str, body: str, kind: str = "NEWS_REPORT") -> dict:
    return {
        "publisher_id": publisher_id,
        "source_url": url,
        "source_sha256": sha(body),
        "summary": f"independent record published by {publisher_id}",
        "kind": kind,
    }


def manifest(sources: list[dict], summary: str = "authenticated multi-publisher evidence bundle") -> str:
    return json.dumps({"summary": summary, "sources": sources})


def mock_sources(direct_vm, records: list[tuple[str, str, str]]) -> None:
    for _, url, body in records:
        direct_vm.mock_web(rf".*{re.escape(url.split('//', 1)[1])}.*", {"status": 200, "body": body})


def register_sources(contract, records: list[tuple[str, str, str]]) -> list[dict]:
    out = []
    for publisher_id, url, body in records:
        host = url.split("//", 1)[1].split("/", 1)[0]
        contract.register_publisher(publisher_id, host)
        out.append(source(publisher_id, url, body))
    return out


def mock_count(direct_vm, sources: list[dict], count: int) -> None:
    assessments = []
    for index, item in enumerate(sources):
        assessments.append({
            "publisher_id": item["publisher_id"],
            "corroborates": index < count,
            "kind": item["kind"],
            "note": f"publisher assessment {index}",
        })
    direct_vm.mock_llm(
        r".*press-freedom incident investigator.*",
        json.dumps({
            "source_assessments": assessments,
            "rationale": f"{count} independently published records corroborate the incident",
        }),
    )


def address_hex(addr) -> str:
    if hasattr(addr, "as_hex"):
        return addr.as_hex
    if isinstance(addr, bytes):
        return "0x" + addr.hex()
    text = str(addr)
    return text if text.startswith("0x") else "0x" + text


def test_unclear_is_not_published_as_confirmed_alert(direct_vm, direct_deploy, direct_alice):
    direct_vm.sender = direct_alice
    contract = direct_deploy(CONTRACT)
    records = [
        ("newsroom-a", "https://news-a.example/report", "One independent article reports a brief block."),
        ("monitor-b", "https://monitor-b.example/record", "The monitor cannot independently confirm the order."),
    ]
    sources = register_sources(contract, records)
    mock_sources(direct_vm, records)
    mock_count(direct_vm, sources, 1)
    incident_id = contract.file_incident("Examplestan", "Daily Signal", "short newsroom block", manifest(sources))
    contract.investigate(incident_id)
    contract.screen(incident_id)
    contract.publish_alert(incident_id)
    card = contract.get_incident_card(incident_id)
    assert card["verdict"] == "UNCLEAR"
    assert card["outcome"] == "UNCLEAR"
    assert card["source_count"] == 2
    assert contract.get_alerts(0, 10) == []
    assert contract.newsroom_stats()["flagged_count"] == 0
    assert len(contract.get_evidence_sources(incident_id)) == 2


def test_appeal_supersedes_prior_alert_and_aggregate_counts(direct_vm, direct_deploy, direct_alice):
    direct_vm.sender = direct_alice
    contract = direct_deploy(CONTRACT)
    initial = [
        ("publisher-a", "https://a.example/report", "Independent newsroom report confirms the closure."),
        ("publisher-b", "https://b.example/order", "Court order records the closure."),
        ("publisher-c", "https://c.example/video", "Timestamped media provenance shows the closure."),
    ]
    sources = register_sources(contract, initial)
    mock_sources(direct_vm, initial)
    mock_count(direct_vm, sources, 3)
    incident_id = contract.file_incident("Examplestan", "Daily Signal", "closure", manifest(sources))
    contract.investigate(incident_id)
    contract.screen(incident_id)
    contract.publish_alert(incident_id)
    assert len(contract.get_alerts(0, 10)) == 1
    assert contract.newsroom_stats()["flagged_count"] == 1

    appeal_records = [
        ("appeal-d", "https://d.example/withdrawal", "The court withdrew the alleged shutdown notice."),
        ("appeal-e", "https://e.example/correction", "Independent correction says no closure occurred."),
    ]
    appeal_sources = register_sources(contract, appeal_records)
    contract.appeal(incident_id, manifest(appeal_sources, "authenticated appeal records"))
    assert contract.get_alerts(0, 10) == []
    assert contract.newsroom_stats()["flagged_count"] == 0

    direct_vm.clear_mocks()
    mock_sources(direct_vm, appeal_records)
    mock_count(direct_vm, appeal_sources, 0)
    contract.investigate(incident_id)
    contract.screen(incident_id)
    contract.publish_alert(incident_id)
    assert contract.get_incident_card(incident_id)["verdict"] == "UNSUBSTANTIATED"
    assert contract.get_jurisdiction_roll("Examplestan")["confirmed"] == 0
    assert contract.get_jurisdiction_roll("Examplestan")["cleared"] == 1


def test_wrong_source_hash_is_rejected_before_ai(direct_vm, direct_deploy, direct_alice):
    direct_vm.sender = direct_alice
    contract = direct_deploy(CONTRACT)
    records = [
        ("hash-a", "https://hash-a.example/record", "actual bytes one"),
        ("hash-b", "https://hash-b.example/record", "actual bytes two"),
    ]
    sources = register_sources(contract, records)
    sources[0]["source_sha256"] = sha("forged bytes")
    mock_sources(direct_vm, records)
    incident_id = contract.file_incident("Examplestan", "Daily Signal", "hash check", manifest(sources))
    with direct_vm.expect_revert("source_hash_mismatch"):
        contract.investigate(incident_id)


def test_duplicate_publisher_or_host_is_rejected(direct_vm, direct_deploy, direct_alice):
    direct_vm.sender = direct_alice
    contract = direct_deploy(CONTRACT)
    body_a = "first record"
    body_b = "second record"
    duplicate = [
        source("same-publisher", "https://same.example/a", body_a),
        source("same-publisher", "https://other.example/b", body_b),
    ]
    with pytest.raises(Exception):
        contract.file_incident("Examplestan", "Daily Signal", "duplicate", manifest(duplicate))


def test_unregistered_publisher_cannot_enter_consensus(direct_vm, direct_deploy, direct_alice):
    direct_vm.sender = direct_alice
    contract = direct_deploy(CONTRACT)
    records = [
        ("registered-a", "https://registered.example/a", "registered source"),
        ("unknown-b", "https://unknown.example/b", "unknown source"),
    ]
    contract.register_publisher("registered-a", "registered.example")
    sources = [source(*record) for record in records]
    incident_id = contract.file_incident("Examplestan", "Daily Signal", "auth check", manifest(sources))
    with direct_vm.expect_revert("publisher_not_registered"):
        contract.investigate(incident_id)


def test_reporter_index_accepts_browser_address_string(direct_vm, direct_deploy, direct_alice):
    direct_vm.sender = direct_alice
    contract = direct_deploy(CONTRACT)
    records = [
        ("index-a", "https://index-a.example/record", "record a"),
        ("index-b", "https://index-b.example/record", "record b"),
    ]
    sources = register_sources(contract, records)
    incident_id = contract.file_incident("Examplestan", "Daily Signal", "reporter index", manifest(sources))
    rows = contract.list_incidents_by_reporter(address_hex(direct_alice))
    assert len(rows) == 1
    assert rows[0]["incident_id"] == incident_id
    assert contract.get_publisher("index-a")["exists"] is True
