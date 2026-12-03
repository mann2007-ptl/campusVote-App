const crypto = require('crypto');
const Election = require('../models/Election');
const Candidate = require('../models/Candidate');
const Participation = require('../models/Participation');
const Ballot = require('../models/Ballot');
const SpentBlindToken = require('../models/SpentBlindToken');
const VoteNonce = require('../models/VoteNonce');
const AdminAuditLog = require('../models/AdminAuditLog');
const generatePin = require('../utils/generatePin');
const generateReceiptCode = require('../utils/generateReceipt');
const {
  sha256Hex,
  generateBlindRsaKeypair,
  signBlindedMessage,
  verifyUnblindedSignature,
  computeBallotHash,
  computeMerkleRoot,
  buildMerkleProof,
  verifyDeviceAssertionSignature,
} = require('../utils/cryptoV2');

const appendAdminAuditLog = async ({ electionId, action, user, metadata = {} }) => {
  const latest = await AdminAuditLog.findOne({ electionId: electionId || null })
    .sort({ sequenceIndex: -1 })
    .lean();

  const sequenceIndex = latest ? latest.sequenceIndex + 1 : 1;
  const prevLogHash = latest ? latest.logHash : sha256Hex(`AUDIT-GENESIS:${String(electionId || 'GLOBAL')}`);
  const payload = `${sequenceIndex}|${String(electionId || 'GLOBAL')}|${action}|${String(user._id)}|${JSON.stringify(metadata)}|${prevLogHash}`;
  const logHash = sha256Hex(payload);

  return AdminAuditLog.create({
    electionId: electionId || null,
    sequenceIndex,
    action,
    actorId: user._id,
    actorName: user.name,
    actorRole: user.role,
    metadata,
    prevLogHash,
    logHash,
  });
};

const ensureV2ElectionCrypto = async (election, forceSave = true) => {
  let changed = false;
  if (!election.blindRsaPublic?.nHex || !election.blindRsaPrivateD) {
    const kp = generateBlindRsaKeypair(2048);
    election.blindRsaPublic = { nHex: kp.nHex, eHex: kp.eHex };
    election.blindRsaPrivateD = kp.dHex;
    changed = true;
  }
  if (!election.genesisHash) {
    election.genesisHash = sha256Hex(`CAMPUSVOTE-GENESIS:${election.pin}:${election._id}`);
    election.lastBallotHash = election.genesisHash;
    changed = true;
  }
  if (changed && forceSave) {
    await election.save();
  }
  return election;
};

exports.createElectionV2 = async (req, res) => {
  try {
    const {
      title,
      position,
      description,
      startTime,
      endTime,
      status,
      requiredApprovals,
      allowSoftwareFallback,
    } = req.body;

    if (!title || !position || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: 'Please provide title, position, startTime, and endTime.',
      });
    }

    if (new Date(endTime) <= new Date(startTime)) {
      return res.status(400).json({
        success: false,
        message: 'End time must be after start time.',
      });
    }

    let pin = generatePin();
    let isUnique = false;
    while (!isUnique) {
      const existing = await Election.findOne({ pin });
      if (!existing) isUnique = true;
      else pin = generatePin();
    }

    const kp = generateBlindRsaKeypair(2048);
    const genesisHash = sha256Hex(`CAMPUSVOTE-GENESIS:${pin}:${Date.now()}`);
    const reqApprovals = [1, 2, 3].includes(Number(requiredApprovals)) ? Number(requiredApprovals) : 2;

    const election = await Election.create({
      title: title.trim(),
      position: position.trim(),
      description: description ? description.trim() : '',
      pin,
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      status: status || 'nomination',
      createdBy: req.user._id,
      blindRsaPublic: { nHex: kp.nHex, eHex: kp.eHex },
      blindRsaPrivateD: kp.dHex,
      genesisHash,
      lastBallotHash: genesisHash,
      merkleRoot: computeMerkleRoot([]),
      ballotSequenceCounter: 0,
      attestationPolicy: {
        allowSoftwareFallback: allowSoftwareFallback !== false,
      },
      governancePolicy: {
        requiredApprovals: reqApprovals,
      },
    });

    await appendAdminAuditLog({
      electionId: election._id,
      action: 'ELECTION_CREATED',
      user: req.user,
      metadata: {
        pin: election.pin,
        requiredApprovals: reqApprovals,
        allowSoftwareFallback: election.attestationPolicy.allowSoftwareFallback,
      },
    });

    const publicElection = election.toObject();
    delete publicElection.blindRsaPrivateD;

    return res.status(201).json({
      success: true,
      message: 'Cryptographic v2 election initialized with RSA-2048 blind keypair & hash-chain genesis.',
      election: publicElection,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to create v2 election.',
      error: error.message,
    });
  }
};

