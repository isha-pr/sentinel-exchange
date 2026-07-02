# Sentinel Exchange — Security & Compliance Framework
### Organized against HIPAA Security Rule safeguard categories, OWASP Top 10 (2025), and OWASP API Security Top 10

This is structured the way a real healthcare data platform's security documentation is structured —
not a loose list, but mapped against the actual frameworks an auditor, a hospital IT department,
or a technical judge would check against. Items are grouped into the three HIPAA safeguard
categories (Administrative, Physical, Technical), plus an API-specific section since Sentinel
Exchange is fundamentally an API-driven coordination layer between hospital systems.

---

## I. Technical Safeguards

These map to HIPAA's Technical Safeguards standard (45 CFR §164.312): access control, audit
controls, integrity, person/entity authentication, and transmission security — the same five
pillars HHS requires for any system touching electronic protected health information.

### 1. Access control & authentication
- API key hashing at rest — keys are never stored in plaintext; only a one-way hash is persisted, the raw key is shown once at registration and cannot be retrieved again, only rotated
- Unique identifier per accessing entity — every hospital, every individual user (pharmacist, admin) within a hospital account has a distinct identifier for traceability, satisfying HIPAA's "assign a unique user identifier" requirement
- Role-based access control (RBAC) within each hospital account — a pharmacist verifying transfers has different permissions than an admin configuring the integration; principle of least privilege applied per role
- Automatic session timeout / token expiry — idle sessions and API tokens expire and require re-authentication, closing the "forgot to log off" exposure window HIPAA explicitly calls out
- Multi-factor authentication for any human-facing login (pharmacist portal, hospital admin dashboard) — not just a password
- Emergency access procedure — a documented break-glass mechanism for accessing the system during a genuine emergency, logged and reviewed after the fact, as HIPAA requires

