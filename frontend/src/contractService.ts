import { createClient, createAccount } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { TransactionStatus } from "genlayer-js/types";
import { CONTRACT_ADDRESS, GENLAYER_NETWORK } from "./chain";

type Hex = `0x${string}`;
const ADDR = CONTRACT_ADDRESS as Hex;
const TIMEOUT_MS = 300_000;

export const PHASE = {
  FILED: "FILED",
  INVESTIGATED: "INVESTIGATED",
  SCREENED: "SCREENED",
  RESOLVED: "RESOLVED",
  APPEALED: "APPEALED",
} as const;

export const VERDICT = {
  PENDING: "PENDING",
  CONFIRMED: "CONFIRMED",
  UNCLEAR: "UNCLEAR",
  UNSUBSTANTIATED: "UNSUBSTANTIATED",
} as const;

export const OUTCOME = {
  NONE: "NONE",
  FLAGGED: "FLAGGED",
  CLEARED: "CLEARED",
  UNCLEAR: "UNCLEAR",
} as const;

export interface IncidentCard {
  incidentId: number;
  reporter: string;
  jurisdiction: string;
  outlet: string;
  violationLabel: string;
  evidenceHash: string;
  phase: string;
  verdict: string;
  outcome: string;
  corroboratedEvidence: number;
  severityTotal: number;
  itemCount: number;
  appealRound: number;
  rationale: string;
  filedSeq: number;
  investigatedSeq: number;
  screenedSeq: number;
  resolvedSeq: number;
}

export interface EvidenceItem {
  itemId: number;
  kind: string;
  weight: number;
  note: string;
  appealRound: number;
  detectedSeq: number;
}

export interface Stats {
  nextIncidentId: number;
  nextEvidenceId: number;
  nextSeq: number;
  screenedCount: number;
  confirmedCount: number;
  flaggedCount: number;
}

export interface Thresholds {
  confirmedFloor: number;
  unclearFloor: number;
  evidenceTolerance: number;
  maxEvidence: number;
  appealCap: number;
  recidivistAt: number;
}

// --- clients --------------------------------------------------------------

let _read: ReturnType<typeof createClient> | null = null;
function readClient() {
  if (!_read) _read = createClient({ chain: studionet, account: createAccount() });
  return _read;
}

function writeClient(account: Hex) {
  return createClient({ chain: studionet, account });
}

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

async function readView(functionName: string, args: any[] = []): Promise<any> {
  return await readClient().readContract({ address: ADDR, functionName, args });
}

