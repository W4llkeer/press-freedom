import hashlib
import json
import re


CONTRACT = "backend/press-freedom.py"


def sha(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def manifest(url: str, body: str, summary: str = "authenticated source summary") -> str:
    return json.dumps({
        "source_url": url,
        "source_sha256": sha(body),
        "summary": summary,
        "kind": "NEWS_REPORT",
        "authority": "independent monitor",
    })


def mock_source(direct_vm, url: str, body: str) -> None:
    direct_vm.mock_web(
        rf".*{re.escape(url.split('//', 1)[1])}.*",
        {"status": 200, "body": body},
    )


def mock_count(direct_vm, count: int) -> None:
    direct_vm.mock_llm(
        r".*press-freedom incident investigator.*",
        json.dumps({
            "corroborated_evidence": count,
            "items": [{"kind": "NEWS_REPORT", "note": f"source item {count}"}],
            "rationale": f"{count} independent corroborating items",
        }),
    )


def test_unclear_is_not_published_as_confirmed_alert(direct_vm, direct_deploy, direct_alice):
    contract = direct_deploy(CONTRACT)
    direct_vm.sender = direct_alice

    url = "https://example.org/press-unclear.txt"
    body = "One independent article says the outlet was briefly blocked, but no official order is available."
    mock_source(direct_vm, url, body)
    mock_count(direct_vm, 1)

    incident_id = contract.file_incident("Examplestan", "Daily Signal", "short newsroom block", manifest(url, body))
    contract.investigate(incident_id)
    contract.screen(incident_id)
    contract.publish_alert(incident_id)

    card = contract.get_incident_card(incident_id)
    roll = contract.get_jurisdiction_roll("Examplestan")
    stats = contract.newsroom_stats()

    assert card["verdict"] == "UNCLEAR"
    assert card["outcome"] == "UNCLEAR"
    assert roll["unclear"] == 1
    assert roll["confirmed"] == 0
    assert roll["flagged"] == 0
    assert stats["flagged_count"] == 0
    assert contract.get_alerts(0, 10) == []


def test_appeal_supersedes_prior_alert_and_aggregate_contribution(direct_vm, direct_deploy, direct_alice):
    contract = direct_deploy(CONTRACT)
    direct_vm.sender = direct_alice

    first_url = "https://example.org/press-confirmed.txt"
    first_body = "Official order, court filing, and independent news report corroborate the shutdown."
    mock_source(direct_vm, first_url, first_body)
    mock_count(direct_vm, 3)

    incident_id = contract.file_incident("Examplestan", "Daily Signal", "shutdown order", manifest(first_url, first_body))
    contract.investigate(incident_id)
    contract.screen(incident_id)
    contract.publish_alert(incident_id)

    assert len(contract.get_alerts(0, 10)) == 1
    assert contract.get_jurisdiction_roll("Examplestan")["confirmed"] == 1
    assert contract.newsroom_stats()["flagged_count"] == 1

    appeal_url = "https://example.org/press-appeal.txt"
    appeal_body = "The alleged shutdown notice is withdrawn by the court record; no independent corroboration remains."
    mock_source(direct_vm, appeal_url, appeal_body)

    contract.appeal(incident_id, manifest(appeal_url, appeal_body, "appeal evidence replaces the prior source"))

    assert contract.get_alerts(0, 10) == []
    assert contract.get_jurisdiction_roll("Examplestan")["confirmed"] == 0
    assert contract.get_jurisdiction_roll("Examplestan")["flagged"] == 0
    assert contract.newsroom_stats()["confirmed_count"] == 0
    assert contract.newsroom_stats()["flagged_count"] == 0

    mock_count(direct_vm, 0)
    contract.investigate(incident_id)
    contract.screen(incident_id)
    contract.publish_alert(incident_id)

    card = contract.get_incident_card(incident_id)
    roll = contract.get_jurisdiction_roll("Examplestan")
    stats = contract.newsroom_stats()
    assert card["verdict"] == "UNSUBSTANTIATED"
    assert card["outcome"] == "CLEARED"
    assert roll["confirmed"] == 0
    assert roll["cleared"] == 1
    assert stats["flagged_count"] == 0
    assert contract.get_alerts(0, 10) == []


def test_wrong_source_hash_is_rejected_before_ai(direct_vm, direct_deploy, direct_alice):
    contract = direct_deploy(CONTRACT)
    direct_vm.sender = direct_alice

    url = "https://example.org/press-wrong-hash.txt"
    fetched = "The actual fetched source."
    claimed = "Different source bytes."
    mock_source(direct_vm, url, fetched)

    incident_id = contract.file_incident("Examplestan", "Daily Signal", "hash check", manifest(url, claimed))
    with direct_vm.expect_revert("source_hash_mismatch"):
        contract.investigate(incident_id)
