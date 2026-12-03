const Election = require('../models/Election');
const Candidate = require('../models/Candidate');
const Participation = require('../models/Participation');
const Ballot = require('../models/Ballot');
const generatePin = require('../utils/generatePin');
const generateReceiptCode = require('../utils/generateReceipt');


const verifyElectionWindow = async (election) => {
  const now = new Date();
  if (election.status === 'open') {
    if (election.startTime && new Date(election.startTime) > now) {
      election.startTime = new Date(Date.now() - 1000);
      await election.save();
    }
    if (election.endTime && now > new Date(election.endTime)) {
      election.status = 'closed';
      await election.save();
    }
  }
  return election;
};




exports.createElection = async (req, res) => {
  try {
    const { title, position, description, startTime, endTime, status } = req.body;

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

    const election = await Election.create({
      title: title.trim(),
      position: position.trim(),
      description: description ? description.trim() : '',
      pin,
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      status: status || 'nomination',
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: 'Election created successfully.',
      election,
    });
  } catch (error) {
    console.error('[Create Election Error]', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create election.',
      error: error.message,
    });
  }
};




exports.getElections = async (req, res) => {
  try {
    let elections;

    if (req.user.role === 'admin' || req.user.role === 'observer') {
      elections = await Election.find().sort({ createdAt: -1 });
    } else {
      elections = await Election.find({ status: { $in: ['nomination', 'open', 'closed'] } }).sort({ createdAt: -1 });
    }

    const isPrivileged = req.user.role === 'admin' || req.user.role === 'observer';
    const updatedElections = await Promise.all(
      elections.map(async (elec) => {
        await verifyElectionWindow(elec);
        const doc = elec.toObject();
        const candFilter = isPrivileged
          ? { electionId: elec._id }
          : { electionId: elec._id, nominationStatus: { $in: ['approved', 'nominated'] } };
        const candList = await Candidate.find(candFilter)
          .select('name studentId photoUrl department slogan nominationStatus isNota reviewNotes')
          .lean();
        candList.sort((a, b) => Number(Boolean(a.isNota)) - Number(Boolean(b.isNota)));
        doc.candidates = candList;
        doc.candidateCount = candList.length;

        if (req.user.role === 'voter' || req.user.role === 'candidate') {
          const hasVoted = await Participation.exists({ electionId: elec._id, userId: req.user._id });
          doc.hasVoted = !!hasVoted;
        }
        return doc;
      })
    );

    return res.status(200).json({
      success: true,
      count: updatedElections.length,
      elections: updatedElections,
    });
  } catch (error) {
    console.error('[Get Elections Error]', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve elections.',
      error: error.message,
    });
  }
};




exports.joinElectionByPin = async (req, res) => {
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
        message: 'No election found with this PIN code. Please verify and try again.',
      });
    }

    await verifyElectionWindow(election);

    
    const isPrivileged = req.user.role === 'admin' || req.user.role === 'observer';
    const candQuery = isPrivileged
      ? { electionId: election._id }
      : { electionId: election._id, nominationStatus: { $in: ['approved', 'nominated'] } };
    const candidates = await Candidate.find(candQuery).lean();
    candidates.sort((a, b) => Number(Boolean(a.isNota)) - Number(Boolean(b.isNota)));

    
    const hasVoted = await Participation.exists({
      electionId: election._id,
      userId: req.user._id,
    });

    return res.status(200).json({
      success: true,
      message: 'Joined election successfully.',
      election,
      candidates,
      hasVoted: !!hasVoted,
    });
  } catch (error) {
    console.error('[Join Election Error]', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to join election.',
      error: error.message,
    });
  }
};




