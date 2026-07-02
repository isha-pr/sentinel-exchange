import { useEffect, useState } from "react";
import { matchesApi } from "../api/client";
import { Card, Badge, Button, Field, EmptyState } from "../components/ui";
import "./MatchReview.css";

export default function MatchReview() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [verifyForm, setVerifyForm] = useState({ pharmacistName: "", confirmedLotNumber: "", confirmedExpiryDate: "" });
  const [actionError, setActionError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    try {
      const res = await matchesApi.list();
      setMatches(res.data.matches);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function openMatch(match) {
    setSelected(match);
    setVerifyForm({
      pharmacistName: "",
      confirmedLotNumber: match.surplusSignal.lotNumber || "",
      confirmedExpiryDate: match.surplusSignal.expiryDate ? match.surplusSignal.expiryDate.slice(0, 10) : "",
    });
    setActionError(null);
  }

  async function handleVerify() {
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await matchesApi.verify(selected._id, verifyForm);
      setSelected(res.data.match);
      await load();
    } catch (err) {
      setActionError(err.response?.data?.error || err.message);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleReject() {
    setActionLoading(true);
    try {
      await matchesApi.reject(selected._id, { pharmacistName: verifyForm.pharmacistName, reason: "Rejected during review" });
      setSelected(null);
      await load();
    } catch (err) {
      setActionError(err.response?.data?.error || err.message);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleTransfer() {
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await matchesApi.transfer(selected._id, { pharmacistName: verifyForm.pharmacistName });
      setSelected(null);
      await load();
      alert(`Transfer executed: ${res.data.transfer.transferReference}`);
    } catch (err) {
      setActionError(err.response?.data?.error || err.message);
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) return <div className="page-loading">Loading matches...</div>;

  return (
    <div>
      <header className="page-header">
        <h1>Match review</h1>
        <p>Pharmacist verification workflow — every transfer requires independent lot and expiry confirmation.</p>
      </header>

      <div className="match-grid">
        <div className="match-list">
          {matches.length === 0 ? (
            <Card><EmptyState title="No matches yet" body="Report a shortage signal to trigger the matching engine." /></Card>
          ) : (
            matches.map((m) => (
              <Card
                key={m._id}
                className={`match-card ${selected?._id === m._id ? "match-card-active" : ""}`}
                onClick={() => openMatch(m)}
              >
                <div className="match-card-top">
                  <div className="match-card-title">{m.shortageSignal.medicineName}</div>
                  <Badge tone="navy">{m.score}/100</Badge>
                </div>
                <div className="match-card-route">
                  {m.hospitalA.name} <span className="arrow">&larr;</span> {m.hospitalB.name}
                </div>
                <div className="match-card-meta">
                  <StatusBadge status={m.status} />
                  {m.anomalyFlags.length > 0 && <Badge tone="elevated">{m.anomalyFlags.length} flag{m.anomalyFlags.length > 1 ? "s" : ""}</Badge>}
                </div>
              </Card>
            ))
          )}
        </div>

        <div className="match-detail">
          {!selected ? (
            <Card className="detail-placeholder">
              <EmptyState title="Select a match" body="Choose a proposed match from the list to review its scoring and run verification." />
            </Card>
          ) : (
            <Card>
              <div className="detail-header">
                <h2>{selected.shortageSignal.medicineName}</h2>
                <StatusBadge status={selected.status} />
              </div>

              <div className="detail-section">
                <div className="detail-section-label">Score breakdown</div>
                <ScoreBar label="Medicine match" value={selected.scoreBreakdown.medicineMatch} />
                <ScoreBar label="Expiry window" value={selected.scoreBreakdown.expiryWindowScore} />
                <ScoreBar label="Distance" value={selected.scoreBreakdown.distanceScore} sub={`${selected.distanceKm}km`} />
                <ScoreBar label="Urgency" value={selected.scoreBreakdown.urgencyScore} />
                <ScoreBar label="Quantity fit" value={selected.scoreBreakdown.quantityFitScore} />
              </div>

              {selected.anomalyFlags.length > 0 && (
                <div className="detail-section">
                  <div className="detail-section-label">Anomaly flags</div>
                  {selected.anomalyFlags.map((f, i) => (
                    <div key={i} className="anomaly-flag">{f}</div>
                  ))}
                </div>
              )}

              <div className="detail-section">
                <div className="detail-section-label">Signal details</div>
                <div className="detail-row"><span>Shortage at</span><strong>{selected.hospitalA.name}</strong></div>
                <div className="detail-row"><span>Surplus at</span><strong>{selected.hospitalB.name}</strong></div>
                <div className="detail-row"><span>Quantity needed</span><strong>{selected.shortageSignal.quantity} {selected.shortageSignal.unit}</strong></div>
                <div className="detail-row"><span>Quantity available</span><strong>{selected.surplusSignal.quantity} {selected.surplusSignal.unit}</strong></div>
                <div className="detail-row"><span>Lot number on record</span><strong>{selected.surplusSignal.lotNumber || "—"}</strong></div>
                <div className="detail-row"><span>Expiry on record</span><strong>{selected.surplusSignal.expiryDate ? new Date(selected.surplusSignal.expiryDate).toLocaleDateString() : "—"}</strong></div>
              </div>

              {selected.status === "proposed" && (
                <div className="detail-section verify-form">
                  <div className="detail-section-label">Pharmacist verification</div>
                  <Field label="Pharmacist name">
                    <input
                      type="text"
                      value={verifyForm.pharmacistName}
                      onChange={(e) => setVerifyForm((f) => ({ ...f, pharmacistName: e.target.value }))}
                    />
                  </Field>
                  <Field label="Confirm lot number" hint="Independently confirmed against the physical stock, not auto-filled from trust.">
                    <input
                      type="text"
                      value={verifyForm.confirmedLotNumber}
                      onChange={(e) => setVerifyForm((f) => ({ ...f, confirmedLotNumber: e.target.value }))}
                    />
                  </Field>
                  <Field label="Confirm expiry date">
                    <input
                      type="date"
                      value={verifyForm.confirmedExpiryDate}
                      onChange={(e) => setVerifyForm((f) => ({ ...f, confirmedExpiryDate: e.target.value }))}
                    />
                  </Field>

                  {actionError && <div className="form-error">{actionError}</div>}

                  <div className="action-row">
                    <Button onClick={handleVerify} disabled={actionLoading || !verifyForm.pharmacistName}>
                      Verify match
                    </Button>
                    <Button variant="danger" onClick={handleReject} disabled={actionLoading}>
                      Reject
                    </Button>
                  </div>
                </div>
              )}

              {selected.status === "verified" && (
                <div className="detail-section">
                  {actionError && <div className="form-error">{actionError}</div>}
                  <Button onClick={handleTransfer} disabled={actionLoading}>
                    Execute transfer
                  </Button>
                </div>
              )}

              {selected.status === "transferred" && (
                <div className="detail-section">
                  <Badge tone="success">Transfer completed</Badge>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const tones = {
    proposed: "elevated",
    pharmacist_review: "elevated",
    verified: "default",
    transferred: "success",
    rejected: "critical",
  };
  return <Badge tone={tones[status] || "default"}>{status.replace("_", " ")}</Badge>;
}

function ScoreBar({ label, value, sub }) {
  return (
    <div className="score-bar-row">
      <div className="score-bar-label">
        {label} {sub && <span className="score-bar-sub">({sub})</span>}
      </div>
      <div className="score-bar-track">
        <div className="score-bar-fill" style={{ width: `${value}%` }} />
      </div>
      <div className="score-bar-value">{value}</div>
    </div>
  );
}
