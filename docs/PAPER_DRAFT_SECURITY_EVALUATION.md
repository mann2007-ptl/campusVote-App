# CampusVote: Adversarial Evaluation and Cryptographic Hardening of a Biometric Mobile Student Voting System

**Author:** Mann Patel (B.Tech CSE, 3rd Semester)  
**Advisor / Reviewer:** Mohit Tiwari (Mohit Sir)  
**Repository & Release Tag:** `https://github.com/mann2007-ptl/campusVote-App` (Release Tag: `v2.1-eval`)  
**Evaluation Environment:** Isolated Sandbox Databases (`campusvote_sec_eval`, `campusvote_sec_eval_v2`), Dummy Test Accounts Only, Zero Real Biometric Data.

---

## 1. Introduction

University student council elections require high mobile accessibility alongside strong guarantees of ballot secrecy, one-person-one-vote integrity, and post-election verifiability. Rapid-prototype voting applications frequently pair a mobile client with a standard REST API and mutable NoSQL database, creating structural trust-boundary weaknesses when client telemetry, session handling, or database administration are compromised.

This paper evaluates **CampusVote v1.0** under an adversarial threat model and presents **CampusVote v2.0 / v2.1**, a hardened architecture incorporating device-bound ECDSA assertion keys, RSA-2048 Chaum blind signatures, SHA-256 ballot hash chaining, out-of-band signed Merkle witnesses, CSPRNG Fisher-Yates epoch mix-batching, and dual-control election governance.

---

## 2. Threat Model

We organize threats across four adversary classes (`T1–T4`):

| ID | Adversary Class | Capabilities | Target Security Property |
| :--- | :--- | :--- | :--- |
| **T1** | Coercive / Dishonest Voter | Replay captured HTTP requests, attempt duplicate vote casts, brute-force 6-digit election PINs | One-person-one-vote, rate control |
| **T2** | Modified / Bypassed Client | Decompile APK or forge direct HTTP API calls via `curl`/scripts without passing UI camera checks | Biometric & device gate enforcement |
| **T3** | Compromised Insider / DB Admin | Direct read/write access to MongoDB (`Ballot`, `Election`) and unilateral election state changes | Tally integrity, immutability, dual control |
| **T4** | Network / Timing / Coercion Observer | Correlate authenticated signing requests (`Participation.createdAt`, HTTP/IP logs) against cast ballots (`Ballot.createdAt`), or demand live proof-of-vote | Ballot secrecy, unlinkability, coercion resistance |

---

## 3. v1.0 System Architecture

CampusVote v1.0 pairs an Expo React Native mobile client with an Express.js + MongoDB backend (`/api/auth/*`, `/api/elections/*`):

1. **Authentication & Biometric Check:** `POST /api/auth/register` and `POST /api/auth/login` persist and return `user.faceBiometricHash` directly in JSON responses. During voting (`POST /api/elections/:id/vote`), the server compares the client-submitted `verifiedBiometricHash` string against the stored hash.
2. **Synchronous Ballot Cast:** A single authenticated `POST /api/elections/:id/vote` request writes both `Participation(electionId, userId)` and `Ballot(electionId, candidateId, receiptCode)` back-to-back within milliseconds.
3. **Mutable Ledger & Governance:** `Ballot` rows store plain unchained fields (`candidateId`, `receiptCode`) with no hash chaining or Merkle tree, and a single `admin` account can open or close elections unilaterally.

---

## 4. Attacks and Measured Results (v1.0 Baseline)

All baseline tests were executed against an isolated sandbox MongoDB database (`campusvote_sec_eval`) using synthetic test accounts (`eval_v1_attacks.js`). No real student accounts or real facial scans were used.

### Step-by-Step Baseline Reproduction (`v1.0`)

1. **Prerequisites & Command:** From the `v2.1-eval` release checkout, ensure MongoDB is reachable via `server/.env` (`MONGO_URI`), then run:
   ```bash
   cd server && node scripts/eval_v1_attacks.js
   ```
