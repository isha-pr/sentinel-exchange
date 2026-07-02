import { useEffect, useState } from "react";
import { dashboardApi } from "../api/client";
import { Card, Badge, EmptyState } from "../components/ui";
import "./AuditTrail.css";

export default function AuditTrail() {
  const [entries, setEntries] = useState([]);
  const [chainStatus, setChainStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dashboardApi
      .audit()
      .then((res) => {
        setEntries(res.data.entries);
        setChainStatus(res.data.chainStatus);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="page-loading">Loading audit trail...</div>;

  return (
    <div>
      <header className="page-header">
        <h1>Audit trail</h1>
        <p>Append-only, hash-chained record of every action on the network. Each entry cryptographically references the previous one.</p>
      </header>

      <Card className="chain-status-card">
        <div className="chain-status-row">
          <div>
            <div className="chain-status-label">Chain integrity</div>
            <div className="chain-status-detail">
              {chainStatus.totalEntries} entries verified, each linked to the previous via SHA-256 hash
            </div>
          </div>
          <Badge tone={chainStatus.valid ? "success" : "critical"}>
            {chainStatus.valid ? "Verified intact" : `Broken at entry ${chainStatus.brokenAtIndex}`}
          </Badge>
        </div>
      </Card>

      {entries.length === 0 ? (
        <Card><EmptyState title="No audit entries yet" body="Actions across the network will appear here as they happen." /></Card>
      ) : (
        <div className="audit-list">
          {entries.map((e) => (
            <Card key={e._id} className="audit-row">
              <div className="audit-row-top">
                <span className="audit-action">{formatAction(e.action)}</span>
                <span className="audit-time">{new Date(e.createdAt).toLocaleString()}</span>
              </div>
              <div className="audit-meta">
                <span className="audit-actor">{e.actor}</span>
                <span className="audit-entity">{e.entityType} &middot; {e.entityId}</span>
              </div>
              {Object.keys(e.details || {}).length > 0 && (
                <div className="audit-details">
                  {Object.entries(e.details).map(([k, v]) => (
                    <span key={k} className="detail-chip"><strong>{k}:</strong> {String(v)}</span>
                  ))}
                </div>
              )}
              <div className="audit-hash">
                <span className="hash-label">hash</span>
                <code>{e.entryHash.slice(0, 16)}...</code>
                <span className="hash-label">prev</span>
                <code>{e.previousHash === "GENESIS" ? "GENESIS" : `${e.previousHash.slice(0, 16)}...`}</code>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function formatAction(action) {
  return action.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
