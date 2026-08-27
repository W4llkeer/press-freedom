# PressFreedom - Desk Log

On-chain press-freedom incident desk powered by GenLayer.

Live: https://w4llkeer.github.io/press-freedom/
App route: https://w4llkeer.github.io/press-freedom/app/

A reporter files an alleged violation against a media outlet in a jurisdiction. A report now requires at least two separately retrievable sources from distinct registered publishers and hosts. GenLayer validators fetch every source, verify its SHA-256 and publisher-host binding, and agree on the consequential evidence record before storing a verdict.

## Desk overview

| detail | value |
|---|---|
| station | WORLD MONITOR |
| contract | `0xe5d699873025d2C279C077eFe056F262529CF95d` |
| chain | GenLayer StudioNet `61999` |
| source | `press-freedom.py` |
| frontend | React 18 / Vite / standard EIP-1193 wallet connection / Vanta.js |

## Wallet connection

The frontend uses the standard injected-wallet EIP-1193 methods:

- `eth_requestAccounts`
- `eth_accounts`
- `eth_chainId`
- `wallet_switchEthereumChain`
- `wallet_addEthereumChain`

It only uses standard injected-wallet RPC calls and avoids non-standard wallet extension APIs.

## Case pipeline

```text
FILED -> investigate -> INVESTIGATED -> screen -> SCREENED -> publish_alert -> RESOLVED
                                                                          |
                                                                          +-> appeal -> APPEALED -> investigate
```

The desk never accepts jumps or backward moves. Appeals trigger stricter LLM scrutiny and ask validators to discount evidence whose independence is not clearly established.

## Write methods

### `file_incident(jurisdiction, outlet, violation_label, evidence_bundle) -> u32`

Opens a new incident in `FILED` phase and returns the incident id. `evidence_bundle` is a multi-source JSON manifest, not free-form evidence text:

```json
{
  "summary": "Short reporter summary",
  "sources": [
    {
      "publisher_id": "independent-newsroom",
      "source_url": "https://newsroom.example/record.txt",
      "source_sha256": "64 lowercase hex characters",
      "kind": "NEWS_REPORT",
      "summary": "What this source independently supports"
    },
    {
      "publisher_id": "court-registry",
      "source_url": "https://court.example/order.json",
      "source_sha256": "64 lowercase hex characters",
      "kind": "OFFICIAL_DOCUMENT",
      "summary": "Independent registry record"
    }
  ]
}
```

`register_publisher(publisher_id, allowed_host)` is manager-only. It binds the publisher identity to the host validators are allowed to fetch. Duplicate publisher IDs, hosts, or digests inside a bundle are rejected.

### `investigate(incident_id)`

Runs GenLayer consensus over all authenticated source paths. Validators re-fetch each URL and compare publisher ID, host, URL, digest, corroboration decision, and evidence kind. The agreed records are exposed through `get_evidence_sources`.

### `screen(incident_id)`

Moves `INVESTIGATED -> SCREENED` and derives the verdict:

| items | verdict |
|---|---|
| `>= 3` | `CONFIRMED` |
| `1-2` | `UNCLEAR` |
| `0` | `UNSUBSTANTIATED` |

### `publish_alert(incident_id)`

Moves `SCREENED -> RESOLVED` and updates jurisdiction/outlet statistics.

- `CONFIRMED` becomes `FLAGGED` and appears in the public alert feed.
- `UNCLEAR` stays separate as `UNCLEAR`; it is not treated as a confirmed violation and does not increment flagged/outlet-confirmed counts.
- `UNSUBSTANTIATED` becomes `CLEARED`.

### `appeal(incident_id, extra_evidence) -> u64`

Only the original reporter can appeal a resolved case. `extra_evidence` is another source manifest. The appeal supersedes the previous resolved contribution: prior active alert/stat effects are retracted before the new investigation round starts, so the same incident cannot count twice.

## Read methods

- `get_incident`
- `get_incident_card`
- `get_evidence`
- `get_evidence_sources`
- `get_publisher`
- `get_jurisdiction_roll`
- `get_outlet_roll`
- `list_incidents_by_jurisdiction`
- `list_incidents_by_reporter`
- `get_alerts`
- `get_verdict_distribution`
- `get_phase_distribution`
- `top_jurisdictions`
- `newsroom_stats`
- `list_evidence_kinds`
- `get_verdict_thresholds`

## Build

```bash
cd frontend
npm install
npm run build
```

## Tests

```bash
genvm-lint check press-freedom.py --json
pytest tests/direct -q
cd frontend && npm run build
```

Direct tests cover:

- UNCLEAR verdicts remain separate from confirmed public alerts.
- Appeals supersede prior alert and aggregate contributions.
- Wrong source hashes are rejected before AI adjudication.
- Duplicate or unregistered publishers cannot enter consensus.
- Every validator-agreed source record remains queryable by incident.
