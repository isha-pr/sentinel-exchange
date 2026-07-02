import { useEffect, useState } from "react";
import { hospitalsApi, signalsApi } from "../api/client";
import { Card, Field, Button, Badge } from "../components/ui";
import "./ReportSignal.css";

export default function ReportSignal() {
  const [hospitals, setHospitals] = useState([]);
  const [form, setForm] = useState({
    hospitalId: "",
    type: "shortage",
    medicineName: "",
    quantity: "",
    unit: "units",
    lotNumber: "",
    expiryDate: "",
    notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    hospitalsApi.list().then((res) => setHospitals(res.data.hospitals)).catch(() => {});
  }, []);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const payload = { ...form, quantity: Number(form.quantity) };
      const res = await signalsApi.report(payload);
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <header className="page-header">
        <h1>Report a signal</h1>
        <p>Publish a shortage or surplus event. Raw inventory never leaves the hospital — only this standardized signal.</p>
      </header>

      <div className="report-grid">
        <Card>
          <form onSubmit={handleSubmit}>
            <Field label="Hospital">
              <select value={form.hospitalId} onChange={(e) => update("hospitalId", e.target.value)} required>
                <option value="">Select hospital...</option>
                {hospitals.map((h) => (
                  <option key={h._id} value={h._id}>{h.name} ({h.location.city})</option>
                ))}
              </select>
            </Field>

            <Field label="Signal type">
              <select value={form.type} onChange={(e) => update("type", e.target.value)}>
                <option value="shortage">Shortage</option>
                <option value="surplus">Surplus</option>
              </select>
            </Field>

            <Field label="Medicine name">
              <input
                type="text"
                value={form.medicineName}
                onChange={(e) => update("medicineName", e.target.value)}
                placeholder="e.g. Insulin (Human, 100IU/ml)"
                required
              />
            </Field>

            <div className="field-row">
              <Field label="Quantity">
                <input
                  type="number"
                  min="1"
                  value={form.quantity}
                  onChange={(e) => update("quantity", e.target.value)}
                  required
                />
              </Field>
              <Field label="Unit">
                <input
                  type="text"
                  value={form.unit}
                  onChange={(e) => update("unit", e.target.value)}
                  placeholder="vials, ampoules..."
                />
              </Field>
            </div>

            {form.type === "surplus" && (
              <div className="field-row">
                <Field label="Lot number">
                  <input type="text" value={form.lotNumber} onChange={(e) => update("lotNumber", e.target.value)} />
                </Field>
                <Field label="Expiry date">
                  <input type="date" value={form.expiryDate} onChange={(e) => update("expiryDate", e.target.value)} />
                </Field>
              </div>
            )}

            <Field
              label="Notes"
              hint="Free text — the urgency scoring engine reads this to set priority."
            >
              <textarea
                value={form.notes}
                onChange={(e) => update("notes", e.target.value)}
                placeholder="e.g. ICU patients on insulin, only 4 vials left, ward needs by tonight."
              />
            </Field>

            {error && <div className="form-error">{error}</div>}

            <Button type="submit" disabled={submitting}>
              {submitting ? "Submitting..." : `Report ${form.type}`}
            </Button>
          </form>
        </Card>

        <div className="result-panel">
          {!result && (
            <Card className="result-placeholder">
              <div className="placeholder-text">
                Submit a signal to see the AI urgency score and any matches the engine finds, live.
              </div>
            </Card>
          )}

          {result && (
            <>
              <Card>
                <div className="result-label">AI urgency analysis</div>
                <div className="urgency-score-row">
                  <div className="urgency-score-num">{result.urgency.score}<span>/10</span></div>
                  <Badge tone={result.urgency.label === "critical" ? "critical" : result.urgency.label === "elevated" ? "elevated" : "routine"}>
                    {result.urgency.label}
                  </Badge>
                </div>
                {result.urgency.matchedKeywords.length > 0 && (
                  <div className="keyword-tags">
                    {result.urgency.matchedKeywords.map((k, i) => (
                      <span key={i} className="keyword-tag">{k}</span>
                    ))}
                  </div>
                )}
                {result.signal.predictedStockoutDays != null && (
                  <div className="forecast-line">
                    Forecast: stock projected to run out in <strong>{result.signal.predictedStockoutDays} days</strong> ({result.signal.forecastConfidence} confidence)
                  </div>
                )}
              </Card>

              {result.matches.length > 0 && (
                <Card>
                  <div className="result-label">Matches found ({result.matches.length})</div>
                  <div className="match-mini-list">
                    {result.matches.map((m) => (
                      <div key={m._id} className="match-mini-row">
                        <span>Match score</span>
                        <strong>{m.score}/100</strong>
                        <span className="dim">&middot; {m.distanceKm}km away</span>
                      </div>
                    ))}
                  </div>
                  <div className="result-hint">Review and verify these in the Match Review tab.</div>
                </Card>
              )}

              {result.signal.type === "shortage" && result.matches.length === 0 && (
                <Card>
                  <div className="result-label">No matches yet</div>
                  <div className="placeholder-text">No compatible surplus signals are currently open for this medicine.</div>
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
