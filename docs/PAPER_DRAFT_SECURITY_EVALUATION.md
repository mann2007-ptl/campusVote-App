# CampusVote: Adversarial Evaluation and Cryptographic Hardening of a Biometric Mobile Student Voting System

**Mann Patel**<sup>1</sup> and **Mohit Tiwari**<sup>2</sup>  
<sup>1</sup>*Swaminarayan University* (`patelmann673@gmail.com`)  
<sup>2</sup>*Department of Computer Science and Engineering, Bharati Vidyapeeth's College of Engineering, New Delhi*  
**Repository & Release Tag:** `https://github.com/mann2007-ptl/campusVote-App` (`v2.1-eval`)  
**Evaluation Environment:** Isolated Sandbox Databases (`campusvote_sec_eval`, `campusvote_sec_eval_v2`, `campusvote_sec_eval_scale`), Synthetic Test Accounts Only, Zero Real Biometric Data.

---

## Abstract

Campus voting apps often fail in two ways: they trust whatever security check the phone sends, and they record who voted at the exact moment they save the vote. We fixed both by moving biometric checks onto the phone, decoupling voter login from ballot submission with blind signatures, batching votes in a shuffled pool, and chaining ballots with an external Merkle witness.

Specifically, we evaluate **CampusVote v1.0** across four threat classes (`T1–T4`) and re-evaluate **CampusVote v2.1**, which integrates explicit DPDP Act 2023 consent gating, on-device 3D facial geometry liveness, ECDSA P-256 device-key assertions, RSA-2048 Chaum blind signatures, header-scrubbed CSPRNG Fisher-Yates mix-batching, PIN brute-force rate limiting, SHA-256 ballot hash chaining, and out-of-band Observer-signed Merkle witnesses. Before-and-after sandbox experiments (`Exp 1–6`) demonstrate prevention of client biometric bypass (`200` to `403`), atomic replay (`409`), PIN guessing bursts (`429` after 10 attempts), and single-row or full-chain database rewrites (`externalWitnessMatched: false`), while a 5-trial bursty-arrival mix-batch simulation (`N = 200`, `500`, `1,000`, and partial tail `510` synthetic voters; `K = 5` to `100`) reduces nearest-time voter-to-ballot linkability from `100%` to `0.88%` (±`0.33%`) at `K = 100` and `2.70%–4.50%` across `K = 25–50` with `0 ms` intra-batch spread, `O(log N)` Merkle proof verification (`0.61–3.18 ms`), and `100%` chain integrity.

---

## 1. Introduction

University student council elections require high mobile accessibility alongside strong guarantees of ballot secrecy, one-person-one-vote integrity, and post-election auditability. When rapid mobile prototypes trust client-submitted verification strings, store unlinked mutable ballots, or couple voter authentication with ballot storage in a single synchronous HTTP request, adversaries can bypass biometric checks, alter tallies silently, or infer individual votes from server logs.

We evaluate **CampusVote v1.0** against a structured threat model (`T1–T4`), reproduce six baseline attacks on an isolated sandbox database, and design and re-evaluate **CampusVote v2.0 / v2.1** to address each observed failure mode while documenting remaining anonymity-set (`K = 5`) and single-authority key-custody limitations.

---

## 2. Related Work

Cryptographic e-voting builds on Chaum's foundational primitives for anonymous communication via mix networks [1] and unlinkable authorization via blind signatures [2], later adapted into large-scale secret voting protocols by Fujioka, Okamoto, and Ohta [3] and standardized in modern RSA blind signature specifications [4].

Browser-based end-to-end (E2E) verifiable systems—most notably **Helios** [5], **Belenios** [6], Benaloh's cast-as-intended challenge framework [7], and **ElectionGuard** [8]—demonstrate how homomorphic tallying and zero-knowledge proofs enable individual and universal verifiability. Cryptographic shuffles [9] and coercion-resistant protocols such as JCJ [10] address ballot linkability and receipt-freeness under strong adversaries. However, empirical audits of real-world national deployments, including Estonia's Internet voting system [11] and Switzerland's Scytl/Swiss Post system [12], highlight how client endpoint compromise, flawed proof verification, and operational server trust can undermine theoretical guarantees.

For tamper-evident auditability, Merkle hash trees [13], history-tree logging [14], and append-only transparency logs such as Certificate Transparency (RFC 6962) [15] show that log integrity depends on out-of-band external witnesses rather than database-internal checks alone. On mobile endpoints, India's Digital Personal Data Protection (DPDP) Act, 2023 [16], OWASP MASVS [17], and phishing-resistant asymmetric device-key standards (FIDO2/WebAuthn and NIST SP 800-63B) [18] establish strict expectations for consent-gated biometric isolation and hardware-backed key assertions.

