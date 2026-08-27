import { useEffect, useRef, useState } from "react";
import {
  fileIncident,
  investigate,
  screen as screenIncident,
  publishAlert,
  appeal,
  registerPublisher,
  getIncidentCard,
  getEvidence,
  newsroomStats,
  getVerdictThresholds,
  listIncidentsByReporter,
  getAlerts,
  getVerdictDistribution,
  getPhaseDistribution,
  topJurisdictions,
  listEvidenceKinds,
  PHASE,
  VERDICT,
  OUTCOME,
  type IncidentCard,
  type EvidenceItem,
  type Stats,
  type Thresholds,
} from "./contractService";
import { CONTRACT_ADDRESS, GENLAYER_CHAIN_ID, GENLAYER_EXPLORER_URL } from "./chain";
import { useStandardWallet } from "./wallet";

type Hex = `0x${string}`;
type Busy = null | "publisher" | "file" | "investigate" | "screen" | "publish" | "appeal" | "load";

interface WireAlert {
  seq: number;
  incidentId: number;
  verdict: string;
  outcome: string;
  severity: number;
  note: string;
}
interface WireJuris {
  jurisdiction: string;
  confirmed: number;
  incidents: number;
  score: number;
}
interface WireKind {
  kindId: number;
  name: string;
  weight: number;
}
interface WireMine {
  incidentId: number;
  jurisdiction: string;
  outlet: string;
  phase: string;
  verdict: string;
}

const VERDICT_ORDER = ["CONFIRMED", "UNCLEAR", "UNSUBSTANTIATED", "PENDING"] as const;
const PHASE_ORDER = ["FILED", "INVESTIGATED", "SCREENED", "RESOLVED", "APPEALED"] as const;

function WalletControl({
  address,
  connect,
  disconnect,
  isWrongNetwork,
  error,
}: {
  address?: Hex;
  connect: () => Promise<Hex | undefined>;
  disconnect: () => void;
  isWrongNetwork: boolean;
  error: string;
}) {
  return (
    <div className="wallet-stack">
      {!address ? (
        <button className="wbtn" onClick={connect} type="button">Connect Wallet</button>
      ) : isWrongNetwork ? (
        <button className="wbtn wbtn-warn" onClick={connect} type="button">Switch to Bradbury</button>
      ) : (
        <button className="wchip" onClick={disconnect} type="button" title="Disconnect locally">
          <span className="wdot" />{shortAddr(address)}
        </button>
      )}
      {error && <span className="wallet-error">{error}</span>}
    </div>
  );
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const CHANNELS = [
  "CH 01  regional newsroom watch",
  "CH 02  detained-reporter dockets",
  "CH 03  broadcast licence revocations",
  "CH 04  border press-card seizures",
  "CH 05  outlet shutdown notices",
  "CH 06  source-protection appeals",
  "CH 07  protest-coverage arrests",
  "CH 08  online censorship orders",
];

function VantaGlobe() {
  const vRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let fx: any;
    let alive = true;
    (async () => {
      try {
        const THREE: any = await import("three");
        const V: any = (await import("vanta/dist/vanta.birds.min")).default;
        if (!alive || !vRef.current) return;
        fx = V({
          el: vRef.current,
          THREE,
          mouseControls: true,
          touchControls: true,
          minHeight: 200,
          minWidth: 200,
          backgroundColor: 0x140a0b,
          color1: 0xe5484d,
          color2: 0xff8a8a,
          birdSize: 1.2,
          wingSpan: 24,
          speedLimit: 4,
          separation: 40,
          alignment: 30,
          cohesion: 30,
          quantity: 3,
        });
      } catch {
        /* globe is decorative; ink background remains if it fails */
      }
    })();
    return () => {
      alive = false;
      try { fx && fx.destroy(); } catch { /* noop */ }
    };
  }, []);
  return <div ref={vRef} className="globe" aria-hidden="true" />;
}

function errMsg(e: unknown): string {
  const m = (e as { message?: string })?.message;
  return (m ? String(m) : "The desk hit an error.").slice(0, 200);
}

