const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

// Create a group and automatically add its creator
router.post('/', auth('student'), async (req, res, next) => {
  const { name } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Group name is required' });
  }

  const client = await db.connect();

  try {
    await client.query('BEGIN');

    const existing = await client.query(
      'SELECT group_id FROM group_members WHERE user_id = $1',
      [req.user.id]
    );

    if (existing.rows.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'You already belong to a group' });
    }

    const group = await client.query(
      'INSERT INTO groups (name, created_by) VALUES ($1, $2) RETURNING *',
      [name.trim(), req.user.id]
    );

    await client.query(
      'INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)',
      [group.rows[0].id, req.user.id]
    );

    await client.query('COMMIT');
    res.status(201).json(group.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// Get the logged-in student's group and members
router.get('/my', auth('student'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT g.id, g.name, g.created_by,
              u.id AS member_id, u.name AS member_name,
              u.email, u.student_id
       FROM groups g
       JOIN group_members gm ON gm.group_id = g.id
       JOIN users u ON u.id = gm.user_id
       WHERE g.id = (
         SELECT group_id FROM group_members WHERE user_id = $1
       )
       ORDER BY u.name`,
      [req.user.id]
    );

    if (!rows.length) {
      return res.json({ group: null, members: [] });
    }

    const group = {
      id: rows[0].id,
      name: rows[0].name,
      created_by: rows[0].created_by
    };

    const members = rows.map(row => ({
      id: row.member_id,
      name: row.member_name,
      email: row.email,
      student_id: row.student_id
    }));

    res.json({ group, members });
  } catch (err) {
    next(err);
  }
});

// Add a student using their email or student ID
router.post('/:groupId/members', auth('student'), async (req, res, next) => {
  const { email, studentId } = req.body;

  if (!email && !studentId) {
    return res.status(400).json({ error: 'Email or student ID is required' });
  }

  try {
    const membership = await db.query(
      `SELECT group_id FROM group_members
       WHERE user_id = $1 AND group_id = $2`,
      [req.user.id, req.params.groupId]
    );

    if (!membership.rows.length) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }

    const student = await db.query(
      `SELECT id, name, email, student_id
       FROM users
       WHERE role = 'student' AND
       (email = $1 OR student_id = $2)`,
      [email ? email.toLowerCase() : null, studentId || null]
    );

    if (!student.rows.length) {
      return res.status(404).json({ error: 'Student not found' });
    }

    if (student.rows.length > 1) {
      return res.status(400).json({ error: 'Please provide only one matching identifier' });
    }

    if (student.rows[0].id === req.user.id) {
      return res.status(400).json({ error: 'You are already in this group' });
    }

    await db.query(
      'INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)',
      [req.params.groupId, student.rows[0].id]
    );

    res.status(201).json({
      message: 'Student added successfully',
      member: student.rows[0]
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'This student already belongs to a group' });
    }
    next(err);
  }
});

module.exports = router;