**What CampusVote Adds:** Unlike desktop/web-only E2E frameworks [5, 6] that omit mobile biometric liveness or rely on external hardware tokens, and unlike typical campus mobile prototypes that trust raw client hashes, CampusVote integrates (i) on-device 24-D ML Kit facial geometry liveness strictly confined to `SecureStore` under DPDP consent [16], (ii) device-bound ECDSA P-256 assertions [18], (iii) RSA-2048 Chaum blind decoupling [2, 3] paired with header-scrubbed CSPRNG Fisher-Yates epoch mix-batching [1], and (iv) dual-control Observer-signed external Merkle witnesses [13, 15] within a practical Expo React Native + Express/MongoDB mobile stack.

---

## 3. Threat Model

| ID | Adversary Class | Assumed Capabilities | Targeted Property |
| :--- | :--- | :--- | :--- |
| **T1** | Coercive / Dishonest Voter | Replay captured HTTP traffic, attempt duplicate vote casts, brute-force 6-digit election room PINs | One-person-one-vote, rate control |
| **T2** | Modified / Bypassed Client | Decompile APK or forge direct HTTP API calls via scripts/`curl` without passing camera liveness checks | Biometric & device gate enforcement |
| **T3** | Compromised Insider / DB Admin | Direct read/write access to MongoDB (`Ballot`, `Election`) and unilateral election state changes | Tally integrity, immutability, dual control |
| **T4** | Network / Timing / Coercion Observer | Correlate authenticated signing timestamps (`Participation.createdAt`, IP logs) against cast ballots (`Ballot.createdAt`), or demand live proof-of-vote | Ballot secrecy, unlinkability, coercion resistance |

---

## 4. v1.0 System Architecture

CampusVote v1.0 pairs an Expo React Native mobile client with an Express.js + MongoDB backend (`/api/auth/*`, `/api/elections/*`):

1. **Client-Trusted Biometric Hash:** `POST /api/auth/register` and `POST /api/auth/login` persist and return `user.faceBiometricHash` in plain JSON. On `POST /api/elections/:id/vote`, the server compares a client-submitted `verifiedBiometricHash` string against the stored value.
2. **Synchronous Vote Lifecycle:** One authenticated `POST /vote` request writes both `Participation(electionId, userId)` and `Ballot(electionId, candidateId, receiptCode)` back-to-back within milliseconds.
3. **Mutable Storage & Unilateral Control:** `Ballot` rows store unchained fields without Merkle commitments, and a single `admin` can open or close elections unilaterally.

---

## 5. Attacks and Measured Results (v1.0 Baseline)

All baseline tests ran on an isolated sandbox database (`campusvote_sec_eval`) using dummy accounts and synthetic feature strings. Zero real identities or real facial scans were used.

```bash
git checkout v2.1-eval && cd server && node scripts/eval_v1_attacks.js
```

### Step-by-Step Baseline Reproduction
1. **Sandbox Initialization:** `eval_v1_attacks.js` drops `campusvote_sec_eval`, binds an ephemeral Express server on `127.0.0.1:0`, creates an `open` sandbox election (`Alice Candidate`, `Bob Candidate`), and registers `voter1@campus.edu` and `voter2@campus.edu`.
2. **Exp 1 (Duplicate Vote, T1):** Two sequential `POST /api/elections/:id/vote` calls using `voter1`'s JWT and `faceBiometricHash` return HTTP `200` then HTTP `403`, enforced solely by the unique `{ electionId, userId }` index in `Participation`.
3. **Exp 2 (HTTP Request Replay, T1):** Replaying a valid vote payload targeting `Bob Candidate` with `voter1`'s active JWT returns HTTP `403` solely because `Participation` blocks duplicate `userId`; no per-request cryptographic nonce exists.
4. **Exp 3 (Modified Client / Biometric Bypass, T2):** `POST /api/auth/login` for `voter2@campus.edu` exposes `faceBiometricHash` in JSON (`loginReturnedBiometricHash: true`). Submitting that string directly in `POST /vote` from Node without opening any camera succeeds with HTTP **`200 OK`** (receipt `CV-840C-807A`).
5. **Exp 4 (Silent Database Tampering, T3):** Recording `Participation`-to-`Ballot` delta (`39 ms`) and initial tally (`Alice: 2, Bob: 0`), mutating one ballot via `Ballot.updateOne({ _id }, { $set: { candidateId: candBId } })` shifts `GET /results` silently to `Alice: 1, Bob: 1` while `GET /verify-receipt/CV-840C-807A` still reports `verified: true` (`tamperDetected: false`).
6. **Exp 5 (PIN Brute-Force Burst, T1):** Bursting 15 `POST /api/elections/join` attempts (`BAD000..BAD013` plus valid PIN) yields `14 x 404` and `200` on attempt 15 with zero throttling (`rateLimited: false`).
7. **Exp 6 / T4 (Timing/IP Correlation & Verifiability, T4):** Five dummy voters (`t4_v1_0..4@campus.edu`) cast votes spaced `25 ms` apart. Sorting `Participation` and `Ballot` by `createdAt` yields `5` distinct timestamps (maximum delta `56 ms`) and `5/5` (`100%`) exact nearest-timestamp linkage, JWT+IP coupling on `/vote`, and no Merkle proof support.

