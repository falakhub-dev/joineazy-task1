const fs = require('fs');
const path = require('path');
const db = require('./db');

db.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))
  .then(() => console.log('Tables ready'))
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => db.end());
