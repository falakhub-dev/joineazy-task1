const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');

const session = (u) => ({
  token: jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1d' }),
  user: { id: u.id, name: u.name, email: u.email, role: u.role },
});

router.post('/register', async (req, res) => {
  const { name, email, password, studentId, adminCode } = req.body || {};
  if (!name || !email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Name, email and a 6+ character password are required' });
  }
  // Only someone who knows ADMIN_CODE can register as professor
  if (adminCode && adminCode !== process.env.ADMIN_CODE) {
    return res.status(403).json({ error: 'Wrong admin code' });
  }
  const role = adminCode ? 'admin' : 'student';
  try {
    const { rows } = await db.query(
      `INSERT INTO users (name, email, student_id, password_hash, role)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name, email.toLowerCase(), studentId || null, await bcrypt.hash(password, 10), role]
    );
    res.status(201).json(session(rows[0]));
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email or student ID already used' });
    throw err;
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [String(email).toLowerCase()]);
  if (!rows[0] || !(await bcrypt.compare(String(password), rows[0].password_hash))) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  res.json(session(rows[0]));
});

module.exports = router;
