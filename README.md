# CampusVote — Cryptographically Verifiable Campus Election Platform (v2.1)

> A full-stack, Play Store–ready mobile e-voting application built with **Expo React Native**, **Google ML Kit 3D Face ID**, **Node.js / Express**, and **MongoDB**, hardened with **Chaum RSA-2048 Blind Signatures**, **ECDSA P-256 Device Key Assertions**, **CSPRNG Mix-Pool Batching**, **SHA-256 Hash Chaining**, **Out-of-Band Observer Merkle Witnesses**, and **Dual-Control Civic Governance**.

**Latest Research Evaluation Tag:** `v2.1-eval`  
**Security Paper & Reproducibility PDF:** [docs/CampusVote_Security_Evaluation_v2.1.pdf](docs/CampusVote_Security_Evaluation_v2.1.pdf)

---

## Key Features Implemented

### 1. Four Institutional Roles & Clearance Controls
- **Student Voter (`voter`):** DPDP Act 2023 consent gating, on-device 3D Face ID enrollment, ECDSA P-256 passkey binding, PIN/QR room join, hold-to-vote confirmation, coercion-resistant Merkle inclusion receipt, and Tribunal grievance filing.
- **Candidate (`candidate`):** Passkey-gated registration (`CANDIDATE-NOMINATION-2026`), manifesto & slogan builder, camera/gallery campaign portrait upload, and formal submission into the Commission vetting queue (`pendingReview: true`).
- **Election Commissioner (`admin`):** Native Android/iOS Date & Time Picker scheduling (`@react-native-community/datetimepicker`), department eligibility restrictions (`eligibleDepartment`), official **NOTA** toggle (`allowNota`), inline candidate approval/rejection vetting, dual-control governance proposals, and Tribunal dispute resolution.
- **Independent Observer Auditor (`observer`):** Passkey-gated auditor role (`OBSERVER-AUDIT-2026`) with co-approval authority on 2-of-N election state transitions, Tribunal adjudication, live tally inspection, and SHA-256 / Merkle witness auditing without ballot-creation or candidate-editing privileges.

### 2. On-Device 3D Face ID & Biometric Privacy (`v2.1`)
- **Full-Screen Biometric Scanner HUD (`FaceCameraModal.jsx`):** Apple Face ID–style 36-segment circular ring with rotating scan sweep, natural front-camera mirroring, and zero server-side biometric storage (`serverStoresOrLeaksBiometricHash: false`).
- **Google ML Kit 3D Liveness (`faceBiometrics.js`):** Extracts 24 inter-ocular-normalized facial geometry ratios, Euler head-pose angles (`yaw`/`pitch`/`roll`), and eye-open probabilities.
  - **Enrollment:** 4-stage guided capture (*Center → Left → Right → Blink/Up*).
  - **Ballot Verification:** Matches live facial geometry against the local `SecureStore` descriptor (`>= 78%` threshold) plus randomized active liveness challenge (`TURN`, `BLINK`, `TILT`), with OS fingerprint/passcode fallback (`expo-local-authentication`).

