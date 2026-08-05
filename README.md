# PressFreedom - Desk Log

On-chain press-freedom incident desk powered by GenLayer.

Live: https://w4llkeer.github.io/press-freedom/

A reporter files an alleged violation against a media outlet in a jurisdiction. A GenLayer validator panel inspects the evidence bundle, counts distinct corroborating items, and publishes the final verdict as an auditable public alert on GenLayer Bradbury.

## Desk overview

| detail | value |
|---|---|
| station | WORLD MONITOR |
| contract | `0x76B0fC19A273DD9756482AebE940a49bF3eEdD71` |
| chain | GenLayer Testnet Bradbury `4221` |
| source | `backend/press-freedom.py` |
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

Opens a new incident in `FILED` phase and returns the incident id.

### `investigate(incident_id)`

Runs GenLayer validator consensus over the evidence bundle. Validators count distinct independent corroborating items and classify each evidence kind.

### `screen(incident_id)`

Moves `INVESTIGATED -> SCREENED` and derives the verdict:

| items | verdict |
|---|---|
| `>= 3` | `CONFIRMED` |
| `1-2` | `UNCLEAR` |
| `0` | `UNSUBSTANTIATED` |

### `publish_alert(incident_id)`

Moves `SCREENED -> RESOLVED`, publishes the alert, and updates jurisdiction/outlet statistics.

### `appeal(incident_id, extra_evidence) -> u64`

Only the original reporter can appeal a resolved case. The contract resets the case to `APPEALED`, merges extra evidence, and requires another investigation.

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
