'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { openDb } = require('./db');
const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const db = openDb(process.env.DATABASE_PATH || path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'hacss.db'));
const distDir = path.join(__dirname, '..', 'dist');
const { app, seed } = createApp(db, { distDir });

const server = app.listen(PORT, HOST, () => {
  console.log(`[hacss] server listening on http://${HOST}:${PORT}`);
  if (seed.created) {
    console.log(`[hacss] administrator account created: username=${seed.username}${seed.generated ? ' (password generated at first boot — set ADMIN_PASSWORD in Settings to choose your own)' : ''}`);
    if (seed.generated && !process.env.ADMIN_PASSWORD) {
      // Reported once so the operator can sign in; set ADMIN_PASSWORD and delete data/hacss.db to rotate.
      console.log(`[hacss] initial admin password: ${seed.password}`);
    }
  }
  if (!fs.existsSync(distDir)) console.log('[hacss] warning: dist/ not found — run "npm run build" to build the client.');
});

const shutdown = () => {
  server.close(() => {
    try { db.close(); } catch { /* ignore */ }
    process.exit(0);
  });
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