---

## 6. v2.0 & v2.1 Hardened Design

1. **DPDP Consent & On-Device Biometric Isolation (T2):** Registration enforces `dpdpConsentGiven === true` (`400` otherwise) [16]. ML Kit 3D geometry vectors remain strictly in local `SecureStore`; `authV2.controller.js` stores/returns zero biometric hashes and issues `15m` (`900 s`) JWTs.
2. **Device-Bound ECDSA P-256 Assertion (T2):** `POST /api/v2/elections/:id/blind-sign` verifies an enrolled device ECDSA signature over `${nonce}:${electionId}:${blindedMessageHex}` [18], rejecting forged assertions with HTTP `403`.
3. **Chaum RSA-2048 Blind Signature Decoupling (T1, T4):** Voters obtain an atomic `blind-nonce`, blind a random token locally (`m' = H(m) * r^e mod n`), receive blind signature `s'`, unblind locally (`s = s' * r^-1 mod n`), and cast via unauthenticated `POST /api/v2/elections/:id/anonymous-cast` with a single-use `cast-nonce` and `SpentBlindToken` burn [2, 3, 4].
4. **CSPRNG Mix-Pool Batching, Timing Jitter & Telemetry Scrubbing (T4):** `vote.jsx` applies randomized `800–2200 ms` delay; `stripAnonClientTelemetry` strips `x-forwarded-for`, `x-real-ip`, and `forwarded` headers and logs redacted `[EPOCH-MIX] [REDACTED]` entries; and `PendingMixBallot` buffers `K` ballots (`202`) until `K` arrivals (or poll closure) trigger `flushMixBatch` using CSPRNG Fisher-Yates shuffling (`crypto.randomInt`) with one shared `batchTimestamp` [1].
5. **SHA-256 Hash Chaining & Out-of-Band Observer Witness (T3):** Flushed ballots link sequentially into a binary Merkle tree [13, 14]. `verifyAuditChainV2` signs `publicNoticeBulletin` with an out-of-band ECDSA P-256 Observer Witness key and checks `?externalRoot=` to detect full-database chain rewrites [15].
6. **Delayed Bulletin & Rate Limiting (T1, T4):** `/public-receipts` returns `403` until polls close; `pinJoinLimiter` throttles PIN bursts (`max: 10` per 60s window) with HTTP `429`.
7. **Dual-Control & Multi-Role Governance (T3):** State transitions require `requiredApprovals = 2` distinct signatories across Commissioners (`admin`) and Independent Observers (`observer`), blocking self-approval (`403`) on a chained `AdminAuditLog`.

---

## 7. Re-evaluation: Step-by-Step Guide & Before/After Results

```bash
cd server && node scripts/eval_v2_attacks.js
```