### 3. End-to-End Cryptographic Voting & Tamper Evidence (`/api/v2/*`)
- **Device Key Assertions (`T2`):** Blind-sign requests verify an ECDSA P-256 signature over `${nonce}:${electionId}:${blindedMessageHex}` signed by the voter's enrolled device key.
- **Chaum RSA-2048 Blind Signatures (`T1`, `T4`):** Eligible voters blind tokens locally (`blindCrypto.js`), obtain blind signatures while authenticated, unblind locally, and cast via unauthenticated `POST /api/v2/elections/:id/anonymous-cast` with zero JWT.
- **Replay & Double-Spend Defense (`T1`):** Atomic single-use `VoteNonce` consumption (`409` on replay) and unique `{ electionId, tokenHash }` burn in `SpentBlindToken` (`403` on reuse).
- **CSPRNG Mix-Pool Batching & IP Scrubbing (`T4`):** Client cast jitter (`800–2200 ms`), middleware stripping `x-forwarded-for`/`x-real-ip` headers and redacting anonymous cast logs (`[EPOCH-MIX] [REDACTED]`), and `PendingMixBallot` buffering (`202 Accepted`) flushed in Fisher-Yates shuffled order (`crypto.randomInt`) sharing one batch timestamp.
- **SHA-256 Hash Chaining & External Observer Witness (`T3`):** Chained `Ballot` blocks (`sequenceIndex`, `prevHash`, `ballotHash`) rolled into a binary Merkle tree (`merkleRoot`), paired with an ECDSA-signed `publicNoticeBulletin` and `?externalRoot=` verification to catch even full-database chain rewrites.
- **Dual-Control Governance & Audit Chain (`T3`):** 2-of-N approvals for opening/closing polls (self-approval blocked with `403`), recorded in hash-chained `AdminAuditLog`.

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
│   │   └── eval_v2_attacks.js            # Hardened v2.1 adversarial & governance suite
│   └── src/
│       ├── config/db.js
│       ├── controllers/
│       │   ├── auth.controller.js        # Legacy v1 auth (backward compatible)
│       │   ├── authV2.controller.js      # Hardened v2 auth (DPDP, ECDSA passkey, 15m JWT)
│       │   ├── election.controller.js    # v1 election, nomination, results & NOTA tally
│       │   └── electionV2.controller.js  # Chaum blind sign, mix-pool, Merkle, Tribunal
│       ├── middleware/
│       │   ├── auth.js
│       │   ├── rateLimit.js
│       │   └── role.js
│       ├── models/
│       │   ├── AdminAuditLog.js
│       │   ├── Ballot.js
│       │   ├── Candidate.js
│       │   ├── Election.js
│       │   ├── Grievance.js
│       │   ├── Participation.js
│       │   ├── PendingMixBallot.js
│       │   ├── SpentBlindToken.js
│       │   ├── User.js
│       │   └── VoteNonce.js
│       ├── routes/
│       │   ├── auth.routes.js
│       │   ├── authV2.routes.js
│       │   ├── election.routes.js
│       │   └── electionV2.routes.js
│       ├── utils/
│       │   ├── cryptoV2.js
│       │   ├── generatePin.js
│       │   └── generateReceipt.js
│       ├── seed.js
│       └── server.js
└── client/
    ├── app.json
    ├── eas.json
    └── src/
        ├── app/
        │   ├── _layout.jsx
        │   ├── index.jsx                 # Civic landing portal & 4-role architecture
        │   ├── auth.jsx                  # 4-role auth, department chips, Face ID & DPDP
        │   ├── home.jsx                  # Live poll ticker, lifecycle bar, Tribunal modal
        │   ├── join.jsx                  # Room PIN & QR booth entry
        │   ├── candidates.jsx            # Candidate cards, NOTA & manifesto sheet
        │   ├── vote.jsx                  # Hold-to-vote, jitter & Chaum blind cast
        │   ├── receipt.jsx               # Inclusion hash & live Merkle proof verifier
        │   ├── results.jsx               # Live tallies, NOTA outcome & audit bulletin
        │   ├── candidate-register.jsx    # Candidate nomination & vetting submission
        │   └── admin.jsx                 # DateTimePicker, vetting queue & Tribunal desk
        ├── components/
        │   ├── BiometricScanModal.jsx
        │   ├── BrandLogo.jsx
        │   ├── CandidateCard.jsx
        │   ├── ConfettiView.jsx
        │   ├── DigitalVoterCardModal.jsx
        │   ├── FaceCameraModal.jsx
        │   ├── HoldToVoteButton.jsx
        │   ├── ManifestoModal.jsx
        │   ├── QrScannerModal.jsx
        │   ├── ResultBar.jsx
        │   └── RoomQrModal.jsx
        ├── constants/colors.js
        ├── context/AuthContext.jsx
        ├── services/api.js
        └── utils/
            ├── blindCrypto.js
            ├── devicePasskey.js
            ├── faceBiometrics.js
            └── haptics.js
```

---

## Adversarial Security Evaluation (`v1.0` vs. `v2.1`)

All experiments run exclusively on isolated local sandbox databases (`campusvote_sec_eval`, `campusvote_sec_eval_v2`) using dummy test accounts and zero real biometric data.

| Experiment | Attack / Security Property | `v1.0` Measured | `v2.1` Measured |
| :--- | :--- | :--- | :--- |
| **Exp 1** | Duplicate Vote / Double-Spend | `200` then `403` (user index only) | `200` blind cast; dup sign `403`; token double-spend `403` |
| **Exp 2** | HTTP Request Replay | `403` via userId check only (no nonce) | `409` atomic `VoteNonce` consumed pre-check |
| **Exp 3** | Modified Client / Biometric Bypass | `200 OK` (hash leaked on login) | `403 Forbidden` (zero server hash; forged ECDSA blocked) |
| **Exp 4a** | Single-Row DB Ballot Tampering | Tally altered `2:0 -> 1:1`; receipt `verified: true` | `ballotChainValid: false`, Block `#1` detected, Merkle mismatch |
| **Exp 4b** | Full-Chain DB Rebuild + Root Rewrite | Unprotected | DB-only check passes blindly; `?externalRoot` flags `false` |
| **Exp 5** | 15x PIN Brute-Force Burst | `14x 404` + `200` (`rateLimited: false`) | `10x 404` + `5x 429` (`rateLimitedWith429: true`) |
| **Exp 6 / T4** | Timing/IP Correlation & Verifiability | `5` timestamps (`56 ms`), `5/5` (`100%`) linked | `[202x4,200]` -> `1` timestamp (`0 ms`), `0` IPs leaked, `5/5` Merkle verified |

---

## Setup, Evaluation & Build Commands

### 1. Backend & Security Evaluation Suites
```bash
cd server
npm install
npm run dev

# Reproduce v1.0 baseline attacks (sandbox DB)
node scripts/eval_v1_attacks.js

# Reproduce v2.1 hardened attacks, T4 mix-pool & full-chain witness test (sandbox DB)
node scripts/eval_v2_attacks.js
```

### 2. Mobile Client & Android APK Build
```bash
cd client
npm install
npx expo start

# Build native Android APK (includes ML Kit Face Detection & DateTimePicker)
eas build -p android --profile preview
```