function shortAddr(a: string): string {
  return a && a.length > 12 ? a.slice(0, 6) + "\u2026" + a.slice(-4) : a;
}

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function coerceCounts(r: Record<string, unknown> | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (r) for (const k of Object.keys(r)) out[k] = toNum(r[k]);
  return out;
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function evidenceManifest(
  sources: Array<{ publisherId: string; sourceUrl: string; sourceSha256: string }>,
  summary: string,
  kind = "NEWS_REPORT",
) {
  return JSON.stringify({
    summary: summary.trim(),
    sources: sources.map((source) => ({
      publisher_id: source.publisherId.trim().toLowerCase(),
      source_url: source.sourceUrl.trim(),
      source_sha256: source.sourceSha256.trim().toLowerCase(),
      summary: `${source.publisherId.trim()} independent source record`,
      kind,
    })),
  });
}

export function App() {
  const wallet = useStandardWallet();
  const addr = wallet.address;
  const isConnected = wallet.isConnected && !wallet.isWrongNetwork;

  const [jurisdiction, setJurisdiction] = useState("");
  const [outlet, setOutlet] = useState("");
  const [violation, setViolation] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceSha, setSourceSha] = useState("");
  const [publisherId, setPublisherId] = useState("");
  const [sourceUrl2, setSourceUrl2] = useState("");
  const [sourceSha2, setSourceSha2] = useState("");
  const [publisherId2, setPublisherId2] = useState("");
  const [bundle, setBundle] = useState("");
  const [sourceDraft, setSourceDraft] = useState("");
  const [sourceDraft2, setSourceDraft2] = useState("");
  const [registryPublisher, setRegistryPublisher] = useState("");
  const [registryHost, setRegistryHost] = useState("");
  const [extra, setExtra] = useState("");
  const [appealSourceUrl, setAppealSourceUrl] = useState("");
  const [appealSourceSha, setAppealSourceSha] = useState("");
  const [appealPublisher, setAppealPublisher] = useState("");
  const [appealSourceUrl2, setAppealSourceUrl2] = useState("");
  const [appealSourceSha2, setAppealSourceSha2] = useState("");
  const [appealPublisher2, setAppealPublisher2] = useState("");
  const [trackId, setTrackId] = useState("0");

  const [card, setCard] = useState<IncidentCard | null>(null);
  const [evidence, setEvidence] = useState<EvidenceItem[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [thresholds, setThresholds] = useState<Thresholds | null>(null);

  const [alerts, setAlerts] = useState<WireAlert[]>([]);
  const [verdictDist, setVerdictDist] = useState<Record<string, number>>({});
  const [phaseDist, setPhaseDist] = useState<Record<string, number>>({});
  const [topJuris, setTopJuris] = useState<WireJuris[]>([]);
  const [evidenceKinds, setEvidenceKinds] = useState<WireKind[]>([]);
  const [myIncidents, setMyIncidents] = useState<WireMine[]>([]);

  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refreshStats() {
    try {
      const [s, t] = await Promise.all([newsroomStats(), getVerdictThresholds()]);
      setStats(s);
      setThresholds(t);
    } catch { /* keep last values */ }
  }
  useEffect(() => { refreshStats(); }, []);

  async function loadIncident(id: number) {
    const [c, e] = await Promise.all([getIncidentCard(id), getEvidence(id)]);
    setCard(c);
    setEvidence(e);
    return c;
  }

  async function onLoad() {
    const id = Number(trackId.trim());
    if (!Number.isInteger(id) || id < 0) { setError("Enter a valid incident id (0 or higher)."); return; }
    setBusy("load"); setError(""); setNotice("");
    try { await loadIncident(id); }
    catch (e) { setCard(null); setEvidence([]); setError(errMsg(e) || "Could not load that incident."); }
    finally { setBusy(null); }
  }

  async function onFile() {
    if (!addr) return;
    setBusy("file"); setError(""); setNotice("");
    try {
      const manifest = evidenceManifest([
        { publisherId, sourceUrl, sourceSha256: sourceSha },
        { publisherId: publisherId2, sourceUrl: sourceUrl2, sourceSha256: sourceSha2 },
      ], bundle, "NEWS_REPORT");
      await fileIncident(addr, jurisdiction.trim(), outlet.trim(), violation.trim(), manifest);
      const s = await newsroomStats();
      setStats(s);
      const newId = Math.max(0, s.nextIncidentId - 1);
      setTrackId(String(newId));
      await loadIncident(newId);
      await refreshStats();
      loadWire(addr);
      setNotice("Filed on-chain as incident #" + newId + ". Now run Investigate, then Screen.");
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(null); }
  }

  async function onRegisterPublisher() {
    if (!addr) return;
    setBusy("publisher"); setError(""); setNotice("");
    try {
      await registerPublisher(addr, registryPublisher.trim(), registryHost.trim());
      setNotice(`Publisher ${registryPublisher.trim()} registered for ${registryHost.trim()}.`);
      setRegistryPublisher(""); setRegistryHost("");
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(null); }
  }

  async function runStep(key: Busy, fn: (a: Hex, id: number) => Promise<string>) {
    if (!addr || !card) return;
    const id = card.incidentId;
    setBusy(key); setError(""); setNotice("");
    try {
      await fn(addr, id);
      await loadIncident(id);
      await refreshStats();
      loadWire(addr);
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(null); }
  }

  async function onAppeal() {
    if (!addr || !card) return;
    setBusy("appeal"); setError(""); setNotice("");
    try {
      const manifest = evidenceManifest([
        { publisherId: appealPublisher, sourceUrl: appealSourceUrl, sourceSha256: appealSourceSha },
        { publisherId: appealPublisher2, sourceUrl: appealSourceUrl2, sourceSha256: appealSourceSha2 },
      ], extra.trim(), "NEWS_REPORT");
      await appeal(addr, card.incidentId, manifest);
      setExtra("");
      setAppealSourceUrl("");
      setAppealSourceSha("");
      await loadIncident(card.incidentId);
      loadWire(addr);
      setNotice("Appeal opened. Run Investigate again under stricter scrutiny.");
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(null); }
  }

  async function loadWire(reporter?: Hex) {
    try {
      const [al, vd, pd, tj, ek] = await Promise.all([
        getAlerts(0, 12),
        getVerdictDistribution(),
        getPhaseDistribution(),
        topJurisdictions(5),
        listEvidenceKinds(),
      ]);
      setAlerts((Array.isArray(al) ? al : []).map((a: any): WireAlert => ({
        seq: toNum(a.seq),
        incidentId: toNum(a.incident_id),
        verdict: String(a.verdict ?? "PENDING"),
        outcome: String(a.outcome ?? "NONE"),
        severity: toNum(a.severity_total),
        note: String(a.note ?? ""),
      })));
      setVerdictDist(coerceCounts(vd));
      setPhaseDist(coerceCounts(pd));
      setTopJuris((Array.isArray(tj) ? tj : []).map((j: any): WireJuris => ({
        jurisdiction: String(j.jurisdiction ?? ""),
        confirmed: toNum(j.confirmed),
        incidents: toNum(j.incidents),
        score: toNum(j.score),
      })));
      setEvidenceKinds((Array.isArray(ek) ? ek : []).map((k: any): WireKind => ({
        kindId: toNum(k.kind_id),
        name: String(k.name ?? ""),
        weight: toNum(k.weight),
      })));
    } catch { /* keep last values */ }

    if (!reporter) { setMyIncidents([]); return; }
    try {
      const mine = await listIncidentsByReporter(reporter);
      setMyIncidents((Array.isArray(mine) ? mine : []).map((m: any): WireMine => ({
        incidentId: toNum(m.incident_id),
        jurisdiction: String(m.jurisdiction ?? ""),
        outlet: String(m.outlet ?? ""),
        phase: String(m.phase ?? ""),
        verdict: String(m.verdict ?? "PENDING"),
      })));
    } catch { /* keep last values */ }
  }
  useEffect(() => { loadWire(addr); }, [addr]);

  function inspect(id: number) {
    setTrackId(String(id));
    setError(""); setNotice("");
    setBusy("load");
    loadIncident(id)
      .catch((e) => { setCard(null); setEvidence([]); setError(errMsg(e)); })
      .finally(() => setBusy(null));
  }

  const canFile =
    !!isConnected &&
    !!jurisdiction.trim() &&
    !!outlet.trim() &&
    sourceUrl.trim().startsWith("https://") &&
    /^[a-fA-F0-9]{64}$/.test(sourceSha.trim()) &&
    publisherId.trim().length >= 3 &&
    sourceUrl2.trim().startsWith("https://") &&
    /^[a-fA-F0-9]{64}$/.test(sourceSha2.trim()) &&
    publisherId2.trim().length >= 3 &&
    publisherId.trim().toLowerCase() !== publisherId2.trim().toLowerCase() &&
    bundle.trim().length >= 8 &&
    !busy;
  const v = card?.verdict || "";
  const phase = card?.phase || "";
  const verdictMax = Math.max(1, ...VERDICT_ORDER.map((k) => toNum(verdictDist[k])));

  return (
    <div className="world">
      <VantaGlobe />
      <div className="scrim" aria-hidden="true" />

      <header className="topstrip">
        <span className="station">
          <span className="pulse" />
          WORLD MONITOR
          <em>press-freedom incident desk</em>
        </span>
        <WalletControl
          address={addr}
          connect={wallet.connect}
          disconnect={wallet.disconnect}
          isWrongNetwork={wallet.isWrongNetwork}
          error={wallet.error}
        />
      </header>

      <aside className="ticker" aria-hidden="true">
        <span className="ticker-cap">Channels under watch</span>
        <div className="ticker-rail">
          <ul>
            {CHANNELS.concat(CHANNELS).map((c, i) => (
              <li key={i}><span className="dot" />{c}</li>
            ))}
          </ul>
        </div>
        <span className="ticker-foot">
          {stats
            ? `${stats.nextIncidentId} filed . ${stats.confirmedCount} confirmed . ${stats.flaggedCount} flagged`
            : "feeds open . nothing filed without a ruling"}
        </span>
      </aside>

      <main className="deck">
        <p className="overline">File a press-freedom violation. The desk rules it on-chain.</p>
        <p className="stage-line">
          Submit the jurisdiction, the outlet and an evidence bundle. A panel of GenLayer validators
          independently counts the distinct corroborating items; the count drives a verdict
          (confirmed / unclear / unsubstantiated) published as a public alert no one can quietly rewrite.
        </p>

        {/* stats strip */}
        <section className="pf-stats">
          <div className="pf-stat"><b>{stats ? stats.nextIncidentId : "-"}</b><span>Incidents filed</span></div>
          <div className="pf-stat"><b>{stats ? stats.screenedCount : "-"}</b><span>Screened</span></div>
          <div className="pf-stat"><b>{stats ? stats.confirmedCount : "-"}</b><span>Confirmed</span></div>
          <div className="pf-stat"><b>{stats ? stats.flaggedCount : "-"}</b><span>Flagged</span></div>
          <div className="pf-stat">
            <b>{thresholds ? `${thresholds.unclearFloor}/${thresholds.confirmedFloor}` : "-"}</b>
            <span>Unclear / confirmed floor</span>
          </div>
        </section>

        <section className="pf-track">
          <label>Publisher authority registry (manager)</label>
          <input value={registryPublisher} onChange={(e) => setRegistryPublisher(e.target.value)} placeholder="publisher-id" />
          <input value={registryHost} onChange={(e) => setRegistryHost(e.target.value)} placeholder="publisher.example" />
          <button className="wchip" type="button" onClick={onRegisterPublisher} disabled={!isConnected || !!busy || registryPublisher.trim().length < 3 || !registryHost.trim()}>
            {busy === "publisher" ? "Registering…" : "Register publisher"}
          </button>
        </section>

        {/* file form */}
        <form className="pf-file" onSubmit={(e) => { e.preventDefault(); if (canFile) onFile(); }}>
          <div className="pf-row">
            <div className="con-cell">
              <label htmlFor="pf-juris">Jurisdiction</label>
              <input id="pf-juris" value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} placeholder="e.g. Examplestan" />
            </div>
            <div className="con-cell">
              <label htmlFor="pf-outlet">Media outlet</label>
              <input id="pf-outlet" value={outlet} onChange={(e) => setOutlet(e.target.value)} placeholder="e.g. Daily Tribune" />
            </div>
            <div className="con-cell">
              <label htmlFor="pf-viol">Alleged violation</label>
              <input id="pf-viol" value={violation} onChange={(e) => setViolation(e.target.value)} placeholder="e.g. Journalist detained without charge" />
            </div>
          </div>
          <div className="pf-row">
            <div className="con-cell">
              <label htmlFor="pf-publisher">Publisher identity 1</label>
              <input id="pf-publisher" value={publisherId} onChange={(e) => setPublisherId(e.target.value)} placeholder="independent-newsroom" />
            </div>
            <div className="con-cell">
              <label htmlFor="pf-source">Evidence source URL 1</label>
              <input id="pf-source" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://example.org/verified-incident-report.txt" />
            </div>
            <div className="con-cell">
              <label htmlFor="pf-sha">Source SHA-256 1</label>
              <input id="pf-sha" value={sourceSha} onChange={(e) => setSourceSha(e.target.value)} placeholder="64 lowercase hex characters" />
            </div>
          </div>
          <div className="pf-row">
            <div className="con-cell">
              <label htmlFor="pf-publisher-2">Publisher identity 2</label>
              <input id="pf-publisher-2" value={publisherId2} onChange={(e) => setPublisherId2(e.target.value)} placeholder="independent-monitor" />
            </div>
            <div className="con-cell">
              <label htmlFor="pf-source-2">Evidence source URL 2</label>
              <input id="pf-source-2" value={sourceUrl2} onChange={(e) => setSourceUrl2(e.target.value)} placeholder="https://monitor.example/verified-record.txt" />
            </div>
            <div className="con-cell">
              <label htmlFor="pf-sha-2">Source SHA-256 2</label>
              <input id="pf-sha-2" value={sourceSha2} onChange={(e) => setSourceSha2(e.target.value)} placeholder="64 lowercase hex characters" />
            </div>
          </div>
          <div className="con-cell">
            <label htmlFor="pf-draft-2">Optional: paste source 2 text to compute SHA-256</label>
            <textarea id="pf-draft-2" rows={3} value={sourceDraft2} onChange={(e) => setSourceDraft2(e.target.value)} placeholder="Paste the exact second source text." />
            <button className="wchip" type="button" disabled={!sourceDraft2.trim()} onClick={async () => setSourceSha2(await sha256Hex(sourceDraft2))}>Hash source 2</button>
          </div>
          <div className="con-cell">
            <label htmlFor="pf-draft">Optional: paste source text to compute SHA-256 locally</label>
            <textarea
              id="pf-draft"
              rows={3}
              value={sourceDraft}
              onChange={(e) => setSourceDraft(e.target.value)}
              placeholder="Paste the exact retrievable source text here, then click Hash source."
            />
            <button
              className="wchip"
              type="button"
              disabled={!sourceDraft.trim()}
              onClick={async () => setSourceSha(await sha256Hex(sourceDraft))}
            >
              Hash source
            </button>
          </div>
          <div className="con-cell">
            <label htmlFor="pf-bundle">Reporter summary for the fetched source</label>
            <textarea
              id="pf-bundle"
              rows={3}
              value={bundle}
              onChange={(e) => setBundle(e.target.value)}
              placeholder="Short summary of what the authenticated source is supposed to corroborate."
            />
            <span className="pf-hint">Validators fetch both registered publisher sources separately, verify each SHA-256 and agree on every evidence record. Reporter prose alone is never accepted.</span>
          </div>
          <div className="con-go">
            <button className="run" type="submit" disabled={!canFile}>{busy === "file" ? "Filing\u2026" : "File incident"}</button>
            <span className="con-note">
              {isConnected
                ? <>Stamped to GenLayer Bradbury . {CONTRACT_ADDRESS.slice(0, 6) + "\u2026" + CONTRACT_ADDRESS.slice(-4)}</>
                : "Connect a wallet to file an incident"}
            </span>
          </div>
        </form>

        {/* inspect by id */}
        <section className="pf-track">
          <label htmlFor="pf-id">Track an incident</label>
          <input id="pf-id" value={trackId} onChange={(e) => setTrackId(e.target.value)} inputMode="numeric" placeholder="0" />
          <button className="wchip" type="button" onClick={onLoad} disabled={!!busy}>{busy === "load" ? "\u2026" : "Load"}</button>
        </section>

        {/* the record */}
        {card && (
          <div className={"record record-in s-" + v}>
            <div className="rec-head">
              <span className="rec-kicker">Incident #{card.incidentId} &middot; {phase} &middot; round {card.appealRound}</span>
              <span className={"verdict v-" + (v || "PENDING")}>{v || "PENDING"}</span>
            </div>
            <div className="rec-score">
              <b>{card.corroboratedEvidence}</b>
              <span>corroborating items &middot; {card.itemCount} stored &middot; severity {card.severityTotal} &middot; outcome {card.outcome || OUTCOME.NONE}</span>
            </div>
            <p className="pf-meta">{card.jurisdiction} &middot; <b>{card.outlet}</b> &middot; {card.violationLabel || "\u2014"} &middot; reporter {shortAddr(card.reporter)}</p>
            {card.rationale && <p className="rec-sum">{card.rationale}</p>}

            {evidence.length > 0 && (
              <ul className="pf-evi">
                {evidence.map((it) => (
                  <li key={it.itemId}><span className="pf-evi-kind">{it.kind}</span><span className="pf-evi-w">w{it.weight}</span><span className="pf-evi-note">{it.note}</span></li>
                ))}
              </ul>
            )}

            <div className="pf-actions">
              {!isConnected && <span className="con-note">Connect a wallet to act on this incident.</span>}
              {isConnected && (phase === PHASE.FILED || phase === PHASE.APPEALED) && (
                <button className="run" disabled={!!busy} onClick={() => runStep("investigate", investigate)}>
                  {busy === "investigate" ? "Validators counting\u2026" : "Investigate (AI panel)"}
                </button>
              )}
              {isConnected && phase === PHASE.INVESTIGATED && (
                <button className="run" disabled={!!busy} onClick={() => runStep("screen", screenIncident)}>
                  {busy === "screen" ? "Screening\u2026" : "Screen verdict"}
                </button>
              )}
              {isConnected && phase === PHASE.SCREENED && (
                <button className="run" disabled={!!busy} onClick={() => runStep("publish", publishAlert)}>
                  {busy === "publish" ? "Publishing\u2026" : "Publish alert"}
                </button>
              )}
              {isConnected && phase === PHASE.RESOLVED && (
                <div className="pf-appeal">
                  <span className="con-note">
                    {card.verdict === VERDICT.CONFIRMED ? "Confirmed & flagged." : card.verdict === VERDICT.UNSUBSTANTIATED ? "Cleared." : "Unclear, not a confirmed violation."} Appeal with a new verified source:
                  </span>
                  <input className="pf-appeal-in" value={appealPublisher} onChange={(e) => setAppealPublisher(e.target.value)} placeholder="appeal publisher 1" />
                  <input className="pf-appeal-in" value={appealSourceUrl} onChange={(e) => setAppealSourceUrl(e.target.value)} placeholder="https://example.org/appeal-source.txt" />
                  <input className="pf-appeal-in" value={appealSourceSha} onChange={(e) => setAppealSourceSha(e.target.value)} placeholder="appeal source SHA-256" />
                  <input className="pf-appeal-in" value={appealPublisher2} onChange={(e) => setAppealPublisher2(e.target.value)} placeholder="appeal publisher 2" />
                  <input className="pf-appeal-in" value={appealSourceUrl2} onChange={(e) => setAppealSourceUrl2(e.target.value)} placeholder="https://monitor.example/appeal-source.txt" />
                  <input className="pf-appeal-in" value={appealSourceSha2} onChange={(e) => setAppealSourceSha2(e.target.value)} placeholder="second appeal source SHA-256" />
                  <textarea className="pf-appeal-in" rows={2} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Summary of the additional retrievable evidence\u2026" />
                  <button
                    className="run"
                    disabled={!!busy || !extra.trim() || appealPublisher.trim().length < 3 || appealPublisher2.trim().length < 3 || !appealSourceUrl.trim().startsWith("https://") || !appealSourceUrl2.trim().startsWith("https://") || !/^[a-fA-F0-9]{64}$/.test(appealSourceSha.trim()) || !/^[a-fA-F0-9]{64}$/.test(appealSourceSha2.trim())}
                    onClick={onAppeal}
                  >
                    {busy === "appeal" ? "Appealing\u2026" : "Appeal"}
                  </button>
                </div>
              )}
            </div>

            {error && <p className="rec-err">{error}</p>}
            {notice && <p className="con-note">{notice}</p>}
          </div>
        )}
        {!card && error && <div className="record"><p className="rec-err">{error}</p></div>}
        {!card && notice && <div className="record"><p className="con-note">{notice}</p></div>}

        {/* watch wire: live read from the desk, rendered as monitor UI */}
        <section className="pf-wire" aria-label="Watch wire">
          <div className="pf-wire-head">
            <span className="ticker-cap">Watch wire</span>
            <span className="pf-wire-sub">live read from the incident desk &middot; auto-updated</span>
          </div>

          <div className="pf-wire-grid">
            <div className="pf-wire-feed">
              <span className="rec-kicker">Recent alerts</span>
              {alerts.length === 0 ? (
                <p className="pf-wire-empty">No alerts on the wire yet &mdash; file an incident and publish to light it up.</p>
              ) : (
                <ul className="pf-feed">
                  {alerts.map((a) => (
                    <li key={a.seq}>
                      <button type="button" className="pf-feed-row" disabled={!!busy} onClick={() => inspect(a.incidentId)}>
                        <span className="pf-feed-id">#{a.incidentId}</span>
                        <span className={"pf-feed-verdict v-" + a.verdict}>{a.verdict}</span>
                        <span className={"pf-feed-outcome o-" + a.outcome}>{a.outcome}</span>
                        <span className="pf-feed-note">{a.note || "\u2014"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pf-wire-dist">
              <span className="rec-kicker">Verdict distribution</span>
              <div className="pf-bars">
                {VERDICT_ORDER.map((label) => {
                  const val = toNum(verdictDist[label]);
                  const pct = Math.round((val / verdictMax) * 100);
                  return (
                    <div key={label} className="pf-bar-row">
                      <span className="pf-bar-label">{label}</span>
                      <span className="pf-bar-track"><span className={"pf-bar-fill bf2-" + label} style={{ width: pct + "%" }} /></span>
                      <span className="pf-bar-val">{val}</span>
                    </div>
                  );
                })}
              </div>
              <div className="pf-phase">
                <span className="rec-kicker">Phase mix</span>
                <div className="pf-phase-row">
                  {PHASE_ORDER.map((p) => (
                    <span key={p} className="pf-phase-chip"><b>{toNum(phaseDist[p])}</b>{p}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="pf-wire-grid">
            <div className="pf-wire-rank">
              <span className="rec-kicker">Top jurisdictions</span>
              {topJuris.length === 0 ? (
                <p className="pf-wire-empty">No jurisdictions on the board yet.</p>
              ) : (
                <ol className="pf-rank">
                  {topJuris.map((j, i) => (
                    <li key={j.jurisdiction + "-" + i} className="pf-rank-row">
                      <span className="pf-rank-no">{i + 1}</span>
                      <span className="pf-rank-name">{j.jurisdiction || "\u2014"}</span>
                      <span className="pf-rank-meta">{j.confirmed} confirmed &middot; {j.incidents} filed</span>
                      <span className="pf-rank-score">{j.score}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="pf-wire-kinds">
              <span className="rec-kicker">Evidence kinds &amp; weight</span>
              <div className="pf-kinds">
                {evidenceKinds.map((k) => (
                  <span key={k.kindId} className="pf-kind"><span className="pf-kind-name">{k.name}</span><span className="pf-kind-w">w{k.weight}</span></span>
                ))}
              </div>
            </div>
          </div>

          {isConnected && myIncidents.length > 0 && (
            <div className="pf-wire-mine">
              <span className="rec-kicker">My incidents</span>
              <ul className="pf-mine">
                {myIncidents.map((m) => (
                  <li key={m.incidentId}>
                    <button type="button" className="pf-mine-row" disabled={!!busy} onClick={() => inspect(m.incidentId)}>
                      <span className="pf-feed-id">#{m.incidentId}</span>
                      <span className="pf-mine-juris">{m.jurisdiction || "\u2014"} &middot; {m.outlet || "\u2014"}</span>
                      <span className="pf-mine-phase">{m.phase}</span>
                      <span className={"pf-feed-verdict v-" + m.verdict}>{m.verdict}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <footer className="pf-foot">
          <a className="pf-link" href={GENLAYER_EXPLORER_URL + "/address/" + CONTRACT_ADDRESS} target="_blank" rel="noreferrer">
            {CONTRACT_ADDRESS}
          </a>
          <span> &middot; GenLayer Bradbury &middot; chain {GENLAYER_CHAIN_ID}</span>
        </footer>
      </main>
    </div>
  );
}
