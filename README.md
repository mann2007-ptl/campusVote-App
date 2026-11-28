# 🗳️ CampusVote — Secure College Election Mobile App

> A secure, real-time campus election application with anonymous secret ballots, server-enforced one-person-one-vote validation, and live animated election results.

---

## 📌 Architecture & Secret Ballot Security

### 1. One Person, One Vote Enforcement
* The database enforces a compound unique index on `[electionId, userId]` in the `participations` collection.
* If a voter attempts to vote twice or call the API concurrently, the server immediately rejects the request with **HTTP 403 Forbidden: "You have already voted"**.

### 2. Secret Ballot Separation
To preserve complete voter privacy while preventing duplicate ballots:
* **`participations` Collection:** Stores `{ electionId, userId }`. Zero vote details.
* **`ballots` Collection:** Stores `{ electionId, candidateId, receiptCode }`. Zero user identity.
* The two collections are completely decoupled. Neither the admin nor the database can correlate a student's identity with their ballot choice.

### 3. Server-Side Time Enforcement
* The server validates that the current timestamp is within the election's `startTime` and `endTime`.
* Elections whose `endTime` has passed are automatically transitioned to `closed` on every server check.

---

## 🏗️ Folder Structure

```
campusvote/
├── server/
│   ├── src/
│   │   ├── config/
│   │   │   └── db.js
│   │   ├── controllers/
│   │   │   ├── auth.controller.js
│   │   │   └── election.controller.js
│   │   ├── middleware/
│   │   │   ├── auth.js
│   │   │   └── role.js
│   │   ├── models/
│   │   │   ├── User.js
│   │   │   ├── Election.js
│   │   │   ├── Candidate.js
│   │   │   ├── Participation.js
│   │   │   └── Ballot.js
│   │   ├── routes/
│   │   │   ├── auth.routes.js
│   │   │   └── election.routes.js
│   │   ├── utils/
│   │   │   ├── generatePin.js
│   │   │   └── generateReceipt.js
│   │   ├── seed.js
│   │   └── server.js
│   ├── .env
│   ├── .env.example
│   └── package.json
│
└── client/
    ├── src/
    │   ├── app/
    │   │   ├── _layout.jsx
    │   │   ├── index.jsx          (Screen 1: Login / Signup)
    │   │   ├── home.jsx           (Screen 2: Home Feed)
    │   │   ├── join.jsx           (Screen 3: Join by PIN)
    │   │   ├── candidates.jsx     (Screen 4: Candidate Cards & Manifesto)
    │   │   ├── vote.jsx           (Screen 5: Hold-to-Cast Vote)
    │   │   ├── receipt.jsx        (Screen 6: Vote Receipt)
    │   │   ├── results.jsx        (Screen 7: Live Results & Confetti)
    │   │   └── admin.jsx          (Screen 8: Admin Panel)
    │   ├── components/
    │   │   ├── CandidateCard.jsx
    │   │   ├── ManifestoModal.jsx
    │   │   ├── HoldToVoteButton.jsx
    │   │   ├── ResultBar.jsx
    │   │   └── ConfettiView.jsx
    │   ├── constants/
    │   │   └── colors.js
    │   ├── context/
    │   │   └── AuthContext.jsx
    │   └── services/
    │       └── api.js
    ├── app.json
    └── package.json
```

---

## 🚀 Quick Setup & Local Execution

### 1. Server Setup
```bash
cd campusvote/server
npm install

# Run database seeder (Creates Admin + 3 Voters + 1 Election with 3 Candidates)
npm run seed

# Start server
npm run dev
```

### 2. Mobile Client Setup
```bash
cd campusvote/client
npm install
npx expo start
```

### Seeded Credentials for Testing:
* **Admin:** `admin@campus.edu` / `password123`
* **Voter 1:** `alex@campus.edu` / `password123`
* **Voter 2:** `priya@campus.edu` / `password123`
* **Voter 3:** `marcus@campus.edu` / `password123`
* **Active Election PIN:** `CV2026`

