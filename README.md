<div align="center">

# CampusVote (v2.1)

**Cryptographically Verifiable, Privacy-Preserving Mobile Student Election Platform**

[![Release](https://img.shields.io/badge/Release-v2.1--eval-0F766E?style=for-the-badge)](https://github.com/mann2007-ptl/campusVote-App/releases/tag/v2.1-eval)
[![Expo SDK](https://img.shields.io/badge/Expo-SDK%2058-0F172A?style=for-the-badge&logo=expo)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-2563EB?style=for-the-badge&logo=react)](https://reactnative.dev)
[![Node.js](https://img.shields.io/badge/Express-Node.js-15803D?style=for-the-badge&logo=node.js)](https://nodejs.org)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-047857?style=for-the-badge&logo=mongodb)](https://www.mongodb.com)
[![Crypto](https://img.shields.io/badge/Chaum%20RSA--2048-ECDSA%20P--256-4338CA?style=for-the-badge)](#cryptographic-voting--tamper-evidence-apiv2)

[Research Paper PDF](docs/CampusVote_Security_Evaluation_v2.1.pdf) • [Markdown Paper Draft](docs/PAPER_DRAFT_SECURITY_EVALUATION.md) • [Release `v2.1-eval`](https://github.com/mann2007-ptl/campusVote-App/releases/tag/v2.1-eval) • [Security Benchmarks](#adversarial-security-evaluation-v10-vs-v21)

</div>

---

## Overview

**CampusVote** is a full-stack mobile e-voting system designed for university student council elections. Rapid-prototype voting apps often leak biometric hashes, couple voter identity to ballot choices in a single HTTP request, and store mutable database records. CampusVote `v2.1` resolves these trust-boundary flaws end-to-end:

- **Zero Server-Side Biometrics:** Google ML Kit extracts a 24-D facial geometry descriptor locally on-device (`SecureStore`), verified through an Apple Face ID–style 36-segment 3D liveness ring (`FaceCameraModal.jsx`). Zero facial vectors or images are ever uploaded.
- **Unlinkable Secret Ballots:** Voters authenticate via ECDSA P-256 device assertions, blind their voting token locally using **Chaum RSA-2048 blind signatures**, and submit the unblinded vote over an **unauthenticated, IP-scrubbed channel** (`POST /api/v2/elections/:id/anonymous-cast`).
- **CSPRNG Mix-Pool Batching:** Ballots queue without per-voter timestamps (`PendingMixBallot`) and flush in cryptographically shuffled Fisher-Yates order (`crypto.randomInt`) sharing one batch timestamp.
- **Tamper-Evident Ledger + External Witness:** Every ballot links sequentially via SHA-256 into a binary **Merkle tree**, paired with an ECDSA-signed `publicNoticeBulletin` and `?externalRoot=` verification so even a full-database chain rewrite is caught immediately.
- **Real-World Civic Governance:** Supports **4 institutional roles**, native Date/Time scheduling, department eligibility enforcement, official **NOTA** ballots, candidate vetting queues, **2-of-N dual-control** state approvals, and an **Election Tribunal** grievance docket.

---

## System & Cryptographic Architecture

```mermaid
flowchart LR
  subgraph Client["1. Mobile Client (Untrusted Zone - Expo / Android)"]
    BIO["ML Kit 3D Face ID\n(24-D Local Geometry + Liveness)"]
    KEY["Device Passkey\n(ECDSA P-256 / SecureStore)"]
    BLIND["Chaum RSA-2048 Blinding\nm' = H(m) * r^e mod n"]
  end

  subgraph AuthAPI["2. Authenticated Authority (/api/v2)"]
    SIGN["POST /blind-sign\n1. Check DPDP & Dept Eligibility\n2. Verify Device ECDSA + Nonce\n3. Write Participation (1-per-user)\n4. Sign m' -> s'"]
  end

  subgraph AnonAPI["3. Unauthenticated Mix Channel (Zero JWT / IP Scrubbed)"]
    CAST["POST /anonymous-cast\n1. Verify Unblinded s & Cast Nonce\n2. Burn SpentBlindToken\n3. Enqueue PendingMixBallot"]
    MIX["CSPRNG Fisher-Yates Flush\n(Shared Batch Timestamp)"]
    CHAIN["SHA-256 Ballot Chain\n+ Binary Merkle Root"]
  end

  subgraph Audit["4. Independent Verification"]
    WIT["Out-of-Band Observer Witness\n(ECDSA Signed Bulletin + ?externalRoot)"]
  end

  BIO --> KEY --> BLIND -->|"JWT + Device Sig"| SIGN
  SIGN -->|"Unblinded Locally: s = s' * r^-1"| CAST
  CAST --> MIX --> CHAIN --> WIT
```

---

## Institutional Role & Permission Matrix

| Role | Registration Gate | Core Capabilities | Governance Restrictions |
| :--- | :--- | :--- | :--- |
| **Student Voter** (`voter`) | DPDP Consent + 3D Face ID + Device Passkey | Join via PIN/QR, vote via blind token, verify Merkle inclusion proof, file Tribunal complaints | One token per election; restricted by `eligibleDepartment` |
| **Candidate** (`candidate`) | Passkey `CANDIDATE-NOMINATION-2026` + DPDP | Build campaign profile/manifesto, submit nomination (`pendingReview: true`), view results | Cannot vote on student ballots; hidden until approved |
| **Commissioner** (`admin`) | Passkey `CAMPUS_ADMIN_2026` + DPDP | Schedule polls (`DateTimePicker`), configure dept/NOTA/mix-pool, vet candidates, propose state changes | Cannot co-approve own governance proposals (`403`) |
| **Observer Auditor** (`observer`) | Passkey `OBSERVER-AUDIT-2026` + DPDP | Co-approve 2-of-N lifecycle changes, adjudicate Tribunal grievances, inspect hash chains & witness bulletins | Cannot create elections, add candidates, or cast votes |

---

## Adversarial Security Evaluation (`v1.0` vs. `v2.1`)

All experiments were executed exclusively on isolated sandbox MongoDB databases (`campusvote_sec_eval` and `campusvote_sec_eval_v2`) using dummy test accounts and zero real biometric data.

| Experiment | Attack / Security Property | `v1.0` Baseline | `v2.1` Hardened |
| :--- | :--- | :--- | :--- |
| **Exp 1** | Duplicate Vote / Double-Spend (`T1`) | `200` then `403` (user index only) | `200` blind cast; dup sign `403`; token double-spend `403` |
| **Exp 2** | HTTP Request Replay (`T1`) | `403` via `userId` side-effect only (no nonce) | `409` atomic `VoteNonce` consumed pre-check |
| **Exp 3** | Modified Client / Biometric Bypass (`T2`) | **`200 OK`** (`faceBiometricHash` leaked on login) | **`403 Forbidden`** (zero server hash; forged ECDSA blocked) |
| **Exp 4a** | Single-Row DB Ballot Tampering (`T3`) | Tally altered `2:0 -> 1:1`; receipt `verified: true` | `ballotChainValid: false`, Block `#1` detected, Merkle mismatch |
| **Exp 4b** | Full-Chain DB Rebuild + Root Rewrite (`T3`) | Unprotected (no Merkle root) | DB-only check passes blindly; `?externalRoot` flags `false` |
| **Exp 5** | 15x PIN Brute-Force Burst (`T1`) | `14x 404` + `200` (`rateLimited: false`) | `10x 404` + `5x 429` (`rateLimitedWith429: true`) |
| **Exp 6 / T4** | Timing/IP Correlation & E2E Verifiability (`T4`, `K=5`) | `5` timestamps (`56 ms`), **`5/5` (100%)** linked | `[202x4,200]` -> **`1` timestamp (`0 ms`)**, `0` IPs leaked, **`5/5` Merkle verified** |

---

## REST API Reference (`/api/v2/*`)

Legacy `/api/auth/*` and `/api/elections/*` endpoints remain active for backward compatibility, while all hardened security & governance flows run under `/api/v2/*`:

### Authentication & Passkeys (`/api/v2/auth`)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/register` | Public (Rate-Limited) | Register user (`voter`/`candidate`/`admin`/`observer`) with DPDP consent & ECDSA public key |
| `POST` | `/login` | Public (Rate-Limited) | Issue 15m JWT access token + 7d refresh token (zero biometric hashes returned) |
| `POST` | `/refresh` | Refresh Token | Rotate access token with `tokenVersion` check |
| `GET` | `/me` | Bearer JWT | Fetch sanitized profile & device attestation status |
| `POST` | `/enroll-device-key` | Bearer JWT | Bind/upgrade hardware-backed ECDSA device key |
| `GET` | `/challenge` | Bearer JWT | Issue short-lived device assertion challenge |
| `POST` | `/logout-all` | Bearer JWT | Increment `tokenVersion` to revoke all active sessions |

### Elections, Blind Voting & Audit (`/api/v2/elections`)
| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/` | `admin` | Deploy v2.1 election (RSA-2048 keys, `eligibleDepartment`, `allowNota`, `mixBatchSize`) |
| `POST` | `/join` | Auth (Rate-Limited) | Join election by 6-digit PIN (`429` after 10 bursts/min) |
| `GET` | `/:id/crypto-params` | Public | Fetch RSA-2048 public modulus `(nHex, eHex)`, genesis hash & governance policy |
| `GET` | `/:id/blind-nonce` | `voter` | Issue atomic single-use nonce for blind signing |
| `POST` | `/:id/blind-sign` | `voter` | Verify dept eligibility + ECDSA assertion + mark `Participation` + return `s'` |
| `GET` | `/:id/cast-nonce` | Unauthenticated (IP-Scrubbed) | Issue atomic cast nonce over telemetry-scrubbed channel |
| `POST` | `/:id/anonymous-cast` | Unauthenticated (IP-Scrubbed) | Verify `s`, burn `SpentBlindToken`, queue `PendingMixBallot` (`202`) or flush (`200`) |
| `POST` | `/:id/flush-mix` | `admin` / `observer` | Manually trigger CSPRNG Fisher-Yates mix-batch flush |
| `POST` | `/:id/governance/request-action` | `admin` | Propose election transition (`nomination` / `open` / `closed`) |
| `POST` | `/:id/governance/approve` | `admin` / `observer` | Co-approve pending transition (self-approval blocked `403`) |
| `PATCH` | `/:id/candidates/:candidateId/review` | `admin` | Approve/reject `pending` candidate nominations on audit log |
| `POST` / `GET` | `/:id/grievances` | Auth | Submit or list formal Election Tribunal complaints |
| `PATCH` | `/:id/grievances/:grievanceId` | `admin` / `observer` | Issue Tribunal ruling logged to hash-chained `AdminAuditLog` |
| `GET` | `/:id/audit-chain` | Public | Verify ballot chain, admin log chain, signed bulletin & optional `?externalRoot=` |
| `GET` | `/:id/public-receipts` | Public (Post-Close) | Publish anonymized inclusion receipts after poll closure (`403` while open) |
| `GET` | `/:id/merkle-proof/:receiptHash` | Public | Generate Merkle inclusion proof without revealing candidate choice |

---

## Project Structure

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
│       └── utils/                        # cryptoV2, generatePin, generateReceipt
└── client/
    ├── app.json                          # Expo Camera, SecureStore & DateTimePicker config
    ├── eas.json                          # EAS Build profiles (development / preview / production)
    └── src/
        ├── app/                          # _layout, index, auth, home, join, candidates,
        │                                 # vote, receipt, results, candidate-register, admin
        ├── components/                   # FaceCameraModal (3D HUD), BiometricScanModal,
        │                                 # CandidateCard, DigitalVoterCardModal, RoomQrModal,
        │                                 # QrScannerModal, HoldToVoteButton, ResultBar, etc.
        ├── constants/colors.js
        ├── context/AuthContext.jsx
        ├── services/api.js
        └── utils/                        # blindCrypto, devicePasskey, faceBiometrics, haptics
```

---

## Quick Start & Reproducibility

### 1. Server Setup & Sandbox Security Reproduction
Create `server/.env` (never commit secrets):
```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/campusvote
JWT_SECRET=your_jwt_secret
ADMIN_SECURITY_KEY=CAMPUS_ADMIN_2026
CANDIDATE_NOMINATION_KEY=CANDIDATE-NOMINATION-2026
OBSERVER_AUDIT_KEY=OBSERVER-AUDIT-2026
```

Install dependencies, start the backend, and run the reproducible Exp 1–6 evaluations:
```bash
cd server
npm install
npm run dev

# Run v1.0 baseline attack suite (isolated sandbox DB)
node scripts/eval_v1_attacks.js

# Run v2.1 hardened attack, T4 mix-pool & external witness suite (isolated sandbox DB)
node scripts/eval_v2_attacks.js
```

### 2. Mobile Client & Android APK Build
```bash
cd client
npm install
npx expo start

# Build native Android APK (links ML Kit Face Detection & DateTimePicker)
eas build -p android --profile preview
```

---

## Ethics & Attribution

- **Sandbox-Only Testing:** All attack and correlation evaluations use isolated local sandbox databases, synthetic test accounts, and zero real facial scans.
- **Author:** **Mann Patel** — B.Tech CSE (3rd Semester) • [Portfolio](https://mann-portfolio-six.vercel.app/) • [GitHub](https://github.com/mann2007-ptl)
- **Security Review & Research Guidance:** **Mohit Tiwari (Mohit Sir)**