### 2. Authorization & object-level access control
- Broken Object Level Authorization (BOLA) prevention — the single most common real-world API breach pattern (OWASP API Security #1). Every request that references a specific signal, match, or transfer ID must verify the requesting hospital actually owns or is a party to that object, not just that the ID exists
- Strict tenant isolation at the database query layer, not just application logic — a hospital's API key is scoped so it is structurally incapable of querying another hospital's raw inventory data, enforced by the data layer itself rather than relying on every developer remembering to add a filter
- Anonymized search results until match confirmation — a hospital searching the network sees distance and quantity bands, never the matched hospital's identity, until both pharmacists have independently verified the match
- No broadcast of raw inventory — only derived shortage/surplus signals ever leave a hospital's private data boundary; full stock levels, supplier pricing, and unrelated inventory are never visible to any other hospital

### 3. Data integrity
- Tamper-evident, hash-chained audit log — every action (signal reported, match proposed, verification performed, transfer executed) is logged with a SHA-256 hash that incorporates the previous entry's hash, so retroactive editing of any single entry breaks the chain and is detectable
- Digital signatures on audit entries — beyond hash-chaining (which proves entries weren't edited after the fact), each entry is signed with the server's private key so the chain can also prove entries weren't fabricated by someone with direct database access who bypassed the application layer entirely
- Independent pharmacist verification before transfer — lot number and expiry date must be independently re-confirmed by a human against physical stock before any transfer executes; the system never trusts its own prior data blindly, which is both a clinical safety control and a data integrity control
- Append-only audit collection — enforced at the schema level so update or delete operations on audit records are rejected outright, not just discouraged by convention

### 4. Transmission security
- TLS-only transport — every API call, hospital-to-Sentinel and frontend-to-backend, runs over HTTPS exclusively; plain HTTP requests are rejected, not silently upgraded
- HMAC request signing on the inbound FHIR webhook — each automated stock-update push from a hospital's system is signed with a per-hospital secret and verified before any data is accepted, preventing a stolen or guessed webhook URL from being used to inject fake stock data or manipulate the matching engine with spoofed signals
- Field-level encryption at rest for raw FHIR ingestion data — the full inventory feed sitting in each hospital's private data store is encrypted, not merely access-controlled, so even a compromised application server or an internal database administrator cannot read raw stock data without a decryption key scoped specifically to that hospital

### 5. Audit controls & monitoring
- Every search query logged, not just every completed match — repeated searches for high-value or scarce medicines by the same hospital are visible in the audit trail, surfacing potential competitive-intelligence fishing rather than only catching it after a transfer occurs
- Security logging and alerting, not just logging — per OWASP's 2025 update to this category (renamed from "Logging and Monitoring" to "Logging & Alerting" specifically because logs with no alerting are of minimal incident-response value), suspicious patterns (repeated failed auth, anomalous query volume, off-hours bulk access) trigger an active alert, not just a record that could be reviewed later

---

## II. Administrative Safeguards

HIPAA's Administrative Safeguards (45 CFR §164.308) concern policy, process, and the assignment
of responsibility — the parts of security that are organizational rather than purely technical.

- Designated security and privacy ownership — a named role responsible for the platform's security posture, not an implicit assumption that "the developers handle it"
- Per-hospital data sharing consent record — each hospital can see exactly which categories of data leave its system (signal type, medicine name, quantity band, urgency tier) and explicitly consents to that scope at onboarding, with the ability to review and revoke
- Minimum necessary principle — the platform is architected so it is structurally incapable of receiving more than the minimum data needed for matching; the signal schema has no field that could carry a patient name, MRN, date of birth, or other identifiable information, so a careless integration on the hospital's side cannot accidentally leak patient-level data into the shared matching pool
- Business associate-style data agreements — formal terms with each onboarded hospital covering data use, retention, breach notification timelines, and liability, mirroring how HIPAA requires Business Associate Agreements between covered entities and any vendor touching their data
- Documented data retention and residency policy — explicit, stated limits (for example: raw inventory feeds retained 90 days, audit logs retained 7 years per typical healthcare record-retention norms, all data hosted in-region) rather than indefinite, undocumented retention
- Incident response and breach notification plan — a defined sequence for what happens if a breach is suspected: containment steps, who is notified, what timeline, mirroring HIPAA's Breach Notification Rule structure
- Periodic access review — hospital accounts and individual user permissions are reviewed on a recurring cadence, not granted once and forgotten
- Vendor and dependency risk awareness — third-party packages and services the platform depends on are tracked and reviewed, since a compromise anywhere in the supply chain becomes a compromise of the whole platform (see Section IV)

---

## III. Physical Safeguards

HIPAA's Physical Safeguards (45 CFR §164.310) concern the actual infrastructure the data lives on.
For a cloud-deployed SaaS platform like Sentinel Exchange, this translates to infrastructure-provider
diligence rather than a literal server room, but the obligation doesn't disappear just because the
hardware is rented.

- Cloud infrastructure with documented compliance posture — hosting on infrastructure (AWS, Azure, GCP, or a healthcare-specific cloud provider) that itself maintains HIPAA-eligible or equivalent regional compliance certifications, with a signed agreement covering shared responsibility
- Workstation and device security policy for any staff accessing the system administratively — applies even to a small founding team, since a compromised laptop with standing database access is a real exposure path
- Secure decommissioning of data and media — when a hospital offboards or test/demo data is retired, it is securely deleted rather than left in a deprovisioned-but-still-readable state

---

## IV. API & Application Security
### Mapped against OWASP API Security Top 10 and OWASP Top 10 (2025)

Sentinel Exchange is, structurally, an API platform first — hospitals integrate via API, the
matching engine is API-driven, and the frontend is just one client of that same API surface. This
makes the OWASP API Security Top 10 directly applicable, not just generic web security advice.

- **Broken Object Level Authorization (BOLA)** — the #1 most common real-world API breach pattern; addressed above in Section I.2, called out separately here because of how frequently it is the actual root cause behind headline API breaches
- **Broken authentication** — strong authentication (not basic API keys alone for anything sensitive), addressed via hashed keys, RBAC, and MFA as described above
- **Broken access control**, OWASP's #1 overall risk in the 2025 edition, found in an average of 3.73% of tested applications — covered by the tenant isolation and object-level checks above, treated as the single highest-priority category to get right, consistent with where the data says real breaches actually happen
- **Security misconfiguration** — OWASP's #2 risk in 2025, having risen from #5 in 2021. No public storage buckets, no default credentials left active, no overly permissive cloud IAM roles, no exposed admin consoles or debug endpoints in production. Every deployment goes through a configuration checklist before going live, since misconfiguration is now empirically more prevalent than most coding-level vulnerabilities
- **Excessive data exposure** — API responses return only the fields the requesting party is entitled to see (for example, a search result for available medicine returns distance and quantity band, not the full hospital record), rather than returning a full database object and relying on the frontend to hide fields
- **Lack of resources & rate limiting** — every public endpoint (registration, signal reporting, search, match verification) is rate-limited, preventing both denial-of-service and a more subtle attack specific to this platform: flooding the matching engine with fabricated shortage signals to manipulate urgency rankings or crowd out real signals
- **Injection and input validation** — every input field is validated and sanitized at the schema boundary. This matters more than usual on the free-text "notes" field that feeds the AI urgency scorer: that field is the most direct "untrusted input touches an algorithm" surface in the system, and without length limits and sanitization it is also an adversarial-AI attack surface — someone could stuff a routine surplus report with crisis-sounding keywords to artificially inflate its priority and jump the matching queue
- **Software or data integrity failures** — OWASP's #8 category in 2025, focused on trust boundaries and artifact verification beneath the supply-chain layer; addressed by the signed, hash-chained audit log described in Section I.3, which exists specifically to prove data wasn't altered outside the application's own logic
- **Mishandling of exceptional conditions** — new in OWASP's 2025 list. Error states (a failed match, a malformed FHIR payload, a webhook signature mismatch) fail closed and return generic, non-revealing error messages rather than leaking stack traces, internal paths, or implementation details that help an attacker map the system
- **Security logging & alerting failures** — OWASP's #9 category, specifically renamed in 2025 to emphasize that logging without alerting provides little real protection; addressed in Section I.5

---

## V. Software Supply Chain Security

Newly elevated in OWASP's 2025 Top 10 as one of the most urgent modern risk categories, reflecting
a real shift in how breaches actually originate — increasingly through compromised dependencies
rather than custom application code.

- Automated dependency scanning (`npm audit`, or an equivalent tool such as Snyk or Dependabot) integrated into the build process, not run manually and occasionally
- Pinned, reviewed dependency versions rather than always-latest installs, so an upstream package compromise doesn't propagate into the platform automatically on the next install
- No secrets committed to source control — `.env` files are gitignored as a baseline, and in a production deployment, secrets live in a dedicated secrets manager (AWS Secrets Manager, Doppler, or equivalent) rather than as plaintext environment files sitting on a server
- Verification of build and deployment pipeline integrity — the CI/CD process itself is a trust boundary; a compromised pipeline is equivalent to compromising the application directly

---

## How this maps to what's already built vs. roadmap

Being direct about this distinction is itself a credibility signal — claiming everything is
"done" when it isn't is a bigger red flag to an experienced judge or technical reviewer than an
honest, prioritized list.

**Already implemented in the current MVP:**
- Hash-chained, append-only audit trail (Section I.3)
- Independent pharmacist verification before any transfer executes (Section I.3)
- Tenant-scoped data model — signals, matches, and transfers are structurally tied to specific hospital IDs (Section I.2, foundational layer)
- Minimum necessary data design — the signal schema has no field capable of carrying patient-identifiable data (Section II)

**Near-term build priority (cheapest to implement, highest demo and credibility value):**
- API key hashing at rest (currently stored in plaintext in the MVP — flagged honestly as the top item to fix before any real hospital pilot)
- HMAC signing on the inbound webhook endpoint
- Digital signatures layered onto the existing hash chain
- Input sanitization and length limits on the free-text urgency-scoring field
- Rate limiting on all public endpoints

**Documented roadmap, not yet built:**
- Field-level encryption at rest for raw FHIR ingestion data
- Full RBAC within hospital accounts
- MFA on human-facing logins
- Formal data retention policy enforcement (automated deletion, not just a stated policy)
- Business associate-style agreements with onboarded hospitals
- Automated dependency scanning in CI/CD

---

*This framework is intentionally structured against named, citable standards (HIPAA Security Rule,
OWASP Top 10 2025, OWASP API Security Top 10) rather than an ad hoc list, so that any claim in it
can be traced back to a real source if a judge, technical panelist, or hospital IT reviewer asks
"says who?"*