2. **Sandbox Setup:** The script drops `campusvote_sec_eval`, starts an ephemeral HTTP server on `127.0.0.1:0`, registers a sandbox `admin` (`ADM-EVAL-1`), creates an `open` sandbox election with two candidates (`Alice Candidate`, `Bob Candidate`), and registers two synthetic voters (`CS-EVAL-01`, `CS-EVAL-02`) with dummy `BIO-FACE-*` strings.
3. **Exp 1 (Duplicate Vote):** Send two sequential `POST /api/elections/:id/vote` requests using `voter1`'s JWT and `faceBiometricHash`. Observe HTTP `200` on Request 1 and HTTP `403` on Request 2 (`"You have already voted..."`), enforced only by the unique `{ electionId, userId }` index in `Participation`.
4. **Exp 2 (HTTP Replay):** Re-submit a captured vote payload targeting `Bob Candidate` with `voter1`'s active JWT. Observe HTTP `403` solely because `Participation` blocks duplicate `userId`—confirming no per-request cryptographic nonce exists.
5. **Exp 3 (Modified Client / Biometric Bypass):** Call `POST /api/auth/login` for `voter2@campus.edu`. Observe `loginReturnedBiometricHash: true` in JSON, extract `user.faceBiometricHash`, and submit `POST /api/elections/:id/vote` directly from Node without any camera UI. Observe HTTP **`200 OK`** and receipt `CV-840C-807A`.
6. **Exp 4 (Silent DB Tampering):** Record `Participation` vs `Ballot` timestamp delta (`39 ms`) and initial tally (`Alice: 2, Bob: 0`). Execute `Ballot.updateOne({ _id }, { $set: { candidateId: candBId } })` directly in MongoDB. Call `GET /api/elections/:id/results` and `GET /api/elections/verify-receipt/:code`. Observe the tally silently flips to `Alice: 1, Bob: 1` while `verify-receipt` still reports `verified: true` (`tamperDetected: false`).
7. **Exp 5 (PIN Brute-Force Burst):** Fire 15 consecutive `POST /api/elections/join` requests (`BAD000..BAD013` followed by valid `electionPin`). Observe `14 x 404` and `200` on attempt 15 with zero rate limiting (`rateLimited: false`).
8. **Exp 6 / T4 (Timing/IP Correlation & Verifiability):** Create a second 5-voter sandbox election (`t4_v1_0..4@campus.edu`), cast 5 votes sequentially spaced `25 ms` apart, and sort `Participation` and `Ballot` by `createdAt`. Observe `5` distinct timestamps (`maxDelta: 56 ms`), **100% (`5/5`) exact nearest-timestamp linkage**, JWT+IP coupling on `/vote`, and zero Merkle proof support.

---

## 5. v2.0 & v2.1 Hardened Design

To mitigate `T1–T4` structurally, `/api/v2/*` introduces seven controls:

1. **DPDP Consent & On-Device Biometric Isolation (`T2`, Privacy):** Registration enforces `dpdpConsentGiven === true` (`400` otherwise). On-device ML Kit geometric embeddings remain strictly in local `SecureStore`; `authV2.controller.js` neither stores nor returns `faceBiometricHash` (`serverStoresOrLeaksBiometricHash: false`), issuing `15m` (`900s`) JWT access tokens.
2. **Device-Bound ECDSA P-256 Key Assertion (`T2`):** At blind-signing time (`POST /api/v2/elections/:id/blind-sign`), the client must sign `${nonce}:${electionId}:${blindedMessageHex}` with its enrolled device key. Forged assertions fail with HTTP `403`.
3. **Chaum RSA-2048 Blind Signature Decoupling (`T1`, `T4`):** Eligible voters fetch a single-use `blind-nonce`, blind a random token locally (`m' = H(m) * r^e mod n`), obtain blind signature `s'`, unblind locally (`s = s' * r^-1 mod n`), and cast via the **unauthenticated** `POST /api/v2/elections/:id/anonymous-cast` route using a one-time `cast-nonce`. Redemption is enforced via unique `{ electionId, tokenHash }` in `SpentBlindToken`.
4. **CSPRNG Mix-Pool Batching, Timing Jitter & Telemetry Scrubbing (`T4`):** `vote.jsx` applies randomized post-unblinding jitter (`800–2200 ms`); Express middleware (`stripAnonClientTelemetry`) strips `x-forwarded-for`, `x-real-ip`, and `forwarded` headers while redacting logs (`[EPOCH-MIX] [REDACTED]`) on `/anonymous-cast` and `/cast-nonce`; and elections configured with `mixBatchSize = K` buffer votes in timestamp-free `PendingMixBallot` records (`202 Accepted`). On reaching `K` submissions (or poll close), `flushMixBatch` performs a CSPRNG Fisher-Yates shuffle (`crypto.randomInt`) and writes all `K` chained `Ballot` rows with one identical `batchTimestamp`.
5. **SHA-256 Hash Chaining + Out-of-Band Observer Witness (`T3`, Verifiability):** Every flushed ballot stores `sequenceIndex`, `prevHash`, `inclusionReceiptHash`, and `ballotHash = SHA256(...)`, aggregated into a binary Merkle root (`merkleRoot`). To prevent an insider from rewriting both `Ballot` rows and `Election.merkleRoot` inside MongoDB, `verifyAuditChainV2` signs a canonical `publicNoticeBulletin` using an ECDSA P-256 Observer Witness key outside MongoDB and validates `?externalRoot=` against out-of-band pinned observer checkpoints.
6. **Coercion-Resistant Bulletin Delay (`T4`):** `GET /api/v2/elections/:id/public-receipts` returns HTTP `403` while polls remain open and publishes anonymized inclusion hashes only after dual-approved closure (`200`).
7. **Dual-Control & Multi-Role Governance (`T3`):** State transitions require `requiredApprovals = 2` distinct signatories across Commissioners (`admin`) and Independent Observers (`observer`), blocking self-approval (`403`) and recording every action in a chained `AdminAuditLog`.

