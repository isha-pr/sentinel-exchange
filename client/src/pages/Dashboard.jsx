import { useEffect, useState, useRef, useCallback } from "react";
import { dashboardApi } from "../api/client";
import { Card, StatCard, Badge, EmptyState } from "../components/ui";
import "./Dashboard.css";

const POLL_INTERVAL = 30000;

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [countdown, setCountdown] = useState(30);
  const intervalRef = useRef(null);
  const countdownRef = useRef(null);

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      const res = await dashboardApi.summary();
      setData(res.data);
      setLastUpdated(new Date());
      setError(null);
      setCountdown(30);
    } catch (err) {
      setError(err.response?.data?.error || err.message || "Failed to load dashboard");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
    intervalRef.current = setInterval(() => load(true), POLL_INTERVAL);
    countdownRef.current = setInterval(() => {
      setCountdown((c) => (c <= 1 ? 30 : c - 1));
    }, 1000);
    return () => {
      clearInterval(intervalRef.current);
      clearInterval(countdownRef.current);
    };
  }, [load]);

  function handleManualRefresh() {
    clearInterval(intervalRef.current);
    clearInterval(countdownRef.current);
    load(true);
    intervalRef.current = setInterval(() => load(true), POLL_INTERVAL);
    countdownRef.current = setInterval(() => {
      setCountdown((c) => (c <= 1 ? 30 : c - 1));
    }, 1000);
  }

  if (loading) return <div className="page-loading">Loading network status...</div>;

  if (error) {
    return (
      <Card>
        <EmptyState
          title="Could not connect to the API"
          body={`${error} — make sure the server is running on the configured VITE_API_URL.`}
        />
      </Card>
    );
  }

  const { summary, criticalShortages, anomalousMatches } = data;

  return (
    <div>
      <header className="page-header">
        <div className="page-header-top">
          <div>
            <h1>Network overview</h1>
            <p>Real-time coordination status across the hospital network.</p>
          </div>
          <div className="live-indicator">
            <div className={`live-dot ${refreshing ? "live-dot-pulse" : ""}`} />
            <span className="live-label">Live</span>
            <span className="live-countdown">· refreshes in {countdown}s</span>
            <button
              className="refresh-btn"
              onClick={handleManualRefresh}
              disabled={refreshing}
              title="Refresh now"
            >
              <i className={`ti ti-refresh ${refreshing ? "spin" : ""}`} aria-hidden="true" />
            </button>
          </div>
        </div>
        {lastUpdated && (
          <div className="last-updated">
            Last updated {lastUpdated.toLocaleTimeString()}
          </div>
        )}
      </header>

      <div className="stat-grid">
        <StatCard label="Open shortages" value={summary.openShortages} tone="red" />
        <StatCard label="Open surplus signals" value={summary.openSurplus} tone="teal" />
        <StatCard label="Pending matches" value={summary.pendingMatches} tone="amber" />
        <StatCard label="Completed transfers" value={summary.completedTransfers} tone="navy" />
        <StatCard label="Hospitals connected" value={summary.totalHospitals} />
        <StatCard label="Units redirected" value={summary.unitsRedirected} sub="lifetime total" />
      </div>

      <section className="section">
        <h2>Critical shortages</h2>
        <p className="section-sub">Ranked by AI urgency score, derived from shortage report notes.</p>
        {criticalShortages.length === 0 ? (
          <Card><EmptyState title="No critical shortages right now" body="All open shortages are routine or elevated priority." /></Card>
        ) : (
          <div className="list">
            {criticalShortages.map((s) => (
              <Card key={s._id} className="list-row">
                <div className="row-main">
                  <div className="row-title">{s.medicineName}</div>
                  <div className="row-sub">{s.hospital?.name} &middot; {s.quantity} {s.unit}</div>
                  {s.urgencyKeywords?.length > 0 && (
                    <div className="keyword-tags">
                      {s.urgencyKeywords.map((k, i) => (
                        <span key={i} className="keyword-tag">{k}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="row-meta">
                  <Badge tone="critical">urgency {s.urgencyScore}/10</Badge>
                  {s.predictedStockoutDays != null && (
                    <Badge tone="amber">~{s.predictedStockoutDays}d to stockout</Badge>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <h2>Anomaly flags</h2>
        <p className="section-sub">Matches flagged by the anomaly detection engine for compliance review.</p>
        {anomalousMatches.length === 0 ? (
          <Card><EmptyState title="No anomalies detected" body="All proposed matches fall within expected network patterns." /></Card>
        ) : (
          <div className="list">
            {anomalousMatches.map((m) => (
              <Card key={m._id} className="list-row">
                <div className="row-main">
                  <div className="row-title">{m.hospitalA?.name} &harr; {m.hospitalB?.name}</div>
                  <div className="flag-list">
                    {m.anomalyFlags.map((f, i) => (
                      <div key={i} className="flag-item">{f}</div>
                    ))}
                  </div>
                </div>
                <div className="row-meta">
                  <Badge tone="elevated">anomaly score {m.anomalyScore}</Badge>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
