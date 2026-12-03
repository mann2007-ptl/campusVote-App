<div align="center">

# CampusVote

### Cryptographically Verifiable, Privacy-Preserving Mobile Student Election Platform

[![Release](https://img.shields.io/badge/Release-v2.1--eval-0F766E?style=for-the-badge)](https://github.com/mann2007-ptl/campusVote-App/releases/tag/v2.1-eval)
[![Expo SDK](https://img.shields.io/badge/Expo-SDK%2058-0F172A?style=for-the-badge&logo=expo)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-2563EB?style=for-the-badge&logo=react)](https://reactnative.dev)
[![Node.js](https://img.shields.io/badge/Express-Node.js-15803D?style=for-the-badge&logo=node.js)](https://nodejs.org)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-047857?style=for-the-badge&logo=mongodb)](https://www.mongodb.com)
[![ML Kit](https://img.shields.io/badge/Google%20ML%20Kit-3D%20Face%20ID-D97706?style=for-the-badge)](https://developers.google.com/ml-kit)
[![Crypto](https://img.shields.io/badge/Chaum%20RSA--2048-ECDSA%20P--256-4338CA?style=for-the-badge)](#cryptographic-security-architecture)

[**Research Paper PDF**](docs/CampusVote_Security_Evaluation_v2.1.pdf) &bull; [**Markdown Paper**](docs/PAPER_DRAFT_SECURITY_EVALUATION.md) &bull; [**Release `v2.1-eval`**](https://github.com/mann2007-ptl/campusVote-App/releases/tag/v2.1-eval) &bull; [**Security Benchmarks**](#adversarial-security-evaluation-v10-vs-v21) &bull; [**API Docs**](#complete-rest-api-reference)

</div>

---

## Table of Contents
1. [Executive Overview](#executive-overview)
2. [System & Cryptographic Architecture](#system--cryptographic-architecture)
3. [Mobile Application Screens & UX](#mobile-application-screens--ux)
4. [On-Device 3D Face ID & Liveness Detection](#on-device-3d-face-id--liveness-detection)
5. [Real-World Civic Governance & Institutional Roles](#real-world-civic-governance--institutional-roles)
6. [Cryptographic Security Architecture](#cryptographic-security-architecture)
7. [Adversarial Security Evaluation (`v1.0` vs. `v2.1`)](#adversarial-security-evaluation-v10-vs-v21)
8. [Complete REST API Reference](#complete-rest-api-reference)
9. [Repository Structure](#repository-structure)
10. [Setup, Reproducibility & APK Build](#setup-reproducibility--apk-build)
11. [Ethics, Limitations & Attribution](#ethics-limitations--attribution)

---

## Executive Overview

**CampusVote** is a full-stack, Play Store–grade electronic voting platform built for university and institutional elections. Conventional mobile voting prototypes suffer from four well-documented failure modes: server-side biometric hash leakage, synchronous voter-to-ballot database coupling, mutable ballot tables, and unilateral administrator control.

CampusVote `v2.1` addresses all four threat classes (`T1–T4`) in a production-structured monorepo combining an **Expo React Native (SDK 58)** mobile app with a hardened **Node.js / Express / MongoDB** API:

| Pillar | What CampusVote Delivers |
| :--- | :--- |
| **Biometric Privacy (`DPDP 2023`)** | On-device Google ML Kit 3D Face ID (`24-D` geometric ratios) stays strictly inside `SecureStore`. Zero facial images or templates ever touch the server. |
| **Unlinkable Secret Ballots** | Voters authenticate with **ECDSA P-256** device passkeys, obtain **Chaum RSA-2048** blind signatures, and cast over an **unauthenticated, IP-scrubbed** endpoint. |
| **Timing & IP Unlinkability** | Randomized client jitter (`800–2200 ms`), telemetry-redacted routes, and **CSPRNG Fisher-Yates** mix-pool batching collapse intra-batch timing spread to `0 ms`. |
| **Immutable Auditability** | Sequential **SHA-256** ballot hash chaining, binary **Merkle inclusion proofs**, and **ECDSA-signed Observer Merkle bulletins** (`?externalRoot=`) detect even full-DB rewrites. |
| **Civic Election Lifecycle** | Native `DateTimePicker` scheduling, department eligibility gates, official **NOTA**, candidate vetting queues, **2-of-N dual-control**, and an **Election Tribunal**. |

---

## System & Cryptographic Architecture

### 1. Two-Envelope Blind Voting & Mix-Pool Pipeline

```mermaid
flowchart LR
  subgraph Client["Mobile Client (Untrusted Zone - Expo / Android)"]
    BIO["ML Kit 3D Face ID\n(24-D Geometry + Active Liveness)"]
    KEY["Device Passkey\n(ECDSA P-256 / SecureStore)"]
    BLIND["Chaum RSA-2048 Blinding\nm' = H(m) * r^e mod n"]
  end

  subgraph AuthAPI["Authenticated Authority (/api/v2)"]
    SIGN["POST /blind-sign\n1. Check DPDP & Dept Eligibility\n2. Verify Device ECDSA + Nonce\n3. Write Participation (1-per-user)\n4. Blind-Sign m' -> s'"]
  end

  subgraph AnonAPI["Unauthenticated Mix Channel (Zero JWT / IP Scrubbed)"]
    CAST["POST /anonymous-cast\n1. Verify Unblinded s & Cast Nonce\n2. Burn SpentBlindToken\n3. Queue PendingMixBallot (202)"]
    MIX["CSPRNG Fisher-Yates Flush\n(Shared Batch Timestamp)"]
    CHAIN["SHA-256 Ballot Chain\n+ Binary Merkle Root"]
  end

  subgraph Audit["Independent Verification"]
    WIT["Out-of-Band Observer Witness\n(ECDSA Bulletin + ?externalRoot)"]
  end

  BIO --> KEY --> BLIND -->|"JWT + Device Sig"| SIGN
  SIGN -->|"Unblind Locally: s = s' * r^-1"| CAST
  CAST --> MIX --> CHAIN --> WIT
```

### 2. End-to-End Election & Governance Lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant C as Commissioner (Admin)
  participant O as Observer Auditor
  participant S as Candidate
  participant V as Student Voter
  participant API as CampusVote v2.1 API

  C->>API: POST /api/v2/elections (Schedule, Dept, NOTA, MixBatchSize)
  S->>API: POST /api/elections/:id/nominate-candidate (pendingReview: true)
  C->>API: PATCH /api/v2/elections/:id/candidates/:cid/review (approved)
  C->>API: POST /api/v2/elections/:id/governance/request-action (open)
  O->>API: POST /api/v2/elections/:id/governance/approve (2-of-N Co-Sign)
  V->>API: GET /blind-nonce + POST /blind-sign (ECDSA + Blinded Token)
  Note over V: Unblinds locally + random 800-2200ms jitter
  V->>API: POST /anonymous-cast (Zero JWT, IP-Scrubbed -> Mix Pool)
  C->>API: Close Polls (Auto-Flush Mix Pool & Seal Merkle Root)
  V->>API: GET /merkle-proof/:inclusionReceiptHash (Verify Inclusion)
  O->>API: GET /audit-chain?externalRoot=... (Verify Chain & Witness)
```

---

## Mobile Application Screens & UX

CampusVote ships **10 Expo Router screens** and **11 specialized UI components** styled with a unified civic palette (`colors.js`):

| Screen / Component | File | Key Functionality |
| :--- | :--- | :--- |
| **Welcome Landing** | [`index.jsx`](client/src/app/index.jsx) | Dark-navy civic hero, 4-role onboarding overview, zero-biometric DPDP badges, feature showcase |
| **4-Role Auth Portal** | [`auth.jsx`](client/src/app/auth.jsx) | Login/Register across 4 roles, horizontal department chips, passkey inputs, 3D Face ID enrollment, DPDP consent, live server ping/URL settings |
| **Civic Command Home** | [`home.jsx`](client/src/app/home.jsx) | Hero voter/official banner, **1-second live poll countdown ticker**, 4-stage lifecycle progress bar, eligibility/NOTA chips, Digital Voter Pass, `v2.1 SEC` inspector, Tribunal complaint modal |
| **Room Entry (PIN / QR)** | [`join.jsx`](client/src/app/join.jsx) | 6-character PIN entry, live camera Room QR scanner (`QrScannerModal.jsx`), auto-redirect to results if already voted |
| **Candidate Roster** | [`candidates.jsx`](client/src/app/candidates.jsx) | Horizontal candidate smartcards (`CandidateCard.jsx`), distinct **NOTA** card, expandable manifesto sheet (`ManifestoModal.jsx`), role voting guard |
| **Secret Ballot Chamber** | [`vote.jsx`](client/src/app/vote.jsx) | Irreversible ballot notice, 2-second haptic Hold-to-Vote (`HoldToVoteButton.jsx`), 3D Face ID liveness gate, randomized cast jitter, Chaum blind cast |
| **Cryptographic Receipt** | [`receipt.jsx`](client/src/app/receipt.jsx) | Coercion-resistant inclusion receipt hash, chain block index, one-tap **Live Merkle Inclusion Proof** verifier, shareable audit certificate |
| **Results & Public Bulletin** | [`results.jsx`](client/src/app/results.jsx) | Auto-syncing tallies, animated `ResultBar`, turnout analytics, suspense reveal + `ConfettiView`, `notaWon` outcome handling, SHA-256 chain & public receipt bulletin |
| **Candidate Filing** | [`candidate-register.jsx`](client/src/app/candidate-register.jsx) | Camera/gallery portrait upload (`expo-image-picker`), 3-point manifesto builder, `pendingReview: true` submission into Commission vetting queue |
| **Commission & Tribunal Desk** | [`admin.jsx`](client/src/app/admin.jsx) | Native `DateTimePicker` scheduling + quick presets, department/NOTA/mix-pool config, inline candidate **Approve/Reject**, 2-of-N co-approval, `RoomQrModal`, hash-chain audit modal, Tribunal ruling modal, Observer read-only mode |

---

## On-Device 3D Face ID & Liveness Detection

Implemented across [`FaceCameraModal.jsx`](client/src/components/FaceCameraModal.jsx), [`BiometricScanModal.jsx`](client/src/components/BiometricScanModal.jsx), and [`faceBiometrics.js`](client/src/utils/faceBiometrics.js):

1. **Full-Screen Biometric HUD:** Uses a dark obsidian full-screen interface with a **36-segment Apple Face ID–style circular ring**, animated outer halo (decoupled from Android `CameraView` clipping to prevent corner bleed), natural front-camera mirroring, and silent frame capture (`animateShutter: false`).
2. **24-D Scale-Invariant Facial Descriptor:** Google ML Kit (`performanceMode: 'accurate'`, landmarks + contours + classification) extracts **24 facial geometry ratios** normalized by inter-ocular distance (IOD) so head distance/scale does not break matching.
3. **4-Step Guided Enrollment:** Guides the user sequentially through **Center &rarr; Turn Left &rarr; Turn Right &rarr; Blink / Tilt Up**, averaging multi-angle descriptors into local `SecureStore`.
4. **Anti-Spoof & Impersonation Guard:**
   - Rejects **0 faces** and **> 1 face** in frame immediately.
   - Blocks impersonation when live cosine + relative similarity falls below **`78%`**.
   - Requires a randomized active liveness prompt (`TURN`, `BLINK`, or `TILT`) before signing the ballot assertion, with OS hardware fingerprint/screen-lock fallback (`expo-local-authentication`).

---

## Real-World Civic Governance & Institutional Roles

| Role | Passkey Configuration | Permissions & Responsibilities |
| :--- | :--- | :--- |
| **Student Voter** (`voter`) | None (DPDP + Face ID) | Join elections matching `eligibleDepartment`, cast 1 blind-signed ballot, file Election Tribunal complaints, verify Merkle proof. |
| **Candidate** (`candidate`) | Server-configured `CANDIDATE_NOMINATION_KEY` | File official nominations (`nominationStatus: 'pending'`) with slogan, portrait & manifesto; track live tallies. |
| **Election Commissioner** (`admin`) | Server-configured `ADMIN_SECURITY_KEY` | Create & schedule elections, configure `allowNota` (`OFFICIAL-NOTA`) and `eligibleDepartment`, approve/reject pending candidates, initiate dual-control transitions, resolve grievances. |
| **Observer Auditor** (`observer`) | Server-configured `OBSERVER_AUDIT_KEY` | Independent auditor role: co-approves 2-of-N election openings/closures, adjudicates Tribunal grievances, audits SHA-256 chains & signed Merkle bulletins (cannot create elections or edit candidates). |

---

## Cryptographic Security Architecture

1. **DPDP Act 2023 Consent & Short-Lived Sessions:** Registration requires `dpdpConsentGiven === true` (`400` otherwise); `authV2.controller.js` issues `15m` (`900s`) access JWTs + `7d` refresh tokens with `tokenVersion` revocation (`POST /logout-all`).
2. **Device-Bound ECDSA P-256 Passkeys:** Registered voters bind an asymmetric device key (`devicePasskey.js`). Every `/blind-sign` call verifies a signature over `${nonce}:${electionId}:${blindedMessageHex}`.
3. **Chaum RSA-2048 Blind Signatures:** Blinding factor $r \in \mathbb{Z}_n^*$ masks token $m$ locally ($m' = H(m) \cdot r^e \bmod n$) so the signing server cannot recognize the token when redeemed later ($s = s' \cdot r^{-1} \bmod n$).
4. **Atomic Replay & Double-Spend Prevention:** `VoteNonce` enforces single-use nonces (`409` on replay); `SpentBlindToken` enforces a unique index on `{ electionId, tokenHash }` (`403` on reuse).
5. **CSPRNG Mix-Pool & Header Redaction:** `/anonymous-cast` and `/cast-nonce` strip `x-forwarded-for`, `x-real-ip`, and `forwarded` headers and redact console telemetry (`[EPOCH-MIX] [REDACTED]`). Timestamp-free `PendingMixBallot` rows queue until `mixBatchSize` (or poll close), then flush in Fisher-Yates shuffled order (`crypto.randomInt`) with one shared `batchTimestamp`.
6. **SHA-256 Hash Chain + Out-of-Band Observer Witness:** Every flushed ballot computes `ballotHash = SHA256(electionId|candidateId|inclusionReceiptHash|sequenceIndex|prevHash)` into a binary Merkle tree. `verifyAuditChainV2` signs a canonical `publicNoticeBulletin` with an out-of-band ECDSA P-256 Observer key and validates `?externalRoot=`.

---

## Adversarial Security Evaluation (`v1.0` vs. `v2.1`)

All experiments were executed exclusively on isolated local sandbox databases (`campusvote_sec_eval` and `campusvote_sec_eval_v2`) using synthetic dummy accounts and zero real biometric data. Complete **Related Work (18 citations)**, step-by-step reproduction instructions, and `K = 5` scaling analysis are published in [**CampusVote_Security_Evaluation_v2.1.pdf**](docs/CampusVote_Security_Evaluation_v2.1.pdf).

| Experiment | Attack / Property | `v1.0` Baseline (Sandbox) | `v2.1` Hardened (Sandbox) | Sandbox Result |
| :--- | :--- | :--- | :--- | :--- |
| **Exp 1** | Duplicate Vote / Double-Spend (`T1`) | `200` then `403` (user index only) | `200` blind cast; dup sign `403`; token double-spend `403` | **Blocked in sandbox** |
| **Exp 2** | HTTP Request Replay (`T1`) | `403` via `userId` side-effect only (no nonce) | `409` atomic `VoteNonce` consumed pre-check | **Blocked in sandbox** |
| **Exp 3** | Modified Client / Biometric Bypass (`T2`) | `200 OK` (`faceBiometricHash` leaked on login; `CV-840C-807A`) | `403 Forbidden` (zero server hash; forged ECDSA blocked) | **Blocked in sandbox** |
| **Exp 4a** | Single-Row DB Ballot Tampering (`T3`) | Tally altered `2:0 -> 1:1`; receipt `verified: true` | `ballotChainValid: false`, Block `#1` detected, Merkle mismatch | **Detected in sandbox** |
| **Exp 4b** | Full-Chain DB Rebuild + Root Rewrite (`T3`) | Unprotected (no Merkle root) | DB-only audit returns `true`; `?externalRoot` flags `false` | **Caught via witness** |
| **Exp 5** | 15x PIN Brute-Force Burst (`T1`) | `14x 404` + `200` (`rateLimited: false`) | `10x 404` + `5x 429` (`rateLimitedWith429: true`) | **Rate-limited (`429`)** |
| **Exp 6 / T4** | Timing/IP Correlation & E2E Verifiability (`N=5`, `T4`) | `5` timestamps (`56 ms` max), `5/5` (`100%`) linked, JWT+IP coupled | `[202x4,200]` &rarr; `1` timestamp (`0 ms`), `0` IPs leaked, `5/5` Merkle verified | **Decoupled within `K=5`** |

<details>
<summary><strong>View Verified v2.1 Governance & Tribunal Integration Metrics (eval_v2_attacks.js)</strong></summary>

- `observerRegisterStatus`: `201`
- `notaCandidateAutoCreated`: `true` (`OFFICIAL-NOTA`)
- `pendingNominationStatus`: `"pending"` &rarr; `vettedApproveStatus`: `200` (`"approved"`)
- `observerCoApproveStatus`: `200` (`"open"`)
- `departmentEligibilityBlockStatus`: `403`
- `grievanceSubmitStatus`: `201` &rarr; `observerTribunalResolveStatus`: `200` (`"resolved"`)
- `govElectionAdminLogChainValid`: `true`

</details>

---

## Complete REST API Reference

<details>
<summary><strong>1. Hardened Auth Routes — /api/v2/auth/* (7 Endpoints)</strong></summary>

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v2/auth/register` | Public (15/min) | Register `voter`/`candidate`/`admin`/`observer` with DPDP consent & ECDSA key |
| `POST` | `/api/v2/auth/login` | Public (15/min) | Authenticate and return `15m` access JWT + `7d` refresh token |
| `POST` | `/api/v2/auth/refresh` | Refresh Token | Rotate access JWT after checking `tokenVersion` |
| `GET` | `/api/v2/auth/me` | Bearer JWT | Return sanitized profile (`department`, `hasDevicePasskey`, `dpdpConsentGiven`) |
| `POST` | `/api/v2/auth/enroll-device-key` | Bearer JWT | Bind/upgrade ECDSA P-256 device public key & purge legacy hashes |
| `GET` | `/api/v2/auth/challenge` | Bearer JWT | Issue nonce challenge for device key verification |
| `POST` | `/api/v2/auth/logout-all` | Bearer JWT | Increment `tokenVersion` to invalidate all active refresh/access sessions |

</details>

<details>
<summary><strong>2. Hardened Election, Blind Voting, Mix-Pool & Audit Routes — /api/v2/elections/* (16 Endpoints)</strong></summary>

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v2/elections` | `admin` | Create election with RSA-2048 blind keypair, schedule, `eligibleDepartment`, `allowNota`, `mixBatchSize` |
| `POST` | `/api/v2/elections/join` | Auth (10/min) | Lookup & join election by 6-digit PIN (`429` throttled) |
| `GET` | `/api/v2/elections/:id/crypto-params` | Public | Return RSA-2048 `(nHex, eHex)`, genesis hash & governance policy |
| `GET` | `/api/v2/elections/:id/blind-nonce` | `voter` | Issue atomic single-use nonce for `/blind-sign` |
| `POST` | `/api/v2/elections/:id/blind-sign` | `voter` (8/min) | Verify dept eligibility + ECDSA signature + record `Participation` + return `blindSignatureHex` |
| `GET` | `/api/v2/elections/:id/cast-nonce` | Unauthenticated | Issue single-use `castNonce` over IP-scrubbed channel |
| `POST` | `/api/v2/elections/:id/anonymous-cast` | Unauthenticated | Verify `s`, burn `SpentBlindToken`, queue `PendingMixBallot` (`202`) or flush (`200`) |
| `POST` | `/api/v2/elections/:id/flush-mix` | `admin` / `observer` | Flush pending mix-pool ballots in CSPRNG Fisher-Yates order |
| `POST` | `/api/v2/elections/:id/governance/request-action` | `admin` | Propose lifecycle transition (`nomination` / `open` / `closed`) |
| `POST` | `/api/v2/elections/:id/governance/approve` | `admin` / `observer` | Co-approve transition (self-approval blocked `403`) |
| `PATCH` | `/api/v2/elections/:id/candidates/:candidateId/review` | `admin` | Set candidate `nominationStatus` (`approved`/`rejected`/`pending`) on `AdminAuditLog` |
| `POST` | `/api/v2/elections/:id/grievances` | Auth | File Election Tribunal complaint (`Campaign Violation`, `Eligibility Dispute`, etc.) |
| `GET` | `/api/v2/elections/:id/grievances` | Auth | List all Tribunal grievances for an election |
| `PATCH` | `/api/v2/elections/:id/grievances/:grievanceId` | `admin` / `observer` | Record Tribunal ruling (`under_review`/`resolved`/`dismissed`) on `AdminAuditLog` |
| `GET` | `/api/v2/elections/:id/audit-chain` | Public | Verify ballot & admin hash chains, signed `publicNoticeBulletin` & optional `?externalRoot=` |
| `GET` | `/api/v2/elections/:id/public-receipts` | Public (Closed) | Return anonymized inclusion receipt bulletin (`403` while open) |
| `GET` | `/api/v2/elections/:id/merkle-proof/:receiptHash` | Public | Compute binary Merkle inclusion proof for a voter receipt |

</details>

<details>
<summary><strong>3. Legacy Compatibility Routes — /api/auth/* & /api/elections/* (Maintained for v1.0 Benchmarking)</strong></summary>

- `/api/auth`: `POST /register`, `POST /login`, `GET /me`
- `/api/elections`: `POST /`, `GET /`, `POST /join`, `GET /verify-receipt/:code`, `GET /:id`, `POST /:id/candidates`, `POST /:id/nominate-candidate`, `PATCH /:id/status`, `POST /:id/vote`, `GET /:id/turnout`, `GET /:id/results`
- Health checks: `GET /api/health`, `GET /health`, `GET /`

</details>

---

## Repository Structure

```text
campusvote/
├── docs/
│   ├── PAPER_DRAFT_SECURITY_EVALUATION.md
│   └── CampusVote_Security_Evaluation_v2.1.pdf
├── server/
│   ├── scripts/
│   │   ├── eval_v1_attacks.js            # Baseline v1.0 adversarial suite (Exp 1–6)
│   │   └── eval_v2_attacks.js            # Hardened v2.1 adversarial, witness & T4 suite
│   └── src/
│       ├── config/db.js
│       ├── controllers/                  # auth, authV2, election, electionV2
│       ├── middleware/                   # auth, rateLimit, role
│       ├── models/                       # User, Election, Candidate, Ballot, Participation,
│       │                                 # VoteNonce, SpentBlindToken, PendingMixBallot,
│       │                                 # AdminAuditLog, Grievance
│       ├── routes/                       # auth, authV2, election, electionV2
│       ├── utils/                        # cryptoV2, generatePin, generateReceipt
│       ├── seed.js
│       └── server.js
└── client/
    ├── app.json                          # Expo Camera, SecureStore & DateTimePicker plugins
    ├── eas.json                          # EAS Build profiles (development / preview / production)
    └── src/
        ├── app/                          # _layout, index, auth, home, join, candidates,
        │                                 # vote, receipt, results, candidate-register, admin
        ├── components/                   # FaceCameraModal, BiometricScanModal, CandidateCard,
        │                                 # DigitalVoterCardModal, RoomQrModal, QrScannerModal,
        │                                 # HoldToVoteButton, ManifestoModal, ResultBar, etc.
        ├── constants/colors.js
        ├── context/AuthContext.jsx
        ├── services/api.js               # Dynamic Render URL + local Wi-Fi fallback
        └── utils/                        # blindCrypto, devicePasskey, faceBiometrics, haptics
```

---

## Setup, Reproducibility & APK Build

### 1. Backend Environment (`server/.env`)
```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/campusvote
JWT_SECRET=replace_with_strong_random_secret
ADMIN_SECURITY_KEY=replace_with_private_admin_key
CANDIDATE_NOMINATION_KEY=replace_with_private_candidate_key
OBSERVER_AUDIT_KEY=replace_with_private_observer_key
```

### 2. Run Server & Reproducible Security Benchmarks
```bash
cd server
npm install
npm run dev

# Reproduce v1.0 baseline attacks (isolated sandbox DB: campusvote_sec_eval)
node scripts/eval_v1_attacks.js

# Reproduce v2.1 hardened attacks, Exp 4b witness, T4 mix-pool & governance (campusvote_sec_eval_v2)
node scripts/eval_v2_attacks.js
```

### 3. Run Mobile Client & Build Native Android APK
```bash
cd client
npm install
npx expo start

# Build native Android APK (compiles Google ML Kit Face Detection & DateTimePicker)
eas build -p android --profile preview
```

---

## Ethics, Limitations & Author

- **Sandbox-Only Ethics:** Every attack, replay, tampering, and timing/IP correlation test ran strictly on isolated sandbox databases using dummy accounts and zero real biometric scans.
- **Batch Size `K` & Production Scaling:** The sandbox `T4` test used `N = 5` voters (`K = 5`, `20%` random-guess baseline). Production campus elections (`100–2,000` voters) should configure `K >= 25–50` per epoch (`15–30 min` timeout), and public elections (`10,000+` voters) should use `K >= 100–500` routed through an independent mix/Tor relay separate from the signing authority.
- **Single-Authority Key Custody:** One Express server currently holds `blindRsaPrivateD` (threshold RSA across independent servers is future work), and production deployments must enforce Play Integrity attestation (`allowSoftwareFallback: false`).
- **Author:** **Mann Patel** — B.Tech CSE (3rd Semester) &bull; [Portfolio](https://mann-portfolio-six.vercel.app/) &bull; [GitHub](https://github.com/mann2007-ptl)