---

## 6. Re-evaluation: Before (`v1.0`) vs. After (`v2.1`) Measured Results

### Step-by-Step Hardened Reproduction (`v2.1`)

1. **Command:** Run the full hardened evaluation suite against isolated `campusvote_sec_eval_v2`:
   ```bash
   cd server && node scripts/eval_v2_attacks.js
   ```
2. **DPDP, Dual-Control & Chaum Cast (`Exp 1` & `Exp 2`):** Script verifies registration without `dpdpConsentGiven: true` fails (`400`), registers two admins + two voters (hardware ECDSA + software fallback), enforces 2-of-2 dual-control (`202` proposal, `403` self-approve block, `200` co-approve), casts two unlinkable ballots (`200` with zero JWT), verifies duplicate `blind-sign` returns `403`, replaying a used `castNonce` returns `409`, and redeeming an unblinded token twice returns `403`.
3. **Device Spoof Test (`Exp 3`):** Register `voter3v2` with an ECDSA keypair, fetch a `blind-nonce`, and submit `FORGED_CLIENT_SIGNATURE_BASE64` to `/blind-sign`. Observe HTTP `403`.
4. **Single Edit vs. Full-Chain Rebuild (`Exp 4a` & `Exp 4b`):**
   - *Exp 4a:* Save clean `externalWitnessRoot` and verify `publicNoticeBulletin` ECDSA signature (`true`). After dual-approved close (`200`), mutate Ballot #1's `candidateId` in MongoDB and call `GET /api/v2/elections/:id/audit-chain`. Observe `ballotChainValid: false`, `tamperedBlockIndexDetected: 1`, `merkleMatchesAfterDbEdit: false`.
   - *Exp 4b:* Recompute every subsequent block's SHA-256 `ballotHash` and overwrite `Election.merkleRoot` + `Election.lastBallotHash` in MongoDB. Query `/audit-chain` (without query param) -> observes `ballotChainValid: true` (proving DB-only roots can be forged). Query `/audit-chain?externalRoot=<externalWitnessRoot>` -> observes `externalWitnessMatched: false` and `ballotChainValid: false`.
5. **PIN Rate Limit (`Exp 5`):** Burst 15 `/api/v2/elections/join` attempts -> first 10 return `404`, attempts 11–15 return `429`.
6. **Mix-Pool Timing/IP Correlation & E2E Verifiability (`Exp 6 / T4`):** Create sandbox election with `mixBatchSize: 5`. Five dummy voters (`T4-V2-00..04`) obtain blind signatures sequentially (`20 ms` apart) using distinct `X-Forwarded-For` IPs (`10.88.0.10..14`), then submit unblinded ballots in permuted order `[3, 0, 4, 1, 2]` to `/anonymous-cast`. Observe `[202, 202, 202, 202, 200]`, `uniqueBallotTimestampsAfterFlush: 1`, `ballotTimestampSpreadMs: 0`, `0` leaked IPs across `10` redacted `[EPOCH-MIX]` log lines, and `5/5` verified Merkle inclusion proofs (`GET /merkle-proof/:hash`).

### Before-and-After Comparison Table

