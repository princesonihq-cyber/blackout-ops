/* ============================================================
   Google AdSense & H5 Games Ad Placement Integration
   - Display units in non-combat overlays (#menu, #pause, #gameover)
   - Interstitial adBreak between runs when H5 Games Ads is active
   - Zero ads during active combat or over the HUD
   ============================================================ */

const INTERSTITIAL_COOLDOWN_MS = 90_000;
const AD_TIMEOUT_MS = 3500;

export class AdManager {
  constructor() {
    const cfg = window.__BLACKOUT_ADS_CONFIG__ || {};
    this.clientId = typeof cfg.clientId === 'string' && /^ca-pub-\d{10,20}$/.test(cfg.clientId)
      ? cfg.clientId
      : '';
    this.slots = {
      menu: (cfg.slots && cfg.slots.menu) || '',
      gameover: (cfg.slots && cfg.slots.gameover) || '',
      pause: (cfg.slots && cfg.slots.pause) || '',
    };
    this.h5Enabled = cfg.h5Interstitial !== false;
    this.scriptLoaded = false;
    this.h5Configured = false;
    this.lastInterstitialAt = 0;
    this._mounted = new Set();
  }

  get enabled() {
    return Boolean(this.clientId);
  }

  init() {
    window.adsbygoogle = window.adsbygoogle || [];

    if (typeof window.adBreak !== 'function') {
      window.adBreak = function adBreakFallback(o) {
        window.adsbygoogle.push(o);
      };
    }
    if (typeof window.adConfig !== 'function') {
      window.adConfig = function adConfigFallback(o) {
        window.adsbygoogle.push(o);
      };
    }

    if (this.enabled) {
      this._ensureScript();
      if (this.h5Enabled && !this.h5Configured) {
        this.h5Configured = true;
        try {
          window.adConfig({
            preloadAdBreaks: 'on',
            sound: 'on',
          });
        } catch (e) {
          // Ignore if AdSense script hasn't initialized yet
        }
      }
    }

    this.renderPlaceholderOrUnit('ad-menu-slot', 'menu');
    this.renderPlaceholderOrUnit('ad-pause-slot', 'pause');
    this.renderPlaceholderOrUnit('ad-gameover-slot', 'gameover');
  }

  _ensureScript() {
    if (this.scriptLoaded || !this.clientId) return;
    const existing = document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]');
    if (existing) {
      this.scriptLoaded = true;
      return;
    }
    const s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(this.clientId)}`;
    document.head.appendChild(s);
    this.scriptLoaded = true;
  }

  renderPlaceholderOrUnit(containerId, slotKey) {
    const host = document.getElementById(containerId);
    if (!host) return;

    const slotId = this.slots[slotKey];
    const isMenu = slotKey === 'menu';

    if (this.enabled && slotId) {
      host.innerHTML =
        `<div class="ad-label">ADVERTISEMENT</div>` +
        `<div class="ad-frame ${isMenu ? 'ad-frame-banner' : 'ad-frame-modal'}">` +
        `<ins class="adsbygoogle" ` +
        `style="display:block" ` +
        `data-ad-client="${this.clientId}" ` +
        `data-ad-slot="${slotId}" ` +
        `data-ad-format="${isMenu ? 'horizontal' : 'auto'}" ` +
        `data-full-width-responsive="true"></ins>` +
        `</div>`;
      host.classList.add('ad-live');
      this._tryPushVisible(host);
      return;
    }

    // Reserve clean, unobtrusive ad slot layout when publisher/slot IDs are not set yet
    const sizeText = isMenu ? '728 × 90 RESPONSIVE BANNER' : 'RESPONSIVE DISPLAY UNIT';
    host.innerHTML =
      `<div class="ad-label">ADVERTISEMENT</div>` +
      `<div class="ad-frame ${isMenu ? 'ad-frame-banner' : 'ad-frame-modal'} ad-standby">` +
      `<span class="ad-standby-text">GOOGLE ADSENSE // ${sizeText}</span>` +
      `</div>`;
  }

  _tryPushVisible(host) {
    if (!host || !this.enabled) return;
    const ins = host.querySelector('ins.adsbygoogle');
    if (!ins || this._mounted.has(ins)) return;

    // AdSense throws if pushed while inside a display:none overlay or 0-width parent
    if (host.offsetParent === null || host.offsetWidth === 0) return;

    this._mounted.add(ins);
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (e) {
      // AdSense push error (e.g. blocked by extension); fail silently
    }
  }

  onMenuVisible() {
    requestAnimationFrame(() => {
      this._tryPushVisible(document.getElementById('ad-menu-slot'));
    });
  }

  onPauseVisible() {
    requestAnimationFrame(() => {
      this._tryPushVisible(document.getElementById('ad-pause-slot'));
    });
  }

  onGameOverVisible() {
    requestAnimationFrame(() => {
      this._tryPushVisible(document.getElementById('ad-gameover-slot'));
    });
  }

  showInterstitial({ onMute, onUnmute, onDone } = {}) {
    const finish = (() => {
      let called = false;
      return () => {
        if (called) return;
        called = true;
        if (typeof onUnmute === 'function') onUnmute();
        if (typeof onDone === 'function') onDone();
      };
    })();

    const now = Date.now();
    const withinCooldown = now - this.lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS;

    if (!this.enabled || !this.h5Enabled || withinCooldown || typeof window.adBreak !== 'function') {
      finish();
      return;
    }

    this.lastInterstitialAt = now;
    const fallbackTimer = setTimeout(finish, AD_TIMEOUT_MS);

    try {
      window.adBreak({
        type: 'next',
        name: 'redeploy-interstitial',
        beforeAd: () => {
          clearTimeout(fallbackTimer);
          if (typeof onMute === 'function') onMute();
        },
        afterAd: () => {
          if (typeof onUnmute === 'function') onUnmute();
        },
        adBreakDone: () => {
          clearTimeout(fallbackTimer);
          finish();
        },
      });
    } catch (e) {
      clearTimeout(fallbackTimer);
      finish();
    }
  }
}
