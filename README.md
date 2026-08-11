# PressFreedom - Desk Log

On-chain press-freedom incident desk powered by GenLayer.

Live: https://w4llkeer.github.io/press-freedom/
App route: https://w4llkeer.github.io/press-freedom/app/

A reporter files an alleged violation against a media outlet in a jurisdiction. The report must point to retrievable source material with a SHA-256 digest. GenLayer validators fetch that source, verify the digest, count distinct corroborating items, and store the verdict on-chain.

## Desk overview

| detail | value |
|---|---|
| station | WORLD MONITOR |
| contract | `0x8e8883A078A168C3a935475402Cb3888a6bEDE66` |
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

Opens a new incident in `FILED` phase and returns the incident id. `evidence_bundle` is a JSON manifest, not free-form evidence text:

```json
{
  "source_url": "https://example.org/verified-source.txt",
  "source_sha256": "64 lowercase hex characters",
  "summary": "Short reporter summary of what the source supports",
  "kind": "NEWS_REPORT",
  "authority": "source publisher or authority"
}
```

### `investigate(incident_id)`

Runs GenLayer validator consensus over the authenticated source path. Validators fetch `source_url`, verify `source_sha256`, then count distinct independent corroborating items and classify each evidence kind.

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
