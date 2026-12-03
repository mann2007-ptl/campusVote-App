const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const connectDB = require('./config/db');

dotenv.config();

const createApp = () => {
  const app = express();

  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, X-Device-Attestation, X-Vote-Nonce');
    res.header('Access-Control-Allow-Private-Network', 'true');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use((req, res, next) => {
    const isAnonChannel =
      req.originalUrl.includes('/anonymous-cast') ||
      req.originalUrl.includes('/cast-nonce');
    if (isAnonChannel) {
      delete req.headers['x-forwarded-for'];
      delete req.headers['x-real-ip'];
      console.log(`[EPOCH-MIX] ${req.method} /api/v2/elections/[REDACTED]/anon-channel`);
    } else {
      console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.originalUrl}`);
    }
    next();
  });

  app.use('/api/auth', require('./routes/auth.routes'));
  app.use('/api/elections', require('./routes/election.routes'));
  app.use('/api/v2/auth', require('./routes/authV2.routes'));
  app.use('/api/v2/elections', require('./routes/electionV2.routes'));

  app.get('/api/health', (req, res) => {
    res.status(200).json({
      success: true,
      app: 'CampusVote API',
      status: 'Operational',
      version: '2.0.0',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/health', (req, res) => {
    res.status(200).json({
      success: true,
      app: 'CampusVote API',
      status: 'Operational',
      version: '2.0.0',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/', (req, res) => {
    res.status(200).json({
      app: 'CampusVote API',
      status: 'Operational',
      version: '2.0.0',
      timestamp: new Date().toISOString(),
    });
  });

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: `Endpoint ${req.originalUrl} not found on CampusVote server.`,
    });
  });

  app.use((err, req, res, next) => {
    console.error('[Unhandled Server Error]', err);
    res.status(500).json({
      success: false,
      message: 'Internal server error occurred.',
      error: process.env.NODE_ENV === 'production' ? null : err.message,
    });
  });

  return app;
};

const app = createApp();

if (require.main === module) {
  connectDB();
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[CampusVote Server] Running on port ${PORT}`);
  });
}

module.exports = { app, createApp };
