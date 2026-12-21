const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

// Professor creates an assignment
router.post('/', auth('admin'), async (req, res, next) => {
  const { title, description, dueDate, onedriveLink, assignToAll = true, groupIds = [] } = req.body;

  if (!title || !dueDate || !onedriveLink) {
    return res.status(400).json({
      error: 'Title, due date and OneDrive link are required'
    });
  }

  if (!Number.isFinite(Date.parse(dueDate))) {
    return res.status(400).json({ error: 'Invalid due date' });
  }

  if (!assignToAll && (!Array.isArray(groupIds) || groupIds.length === 0)) {
    return res.status(400).json({ error: 'Select at least one group' });
  }

  const client = await db.connect();

  try {
    await client.query('BEGIN');

    const assignment = await client.query(
      `INSERT INTO assignments
       (title, description, due_date, onedrive_link, assign_to_all, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [title, description || null, dueDate, onedriveLink, assignToAll, req.user.id]
    );

    if (!assignToAll) {
      for (const groupId of groupIds) {
        await client.query(
          `INSERT INTO assignment_groups (assignment_id, group_id)
           VALUES ($1, $2)`,
          [assignment.rows[0].id, groupId]
        );
      }
    }

    await client.query('COMMIT');
    res.status(201).json(assignment.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// Professor views all assignments
router.get('/admin', auth('admin'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT a.*,
        (SELECT COUNT(*) FROM group_members gm
         WHERE a.assign_to_all OR gm.group_id IN (
           SELECT group_id FROM assignment_groups
           WHERE assignment_id = a.id
         )) AS total_students,
        (SELECT COUNT(*) FROM submissions s
         WHERE s.assignment_id = a.id) AS submitted_students
       FROM assignments a
       ORDER BY a.due_date DESC`
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Professor updates an assignment
router.put('/:id', auth('admin'), async (req, res, next) => {
  const { title, description, dueDate, onedriveLink } = req.body;

  try {
    const { rows } = await db.query(
      `UPDATE assignments
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           due_date = COALESCE($3, due_date),
           onedrive_link = COALESCE($4, onedrive_link)
       WHERE id = $5
       RETURNING *`,
      [title, description, dueDate, onedriveLink, req.params.id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Assignment not found' });
    }

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// Student views assignments assigned to their group
router.get('/', auth('student'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT a.*,
        EXISTS (
          SELECT 1 FROM submissions s
          WHERE s.assignment_id = a.id AND s.user_id = $1
        ) AS submitted
       FROM assignments a
       JOIN group_members gm ON gm.user_id = $1
       WHERE a.assign_to_all = TRUE
          OR EXISTS (
            SELECT 1 FROM assignment_groups ag
            WHERE ag.assignment_id = a.id
              AND ag.group_id = gm.group_id
          )
       ORDER BY a.due_date`,
      [req.user.id]
    );

    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Student confirms assignment submission
router.post('/:id/confirm', auth('student'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `INSERT INTO submissions (assignment_id, user_id, group_id)
       SELECT a.id, $1, gm.group_id
       FROM assignments a
       JOIN group_members gm ON gm.user_id = $1
       WHERE a.id = $2
         AND (
           a.assign_to_all = TRUE
           OR EXISTS (
             SELECT 1 FROM assignment_groups ag
             WHERE ag.assignment_id = a.id
               AND ag.group_id = gm.group_id
           )
         )
       ON CONFLICT (assignment_id, user_id) DO NOTHING
       RETURNING *`,
      [req.user.id, req.params.id]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: 'Assignment not found, not assigned to your group, or already confirmed'
      });
    }

    res.status(201).json({
      message: 'Submission confirmed successfully',
      submission: rows[0]
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