exports.getElectionById = async (req, res) => {
  try {
    const election = await Election.findById(req.params.id);
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found.',
      });
    }

    await verifyElectionWindow(election);

    const isPrivileged = req.user.role === 'admin' || req.user.role === 'observer';
    const candQuery = isPrivileged
      ? { electionId: election._id }
      : { electionId: election._id, nominationStatus: { $in: ['approved', 'nominated'] } };
    const candidates = await Candidate.find(candQuery).lean();
    candidates.sort((a, b) => Number(Boolean(a.isNota)) - Number(Boolean(b.isNota)));
    const hasVoted = await Participation.exists({
      electionId: election._id,
      userId: req.user._id,
    });

    const totalVotes = await Ballot.countDocuments({ electionId: election._id });

    return res.status(200).json({
      success: true,
      election,
      candidates,
      hasVoted: !!hasVoted,
      totalVotes,
    });
  } catch (error) {
    console.error('[Get Election By ID Error]', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve election details.',
      error: error.message,
    });
  }
};




exports.addCandidate = async (req, res) => {
  try {
    const { name, photoUrl, manifesto } = req.body;
    const election = await Election.findById(req.params.id);

    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found.',
      });
    }

    
    if (election.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to add candidates to this election.',
      });
    }

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Candidate name is required.',
      });
    }

    
    let manifestoArray = [];
    if (Array.isArray(manifesto)) {
      manifestoArray = manifesto;
    } else if (typeof manifesto === 'string') {
      manifestoArray = manifesto
        .split('\n')
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
    }

    const candidate = await Candidate.create({
      electionId: election._id,
      name: name.trim(),
      photoUrl: photoUrl ? photoUrl.trim() : undefined,
      manifesto: manifestoArray,
    });

    return res.status(201).json({
      success: true,
      message: 'Candidate added successfully.',
      candidate,
    });
  } catch (error) {
    console.error('[Add Candidate Error]', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to add candidate.',
      error: error.message,
    });
  }
};

exports.registerCandidateNomination = async (req, res) => {
  try {
    const electionId = req.params.id || req.body.electionId;
    const {
      name,
      studentId,
      department,
      academicYear,
      slogan,
      photoUrl,
      manifesto,
      nominationPasskey,
    } = req.body;

    const election = await Election.findById(electionId);
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found.',
      });
    }

    if (req.user?.role !== 'candidate' && req.user?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Access restricted: Only certified Candidates and Election Commissioners may file nominations.',
      });
    }

    if (election.status === 'closed') {
      return res.status(400).json({
        success: false,
        message: 'This election is closed. Candidate nominations cannot be submitted.',
      });
    }

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Candidate full name is required.',
      });
    }

    if (!studentId || !studentId.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Candidate student roll number is required.',
      });
    }

    const cleanKey = String(nominationPasskey || '').trim();
    const validKey1 = process.env.CANDIDATE_NOMINATION_KEY || 'CANDIDATE-NOMINATION-2026';
    const validKey2 = process.env.ADMIN_SECURITY_KEY || 'CAMPUS_ADMIN_2026';
    const isCommissioner = req.user?.role === 'admin';

    if (!isCommissioner && cleanKey !== validKey1 && cleanKey !== validKey2) {
      return res.status(403).json({
        success: false,
        message: 'Invalid Candidate Nomination Clearance Key. Please obtain the official clearance passkey from the Election Commission or Faculty Advisor.',
      });
    }

    const existingCandidate = await Candidate.findOne({
      electionId: election._id,
      studentId: studentId.trim(),
    });

    if (existingCandidate) {
      return res.status(409).json({
        success: false,
        message: `Candidate with Roll No ${studentId.trim()} is already nominated for this election.`,
      });
    }

    let manifestoArray = [];
    if (Array.isArray(manifesto)) {
      manifestoArray = manifesto.filter((p) => p && String(p).trim().length > 0);
    } else if (typeof manifesto === 'string') {
      manifestoArray = manifesto
        .split('\n')
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
    }

    if (manifestoArray.length === 0) {
      manifestoArray = [
        'Advocate for student academic resources and fair representation',
        'Promote transparent campus leadership and student events',
        'Bridge student body feedback with university faculty council',
      ];
    }

    const initialNominationStatus =
      req.user?.role !== 'admin' && req.body.pendingReview === true ? 'pending' : 'approved';

    const candidate = await Candidate.create({
      electionId: election._id,
      name: name.trim(),
      studentId: studentId.trim(),
      department: department ? department.trim() : 'Computer Science & Engineering',
      academicYear: academicYear ? academicYear.trim() : 'Student Body',
      slogan: slogan ? slogan.trim() : 'Dedicated to Student Welfare & Excellence',
      photoUrl: photoUrl && photoUrl.trim() ? photoUrl.trim() : undefined,
      manifesto: manifestoArray,
      nominationStatus: initialNominationStatus,
      registeredBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message:
        initialNominationStatus === 'pending'
          ? 'Nomination filed! Pending Election Commission verification before ballot placement.'
          : 'Candidate nomination successfully certified and placed on the official ballot!',
      candidate,
    });
  } catch (error) {
    console.error('[Candidate Nomination Error]', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to process candidate nomination.',
      error: error.message,
    });
  }
};