| Experiment | Attack / Property Tested | Measured Result (`v1.0`) | Measured Result (`v2.1`) | Security Outcome |
| :--- | :--- | :--- | :--- | :--- |
| **Exp 1** | Duplicate Vote / Double-Spend (`T1`) | Req 1: `200`, Req 2: `403` (unique user index only) | Req 1 blind-cast: `200`; Duplicate blind-sign: `403`; Token double-spend: `403` | Double-voting & token reuse blocked |
| **Exp 2** | HTTP Request Replay (`T1`) | `403` via userId check only (no request nonce) | `409` (`VoteNonce` consumed atomically) before verification | Explicit per-request replay protection |
| **Exp 3** | Modified Client / Biometric Bypass (`T2`) | **`200 OK`** (`faceBiometricHash` leaked on login; receipt `CV-840C-807A`) | **`403 Forbidden`** (zero server biometric hash; forged ECDSA assertion rejected) | Client bypass eliminated |
| **Exp 4a** | Single-Record DB Tampering (`T3`) | Tally altered (`2:0` -> `1:1`); receipt still `verified: true` (`tamperDetected: false`) | `ballotChainValid: false`, `tamperedBlockIndexDetected: 1`, `merkleMatchesAfterDbEdit: false` | Silent edit immediately detected |
| **Exp 4b** | Full-Chain DB Rebuild + Overwritten Root (`T3`) | Unprotected (`merkleRoot` N/A) | DB-only check returns `true`; out-of-band `?externalRoot` returns **`externalWitnessMatched: false`**, **`ballotChainValid: false`** | External witness catches full DB rewrite |
| **Exp 5** | PIN Brute-Force Burst (15 requests, `T1`) | 14x `404` + 1x `200` (`rateLimited: false`) | 10x `404` + 5x **`429`** (`rateLimitedWith429: true`) | Brute-force throttled |
| **Exp 6 / T4** | Timestamp & IP Correlation + E2E Verifiability (5 voters, `T4`) | `5` unique timestamps (`maxDelta: 56 ms`), **`5/5` (`100%`)** nearest-time match, JWT+IP coupled, Merkle proof `false` | `[202,202,202,202,200]` -> **`1` shared timestamp (`0 ms` spread)**, **`0` IPs leaked**, `K=5` ambiguity pool (`3/5` binary overlap), **`5/5` Merkle proofs verified**, Observer ECDSA valid | Timing/IP linkage broken to `1/K`; 100% verifiable |

Additional `v2.1` governance checks verified in `eval_v2_attacks.js`: `observerRegisterStatus: 201`, `notaCandidateAutoCreated: true`, `pendingNominationStatus: "pending"`, `vettedApproveStatus: 200` (`approved`), `observerCoApproveStatus: 200` (`open`), `departmentEligibilityBlockStatus: 403`, `grievanceSubmitStatus: 201`, `observerTribunalResolveStatus: 200` (`resolved`), and `govElectionAdminLogChainValid: true`.

---

## 7. Limitations and Ethics

1. **Sandbox-Only Ethics & Data Hygiene:** Every attack, replay, database tamper, and correlation test was executed strictly on isolated sandbox databases (`campusvote_sec_eval`, `campusvote_sec_eval_v2`) using dummy accounts and synthetic feature vectors. Zero real student identities, active elections, or real biometric scans were used. Local facial geometry descriptors stay strictly on-device under explicit DPDP Act 2023 consent gating (`dpdpConsentGiven: true`).
2. **Small Sandbox Batch Size (`N = 5`, `K = 5`) vs. Production Requirements:** In `Exp 6 (T4)`, our sandbox mix-pool test used **5 synthetic voters (`K = 5`)**. While collapsing `Ballot.createdAt` spread to `0 ms` eliminates deterministic `100%` timestamp linking, `K = 5` yields an anonymity set of only 5 (`1/K = 20%` random-guess rate, and binary 2-candidate contests exhibit coincidental overlap such as `3/5`). A real deployment requires substantially larger mixing pools:
   - **Campus / Institutional Elections (100–2,000 voters):** `K >= 25–50` ballots per flush batch, paired with a bounded epoch timeout `T_max` (e.g., `15–30 minutes`) so low-activity windows still finalize.
   - **Public / Large-Scale Elections (10,000+ voters):** `K >= 100–500` per flush batch combined with a **separate mix/Tor relay** decoupled from the signing authority, since upstream PaaS load balancers observe raw TCP source IPs prior to Express middleware.
3. **Single-Authority Key & External Publication Assumptions:** A single Express backend currently holds `blindRsaPrivateD` (threshold RSA across independent authorities is left for future work). Likewise, `Exp 4b` demonstrates that external Merkle roots must actually be published out-of-band (e.g., signed email digests to observers, public noticeboard feeds, or append-only transparency logs) immediately upon epoch flush/close to guarantee tamper evidence.
4. **Hardware Attestation Fallback:** Google Play Integrity API server validation requires Play Store app signing; preview/research APKs allow audited software fallback (`attestationPolicy.allowSoftwareFallback`), which must be disabled in production elections.

---

## 8. Conclusion

Adversarial evaluation of CampusVote v1.0 exposed concrete flaws across biometric bypass, unauthenticated replay, silent database tampering, and `100%` timestamp/IP linkability. By pairing ECDSA device assertions, Chaum RSA-2048 blind signatures, header-scrubbed CSPRNG Fisher-Yates mix-batching (`Exp 6`), SHA-256 ballot chaining, and out-of-band Observer-signed Merkle witnesses (`Exp 4b`), CampusVote v2.1 mitigates `T1–T4` while preserving full end-to-end verifiability and clearly bounding its `K = 5` sandbox anonymity limits and production deployment requirements.