---

## 📡 REST API Endpoints

### Auth
* `POST /api/auth/register` — Register new voter or admin
* `POST /api/auth/login` — Sign in and receive JWT token
* `GET /api/auth/me` — Get authenticated user details

### Elections
* `POST /api/elections` — Create new election (Admin)
* `GET /api/elections` — List elections
* `POST /api/elections/join` — Join election by 6-digit PIN
* `GET /api/elections/:id` — Get election and candidates
* `POST /api/elections/:id/candidates` — Add candidate with manifesto (Admin)
* `PATCH /api/elections/:id/status` — Open or close election (Admin)
* `POST /api/elections/:id/vote` — Submit secret ballot (Voter)
* `GET /api/elections/:id/turnout` — Get live turnout count
* `GET /api/elections/:id/results` — Get candidate breakdown and winner (Voters can access after closed; Admin can view live)

---

## 📦 How to Build the APK Using EAS

```bash
# 1. Install EAS CLI globally
npm install -g eas-cli

# 2. Log in to your Expo account
eas login

# 3. Configure the build project
cd campusvote/client
eas build:configure

# 4. Trigger the standalone Android preview APK build
eas build -p android --profile preview

# 5. When build finishes, download the .apk link from the terminal output
# 6. Upload the .apk to Google Drive (Set link access to: "Anyone with the link can view")
```

---

## 🎯 2-Minute Presentation & Demo Script

1. **Minute 0:00 (Introduction):** Open the app on the projector. Showcase the dark OLED interface, student authentication, and election lobby.
2. **Minute 0:30 (Admin View):** Log in as Admin. Show the active election (`CV2026`), the candidate roster, and the option to add manifesto bullet points.
3. **Minute 0:50 (Voter Voting):** Switch to a voter phone. Enter PIN `CV2026`. Swipe through candidate cards. Tap "View Manifesto" to show campaign promises.
4. **Minute 1:20 (The Hold-to-Cast Moment):** Hold the circular vote button for 2 seconds. Feel the haptic pulses, watch the laser ring fill, and see the anonymous `CV-XXXX-XXXX` receipt code appear.
5. **Minute 1:40 (Security Proof):** Try to vote again from the same voter account. Show the server instantly blocking it with `403 Duplicate Vote Blocked`.
6. **Minute 1:55 (Winner Reveal):** As Admin, tap "Close Election". Watch the 3-second suspense countdown on the Results screen, followed by the golden winner card and celebratory confetti explosion!

---

## 🎓 Viva Questions & Answers

* **Q1: How do you prevent a student from voting twice?**  
  *Answer:* Double-voting prevention is strictly enforced on the server. The `participations` collection contains a MongoDB compound unique index on `(electionId, userId)`. Even if the client app is manipulated or rapid simultaneous taps are triggered, the database rejects duplicate writes with error code 11000 and the server returns HTTP 403.

* **Q2: How do you guarantee the ballot is secret?**  
  *Answer:* We decouple voter participation from the cast ballot into two separate collections. `participations` stores that a user voted, while `ballots` stores the chosen candidate and a random receipt code without any student ID. There is no relational key between them.

* **Q3: What happens if an election ends while someone is voting?**  
  *Answer:* The server verifies `new Date() <= election.endTime` and `status === 'open'` inside the atomic `/vote` controller. If the election has expired, the vote is rejected regardless of client state.

---

## 🔮 Future Scope
* **Vote Compass:** AI-driven manifesto stance matching.
* **Camera QR Join:** Live optical scanning of room codes.
* **Silent Coercion-Proof Revoting:** Estonia-style ballot overrides to defeat peer pressure.
* **Ranked-Choice Voting:** Instant-runoff round-by-round elimination algorithm.
* **Merkle Tree Proofs:** Cryptographic mathematical audit verifying ballot inclusion without revealing choice.
* **Promise Tracker:** Semester-long manifesto accountability roadmap for elected representatives.