exports.updateElectionStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!['draft', 'nomination', 'open', 'closed'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be 'draft', 'nomination', 'open', or 'closed'.",
      });
    }

    const election = await Election.findById(req.params.id);
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election not found.',
      });
    }

    if (election.createdBy && election.createdBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to modify this election.',
      });
    }

    election.status = status;
    if (status === 'open') {
      const now = new Date();
      if (!election.startTime || new Date(election.startTime) > now) {
        election.startTime = new Date(Date.now() - 1000);
      }
      if (!election.endTime || new Date(election.endTime) <= now) {
        election.endTime = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      }
    }
    await election.save();

    return res.status(200).json({
      success: true,
      message: `Election status changed to ${status}.`,
      election,
    });
  } catch (error) {
    console.error('[Update Status Error]', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update election status.',
      error: error.message,
    });
  }
};




exports.castVote = async (req, res) => {
  try {
    if (req.user.role !== 'voter') {
      return res.status(403).json({
        success: false,
        message: 'Candidates are not permitted to vote. Only certified student voters may cast ballots.',
      });
    }

    const { candidateId, verifiedBiometricHash } = req.body;
    const electionId = req.params.id;
    const userId = req.user._id;

    if (!candidateId) {
      return res.status(400).json({
        success: false,
        message: 'Candidate ID is required to cast a ballot.',
      });
    }

    if (req.user.biometricType === 'face' && req.user.faceBiometricHash) {
      if (!verifiedBiometricHash || verifiedBiometricHash !== req.user.faceBiometricHash) {
        return res.status(403).json({
          success: false,
          message: 'Biometric Impersonation Blocked: Scanned face does not match the enrolled biometric profile for this student voter ID. Ballot rejected!',
        });
      }
    }

    
    const election = await Election.findById(electionId);
    if (!election) {
      return res.status(404).json({
        success: false,
        message: 'Election does not exist.',
      });
    }

    await verifyElectionWindow(election);

    
    if (election.status !== 'open') {
      return res.status(400).json({
        success: false,
        message: `Voting is currently ${election.status}. Only open elections accept ballots.`,
      });
    }

    
    const now = new Date();
    if (election.startTime && now < new Date(election.startTime)) {
      election.startTime = new Date(Date.now() - 1000);
      await election.save();
    }

    if (election.endTime && now > new Date(election.endTime)) {
      return res.status(400).json({
        success: false,
        message: 'Voting period has closed.',
      });
    }

    
    const candidate = await Candidate.findOne({ _id: candidateId, electionId });
    if (!candidate) {
      return res.status(400).json({
        success: false,
        message: 'Selected candidate does not exist in this election.',
      });
    }

    
    const existingParticipation = await Participation.findOne({ electionId, userId });
    if (existingParticipation) {
      return res.status(403).json({
        success: false,
        message: 'You have already voted in this election. Ballots cannot be cast twice.',
      });
    }

    
    
    try {
      await Participation.create({ electionId, userId });
    } catch (err) {
      
      if (err.code === 11000) {
        return res.status(403).json({
          success: false,
          message: 'You have already voted in this election.',
        });
      }
      throw err;
    }

    
    const receiptCode = generateReceiptCode();
    await Ballot.create({
      electionId,
      candidateId,
      receiptCode,
    });

    return res.status(200).json({
      success: true,
      message: 'Vote cast and sealed successfully.',
      receiptCode,
    });
  } catch (error) {
    console.error('[Cast Vote Error]', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to record vote.',
      error: error.message,
    });
  }
};




