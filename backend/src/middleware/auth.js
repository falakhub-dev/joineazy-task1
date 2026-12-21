const jwt = require('jsonwebtoken');

// Checks the token, and the role if one is given
module.exports = (role) => (req, res, next) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Please log in' });
  }
  if (role && req.user.role !== role) return res.status(403).json({ error: 'Not allowed' });
  next();
};