exports.joinElectionByPinV2 = async (req, res) => {
  try {
    const { pin } = req.body;
    if (!pin) {
      return res.status(400).json({
        success: false,
        message: 'Please enter the 6-digit election PIN.',
      });
    }

    const election = await Election.findOne({ pin: pin.trim().toUpperCase() });
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'No election found with this PIN code.',
      });
    }

    await ensureV2ElectionCrypto(election);
    const candidates = await Candidate.find({ electionId: election._id });
    const hasVoted = await Participation.exists({
      electionId: election._id,
      userId: req.user._id,
    });

    return res.status(200).json({
      success: true,
      election,
      candidates,
      hasVoted: !!hasVoted,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to join election.',
      error: error.message,
    });
  }
};

exports.getElectionCryptoParamsV2 = async (req, res) => {
  try {
    const election = await Election.findById(req.params.id).select('+blindRsaPrivateD');
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    await ensureV2ElectionCrypto(election);

    return res.status(200).json({
      success: true,
      electionId: election._id,
      status: election.status,
      blindRsaPublic: election.blindRsaPublic,
      genesisHash: election.genesisHash,
      merkleRoot: election.merkleRoot,
      attestationPolicy: election.attestationPolicy,
      governancePolicy: {
        requiredApprovals: election.governancePolicy?.requiredApprovals || 2,
        pendingAction: election.governancePolicy?.pendingAction || null,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve election cryptographic parameters.',
    });
  }
};

const finalizeElectionClosure = async (election) => {
  const ballots = await Ballot.find({ electionId: election._id })
    .sort({ sequenceIndex: 1, createdAt: 1 })
    .lean();
  const hashes = ballots.map((b) => b.ballotHash || sha256Hex(b.receiptCode));
  election.merkleRoot = computeMerkleRoot(hashes);
  election.status = 'closed';
  await election.save();
  return election;
};

exports.requestGovernanceActionV2 = async (req, res) => {
  try {
    const { targetStatus } = req.body;
    if (!['nomination', 'open', 'closed'].includes(targetStatus)) {
      return res.status(400).json({
        success: false,
        message: "targetStatus must be 'nomination', 'open', or 'closed'.",
      });
    }

    const election = await Election.findById(req.params.id);
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    const requiredApprovals = election.governancePolicy?.requiredApprovals || 2;

    if (requiredApprovals <= 1) {
      if (targetStatus === 'closed') {
        await finalizeElectionClosure(election);
      } else {
        election.status = targetStatus;
        if (targetStatus === 'open') {
          const now = new Date();
          if (!election.startTime || new Date(election.startTime) > now) {
            election.startTime = new Date(Date.now() - 1000);
          }
          if (!election.endTime || new Date(election.endTime) <= now) {
            election.endTime = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
          }
        }
        await election.save();
      }

      const logEntry = await appendAdminAuditLog({
        electionId: election._id,
        action: `STATUS_CHANGED_TO_${targetStatus.toUpperCase()}`,
        user: req.user,
        metadata: { singleApprovalMode: true, merkleRoot: election.merkleRoot },
      });

      return res.status(200).json({
        success: true,
        executedImmediately: true,
        message: `Election transitioned to ${targetStatus}.`,
        election,
        auditLogHash: logEntry.logHash,
      });
    }

    election.governancePolicy.pendingAction = {
      targetStatus,
      requestedBy: req.user._id,
      requestedAt: new Date(),
      approvals: [req.user._id],
    };
    await election.save();

    const logEntry = await appendAdminAuditLog({
      electionId: election._id,
      action: `GOVERNANCE_PROPOSAL_${targetStatus.toUpperCase()}`,
      user: req.user,
      metadata: { requiredApprovals, currentApprovals: 1 },
    });

    return res.status(202).json({
      success: true,
      executedImmediately: false,
      pendingCoApproval: true,
      approvalsCount: 1,
      requiredApprovals,
      message: `Dual-Control Active: Proposal to set election "${targetStatus}" logged. Awaiting co-signature from ${requiredApprovals - 1} additional Commissioner.`,
      pendingAction: election.governancePolicy.pendingAction,
      auditLogHash: logEntry.logHash,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to submit governance proposal.',
      error: error.message,
    });
  }
};

exports.approveGovernanceActionV2 = async (req, res) => {
  try {
    const election = await Election.findById(req.params.id);
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    const pending = election.governancePolicy?.pendingAction;
    if (!pending || !pending.targetStatus) {
      return res.status(400).json({
        success: false,
        message: 'No pending governance action requires approval on this election.',
      });
    }

    const alreadyApproved = (pending.approvals || []).some(
      (id) => id.toString() === req.user._id.toString()
    );
    if (alreadyApproved) {
      return res.status(403).json({
        success: false,
        message: 'Dual-Control Violation: A commissioner cannot co-approve their own proposal.',
      });
    }

    pending.approvals.push(req.user._id);
    const requiredApprovals = election.governancePolicy?.requiredApprovals || 2;

    if (pending.approvals.length < requiredApprovals) {
      await election.save();
      const logEntry = await appendAdminAuditLog({
        electionId: election._id,
        action: `GOVERNANCE_CO_SIGNED_${pending.targetStatus.toUpperCase()}`,
        user: req.user,
        metadata: { currentApprovals: pending.approvals.length, requiredApprovals },
      });

      return res.status(200).json({
        success: true,
        executed: false,
        approvalsCount: pending.approvals.length,
        requiredApprovals,
        auditLogHash: logEntry.logHash,
      });
    }

    const targetStatus = pending.targetStatus;
    election.governancePolicy.pendingAction = {
      targetStatus: null,
      requestedBy: null,
      requestedAt: null,
      approvals: [],
    };

    if (targetStatus === 'closed') {
      await finalizeElectionClosure(election);
    } else {
      election.status = targetStatus;
      if (targetStatus === 'open') {
        const now = new Date();
        if (!election.startTime || new Date(election.startTime) > now) {
          election.startTime = new Date(Date.now() - 1000);
        }
        if (!election.endTime || new Date(election.endTime) <= now) {
          election.endTime = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        }
      }
      await election.save();
    }

    const logEntry = await appendAdminAuditLog({
      electionId: election._id,
      action: `GOVERNANCE_EXECUTED_${targetStatus.toUpperCase()}`,
      user: req.user,
      metadata: {
        approvedCount: requiredApprovals,
        merkleRoot: election.merkleRoot,
      },
    });

    return res.status(200).json({
      success: true,
      executed: true,
      status: election.status,
      merkleRoot: election.merkleRoot,
      message: `Dual-Control threshold met. Election status transitioned to ${election.status}.`,
      auditLogHash: logEntry.logHash,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to approve governance action.',
      error: error.message,
    });
  }
};

exports.issueBlindSignNonceV2 = async (req, res) => {
  try {
    const nonce = crypto.randomBytes(24).toString('hex').toUpperCase();
    await VoteNonce.create({
      nonce,
      purpose: 'blind-sign',
      userId: req.user._id,
      electionId: req.params.id,
      expiresAt: new Date(Date.now() + 120 * 1000),
    });

    return res.status(200).json({
      success: true,
      nonce,
      expiresInSeconds: 120,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to issue blind-sign nonce.',
    });
  }
};

exports.issueCastNonceV2 = async (req, res) => {
  try {
    const nonce = crypto.randomBytes(24).toString('hex').toUpperCase();
    await VoteNonce.create({
      nonce,
      purpose: 'anonymous-cast',
      userId: null,
      electionId: req.params.id,
      expiresAt: new Date(Date.now() + 180 * 1000),
    });

    return res.status(200).json({
      success: true,
      castNonce: nonce,
      expiresInSeconds: 180,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to issue anonymous cast nonce.',
    });
  }
};

exports.signBlindTokenV2 = async (req, res) => {
  try {
    if (req.user.role !== 'voter') {
      return res.status(403).json({
        success: false,
        message: 'Only certified student voters may request a blind voting token.',
      });
    }

    const electionId = req.params.id;
    const { blindedMessageHex, nonce, deviceSignature } = req.body;

    if (!blindedMessageHex || !nonce) {
      return res.status(400).json({
        success: false,
        message: 'blindedMessageHex and single-use nonce are required.',
      });
    }

    const nonceDoc = await VoteNonce.findOneAndUpdate(
      {
        nonce: String(nonce).trim(),
        purpose: 'blind-sign',
        userId: req.user._id,
        electionId,
        used: false,
        expiresAt: { $gt: new Date() },
      },
      { $set: { used: true } },
      { new: true }
    );

    if (!nonceDoc) {
      return res.status(409).json({
        success: false,
        message: 'Replay Blocked: Blind-sign nonce is invalid, expired, or already used.',
      });
    }

    const election = await Election.findById(electionId).select('+blindRsaPrivateD');
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    await ensureV2ElectionCrypto(election);

    if (election.status !== 'open') {
      return res.status(400).json({
        success: false,
        message: `Voting is currently ${election.status}. Blind tokens are issued only when open.`,
      });
    }

    const now = new Date();
    if (election.endTime && now > new Date(election.endTime)) {
      return res.status(400).json({
        success: false,
        message: 'Voting period has closed.',
      });
    }

    let attestationUsed = req.user.deviceAttestationLevel || 'none';
    if (req.user.devicePublicKey) {
      const challengePayload = `${nonce}:${electionId}:${blindedMessageHex}`;
      const sigValid = verifyDeviceAssertionSignature(req.user.devicePublicKey, challengePayload, deviceSignature);
      if (!sigValid) {
        return res.status(403).json({
          success: false,
          message: 'Device Key Assertion Failed: Cryptographic proof from enrolled device key could not be verified.',
        });
      }
    } else if (!election.attestationPolicy?.allowSoftwareFallback) {
      return res.status(403).json({
        success: false,
        message: 'Hardware-attested device passkey required for this election.',
      });
    } else {
      attestationUsed = 'software-fallback';
    }

    try {
      await Participation.create({ electionId, userId: req.user._id });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(403).json({
          success: false,
          message: 'Duplicate Token Blocked: You have already obtained your one-time voting token for this election.',
        });
      }
      throw err;
    }

    const blindSignatureHex = signBlindedMessage(
      blindedMessageHex,
      election.blindRsaPrivateD,
      election.blindRsaPublic.nHex
    );

    return res.status(200).json({
      success: true,
      message: 'Blinded ballot token signed. Unblind locally and submit via unauthenticated /anonymous-cast.',
      blindSignatureHex,
      attestationLevel: attestationUsed,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to issue blind voting token.',
      error: error.message,
    });
  }
};