### Step-by-Step Hardened Reproduction (`v2.1`)
1. **DPDP, Dual-Control & Blind Cast (Exp 1 & Exp 2):** Verifies rejection without DPDP consent (`400`), tests 2-of-2 dual-control activation (`202` proposal, `403` self-approve block, `200` co-approve), casts two unauthenticated Chaum ballots (`200`), confirms duplicate `blind-sign` returns `403`, confirms replaying `castNonce` returns `409`, and confirms double-spending an unblinded token returns `403`.
2. **Device Assertion Spoof (Exp 3):** Submits `FORGED_CLIENT_SIGNATURE_BASE64` to `/blind-sign` and observes HTTP `403`.
3. **Single-Row Edit vs. Full-Chain Rebuild (Exp 4a & Exp 4b):** Pins clean `externalWitnessRoot` (Observer ECDSA signature valid), closes polls (`200`), mutates Ballot #1 to observe `ballotChainValid: false` and `tamperedBlockIndexDetected: 1` (Exp 4a), then recomputes all SHA-256 links and overwrites `Election.merkleRoot` in MongoDB: `/audit-chain` without external root returns `ballotChainValid: true`, whereas `/audit-chain?externalRoot=...` flags `externalWitnessMatched: false` and `ballotChainValid: false` (Exp 4b).
4. **PIN Guessing Rate Limit (Exp 5):** Bursts 15 `POST /api/v2/elections/join` requests. Unlike `v1.0` (unthrottled `14 x 404 + 200`), **`v2.1` enforces `pinJoinLimiter`**, returning `404` for attempts 1–10 and **HTTP `429` (`rateLimitedWith429: true`) for attempts 11–15**, confirming that PIN brute-force bursts are rate-limited in the sandbox.
5. **Mix-Pool Correlation & E2E Verifiability (Exp 6 / T4):** Configures `mixBatchSize: 5`, signs 5 synthetic voters spaced `20 ms` apart with distinct `X-Forwarded-For` headers (`10.88.0.10..14`), and submits ballots in permuted order `[3, 0, 4, 1, 2]` to `/anonymous-cast`: observes `[202, 202, 202, 202, 200]`, `1` shared timestamp (`0 ms` spread), `0` IP leaks across `10` redacted log lines, and `5/5` verified Merkle proofs.

### Empirical Before-and-After Comparison (Sandbox)

| Experiment | Attack / Property | `v1.0` Measured (Sandbox) | `v2.1` Measured (Sandbox) | Sandbox Result |
| :--- | :--- | :--- | :--- | :--- |
| **Exp 1** | Duplicate Vote / Double-Spend (`T1`) | `200` then `403` (user index only) | `200` blind cast; dup sign `403`; double-spend `403` | Blocked in sandbox |
| **Exp 2** | HTTP Request Replay (`T1`) | `403` via `userId` side-effect only | `409` atomic `VoteNonce` consumed pre-check | Blocked in sandbox |
| **Exp 3** | Modified Client / Biometric Bypass (`T2`) | `200 OK` (hash leaked on login) | `403 Forbidden` (zero server hash; forged ECDSA rejected) | Blocked in sandbox |
| **Exp 4a** | Single-Row DB Ballot Tampering (`T3`) | Tally flipped `2:0 -> 1:1`; `verified: true` | `ballotChainValid: false`, Block `#1` detected | Detected in sandbox |
| **Exp 4b** | Full-Chain DB Rebuild + Root Rewrite (`T3`) | Unprotected (no Merkle root) | DB-only check returns `true`; `?externalRoot` flags `false` | Caught via witness |
| **Exp 5** | 15x PIN Brute-Force Burst (`T1`) | `14 x 404` + `200` (`rateLimited: false`) | `10 x 404` + `5 x 429` (`rateLimitedWith429: true`) | Rate-limited (`429`) |
| **Exp 6 / T4** | Timing/IP Correlation & Verifiability (`N=5`, `T4`) | `5` timestamps (`56 ms`), `5/5` (`100%`) linked | `[202x4,200]` -> `1` timestamp (`0 ms`), `0` IPs leaked, `5/5` Merkle verified | Decoupled within `K=5` pool |

Additional `v2.1` governance checks verified in `eval_v2_attacks.js`: `observerRegisterStatus: 201`, `notaCandidateAutoCreated: true`, `pendingNominationStatus: "pending"`, `vettedApproveStatus: 200`, `observerCoApproveStatus: 200`, `departmentEligibilityBlockStatus: 403`, `grievanceSubmitStatus: 201`, `observerTribunalResolveStatus: 200`, and `govElectionAdminLogChainValid: true`.

### Large-Scale Multi-Trial Mix-Batching, Skewed Traffic & Merkle Scaling (`N = 200` to `1,000`)

To address the small-sample limitation of `N = 5` in the end-to-end HTTP test, `eval_scale_mix_simulation.js` exercises the real MongoDB `PendingMixBallot` buffer, `csprngShuffle`, SHA-256 ballot hash chain, and `computeMerkleRoot` across `5` independent random-seed trials per configuration in an isolated sandbox database (`campusvote_sec_eval_scale`), using bursty exponential inter-arrival gaps and a skewed `60% / 25% / 10% / 5%` candidate distribution:

