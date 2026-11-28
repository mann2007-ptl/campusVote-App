const mongoose = require('mongoose');

const connectDB = async () => {
  const primaryUri = process.env.MONGO_URI;
  const fallbackUri = 'mongodb://127.0.0.1:27017/campusvote';

  if (primaryUri) {
    try {
      const conn = await mongoose.connect(primaryUri, {
        serverSelectionTimeoutMS: 4000,
      });
      console.log(`[CampusVote Database] Connected to Primary DB: ${conn.connection.host}`);
      return;
    } catch (error) {
      console.warn(`[CampusVote Database] Primary DB connection failed: ${error.message}`);
      console.log(`[CampusVote Database] Attempting local fallback: ${fallbackUri}`);
    }
  }

  try {
    const fallbackConn = await mongoose.connect(fallbackUri, {
      serverSelectionTimeoutMS: 4000,
    });
    console.log(`[CampusVote Database] Connected to Local DB: ${fallbackConn.connection.host}`);
  } catch (fallbackError) {
    console.error(`[CampusVote Database Error] ${fallbackError.message}`);
  }
};

module.exports = connectDB;