exports.anonymousCastVoteV2 = async (req, res) => {
  try {
    const electionId = req.params.id;
    const { candidateId, tokenMessage, unblindedSignatureHex, castNonce } = req.body;

    if (!candidateId || !tokenMessage || !unblindedSignatureHex || !castNonce) {
      return res.status(400).json({
        success: false,
        message: 'candidateId, tokenMessage, unblindedSignatureHex, and castNonce are required.',
      });
    }

    const nonceDoc = await VoteNonce.findOneAndUpdate(
      {
        nonce: String(castNonce).trim(),
        purpose: 'anonymous-cast',
        electionId,
        used: false,
        expiresAt: { $gt: new Date() },
      },
      { $set: { used: true } },
      { new: true }
    );

    if (!nonceDoc) {
      return res.status(409).json({
        success: false,
        message: 'Replay Blocked: Cast nonce is invalid, expired, or already consumed.',
      });
    }

    const election = await Election.findById(electionId);
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    if (election.status !== 'open') {
      return res.status(400).json({
        success: false,
        message: `Voting is currently ${election.status}.`,
      });
    }

    const now = new Date();
    if (election.endTime && now > new Date(election.endTime)) {
      return res.status(400).json({ success: false, message: 'Voting period has closed.' });
    }

    if (!election.blindRsaPublic?.nHex || !election.blindRsaPublic?.eHex) {
      return res.status(400).json({
        success: false,
        message: 'Election does not have Chaum blind verification keys initialized.',
      });
    }

    const signatureValid = verifyUnblindedSignature(
      tokenMessage,
      unblindedSignatureHex,
      election.blindRsaPublic.eHex,
      election.blindRsaPublic.nHex
    );

    if (!signatureValid) {
      return res.status(403).json({
        success: false,
        message: 'Invalid Blind Signature: Token cannot be verified against Election Commission public key.',
      });
    }

    const candidate = await Candidate.findOne({ _id: candidateId, electionId });
    if (!candidate) {
      return res.status(400).json({
        success: false,
        message: 'Selected candidate does not exist in this election.',
      });
    }

    const tokenHash = sha256Hex(tokenMessage);
    try {
      await SpentBlindToken.create({ electionId, tokenHash });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(403).json({
          success: false,
          message: 'Double-Spend Blocked: This unblinded voting token has already been redeemed.',
        });
      }
      throw err;
    }

    const updatedElection = await Election.findOneAndUpdate(
      { _id: electionId },
      { $inc: { ballotSequenceCounter: 1 } },
      { new: true }
    );

    const sequenceIndex = updatedElection.ballotSequenceCounter;
    const prevHash = updatedElection.lastBallotHash || updatedElection.genesisHash || 'GENESIS';
    const receiptCode = generateReceiptCode();
    const inclusionReceiptHash = sha256Hex(`INCLUSION:${receiptCode}:${tokenHash}:${sequenceIndex}`);
    const ballotHash = computeBallotHash({
      electionId,
      candidateId,
      inclusionReceiptHash,
      sequenceIndex,
      prevHash,
    });

    await Ballot.create({
      electionId,
      candidateId,
      receiptCode,
      sequenceIndex,
      prevHash,
      ballotHash,
      inclusionReceiptHash,
      protocolVersion: 'v2-blind-chained',
    });

    const allBallots = await Ballot.find({ electionId }).sort({ sequenceIndex: 1 }).select('ballotHash receiptCode').lean();
    const allHashes = allBallots.map((b) => b.ballotHash || sha256Hex(b.receiptCode));
    const merkleRoot = computeMerkleRoot(allHashes);

    await Election.updateOne(
      { _id: electionId },
      { $set: { lastBallotHash: ballotHash, merkleRoot } }
    );

    return res.status(200).json({
      success: true,
      message: 'Unlinkable ballot cast, blind token burned, and block chained into cryptographic ledger.',
      inclusionReceiptHash,
      receiptCode,
      sequenceIndex,
      prevHash,
      ballotHash,
      merkleRoot,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to record anonymous blind-signed ballot.',
      error: error.message,
    });
  }
};