```bash
cd server && node scripts/eval_scale_mix_simulation.js
```

#### Table 3: Batch-Size Sweep at `N = 500` Voters (`5` Trials, Bursty Arrivals, `60/25/10/5` Skew)

| Batch Size (`K`) | Flushed Epochs | Theoretical `1/K` | Measured Link Rate (`mean ± sd`) | Skewed Cand. Collision | Avg Flush Latency (`mean ± sd`) | Full Audit Time | Merkle Verify (`depth=9`) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`5`** | `100` | `20.00%` | **`19.00% ± 1.58%`** | `52.08%` | `235.29 ± 70.38 ms` | `409.71 ms` | `1.73 ms` |
| **`10`** | `50` | `10.00%` | **`9.04% ± 1.55%`** | `49.36%` | `316.06 ± 117.90 ms` | `536.43 ms` | `1.68 ms` |
| **`25`** | `20` | `4.00%` | **`4.48% ± 1.05%`** | `47.08%` | `315.11 ± 40.02 ms` | `505.90 ms` | `1.60 ms` |
| **`50`** | `10` | `2.00%` | **`2.00% ± 0.71%`** | `44.52%` | `366.44 ± 58.20 ms` | `427.51 ms` | `2.55 ms` |
| **`100`** | `5` | `1.00%` | **`0.88% ± 0.33%`** | `42.96%` | `662.49 ± 224.94 ms` | `551.33 ms` | `1.97 ms` |

#### Table 4: Voter & Merkle Proof Scaling (`N = 200` to `1,000`, Plus Partial Tail Epoch `N = 510`, `5` Trials)

| Synthetic Voters (`N`) | Batch Size (`K`) | Epochs | Intra-Batch Spread | Measured Link Rate (`mean ± sd`) | Avg Flush Latency (`mean ± sd`) | Merkle Depth | Proof Verify Time | Chain & Merkle Valid |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`200`** | `25` | `8` | `0 ms` | **`4.50% ± 1.54%`** | `286.44 ± 60.90 ms` | `8` (`⌈log₂ N⌉`) | `0.61 ms` | `true` / `true` |
| **`500`** | `25` | `20` | `0 ms` | **`3.80% ± 0.65%`** | `290.11 ± 22.94 ms` | `9` (`⌈log₂ N⌉`) | `1.73 ms` | `true` / `true` |
| **`1,000`** | `50` | `20` | `0 ms` | **`2.70% ± 0.32%`** | `349.04 ± 51.71 ms` | `10` (`⌈log₂ N⌉`) | `3.18 ms` | `true` / `true` |
| **`510`** (tail `10`) | `25` | `21` | `0 ms` | **`4.08% ± 0.73%`** | `305.11 ± 46.00 ms` | `9` (`⌈log₂ N⌉`) | `1.49 ms` | `true` / `true` |

![Measured vs Theoretical 1/K Linkability](./fig1_linkability_vs_k.svg)

![Flush Latency and Merkle Proof Scaling](./fig2_merkle_and_flush_scaling.svg)

Across all `45` multi-trial MongoDB simulation runs (`22,550` synthetic ballots), `allChainsAndProofsValid` remained `true`, confirming that CSPRNG epoch shuffling aligns empirical voter-to-ballot linkability tightly with the `1/K` curve even under bursty arrivals and skewed candidate distributions, while Merkle inclusion verification scales logarithmically (`0.61–3.18 ms` for depths `8–10`) even with partial tail-epoch flushes (`N = 510`).

---

## 8. Limitations and Ethics

1. **Sandbox-Only Ethics:** Every experiment ran strictly on isolated sandbox databases using dummy accounts and synthetic feature vectors. Zero real identities or facial scans were used.
2. **HTTP Sandbox Size (`N = 5`) vs. Multi-Trial Scale Simulation (`N = 200–1,000`, `K = 5–100`):** While `eval_v2_attacks.js` runs full HTTP end-to-end requests with `N = 5` voters (`K = 5`, `20%` chance baseline), `eval_scale_mix_simulation.js` validates `5`-trial statistical batching up to `N = 1,000` and `K = 100` (`0.88% ± 0.33%` linkability at `K = 100`, `2.70% ± 0.32%` at `N = 1,000, K = 50`). Production campus elections (`100–2,000` voters) should configure `K >= 25–50` per epoch bounded by a `15–30 min` timeout `T_max`; public elections (`10,000+` voters) should use `K >= 100–500` routed through an independent mix/Tor relay separate from the signing authority.
3. **Single-Authority Key Custody & External Publication:** One Express backend currently holds `blindRsaPrivateD` (threshold signing across independent servers is future work), and external Merkle roots must be automatically distributed out-of-band on every flush/close [15].
4. **Attestation Enforcement:** Live elections must disable `allowSoftwareFallback` and enforce Google Play Integrity checks on signed Play Store builds [17].

