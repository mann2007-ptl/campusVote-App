const buckets = new Map();

const createRateLimiter = ({ windowMs = 60000, max = 10, keyPrefix = 'global', message = 'Too many requests. Please try again later.' } = {}) => {
  return (req, res, next) => {
    const now = Date.now();
    const clientIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || 'unknown';
    const userPart = req.user?._id ? String(req.user._id) : 'anon';
    const key = `${keyPrefix}:${clientIp}:${userPart}`;

    const entry = buckets.get(key) || [];
    const recent = entry.filter((ts) => now - ts < windowMs);

    if (recent.length >= max) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        success: false,
        rateLimited: true,
        retryAfterSeconds: retryAfterSec,
        message,
      });
    }

    recent.push(now);
    buckets.set(key, recent);
    next();
  };
};

const clearRateLimiterBuckets = () => {
  buckets.clear();
};

module.exports = {
  createRateLimiter,
  clearRateLimiterBuckets,
};