exports.verifyAuditChainV2 = async (req, res) => {
  try {
    const electionId = req.params.id;
    const election = await Election.findById(electionId).lean();
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    const ballots = await Ballot.find({ electionId })
      .sort({ sequenceIndex: 1, createdAt: 1 })
      .lean();

    let expectedPrev = election.genesisHash || 'GENESIS';
    let ballotChainValid = true;
    let tamperedBlockIndex = null;
    const chainSummary = [];
    const ballotHashes = [];

    for (const b of ballots) {
      const receiptKey = b.inclusionReceiptHash || b.receiptCode;
      const recomputedHash = computeBallotHash({
        electionId: b.electionId,
        candidateId: b.candidateId,
        inclusionReceiptHash: receiptKey,
        sequenceIndex: b.sequenceIndex || 0,
        prevHash: b.prevHash || 'GENESIS',
      });

      const hashMatches = b.protocolVersion === 'v2-blind-chained'
        ? (b.ballotHash === recomputedHash && b.prevHash === expectedPrev)
        : true;

      if (!hashMatches && tamperedBlockIndex === null) {
        ballotChainValid = false;
        tamperedBlockIndex = b.sequenceIndex;
      }

      if (b.protocolVersion === 'v2-blind-chained') {
        expectedPrev = b.ballotHash;
      }
      const effectiveHash = b.protocolVersion === 'v2-blind-chained'
        ? recomputedHash
        : (b.ballotHash || sha256Hex(b.receiptCode));
      ballotHashes.push(effectiveHash);

      chainSummary.push({
        sequenceIndex: b.sequenceIndex,
        inclusionReceiptHash: receiptKey,
        prevHash: b.prevHash,
        ballotHash: b.ballotHash,
        valid: hashMatches,
        timestamp: b.createdAt,
      });
    }

    const computedMerkleRoot = computeMerkleRoot(ballotHashes);
    const merkleRootMatches = !election.merkleRoot || election.merkleRoot === computedMerkleRoot;
    if (!merkleRootMatches) {
      ballotChainValid = false;
    }

    const adminLogs = await AdminAuditLog.find({ electionId }).sort({ sequenceIndex: 1 }).lean();
    let expectedAdminPrev = sha256Hex(`AUDIT-GENESIS:${String(electionId)}`);
    let adminLogChainValid = true;
    let tamperedAdminLogIndex = null;

    for (const log of adminLogs) {
      const payload = `${log.sequenceIndex}|${String(log.electionId || 'GLOBAL')}|${log.action}|${String(log.actorId)}|${JSON.stringify(log.metadata || {})}|${log.prevLogHash}`;
      const recomputedLogHash = sha256Hex(payload);
      if (log.prevLogHash !== expectedAdminPrev || log.logHash !== recomputedLogHash) {
        adminLogChainValid = false;
        if (tamperedAdminLogIndex === null) tamperedAdminLogIndex = log.sequenceIndex;
      }
      expectedAdminPrev = log.logHash;
    }

    return res.status(200).json({
      success: true,
      electionId,
      status: election.status,
      totalBallots: ballots.length,
      genesisHash: election.genesisHash,
      storedMerkleRoot: election.merkleRoot,
      computedMerkleRoot,
      merkleRootMatches,
      ballotChainValid,
      tamperedBlockIndex,
      adminLogChainValid,
      tamperedAdminLogIndex,
      chainSummary,
      adminLogs: adminLogs.map((l) => ({
        sequenceIndex: l.sequenceIndex,
        action: l.action,
        actorName: l.actorName,
        actorRole: l.actorRole,
        logHash: l.logHash,
        prevLogHash: l.prevLogHash,
        createdAt: l.createdAt,
      })),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to audit cryptographic chain.',
      error: error.message,
    });
  }
};