---

## 9. Conclusion

Adversarial evaluation of CampusVote v1.0 exposed biometric bypass, unauthenticated replay, unthrottled PIN guessing, silent database modification, and `100%` timing/IP linkage. Demonstrated in an isolated sandbox, CampusVote v2.1 pairs on-device biometrics designed to follow the DPDP Act's consent requirements, ECDSA assertions, Chaum RSA-2048 blind signatures, PIN rate limiting (`429`), CSPRNG mix-batching (`0.88%–4.50%` empirical linkability across `K = 25–100`, `N = 200–1,000`), and out-of-band Observer Merkle witnesses (`0.61–3.18 ms` proof verification) to enforce ballot secrecy and tamper evidence under our sandbox test conditions while clearly bounding its key-custody and deployment requirements.

---

## References

1. D. Chaum, "Untraceable Electronic Mail, Return Addresses, and Digital Pseudonyms," *Communications of the ACM*, vol. 24, no. 2, pp. 84–90, 1981.
2. D. Chaum, "Blind Signatures for Untraceable Payments," *Advances in Cryptology (CRYPTO '82)*, Plenum Press, pp. 199–203, 1983.
3. A. Fujioka, T. Okamoto, and K. Ohta, "A Practical Secret Voting Scheme for Large Scale Elections," *Advances in Cryptology — AUSCRYPT '92*, LNCS 718, pp. 244–251, 1992.
4. IETF / IRTF CFRG, "RSA Blind Signatures," *RFC 9474*, 2023.
5. B. Adida, "Helios: Web-Based Open-Audit Voting," *Proc. 17th USENIX Security Symposium*, pp. 335–348, 2008.
6. V. Cortier, P. Gaudry, and S. Glondu, "Belenios: A Simple Private and Verifiable Electronic Voting System," *Foundations of Security, Protocols, and Equational Reasoning*, Springer LNCS 11565, pp. 214–238, 2019.
7. J. Benaloh, "Simple Verifiable Elections," *Proc. USENIX/ACCURATE Electronic Voting Technology Workshop (EVT '06)*, 2006.
8. J. Benaloh and O. Pereira, "ElectionGuard: Open-Source End-to-End Verifiable Voting SDK," Microsoft Democracy Forward, 2019.
9. C. A. Neff, "A Verifiable Secret Shuffle and Its Application to E-Voting," *Proc. 8th ACM Conference on Computer and Communications Security (CCS)*, pp. 116–125, 2001.
10. A. Juels, D. Catalano, and M. Jakobsson, "Coercion-Resistant Electronic Elections," *Proc. Workshop on Privacy in the Electronic Society (WPES)*, pp. 61–70, 2005.
11. D. Springall, T. Finkenauer, Z. Durumeric, J. Kitcat, H. Hursti, M. MacAlpine, and J. A. Halderman, "Security Analysis of the Estonian Internet Voting System," *Proc. ACM CCS*, pp. 703–715, 2014.
12. T. Haines, S. J. Lewis, O. Pereira, and V. Teague, "How Not to Prove Your Vote," *Proc. IEEE Symposium on Security and Privacy (S&P)*, pp. 644–660, 2020.
13. R. C. Merkle, "A Certified Digital Signature," *Advances in Cryptology — CRYPTO '87*, LNCS 293, pp. 218–238, 1987.
14. S. A. Crosby and D. S. Wallach, "Efficient Data Structures for Tamper-Evident Logging," *Proc. 18th USENIX Security Symposium*, pp. 317–334, 2009.
15. B. Laurie, A. Langley, and E. Kasper, "Certificate Transparency," *IETF RFC 6962*, 2013.
16. Government of India, *The Digital Personal Data Protection Act, 2023 (No. 22 of 2023)*, Gazette of India, 2023.
17. OWASP Foundation, *Mobile Application Security Verification Standard (MASVS)*, OWASP Mobile Security Project.
18. W3C / FIDO Alliance and NIST, *Web Authentication (WebAuthn / FIDO2)* and *NIST SP 800-63B Digital Identity Guidelines*.