exports.getTurnout = async (req, res) => {
  try {
    const electionId = req.params.id;
    const election = await Election.findById(electionId);
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    await verifyElectionWindow(election);

    const totalVotes = await Participation.countDocuments({ electionId });

    return res.status(200).json({
      success: true,
      electionId,
      totalVotes,
      status: election.status,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve turnout.',
      error: error.message,
    });
  }
};




exports.getResults = async (req, res) => {
  try {
    const electionId = req.params.id;
    const election = await Election.findById(electionId);
    if (!election) {
      return res.status(404).json({ success: false, message: 'Election not found.' });
    }

    await verifyElectionWindow(election);

    
    if (req.user.role !== 'admin' && req.user.role !== 'observer' && election.status !== 'closed') {
      return res.status(403).json({
        success: false,
        message: 'Election results are hidden until voting has formally closed.',
      });
    }

    const candidates = await Candidate.find({ electionId, nominationStatus: { $in: ['approved', 'nominated'] } });
    const totalVotes = await Ballot.countDocuments({ electionId });

    
    const voteAggregates = await Ballot.aggregate([
      { $match: { electionId: election._id } },
      { $group: { _id: '$candidateId', count: { $sum: 1 } } },
    ]);

    const countMap = {};
    voteAggregates.forEach((item) => {
      countMap[item._id.toString()] = item.count;
    });

    let maxHumanVotes = -1;
    const results = candidates.map((cand) => {
      const votes = countMap[cand._id.toString()] || 0;
      const percentage = totalVotes > 0 ? Number(((votes / totalVotes) * 100).toFixed(1)) : 0;
      if (!cand.isNota && votes > maxHumanVotes) maxHumanVotes = votes;

      return {
        id: cand._id,
        name: cand.name,
        photoUrl: cand.photoUrl,
        isNota: Boolean(cand.isNota),
        votes,
        percentage,
      };
    });

    
    results.sort((a, b) => b.votes - a.votes);

    const humanResults = results.filter((r) => !r.isNota);
    const notaResult = results.find((r) => r.isNota) || null;
    const topCandidates = totalVotes > 0 && maxHumanVotes >= 0 ? humanResults.filter((r) => r.votes === maxHumanVotes) : [];
    const notaWon = Boolean(notaResult && notaResult.votes > maxHumanVotes && totalVotes > 0);
    const isTie = !notaWon && topCandidates.length > 1;
    const winner = !notaWon && !isTie && topCandidates.length === 1 ? topCandidates[0] : null;

    return res.status(200).json({
      success: true,
      electionId,
      status: election.status,
      totalVotes,
      notaWon,
      isTie,
      winner,
      candidates: results,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to compute election results.',
      error: error.message,
    });
  }
};

exports.verifyReceipt = async (req, res) => {
  try {
    const { code } = req.params;
    const cleanCode = code ? code.trim().toUpperCase() : '';

    const ballot = await Ballot.findOne({
      $or: [{ receiptCode: cleanCode }, { inclusionReceiptHash: cleanCode }],
    });
    if (!ballot) {
      return res.status(404).json({
        success: false,
        message: 'No sealed ballot matches this cryptographic receipt code in the audit ledger.',
      });
    }

    const election = await Election.findById(ballot.electionId);

    return res.status(200).json({
      success: true,
      verified: true,
      receiptCode: cleanCode,
      electionTitle: election ? election.title : 'Official Campus Election',
      position: election ? election.position : 'Representative',
      timestamp: ballot.createdAt,
      message: 'Ballot verified. Cryptographically sealed in election ledger.',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to verify audit receipt.',
      error: error.message,
    });
  }
};