exports.getPublicReceiptsV2 = async (req, res) => {
  try {
    const electionId = req.params.id;
    const election = await Election.findById(electionId).lean();
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    if (election.status !== 'closed') {
      return res.status(403).json({
        success: false,
        message: 'Public inclusion receipt bulletin is published after polls close to mitigate real-time coercion.',
      });
    }

    const ballots = await Ballot.find({ electionId })
      .sort({ sequenceIndex: 1 })
      .select('sequenceIndex inclusionReceiptHash receiptCode ballotHash createdAt')
      .lean();

    return res.status(200).json({
      success: true,
      electionId,
      title: election.title,
      merkleRoot: election.merkleRoot,
      totalPublishedReceipts: ballots.length,
      receipts: ballots.map((b) => ({
        sequenceIndex: b.sequenceIndex,
        inclusionReceiptHash: b.inclusionReceiptHash || sha256Hex(b.receiptCode),
        ballotHash: b.ballotHash,
        timestamp: b.createdAt,
      })),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve public receipts.',
    });
  }
};

exports.getMerkleInclusionProofV2 = async (req, res) => {
  try {
    const { id: electionId, receiptHash } = req.params;
    const election = await Election.findById(electionId).lean();
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    const ballots = await Ballot.find({ electionId })
      .sort({ sequenceIndex: 1, createdAt: 1 })
      .lean();

    const cleanQuery = String(receiptHash || '').trim().toUpperCase();
    const idx = ballots.findIndex(
      (b) =>
        (b.inclusionReceiptHash && b.inclusionReceiptHash.toUpperCase() === cleanQuery) ||
        (b.receiptCode && b.receiptCode.toUpperCase() === cleanQuery)
    );

    if (idx === -1) {
      return res.status(404).json({
        success: false,
        verified: false,
        message: 'Inclusion receipt hash not found in election Merkle ledger.',
      });
    }

    const hashes = ballots.map((b) =>
      b.protocolVersion === 'v2-blind-chained'
        ? computeBallotHash({
            electionId: b.electionId,
            candidateId: b.candidateId,
            inclusionReceiptHash: b.inclusionReceiptHash || b.receiptCode,
            sequenceIndex: b.sequenceIndex || 0,
            prevHash: b.prevHash || 'GENESIS',
          })
        : (b.ballotHash || sha256Hex(b.receiptCode))
    );
    const merkleRoot = computeMerkleRoot(hashes);
    const proof = buildMerkleProof(hashes, idx);
    const targetBallot = ballots[idx];

    return res.status(200).json({
      success: true,
      verified: true,
      electionTitle: election.title,
      sequenceIndex: targetBallot.sequenceIndex,
      inclusionReceiptHash: targetBallot.inclusionReceiptHash || targetBallot.receiptCode,
      leafHash: hashes[idx],
      merkleRoot,
      proof,
      timestamp: targetBallot.createdAt,
      coercionSafeNotice: 'Inclusion verified in cryptographic Merkle tree without disclosing candidate selection.',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to build Merkle inclusion proof.',
      error: error.message,
    });
  }
};