async function send(account: Hex, functionName: string, args: any[]): Promise<string> {
  const client = writeClient(account);
  await client.connect(GENLAYER_NETWORK);
  const hash = await client.writeContract({ address: ADDR, functionName, args, value: 0n });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Transaction timed out")), TIMEOUT_MS);
  });
  try {
    await Promise.race([
      client.waitForTransactionReceipt({
        hash,
        status: TransactionStatus.ACCEPTED,
        interval: 5000,
        retries: 60,
      }),
      timeout,
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
  return String(hash);
}

function toCard(r: Record<string, unknown>): IncidentCard {
  return {
    incidentId: num(r.incident_id),
    reporter: String(r.reporter ?? ""),
    jurisdiction: String(r.jurisdiction ?? ""),
    outlet: String(r.outlet ?? ""),
    violationLabel: String(r.violation_label ?? ""),
    evidenceHash: String(r.evidence_hash ?? ""),
    phase: String(r.phase ?? ""),
    verdict: String(r.verdict ?? ""),
    outcome: String(r.outcome ?? ""),
    corroboratedEvidence: num(r.corroborated_evidence),
    severityTotal: num(r.severity_total),
    itemCount: num(r.item_count),
    appealRound: num(r.appeal_round),
    rationale: String(r.rationale ?? ""),
    filedSeq: num(r.filed_seq),
    investigatedSeq: num(r.investigated_seq),
    screenedSeq: num(r.screened_seq),
    resolvedSeq: num(r.resolved_seq),
  };
}

// --- reads (all 14 views) -------------------------------------------------

export async function newsroomStats(): Promise<Stats> {
  const r = (await readView("newsroom_stats")) as Record<string, unknown>;
  return {
    nextIncidentId: num(r.next_incident_id),
    nextEvidenceId: num(r.next_evidence_id),
    nextSeq: num(r.next_seq),
    screenedCount: num(r.screened_count),
    confirmedCount: num(r.confirmed_count),
    flaggedCount: num(r.flagged_count),
  };
}

export async function getVerdictThresholds(): Promise<Thresholds> {
  const r = (await readView("get_verdict_thresholds")) as Record<string, unknown>;
  return {
    confirmedFloor: num(r.confirmed_floor),
    unclearFloor: num(r.unclear_floor),
    evidenceTolerance: num(r.evidence_tolerance),
    maxEvidence: num(r.max_evidence),
    appealCap: num(r.appeal_cap),
    recidivistAt: num(r.recidivist_at),
  };
}

export async function getIncidentCard(id: number): Promise<IncidentCard> {
  return toCard((await readView("get_incident_card", [id])) as Record<string, unknown>);
}

export async function getIncident(id: number): Promise<any> {
  return await readView("get_incident", [id]);
}

export async function getEvidence(id: number): Promise<EvidenceItem[]> {
  const list = (await readView("get_evidence", [id])) as any[];
  return (Array.isArray(list) ? list : []).map((e) => ({
    itemId: num(e.item_id),
    kind: String(e.kind ?? ""),
    weight: num(e.weight),
    note: String(e.note ?? ""),
    appealRound: num(e.appeal_round),
    detectedSeq: num(e.detected_seq),
  }));
}

export async function getJurisdictionRoll(jurisdiction: string): Promise<any> {
  return await readView("get_jurisdiction_roll", [jurisdiction]);
}

export async function getOutletRoll(outlet: string): Promise<any> {
  return await readView("get_outlet_roll", [outlet]);
}

export async function listIncidentsByJurisdiction(jurisdiction: string, offset = 0, limit = 50): Promise<any[]> {
  const list = (await readView("list_incidents_by_jurisdiction", [jurisdiction, offset, limit])) as any[];
  return Array.isArray(list) ? list : [];
}

export async function listIncidentsByReporter(reporter: string): Promise<any[]> {
  const list = (await readView("list_incidents_by_reporter", [reporter])) as any[];
  return Array.isArray(list) ? list : [];
}

export async function getAlerts(offset = 0, limit = 50): Promise<any[]> {
  const list = (await readView("get_alerts", [offset, limit])) as any[];
  return Array.isArray(list) ? list : [];
}

export async function getVerdictDistribution(): Promise<Record<string, number>> {
  return ((await readView("get_verdict_distribution")) as Record<string, number>) ?? {};
}

export async function getPhaseDistribution(): Promise<Record<string, number>> {
  return ((await readView("get_phase_distribution")) as Record<string, number>) ?? {};
}

export async function topJurisdictions(limit = 5): Promise<any[]> {
  const list = (await readView("top_jurisdictions", [limit])) as any[];
  return Array.isArray(list) ? list : [];
}

export async function listEvidenceKinds(): Promise<any[]> {
  const list = (await readView("list_evidence_kinds")) as any[];
  return Array.isArray(list) ? list : [];
}

// --- writes ---------------------------------------------------------------

export function registerPublisher(account: Hex, publisherId: string, allowedHost: string): Promise<string> {
  return send(account, "register_publisher", [publisherId, allowedHost]);
}

export function fileIncident(
  account: Hex,
  jurisdiction: string,
  outlet: string,
  violationLabel: string,
  evidenceBundle: string
): Promise<string> {
  return send(account, "file_incident", [jurisdiction, outlet, violationLabel, evidenceBundle]);
}

export function investigate(account: Hex, id: number): Promise<string> {
  return send(account, "investigate", [id]);
}

export function screen(account: Hex, id: number): Promise<string> {
  return send(account, "screen", [id]);
}

export function publishAlert(account: Hex, id: number): Promise<string> {
  return send(account, "publish_alert", [id]);
}

export function appeal(account: Hex, id: number, extraEvidence: string): Promise<string> {
  return send(account, "appeal", [id, extraEvidence]);
}
