const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const root = __dirname;
const port = Number(process.env.PORT) || 3000;

const DEFAULT_ADSENSE_CLIENT_ID = 'ca-pub-3817129585182156';

function getAdsConfig() {
  const rawClient = (process.env.ADSENSE_CLIENT_ID || DEFAULT_ADSENSE_CLIENT_ID).trim();
  const clientId = /^ca-pub-\d{10,20}$/.test(rawClient) ? rawClient : '';
  return {
    clientId,
    slots: {
      menu: (process.env.ADSENSE_SLOT_MENU || '').trim(),
      gameover: (process.env.ADSENSE_SLOT_GAMEOVER || '').trim(),
      pause: (process.env.ADSENSE_SLOT_PAUSE || '').trim(),
    },
    h5Interstitial: process.env.ADSENSE_H5_INTERSTITIAL !== 'false',
  };
}

app.get('/ads-config.js', (req, res) => {
  const cfg = getAdsConfig();
  res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(`window.__BLACKOUT_ADS_CONFIG__ = ${JSON.stringify(cfg)};\n`);
});

app.get('/ads.txt', (req, res) => {
  const { clientId } = getAdsConfig();
  if (!clientId) {
    res.status(404).type('text/plain').send('# Set ADSENSE_CLIENT_ID to publish ads.txt\n');
    return;
  }
  const pubId = clientId.replace(/^ca-/, '');
  res.type('text/plain').send(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`);
});

function serveIndex(req, res) {
  const indexPath = path.join(root, 'index.html');
  fs.readFile(indexPath, 'utf8', (err, html) => {
    if (err) {
      res.status(500).type('text/plain').send('Failed to load index.html');
      return;
    }
    const { clientId } = getAdsConfig();
    if (clientId && !html.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js')) {
      const headTags =
        `<meta name="google-adsense-account" content="${clientId}" />\n` +
        `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${clientId}" crossorigin="anonymous"></script>\n`;
      html = html.replace('</head>', `${headTags}</head>`);
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(html);
  });
}

app.get(['/', '/index.html'], serveIndex);

app.use(express.static(root, {
  index: false,
  setHeaders: (res, filePath) => {
    res.setHeader('Cache-Control', 'no-cache');
    if (filePath.endsWith('.js')) {
      res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
    }
  },
}));

app.listen(port, '0.0.0.0', () => {
  console.log('');
  console.log('  BLACKOUT OPS');
  console.log('  http://0.0.0.0:' + port);
  console.log('');
});
