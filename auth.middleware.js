// config/auth.middleware.js
const jwt = require('jsonwebtoken');
const db = require('./db');

// Verify JWT token
const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return res.status(401).json({ success: false, message: 'Access token required' });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Check if user still exists and not banned
    const [users] = await db.query(
      'SELECT id, name, email, role, is_banned FROM cd_users WHERE id = ?',
      [decoded.userId]
    );

    if (!users.length) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    if (users[0].is_banned) {
      return res.status(403).json({ success: false, message: 'Your account has been banned' });
    }

    req.user = users[0];
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Token expired, please login again' });
    }
    return res.status(401).json({ success: false, message: 'Invalid token' });
  }
};

// Require admin role
const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Admin access required' });
  }
  next();
};

// Require dev or admin role
const requireDev = (req, res, next) => {
  if (!['admin', 'dev'].includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'Dev or Admin access required' });
  }
  next();
};

module.exports = { verifyToken, requireAdmin, requireDev };
