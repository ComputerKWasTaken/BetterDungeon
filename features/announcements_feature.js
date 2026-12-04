// BetterDungeon - Announcements Feature
// Shows the active developer announcement (services/announcements.js) as a
// slim dismissible banner pinned to the top of the game viewport. This is
// the surface Android app users see; it overlays the page and never shifts
// the game's layout.

class AnnouncementsFeature {
  static id = 'announcements';

  constructor() {
    this.banner = null;
    this.message = null;
  }

  async init() {
    const announcements = globalThis.BetterDungeonAnnouncements;
    if (!announcements) return;
    try {
      this.render(await announcements.checkIfDue());
    } catch (error) {
      // Announcements are best-effort and must never break the page.
    }
  }

  render(message) {
    this.destroyBanner();
    this.message = message || null;
    if (!message) return;

    const banner = document.createElement('div');
    banner.className = 'bd-announcement-banner';
    banner.dataset.type = message.type === 'warning' ? 'warning' : 'info';
    banner.setAttribute('role', 'status');

    const icon = document.createElement('span');
    icon.className = 'bd-announcement-banner-icon';
    icon.setAttribute('aria-hidden', 'true');
    const glyph = document.createElement('span');
    glyph.className = 'icon-megaphone';
    icon.appendChild(glyph);
    banner.appendChild(icon);

    const text = document.createElement('span');
    text.className = 'bd-announcement-banner-text';
    text.textContent = message.text;
    banner.appendChild(text);

    if (message.url) {
      const link = document.createElement('a');
      link.className = 'bd-announcement-banner-link';
      link.href = message.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = message.urlLabel || 'Learn more';
      banner.appendChild(link);
    }

    if (message.dismissible !== false) {
      const dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className = 'bd-announcement-banner-dismiss';
      dismiss.setAttribute('aria-label', 'Dismiss announcement');
      dismiss.title = 'Dismiss';
      const dismissGlyph = document.createElement('span');
      dismissGlyph.className = 'icon-x';
      dismissGlyph.setAttribute('aria-hidden', 'true');
      dismiss.appendChild(dismissGlyph);
      dismiss.addEventListener('click', async () => {
        const id = this.message?.id;
        this.render(null);
        const announcements = globalThis.BetterDungeonAnnouncements;
        if (id && announcements) this.render(await announcements.dismiss(id));
      });
      banner.appendChild(dismiss);
    }

    this.banner = banner;
    document.body.appendChild(banner);
  }

  destroyBanner() {
    if (this.banner) {
      this.banner.remove();
      this.banner = null;
    }
  }

  destroy() {
    this.destroyBanner();
    this.message = null;
  }
}

// Make available globally
if (typeof window !== 'undefined') {
  window.AnnouncementsFeature = AnnouncementsFeature;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AnnouncementsFeature;
}
