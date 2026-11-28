const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const User = require('./models/User');
const Election = require('./models/Election');
const Candidate = require('./models/Candidate');
const Participation = require('./models/Participation');
const Ballot = require('./models/Ballot');

dotenv.config();

const seedData = async () => {
  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/campusvote';
    await mongoose.connect(mongoUri);
    console.log('[Seed] Connected to MongoDB.');

    
    await User.deleteMany({});
    await Election.deleteMany({});
    await Candidate.deleteMany({});
    await Participation.deleteMany({});
    await Ballot.deleteMany({});
    console.log('[Seed] Cleared existing database records.');

    
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash('password123', salt);

    
    const admin = await User.create({
      name: 'Election Commissioner',
      email: 'admin@campus.edu',
      studentId: 'COMMISSION-01',
      passwordHash,
      role: 'admin',
    });
    console.log(`[Seed] Created Admin: ${admin.email} (Password: password123)`);

    
    const voter1 = await User.create({
      name: 'Alex Chen',
      email: 'alex@campus.edu',
      studentId: 'CS-2026-01',
      passwordHash,
      role: 'voter',
    });

    const voter2 = await User.create({
      name: 'Priya Sharma',
      email: 'priya@campus.edu',
      studentId: 'CS-2026-02',
      passwordHash,
      role: 'voter',
    });

    const voter3 = await User.create({
      name: 'Marcus Johnson',
      email: 'marcus@campus.edu',
      studentId: 'CS-2026-03',
      passwordHash,
      role: 'voter',
    });
    console.log('[Seed] Created 3 Voters: alex@campus.edu, priya@campus.edu, marcus@campus.edu');

    
    const startTime = new Date(Date.now() - 1000 * 60 * 60); 
    const endTime = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7); 

    const election = await Election.create({
      title: 'Computer Science Class Representative 2026',
      position: 'Class Representative',
      description: 'Annual election for the CS Department Student Council Representative.',
      pin: 'CV2026',
      startTime,
      endTime,
      status: 'open',
      createdBy: admin._id,
    });
    console.log(`[Seed] Created Active Election: "${election.title}" with PIN: ${election.pin}`);

    
    const candidates = await Candidate.create([
      {
        electionId: election._id,
        name: 'Sarah Jenkins',
        photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=500&q=80',
        manifesto: [
          'High-performance GPU workstations in Lab 3',
          'Weekly peer-led coding sessions & hackathons',
          'Extended 24/7 library access during exam weeks',
        ],
      },
      {
        electionId: election._id,
        name: 'David Kim',
        photoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=500&q=80',
        manifesto: [
          'Transparent grading rubric & direct feedback from faculty',
          'Open communication bridge with Department Dean',
          'Free student printing and thesis binding quota',
        ],
      },
      {
        electionId: election._id,
        name: 'Aaliyah Patel',
        photoUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=500&q=80',
        manifesto: [
          'Fresh, healthy and budget-friendly cafeteria meals',
          'Direct alumni mentorship & industry internship drive',
          'Inter-college robotics & esports tournament',
        ],
      },
    ]);
    console.log(`[Seed] Created ${candidates.length} Candidates with full manifestos.`);

    console.log('\n=============================================');
    console.log('✅ DATABASE SEEDING COMPLETED SUCCESSFULLY!');
    console.log('=============================================');
    console.log('ADMIN LOGIN:    admin@campus.edu    / password123');
    console.log('VOTER 1 LOGIN:  alex@campus.edu     / password123');
    console.log('VOTER 2 LOGIN:  priya@campus.edu    / password123');
    console.log('VOTER 3 LOGIN:  marcus@campus.edu   / password123');
    console.log(`ACTIVE PIN:     ${election.pin}`);
    console.log('=============================================\n');

    process.exit(0);
  } catch (error) {
    console.error('[Seed Error]', error);
    process.exit(1);
  }
};

seedData();
