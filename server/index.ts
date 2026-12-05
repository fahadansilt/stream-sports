import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { apiRouter } from './routes/api.js';
import { ensureFootballSweep } from './services/healthMonitor.js';
import { getFootballMatches } from './services/matchesService.js';
import { getPlaylist } from './services/m3uParser.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(cors());
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', apiRouter);

  const clientDistDir = path.resolve(process.cwd(), 'dist/client');
  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  return app;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')).toLowerCase();

if (isDirectRun || config.nodeEnv === 'production') {
  const app = createApp();
  app.listen(config.port, config.host, () => {
    console.log(
      `[PitchCast] Football IPTV server listening on http://${config.host}:${config.port}`
    );
    // Warm M3U, football availability sweep, and match caches in background
    void getPlaylist()
      .then((pl) => ensureFootballSweep(pl.channels))
      .catch((err) =>
        console.warn('[PitchCast] Warm M3U/sweep warning:', err?.message ?? err)
      );
    void getFootballMatches().catch((err) =>
      console.warn('[PitchCast] Warm matches fetch warning:', err?.message ?? err)
    );
  });
}
