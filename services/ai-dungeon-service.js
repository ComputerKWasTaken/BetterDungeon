// BetterDungeon — AI Dungeon Service
// Centralized DOM query layer for AI Dungeon's adventure page.
// Provides stable selectors based on ARIA labels, roles, and scarce IDs
// so that selector updates only need to happen in one place.
// Reference: docs/INPUT-MENU.md for the current Alpha selector contract;
// Project Management/docs/13-DOM/ contains the broader historical DOM reference.

class AIDungeonService {

  // ==================== CENTRALIZED SELECTORS ====================
  // Stable selectors derived from AI Dungeon's ARIA attributes and IDs.
  // These survive framework updates better than volatile atomic CSS classes.

  static SEL = {
    // --- Core IDs (scarce but reliable) ---
    GAMEPLAY_OUTPUT:      '#gameplay-output',
    TEXT_INPUT:           '#game-text-input',
    BLUR_BUTTON:         '#game-blur-button',        // Reused across multiple nav-bar buttons — always disambiguate with aria-label
    SATURATE_FILTER:     '#gameplay-saturate',
    ACTION_ICON:         '#action-icon',
    ACTION_TEXT:         '#action-text',
    TRANSITION_OPACITY:  '#transition-opacity',
    MODEL_SWITCHER_ID:   '#model-switcher-title',

    // --- Navigation Bar ---
    NAV_BAR:             '[aria-label="Navigation bar"]',
    GAME_MENU:           '[aria-label="Game Menu"]',
    GAME_SETTINGS:       '[aria-label="Game settings"]',
    UNDO:                '[aria-label="Undo change"]',
    REDO:                '[aria-label="Redo change"]',
    MODEL_SWITCHER_BTN:  '[aria-label="Model Switcher"]',
    STORY_TITLE:         '[aria-label^="Story title:"]',

    // --- Input Area ---
    SUBMIT_ACTION:       '[aria-label="Submit action"]',
    CLOSE_INPUT:         '[aria-label="Close text input"]',
    CHANGE_MODE:         '[aria-label="Change input mode"]',
    CLOSE_MODE_MENU:     '[aria-label="Close \'Input Mode\' menu"]',
    MOBILE_MODE_MENU:    '[role="menu"][aria-label="Input mode"]',
    SEE_MENU_TRIGGER:    '[aria-label="See"][aria-haspopup="menu"]',

    // --- Command Bar ---
    COMMAND_BAR:         '[aria-label="Command bar"]',
    CMD_TAKE_TURN:       '[aria-label="Command: take a turn"]',
    CMD_CONTINUE:        '[aria-label="Command: continue"]',
    CMD_RETRY:           '[aria-label="Command: retry"]',
    CMD_ERASE:           '[aria-label="Command: erase"]',

    // --- Model Switcher Dialog ---
    MODEL_DIALOG:        '[role="dialog"][aria-labelledby="model-switcher-title"]',

    // --- Settings Panel ---
    CLOSE_SETTINGS:      '[aria-label="Close settings"]',
    SECTION_TABS:        '[aria-label="Section Tabs"]',
    TAB:                 '[role="tab"]',
    TABLIST:             '[role="tablist"]',

    // --- Settings Accordions ---
    ACCESSIBILITY:       '[aria-label="Accessibility"]',
    BEHAVIOR:            '[aria-label="Behavior"]',

    // --- Plot Textareas (targeted by placeholder substring) ---
    AI_INSTRUCTIONS:     'textarea[placeholder*="Influence the AI\'s responses"]',
    AUTHORS_NOTE:        'textarea[placeholder*="Influence the AI\'s writing style"]',
    PLOT_ESSENTIALS:     'textarea[placeholder*="important information about the adventure"]',

    // --- Story Cards Section ---
    GRID_VIEW:           '[aria-label="Grid view"]',
    LIST_VIEW:           '[aria-label="List view"]',
    COMPACT_VIEW:        '[aria-label="Compact view"]',
    SEARCH_BOX:          '[role="searchbox"][placeholder="Search"]',
    CARD_TYPE_BADGE:     'span[aria-label^="type:"]',    // e.g. aria-label="type: character"
    CARD_HEADING:        'h1[role="heading"]',            // Card name inside role="button" cards
    CREATE_STORY_CARD:   '[aria-label="Create Story Card"]', // "Create Story Card" button in toolbar
    IMPORT_CARDS:        '[aria-label="import story cards"]',
    EXPORT_CARDS:        '[aria-label="export story cards"]',

    // --- Structural Classes (Tamagui) ---
    IS_BUTTON:           '.is_Button',
    IS_VIEW:             '.is_View',
    IS_TEXT:             '.is_Text',
    IS_TEXTAREA:         '.is_TextArea',
    FONT_ICONS:          '.font-icons, .font_icons',
    FONT_BODY:           '.font_body',
    ICON_GLYPH:          '[data-slot="platform-icon-glyph"], .font-icons, .font_icons',
    FONT_HEADING:        '.font_heading',
    FONT_MONO:           '.font_mono',
  };

  // Input mode selectors keyed by lowercase mode name
  static MODES = {
    do:      '[aria-label="Set to \'Do\' mode"]',
    say:     '[aria-label="Set to \'Say\' mode"]',
    story:   '[aria-label="Set to \'Story\' mode"]',
    guide:   '[aria-label="Set to \'Guide\' mode"]',
    see:     '[aria-label="Set to \'See\' mode"]',
    try:     '[aria-label="Set to \'Try\' mode"]',
    command: '[aria-label="Set to \'Command\' mode"]',
  };

  // Media generation is a one-shot action, not a text input mode. Keep See
  // in MODES only as a compatibility lookup for the older production UI.
  static INPUT_ACTIONS = {
    image: '[aria-label="Generate an image"]',
    video: '[aria-label="Generate a video"]'
  };

  // Icon glyphs for each native input mode (useful for submit-button identification)
  static MODE_ICONS = {
    do:    'w_run',
    say:   'w_comment',
    story: 'w_paper_plane',
    guide: 'w_compass',
    see:   'w_image',
  };

  // CDN base for theme sprite sheets
  static THEME_SPRITE_BASE = 'https://latitude-standard-pull-zone-1.b-cdn.net/site_assets/aidungeon/client/themes/';

  // ==================== CONSTRUCTOR & DEBUG ====================

  constructor() {
    this.domUtils = window.DOMUtils;
    this.debug = false;
  }

  log(message, ...args) {
    if (this.debug) {
      console.log('[AIDungeonService]', message, ...args);
    }
  }

  // ==================== PAGE DETECTION ====================

  // Whether the current hostname is AI Dungeon
  isOnAIDungeon() {
    return window.location.hostname.includes('aidungeon.com');
  }

  // Whether the URL indicates an active adventure
  isOnAdventurePage() {
    return window.location.pathname.includes('/adventure/');
  }

  // Extract the adventure UUID from the URL, or null
  getAdventureId() {
    const match = window.location.pathname.match(/\/adventure\/([^/]+)/);
    return match ? match[1] : null;
  }

  // Checks for actual adventure UI elements, not just the URL
  isAdventureUIReady() {
    return !!(this.getGameplayOutput() && (this.getSettingsButton() || this.getNavBar()));
  }

  // ==================== ELEMENT QUERIES ====================
  // Single-element getters returning the DOM node or null.
  // Features should prefer these over raw querySelector calls so
  // selector updates only need to happen here.

  // --- Navigation Bar ---
  getNavBar()             { return document.querySelector(AIDungeonService.SEL.NAV_BAR); }
  getGameMenuButton()     { return document.querySelector(AIDungeonService.SEL.GAME_MENU); }
  getSettingsButton()     { return document.querySelector(AIDungeonService.SEL.GAME_SETTINGS); }
  getUndoButton()         { return document.querySelector(AIDungeonService.SEL.UNDO); }
  getRedoButton()         { return document.querySelector(AIDungeonService.SEL.REDO); }
  getModelSwitcherButton(){ return document.querySelector(AIDungeonService.SEL.MODEL_SWITCHER_BTN); }
  getStoryTitle()         { return document.querySelector(AIDungeonService.SEL.STORY_TITLE); }

  // Returns the story title text, e.g. "You're the Eccentric Cousin"
  getStoryTitleText() {
    return this.getStoryTitle()?.textContent?.trim() || null;
  }

  // Returns the current AI model name from the Model Switcher button image alt
  getCurrentModelName() {
    const img = this.getModelSwitcherButton()?.querySelector('img');
    return img?.alt || null;
  }

  // --- Story Output ---
  getGameplayOutput()     { return document.querySelector(AIDungeonService.SEL.GAMEPLAY_OUTPUT); }
  getTransitionOpacity()  { return document.querySelector(AIDungeonService.SEL.TRANSITION_OPACITY); }

  // Returns all #action-icon elements (one per story action block)
  getActionIcons()        { return document.querySelectorAll(AIDungeonService.SEL.ACTION_ICON); }
  // Returns all #action-text elements
  getActionTexts()        { return document.querySelectorAll(AIDungeonService.SEL.ACTION_TEXT); }

  // --- Input Area ---
  getTextInput()          { return document.querySelector(AIDungeonService.SEL.TEXT_INPUT); }
  getSubmitButton()       { return document.querySelector(AIDungeonService.SEL.SUBMIT_ACTION); }
  getCloseInputButton()   { return document.querySelector(AIDungeonService.SEL.CLOSE_INPUT); }
  getModeButton()         { return document.querySelector(AIDungeonService.SEL.CHANGE_MODE); }
  getCloseModeMenuButton(){ return document.querySelector(AIDungeonService.SEL.CLOSE_MODE_MENU); }

  // --- Command Bar ---
  getCommandBar()         { return document.querySelector(AIDungeonService.SEL.COMMAND_BAR); }
  getTakeATurnButton()    { return document.querySelector(AIDungeonService.SEL.CMD_TAKE_TURN); }
  getContinueButton()     { return document.querySelector(AIDungeonService.SEL.CMD_CONTINUE); }
  getRetryButton()        { return document.querySelector(AIDungeonService.SEL.CMD_RETRY); }
  getEraseButton()        { return document.querySelector(AIDungeonService.SEL.CMD_ERASE); }

  // --- Model Switcher Dialog ---
  getModelDialog()        { return document.querySelector(AIDungeonService.SEL.MODEL_DIALOG); }
  isModelSwitcherOpen()   { return !!this.getModelDialog(); }

  // --- Settings Panel ---
  getCloseSettingsButton(){ return document.querySelector(AIDungeonService.SEL.CLOSE_SETTINGS); }
  getSectionTabsContainer() { return document.querySelector(AIDungeonService.SEL.SECTION_TABS); }

  // ==================== INPUT MODE QUERIES ====================

  // Icon glyphs still render as ligature text (w_<name>), but the current
  // Beta/Alpha build puts them in a [data-slot="platform-icon-glyph"] span
  // (.font-icons); older builds used .font_icons elements.
  getIconGlyphElement(container) {
    return container?.querySelector(AIDungeonService.SEL.ICON_GLYPH) || null;
  }

  // The mode label inside the pill or a mode button. Older builds used a
  // .font_body span; the current build uses a plain span whose text is the
  // mode name, sitting next to glyph spans. A label candidate is a leaf
  // span whose text carries no w_ glyph token.
  getModeLabelElement(container) {
    if (!container) return null;
    const legacy = container.querySelector('.font_body');
    if (legacy) return legacy;
    for (const span of container.querySelectorAll('span')) {
      if (span.querySelector('span')) continue;
      if (span.matches(AIDungeonService.SEL.ICON_GLYPH)) continue;
      const text = span.textContent.trim();
      if (text && !/\bw_[a-z0-9_]+\b/i.test(text)) return span;
    }
    return null;
  }

  // Returns the expanded input mode menu container, or null if closed
  getInputModeMenu() {
    const mobile = document.querySelector(AIDungeonService.SEL.MOBILE_MODE_MENU);
    if (mobile && mobile.getAttribute('data-state') !== 'closed') return mobile;
    const doBtn = document.querySelector(AIDungeonService.MODES.do);
    const menu = doBtn?.parentElement;
    if (menu && this.isHorizontalSeeMenu(menu)) {
      const style = window.getComputedStyle(menu);
      // The action dock itself is aria-hidden even while its controls are
      // visible. Only the strip's own visibility reflects the open state.
      if (menu.getAttribute('aria-hidden') === 'true' || style.display === 'none'
        || style.visibility === 'hidden' || style.opacity === '0') return null;
    }
    return menu || null;
  }

  isMobileModeMenu(menu = this.getInputModeMenu()) {
    return menu?.matches(AIDungeonService.SEL.MOBILE_MODE_MENU) || false;
  }

  isHorizontalSeeMenu(menu = this.getInputModeMenu()) {
    return !!menu?.querySelector(AIDungeonService.SEL.SEE_MENU_TRIGGER);
  }

  usesCompactInput() {
    return this.getModeButton()?.getAttribute('aria-haspopup') === 'menu'
      || document.querySelector('.gameplay-action-input-dock')?.getAttribute('data-mobile') === 'true'
      || window.BetterDungeonPlatform?.has('touchControls') || false;
  }

  getSeeMenuTrigger() {
    return this.getInputModeMenu()?.querySelector(AIDungeonService.SEL.SEE_MENU_TRIGGER) || null;
  }

  getSeeActionMenu() {
    const trigger = this.getSeeMenuTrigger();
    if (!trigger || trigger.getAttribute('aria-expanded') !== 'true') return null;
    const controlled = trigger.getAttribute('aria-controls');
    const menus = controlled ? [document.getElementById(controlled)] : [...document.querySelectorAll('[role="menu"][aria-label="See"]')];
    return menus.find(menu => menu?.getAttribute('role') === 'menu'
      && menu.getAttribute('data-state') !== 'closed'
      && this.findSeeAction(menu, 'image') && this.findSeeAction(menu, 'video')) || null;
  }

  findSeeAction(menu, kind) {
    return [...(menu?.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="button"]') || [])]
      .find(item => {
        const label = (item.getAttribute('aria-label') || item.textContent || '').trim().toLowerCase();
        return label === kind || label === `generate an ${kind}`;
      }) || null;
  }

  async openSeeActionMenu(maxWaitMs = 1000) {
    if (this.getSeeActionMenu()) return true;
    const trigger = this.getSeeMenuTrigger();
    if (!trigger) return false;
    trigger.dispatchEvent(AIDungeonService.syntheticKeydown('ArrowDown'));
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
      await this.wait(50);
      if (this.getSeeActionMenu()) return true;
    }
    return false;
  }

  // Only search the input menu, never another dialog's radio items. Alpha uses
  // bare text beside SVG icons on mobile and explicit aria-labels on desktop.
  getInputMenuEntryName(element) {
    // The current build's strip entries are native <button> elements, which
    // may not carry an explicit role attribute — match the element as well.
    const entry = element?.closest?.('[role="menuitemradio"], [role="button"], button');
    const menu = this.getInputModeMenu();
    if (!entry || !menu?.contains(entry)) return null;
    const label = entry.getAttribute('aria-label') || '';
    const mode = label.match(/^Set to '(.+)' mode$/);
    if (mode) return mode[1].toLowerCase();
    if (label === 'Generate an image') return 'image';
    if (label === 'Generate a video') return 'video';
    if (this.isMobileModeMenu(menu) && entry.getAttribute('role') === 'menuitemradio') {
      return entry.textContent.trim().toLowerCase();
    }
    return null;
  }

  getInputMenuEntry(name) {
    const menu = this.getInputModeMenu();
    if (!menu) return null;
    const target = name.toLowerCase();
    return Array.from(menu.querySelectorAll('[role="button"], [role="menuitemradio"], button'))
      .find(entry => this.getInputMenuEntryName(entry) === target) || null;
  }

  // Returns a specific mode button by lowercase name (e.g., 'do', 'try', 'command')
  getModeButtonByName(modeName) {
    const name = modeName.toLowerCase();
    return Object.hasOwn(AIDungeonService.MODES, name) ? this.getInputMenuEntry(name) : null;
  }

  getGenerateButton(kind) {
    if (!Object.hasOwn(AIDungeonService.INPUT_ACTIONS, kind)) return null;
    if (this.getSeeMenuTrigger()) return this.findSeeAction(this.getSeeActionMenu(), kind);
    return this.getInputMenuEntry(kind);
  }

  // Returns all currently visible mode buttons inside the expanded menu
  getAllModeButtons() {
    const menu = this.getInputModeMenu();
    if (!menu) return [];
    return Array.from(menu.querySelectorAll('[role="button"], [role="menuitemradio"], button'))
      .filter(el => {
        const name = this.getInputMenuEntryName(el);
        return name && !['image', 'video'].includes(name);
      });
  }

  // Reads the currently active input mode from the collapsed mode bar label.
  // Image/Video are one-shot composers, not entries in MODES — they are still
  // reported so edge coloring can follow them. 'see' is returned as-is because
  // switchToMode('see') verifies against that exact label on the legacy UI.
  detectCurrentMode() {
    const modeBtn = this.getModeButton();
    if (!modeBtn) return null;
    const label = this.getModeLabelElement(modeBtn);
    // The pill's textContent also contains its chevron glyph tokens
    // (w_chevron_left / w_chevron_right) in the current build — strip any
    // w_ glyph token before reading the mode name from it.
    const raw = (label?.textContent || modeBtn.textContent.replace(/\bw_[a-z0-9_]+\b/gi, ' '))
      .trim().toLowerCase().replace(/\s+/g, ' ');
    if (raw.startsWith('command')) return 'command';
    if (raw.includes('video')) return 'video';
    if (raw.includes('image')) return 'image';

    // Media composers can leave the pill on the previous text mode. The submit
    // icon and textarea placeholder track the real composer state.
    const icon = this.getSubmitIconGlyph() || '';
    if (/^w_(video|movie|cam|play)/.test(icon)) return 'video';
    if (icon === 'w_image') return 'image';
    const placeholder = this.getTextInput()?.placeholder?.toLowerCase() || '';
    if (placeholder.includes('video')) return 'video';
    if (placeholder.includes('image') || placeholder.includes('picture')) return 'image';
    if (raw === 'see') return 'see';
    return raw;
  }

  // Builds a keydown event that BD itself dispatches (to open or dismiss
  // AI Dungeon's menus). The event is tagged `bdSynthetic` so BD's own
  // capture-phase key handlers can tell it apart from a real user key
  // press. This matters most for closeModeMenu(): its synthetic Escape
  // bubbles back through the hotkey feature's document-level handler
  // while the menu still reads as open, and an untagged event makes that
  // handler call closeModeMenu() again — the two recursed until the
  // call stack overflowed and the menu never closed (live Chrome, PR #73).
  static syntheticKeydown(key, init = {}) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    event.bdSynthetic = true;
    return event;
  }

  // Whether the expanded input mode menu is currently visible
  isModeMenuOpen() {
    return !!this.getInputModeMenu();
  }

  // Opens the expanded mode menu and waits for it to appear
  async openModeMenu(maxWaitMs = 1000) {
    if (this.isModeMenuOpen()) return true;
    const btn = this.getModeButton();
    if (!btn) return false;
    if (btn.getAttribute('aria-haspopup') === 'menu') {
      // Radix opens on pointerdown/keyboard, not on a synthetic click alone.
      btn.dispatchEvent(AIDungeonService.syntheticKeydown('ArrowDown'));
    } else {
      btn.click();
    }
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
      await this.wait(50);
      if (this.isModeMenuOpen()) return true;
    }
    return false;
  }

  // Closes the expanded mode menu via the back/close button
  closeModeMenu() {
    const seeMenu = this.getSeeActionMenu();
    if (seeMenu) {
      seeMenu.dispatchEvent(AIDungeonService.syntheticKeydown('Escape'));
      return;
    }
    const menu = this.getInputModeMenu();
    if (this.isMobileModeMenu(menu)) {
      menu.dispatchEvent(AIDungeonService.syntheticKeydown('Escape'));
      return;
    }
    const closeBtn = this.getCloseModeMenuButton();
    if (closeBtn) closeBtn.click();
  }

  // Switches to the specified input mode (opens menu, clicks mode, verifies)
  async switchToMode(modeName, options = {}) {
    const { maxWaitMs = 1500 } = options;
    const target = modeName.toLowerCase();
    if (!Object.hasOwn(AIDungeonService.MODES, target)) {
      return { success: false, error: `Unknown text input mode '${target}'` };
    }

    // Already active — no-op
    if (this.detectCurrentMode() === target) {
      return { success: true, alreadyActive: true };
    }

    if (!(await this.openModeMenu())) {
      return { success: false, error: 'Could not open input mode menu' };
    }
    await this.wait(50);

    const modeBtn = this.getModeButtonByName(target);
    if (!modeBtn) {
      this.closeModeMenu();
      return { success: false, error: `Mode '${target}' button not found` };
    }

    modeBtn.click();
    await this.wait(200);

    // Verify the switch happened
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
      if (this.detectCurrentMode() === target) return { success: true };
      await this.wait(100);
    }
    return { success: false, error: `Failed to confirm switch to '${target}' mode` };
  }

  // ==================== THEME & SPRITE DETECTION ====================

  // Both custom modes use the same placement contract. A settled menu must be
  // a no-op: observers see our insertions too. Never anchor to a custom mode or
  // to the Create section, and preserve node identity when repositioning.
  injectCustomModeButton(owner, { name, base, label, icon, activate }) {
    const menu = this.getInputModeMenu();
    const template = this.getModeButtonByName(base);
    if (!menu || !template) return null;
    const mobile = this.isMobileModeMenu(menu);
    const native = this.getAllModeButtons().filter(el =>
      !['try', 'command'].includes(this.getInputMenuEntryName(el)));
    const anchor = name === 'try' ? template : native[native.length - 1];
    if (!anchor) return null;
    const parent = anchor.parentElement;
    let button = menu.querySelector(`[data-bd-custom-mode="${name}"]`);
    const sprite = !mobile && !this.isDynamicTheme();
    const theme = sprite ? this.getThemeSpriteUrl(template) || 'sprite' : 'dynamic';
    const needsTheme = button && button.dataset.bdButtonTheme !== theme;
    if (button && !needsTheme && button.previousElementSibling === anchor) {
      this.updateCustomModeSelection(menu);
      return button;
    }

    const now = Date.now();
    if (!owner._modeInjectionWindow || now - owner._modeInjectionWindow.start > 2000) {
      owner._modeInjectionWindow = { start: now, count: 0 };
    }
    if (++owner._modeInjectionWindow.count > 25) return button;
    if (needsTheme) { button.remove(); button = null; }
    const created = !button;
    if (created) {
      button = template.cloneNode(true);
      // Clones must not inherit selection, React/Radix registration, IDs, or
      // the base mode's color marker. Mobile icons/labels are SVG + bare text.
      for (const node of [button, ...button.querySelectorAll('[id]')]) node.removeAttribute('id');
      for (const attr of ['data-bd-mode-styled', 'data-highlighted', 'data-radix-collection-item', 'data-state', 'aria-checked', 'aria-disabled', 'data-disabled']) {
        button.removeAttribute(attr);
      }
      button.classList.remove('bd-mode-button-colored');
      button.style.removeProperty('--bd-button-rgb');
      button.dataset.bdCustomMode = name;
      button.dataset.bdButtonTheme = theme;
      button.setAttribute('aria-label', `Set to '${label}' mode`);
      button.tabIndex = mobile ? -1 : 0;
      if (mobile) {
        button.replaceChildren();
        const glyph = document.createElement('span');
        glyph.className = `icon-${name === 'try' ? 'gamepad-2' : 'box'}`;
        glyph.setAttribute('aria-hidden', 'true');
        const text = document.createElement('span');
        text.textContent = label;
        button.append(glyph, text);
        button.classList.add('bd-mobile-custom-mode');
        button.setAttribute('role', 'menuitemradio');
        button.addEventListener('pointermove', e => {
          if (e.pointerType === 'mouse') button.focus({ preventScroll: true });
        });
      } else {
        const glyph = this.getIconGlyphElement(button);
        const text = this.getModeLabelElement(button);
        if (glyph) glyph.textContent = icon;
        if (text) text.textContent = label;
        button.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault(); e.stopPropagation(); button.click();
          }
        });
      }
      button.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation(); activate();
      });
    }
    parent.insertBefore(button, anchor.nextSibling);
    if (mobile) {
      this.bindCustomModeNavigation(menu);
      this.updateCustomModeSelection(menu);
    } else {
      menu.setAttribute('data-bd-mode-menu', 'true');
      if (created) {
        const endsStrip = !button.nextElementSibling;
        owner.applySpriteTheming(button, name === 'command' && endsStrip ? anchor : template);
        if (name === 'command' && endsStrip && anchor !== template) {
          owner.convertToMiddleButton(anchor, template);
        }
      }
    }
    return button;
  }

  updateCustomModeSelection(menu) {
    if (!this.isMobileModeMenu(menu)) return;
    const active = this.detectCurrentMode();
    for (const button of menu.querySelectorAll('[role="menuitemradio"]')) {
      const selected = this.getInputMenuEntryName(button) === active;
      const value = String(selected);
      if (button.getAttribute('aria-checked') !== value) button.setAttribute('aria-checked', value);
      if (button.dataset.bdCustomMode) button.dataset.state = selected ? 'checked' : 'unchecked';
    }
  }

  bindCustomModeNavigation(menu) {
    if (menu._bdModeKeyHandler) return;
    // Radix's internal collection does not register cloned entries. Handle
    // navigation across the whole visible menu so custom items aren't skipped.
    menu._bdModeKeyHandler = e => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const items = Array.from(menu.querySelectorAll('[role="menuitemradio"], [role="menuitem"]'))
        .filter(el => !el.hasAttribute('data-disabled') && el.getAttribute('aria-disabled') !== 'true');
      const index = items.indexOf(document.activeElement);
      let next;
      if (e.key === 'ArrowDown') next = (index + 1) % items.length;
      if (e.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
      if (e.key === 'Home') next = 0;
      if (e.key === 'End') next = items.length - 1;
      if (next !== undefined && items.length) {
        e.preventDefault(); e.stopImmediatePropagation();
        items[next].focus();
      } else if ((e.key === 'Enter' || e.key === ' ') && document.activeElement?.dataset.bdCustomMode) {
        e.preventDefault(); e.stopImmediatePropagation(); document.activeElement.click();
      }
    };
    menu.addEventListener('keydown', menu._bdModeKeyHandler, true);
  }

  removeCustomModeButton(name) {
    document.querySelectorAll(`[data-bd-custom-mode="${name}"]`).forEach(button => button.remove());
    const menu = this.getInputModeMenu();
    if (menu && !menu.querySelector('[data-bd-custom-mode]')) {
      if (menu._bdModeKeyHandler) {
        menu.removeEventListener('keydown', menu._bdModeKeyHandler, true);
        delete menu._bdModeKeyHandler;
      }
      menu.removeAttribute('data-bd-mode-menu');
    }
    this.updateCustomModeSelection(menu);
  }

  // Returns true when the active theme is "Dynamic" (no custom sprite sheet)
  isDynamicTheme() {
    // Sprite themes render absolute-positioned divs with background-image inside buttons.
    // Dynamic themes have no such sprites, or the sprite div has zero width.
    const refBtn = this.getModeButton()
      || document.querySelector('[aria-label^="Set to"]');
    if (refBtn) {
      const spriteDiv = refBtn.querySelector('div[style*="position: absolute"]');
      if (spriteDiv) {
        return parseFloat(window.getComputedStyle(spriteDiv).width) === 0;
      }
    }
    return true; // Default to Dynamic when undetectable
  }

  // Extracts the theme sprite URL from a reference element's background-image
  getThemeSpriteUrl(referenceElement) {
    if (!referenceElement) return null;
    const bgDiv = referenceElement.querySelector('[style*="background-image"]')
      || referenceElement.closest('[style*="background-image"]');
    const match = bgDiv?.style?.backgroundImage?.match(/url\("([^"]+)"\)/);
    return match?.[1] || null;
  }

  // Extracts the theme UUID from a sprite URL
  getThemeIdFromUrl(spriteUrl) {
    const match = spriteUrl?.match(/themes\/([a-f0-9-]+)\.png/);
    return match?.[1] || null;
  }

  // Returns the active text style name ('Print', 'Clean', or 'Hacker'), or null
  getActiveTextStyle() {
    // Text style buttons live inside a blackA2-background container on the Gameplay tab
    const labels = document.querySelectorAll('.is_Text.font_body');
    const header = Array.from(labels).find(el => el.textContent.trim() === 'Text Style');
    const container = header?.closest('.is_Column');
    if (!container) return null;

    const buttons = container.querySelectorAll('[role="button"]');
    for (const btn of buttons) {
      // The active button's theme wrapper uses t_coreA0 (bright), inactive uses t_coreA1
      const wrapper = btn.closest('.is_Theme');
      if (wrapper?.classList.contains('t_coreA0')) {
        return btn.querySelector('.is_Text')?.textContent?.trim() || null;
      }
    }
    return null;
  }

  // Reads sprite coordinates from an existing 9-slice cell for replication
  getSpriteCoords(nineSliceCell) {
    const inner = nineSliceCell?.querySelector('[style*="left"]');
    if (!inner) return null;
    const s = inner.style;
    return {
      width:  parseFloat(s.width),
      height: parseFloat(s.height),
      left:   parseFloat(s.left),
      top:    parseFloat(s.top),
      spriteUrl: this.getThemeSpriteUrl(inner),
    };
  }

  // ==================== SETTINGS PANEL ====================

  // Whether the settings panel sidebar is currently open
  isSettingsPanelOpen() {
    // Fastest check: the Close Settings button only exists when the panel is rendered
    if (this.getCloseSettingsButton()) return true;

    // Fallback: look for the top-level tabs (Adventure / Gameplay)
    const adventureTab = this.findTabByText('Adventure');
    const gameplayTab  = this.findTabByText('Gameplay');
    return !!(adventureTab || gameplayTab);
  }

  // Opens the settings panel and waits for it to appear
  async openSettingsPanel() {
    if (this.isSettingsPanelOpen()) {
      return { success: true, alreadyOpen: true };
    }

    const settingsBtn = this.getSettingsButton();
    if (!settingsBtn) {
      return { success: false, error: 'Settings button not found — are you in an adventure?' };
    }

    settingsBtn.click();

    for (let i = 0; i < 20; i++) {
      await this.wait(100);
      if (this.isSettingsPanelOpen()) {
        return { success: true };
      }
    }

    return { success: false, error: 'Settings panel failed to open' };
  }

  // Closes the settings panel via the Close button
  closeSettingsPanel() {
    const btn = this.getCloseSettingsButton();
    if (btn) { btn.click(); return true; }
    return false;
  }

  // ==================== TAB NAVIGATION ====================

  // Locate a role="tab" element by its visible text using multiple strategies
  findTabByText(tabName) {
    const tabs = document.querySelectorAll(AIDungeonService.SEL.TAB);
    const target = tabName.toLowerCase();

    for (const tab of tabs) {
      // 1. aria-label match — handles both "Selected tab plot" and "Tab Story Cards"
      const aria = tab.getAttribute('aria-label')?.toLowerCase() || '';
      if (aria === target || aria.includes(`tab ${target}`)) return tab;

      // 2. ButtonText span (top-level tabs: Adventure, Gameplay)
      const btnText = tab.querySelector('.is_ButtonText');
      if (btnText?.textContent?.trim().toLowerCase() === target) return tab;

      // 3. Paragraph text (section subtabs: Plot, Story Cards, Details, Assets)
      for (const p of tab.querySelectorAll('p.is_Paragraph')) {
        if (p.textContent?.trim().toLowerCase() === target) return tab;
      }

      // 4. Plain font_body span inside subtabs (fallback for non-paragraph labels)
      for (const span of tab.querySelectorAll('.font_body')) {
        if (span.textContent?.trim().toLowerCase() === target) return tab;
      }

      // 5. Full-text fallback
      const full = tab.textContent?.trim().toLowerCase() || '';
      if (full === target || full.endsWith(target)) return tab;
    }
    return null;
  }

  // Whether a given tab element is in the selected/active state
  isTabSelected(tab) {
    if (!tab) return false;

    // Subtabs use "Selected tab ..." prefix in aria-label
    const aria = tab.getAttribute('aria-label')?.toLowerCase() || '';
    if (aria.includes('selected tab')) return true;

    // Standard a11y attributes
    if (tab.getAttribute('aria-selected') === 'true') return true;
    if (tab.getAttribute('data-state') === 'active') return true;

    // AI Dungeon class-based indicator: primary-color bottom border
    // Selected top-level tabs get _bbc-primary, unselected get _bbc-coreA0
    const cls = tab.className || '';
    if (cls.includes('_bbc-primary') || cls.includes('_bbc-c-primary')) {
      if (!cls.includes('_bbc-coreA0') && !cls.includes('_bbc-c-coreA0')) {
        return true;
      }
    }

    return false;
  }

  // Generic: select any tab by name with click + verification polling
  async selectTab(tabName, maxAttempts = 10) {
    const tab = this.findTabByText(tabName);
    if (!tab) {
      return { success: false, error: `${tabName} tab not found` };
    }

    if (this.isTabSelected(tab)) {
      return { success: true, alreadySelected: true };
    }

    tab.click();
    await this.wait(300);

    for (let i = 0; i < maxAttempts; i++) {
      // Re-find in case the DOM rebuilt after the click
      const freshTab = this.findTabByText(tabName);
      if (this.isTabSelected(freshTab || tab)) {
        return { success: true };
      }
      await this.wait(100);
    }

    return { success: false, error: `Failed to select ${tabName} tab` };
  }

  // Convenience wrappers — preserve backward compatibility for callers
  async selectAdventureTab()  { return this.selectTab('Adventure'); }
  async selectGameplayTab()   { return this.selectTab('Gameplay'); }
  async selectPlotTab()       { return this.selectTab('Plot'); }
  async selectStoryCardsTab() { return this.selectTab('Story Cards'); }
  async selectDetailsTab()    { return this.selectTab('Details'); }
  async selectAssetsTab()     { return this.selectTab('Assets'); }

  // ==================== PLOT COMPONENT DETECTION ====================

  // Fallback textarea finder: locates a textarea by its plot component heading text.
  // This handles cases where placeholder-based CSS selectors fail due to
  // unicode apostrophe mismatches (e.g. U+2019 vs U+0027) or placeholder text changes.
  //
  // The current AI Dungeon UI renders each plot component inside a
  // [data-slot="platform-column"] container with its title as a heading or
  // platform-text element; the legacy Tamagui UI used .is_Column containers
  // and [role="heading"] titles. Both shapes are supported.
  //
  // Safety rule: a container/ancestor is only trusted when it holds exactly
  // one textarea. A shared ancestor holding several components' textareas is
  // ambiguous — returning the first one would let callers (e.g. Plot Presets)
  // write into the wrong field, so detection fails instead of guessing.
  _findTextareaByComponentHeading(headingText) {
    const normalize = (s) => s.replace(/[\u2018\u2019\u2032\u02BC]/g, "'");
    const target = normalize(headingText).toLowerCase();
    const headingSelector = '[role="heading"], h1, h2, h3, h4, h5, h6, [data-slot="platform-text"]';
    const onlyTextarea = (root) => {
      if (!root) return null;
      const areas = root.querySelectorAll('textarea');
      return areas.length === 1 ? areas[0] : null;
    };

    for (const heading of document.querySelectorAll(headingSelector)) {
      const text = normalize(heading.textContent?.trim() || '').toLowerCase();
      if (text !== target) continue;

      // Same-named labels exist outside the Plot tab (e.g. the Gameplay
      // memory settings list "Plot Essentials"); a plot component title is
      // never inside a tab or button, so skip those.
      if (heading.closest('[role="tab"], [role="tablist"], button')) continue;

      // 1. Per-component container: current platform structure, then legacy.
      const container = heading.closest('[data-slot="platform-column"], .is_Column');
      const fromContainer = onlyTextarea(container);
      if (fromContainer) return fromContainer;

      // 2. Legacy layout: heading's grandparent wrapped the whole component.
      const fromGrandparent = onlyTextarea(heading.parentElement?.parentElement);
      if (fromGrandparent) return fromGrandparent;

      // 3. Bounded ascent: first ancestor holding exactly one textarea.
      //    Stop (fail) at the first ancestor holding several — anything
      //    higher is even less specific.
      let ancestor = heading.parentElement;
      for (let depth = 0; ancestor && depth < 6; depth++) {
        const areas = ancestor.querySelectorAll('textarea');
        if (areas.length === 1) return areas[0];
        if (areas.length > 1) break;
        ancestor = ancestor.parentElement;
      }
    }
    return null;
  }

  // Find the AI Instructions textarea if it exists
  findAIInstructionsTextarea() {
    const byPlaceholder = document.querySelector(AIDungeonService.SEL.AI_INSTRUCTIONS);
    if (byPlaceholder) return byPlaceholder;
    // Current editor fields may carry their title as an aria-label instead
    const byAria = document.querySelector('textarea[aria-label="AI Instructions"]');
    if (byAria) return byAria;
    // Fallback: locate by component heading (handles unicode apostrophe mismatches)
    return this._findTextareaByComponentHeading('AI Instructions');
  }

  // Find the Author's Note textarea if it exists
  findAuthorsNoteTextarea() {
    const byPlaceholder = document.querySelector(AIDungeonService.SEL.AUTHORS_NOTE);
    if (byPlaceholder) return byPlaceholder;
    const byAria = document.querySelector('textarea[aria-label="Author\'s Note"], textarea[aria-label="Author\u2019s Note"]');
    if (byAria) return byAria;
    // Fallback: locate by component heading (handles unicode apostrophe mismatches)
    return this._findTextareaByComponentHeading("Author's Note");
  }

  // Find the Plot Essentials textarea if it exists
  findPlotEssentialsTextarea() {
    const byPlaceholder = document.querySelector(AIDungeonService.SEL.PLOT_ESSENTIALS);
    if (byPlaceholder) return byPlaceholder;
    const byAria = document.querySelector('textarea[aria-label="Plot Essentials"]');
    if (byAria) return byAria;
    return this._findTextareaByComponentHeading('Plot Essentials');
  }

  // Check which plot components are currently rendered
  detectExistingPlotComponents() {
    const aiInstructions = this.findAIInstructionsTextarea();
    const authorsNote    = this.findAuthorsNoteTextarea();

    return {
      hasAIInstructions:      !!aiInstructions,
      hasAuthorsNote:         !!authorsNote,
      aiInstructionsTextarea: aiInstructions,
      authorsNoteTextarea:    authorsNote,
    };
  }

  // Check if the "No Active Plot Components" message is showing
  hasNoPlotComponentsMessage() {
    const elements = document.querySelectorAll('p, span, div');
    for (const el of elements) {
      if (el.textContent?.includes('No Active Plot Components')) {
        return true;
      }
    }
    return false;
  }

  // Find the "Add Plot Component" button
  findAddPlotComponentButton() {
    const byAria = document.querySelector('div[aria-label="Add Plot Component"]');
    if (byAria) return byAria;

    // Fallback: scan for a button with matching text
    for (const btn of document.querySelectorAll('button, div[role="button"]')) {
      if (btn.textContent?.toLowerCase().includes('add plot component')) return btn;
    }
    return null;
  }

  // Find a plot component type option in the dropdown/dialog
  findPlotComponentOption(optionName) {
    const selectors = [
      '[role="menuitem"]',
      '[role="option"]',
      '[data-radix-collection-item]',
      'div[role="button"]',
      'button',
    ];
    // Normalize apostrophes — AI Dungeon may use typographic quotes (U+2019)
    const normalize = (s) => s.replace(/[\u2018\u2019\u2032\u02BC]/g, "'");
    const target = normalize(optionName.toLowerCase());

    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        if (normalize(el.textContent?.trim().toLowerCase() || '').includes(target)) return el;
      }
    }
    return null;
  }

  // Create a specific plot component by clicking Add and selecting the option
  async createPlotComponent(componentName) {
    const addBtn = this.findAddPlotComponentButton();
    if (!addBtn) {
      return { success: false, error: 'Add Plot Component button not found' };
    }

    addBtn.click();
    await this.wait(300);

    // Wait for the dropdown/dialog to appear and find the option
    for (let i = 0; i < 15; i++) {
      const option = this.findPlotComponentOption(componentName);
      if (option) {
        option.click();

        // Verify the component rendered by polling for its textarea
        // instead of a flat wait — returns early once detected
        for (let v = 0; v < 8; v++) {
          await this.wait(250);
          if (this._findTextareaByComponentHeading(componentName)) {
            return { success: true };
          }
        }

        // Click registered but textarea not yet detected — still report success
        // as the component may finish rendering during the broader wait cycle
        console.warn(`AIDungeonService: ${componentName} selected but textarea not yet detected`);
        return { success: true };
      }
      await this.wait(100);
    }

    // Close any open dropdown if option wasn't found
    document.dispatchEvent(AIDungeonService.syntheticKeydown('Escape'));
    await this.wait(100);

    return { success: false, error: `${componentName} option not found in menu` };
  }

  // Ensure both required plot components exist, creating them if needed
  async ensurePlotComponentsExist(callbacks = {}) {
    let created = [];
    let detection = this.detectExistingPlotComponents();

    const needsAI   = !detection.hasAIInstructions;
    const needsNote = !detection.hasAuthorsNote;

    if (!needsAI && !needsNote) {
      return { success: true, created: false, componentsCreated: [] };
    }

    // Create AI Instructions if missing
    if (needsAI) {
      callbacks.onCreating?.('AI Instructions');
      const r = await this.createPlotComponent('AI Instructions');
      if (r.success) { created.push('AI Instructions'); await this.wait(500); }
    }

    // Refresh detection after creating the first component
    detection = this.detectExistingPlotComponents();

    // Create Author's Note if missing
    if (!detection.hasAuthorsNote) {
      callbacks.onCreating?.("Author's Note");
      const r = await this.createPlotComponent("Author's Note");
      if (r.success) { created.push("Author's Note"); await this.wait(500); }
    }

    return { success: true, created: created.length > 0, componentsCreated: created };
  }

  // ==================== NAVIGATION FLOWS ====================

  // Internal helper: validate page → open settings → select top tab → select sub tab
  // Handles all possible states: panel closed, wrong top tab, wrong subtab.
  async _navigateToSettingsTab(topTab, subTab, options = {}) {
    const { onStepUpdate = null } = options;

    if (!this.isOnAIDungeon()) {
      return { success: false, error: 'Not on AI Dungeon website' };
    }
    if (!this.isOnAdventurePage()) {
      return { success: false, error: 'Navigate to an adventure first' };
    }

    // Step 1: Ensure the settings panel is open
    onStepUpdate?.('Opening settings panel...');
    const panelResult = await this.openSettingsPanel();
    if (!panelResult.success) return panelResult;
    await this.wait(200);

    // Step 2: Select the top-level tab (Adventure / Gameplay)
    onStepUpdate?.(`Selecting ${topTab} tab...`);
    const topResult = await this.selectTab(topTab);
    if (!topResult.success) return topResult;

    // Step 3: If a subtab is requested, wait for it to render then select it
    if (subTab) {
      onStepUpdate?.(`Waiting for ${subTab} tab...`);
      // After switching top tabs, subtabs re-render — poll until the target exists
      const subTabEl = await this.waitFor(
        () => this.findTabByText(subTab),
        { interval: 100, timeout: 3000 }
      );
      if (!subTabEl) {
        return { success: false, error: `${subTab} tab did not appear after selecting ${topTab}` };
      }

      onStepUpdate?.(`Selecting ${subTab} tab...`);
      const subResult = await this.selectTab(subTab);
      if (!subResult.success) return subResult;
      await this.wait(300);
    }

    return { success: true };
  }

  // Navigate to Adventure → Plot
  async navigateToPlotSettings(options = {}) {
    const result = await this._navigateToSettingsTab('Adventure', 'Plot', options);
    if (result.success) options.onStepUpdate?.('Applying instructions...');
    return result;
  }

  // Navigate to Adventure → Story Cards
  async navigateToStoryCardsSettings(options = {}) {
    return this._navigateToSettingsTab('Adventure', 'Story Cards', options);
  }

  // Navigate to Adventure → Details
  async navigateToDetailsSettings(options = {}) {
    return this._navigateToSettingsTab('Adventure', 'Details', options);
  }

  // Navigate to Adventure → Assets
  async navigateToAssetsSettings(options = {}) {
    return this._navigateToSettingsTab('Adventure', 'Assets', options);
  }

  // Navigate to Gameplay tab (no subtab)
  async navigateToGameplaySettings(options = {}) {
    return this._navigateToSettingsTab('Gameplay', null, options);
  }

  // ==================== TEXTAREA WAITING ====================

  // Polls until both AI Instructions and Author's Note textareas are rendered
  async waitForTextareas(maxAttempts = 20) {
    for (let i = 0; i < maxAttempts; i++) {
      const d = this.detectExistingPlotComponents();
      if (d.hasAIInstructions && d.hasAuthorsNote) {
        return {
          success: true,
          aiInstructionsTextarea: d.aiInstructionsTextarea,
          authorsNoteTextarea:    d.authorsNoteTextarea,
        };
      }
      await this.wait(150);
    }

    const d = this.detectExistingPlotComponents();
    if (!d.hasAIInstructions && !d.hasAuthorsNote) {
      return { success: false, error: 'Neither textarea found — plot components may need to be created' };
    }
    return {
      success: false,
      error: d.hasAIInstructions ? "Author's Note textarea not found" : 'AI Instructions textarea not found',
    };
  }

  // Waits for the adventure UI to be fully loaded (gameplay output + nav controls)
  async waitForAdventureReady(maxAttempts = 20) {
    for (let i = 0; i < maxAttempts; i++) {
      if (this.isAdventureUIReady()) {
        await this.wait(300); // Allow remaining elements to settle
        return true;
      }
      await this.wait(250);
    }
    return false;
  }

  // ==================== INPUT AREA HELPERS ====================

  // Finds the rounded input container that wraps #game-text-input
  getInputContainer() {
    const textarea = this.getTextInput();
    if (!textarea) return null;
    // Walk up to the container with visible border-radius (the styled row)
    const byClass = textarea.closest('div[class*="_btlr-"]');
    if (byClass) return byClass;
    let parent = textarea.parentElement;
    while (parent && parent !== document.body) {
      const style = window.getComputedStyle(parent);
      if (style.borderRadius && parseFloat(style.borderRadius) > 8) return parent;
      parent = parent.parentElement;
    }
    // The current build has no _btlr- row; its input row carries the radius
    // as an inline style (found by the walk above). If no ancestor qualifies,
    // the controller wrapper is the remaining stable anchor.
    return document.querySelector('#game-text-input-controller');
  }

  // Detects whether the input drawer is currently open (visible and interactive)
  isInputDrawerOpen() {
    const textarea = this.getTextInput();
    if (!textarea) return false;
    const drawer = textarea.closest('[aria-hidden]');
    // Open state: aria-hidden removed or set to "false"
    return !drawer || drawer.getAttribute('aria-hidden') !== 'true';
  }

  // Gets the icon glyph name from the submit button (varies by active mode)
  getSubmitIconGlyph() {
    const btn = this.getSubmitButton();
    const icon = this.getIconGlyphElement(btn);
    return icon?.textContent?.trim() || null;
  }

  // Whether the submit button is currently enabled (textarea has content)
  isSubmitEnabled() {
    const btn = this.getSubmitButton();
    return btn?.getAttribute('aria-disabled') !== 'true';
  }

  // Sets the text input value using React-compatible native setter
  setTextInputValue(text) {
    const input = this.getTextInput();
    if (!input) return false;

    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype, 'value'
    )?.set;

    if (setter) {
      setter.call(input, text);
    } else {
      input.value = text;
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  // Returns the current text input value
  getTextInputValue() {
    return this.getTextInput()?.value || '';
  }

  // ==================== GRAPHQL MUTATIONS (ULTRASCRIPTS) ====================
  //
  // Ultrascripts's programmatic write path for story cards. Uses a standard, clean,
  // hardcoded updateStoryCard mutation query, and applies HTTP authorization headers
  // captured from session baseCredentials (e.g. from GetUser on page load).
  //
  // Avoids complex passive template snooping or caching, ensuring robustness
  // and ease of debugging.
  //

  _restoreReplayHeaders(capturedHeaders) {
    const out = {};
    if (!capturedHeaders || typeof capturedHeaders !== 'object') {
      return { 'Content-Type': 'application/json' };
    }
    for (const k of Object.keys(capturedHeaders)) {
      if (AIDungeonService.FORBIDDEN_REPLAY_HEADERS.has(k.toLowerCase())) continue;
      out[k] = capturedHeaders[k];
    }
    const hasContentType = Object.keys(out).some(k => k.toLowerCase() === 'content-type');
    if (!hasContentType) out['Content-Type'] = 'application/json';
    return out;
  }

  static FORBIDDEN_REPLAY_HEADERS = new Set([
    'host', 'origin', 'referer', 'user-agent', 'connection',
    'accept-encoding', 'content-length', 'cookie',
  ]);

  async _replayMutation(overrides) {
    const ws = (typeof window !== 'undefined') ? window.Ultrascripts?.ws : null;
    const base = ws?.getBaseCredentials ? ws.getBaseCredentials() : null;
    if (!base) {
      throw new Error(`[AIDungeonService] Waiting for website credentials to load. Please wait or reload.`);
    }

    const operationName = overrides.operationName || 'UseAutoSaveStoryCard';
    const body = JSON.stringify([{
      operationName,
      variables: {
        input: {
          id: overrides.id,
          type: overrides.type || '',
          title: overrides.title,
          description: overrides.description || '',
          keys: overrides.keys || '',
          value: overrides.value,
          shortId: overrides.shortId,
          contentType: overrides.contentType || 'adventure',
          useForCharacterCreation: !!overrides.useForCharacterCreation
        }
      },
      query: `mutation ${operationName}($input: UpdateStoryCardInput!) {
        updateStoryCard(input: $input) {
          success
          message
          storyCard {
            id
            type
            title
            description
            keys
            value
            useForCharacterCreation
            updatedAt
            __typename
          }
          __typename
        }
      }`
    }]);

    const response = await fetch(base.url || 'https://api.aidungeon.com/graphql', {
      method: 'POST',
      credentials: 'include',
      headers: this._restoreReplayHeaders(base.headers),
      body,
    });

    if (!response.ok) {
      const txt = await response.text().catch(() => '<no body>');
      throw new Error(`[AIDungeonService] updateStoryCard HTTP ${response.status}: ${txt.slice(0, 200)}`);
    }

    const parsed = await response.json();
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    const data = first?.data;
    if (!data || typeof data !== 'object') {
      const errs = first?.errors ? ` errors=${JSON.stringify(first.errors).slice(0, 300)}` : '';
      throw new Error(`[AIDungeonService] updateStoryCard response missing data.${errs}`);
    }

    const result = data.updateStoryCard;
    if (result && result.success === false) {
      throw new Error(`[AIDungeonService] updateStoryCard failed: ${result.message || 'unknown error'}`);
    }
    return result;
  }

  _mintCardId() {
    const n = Math.floor(Math.random() * 900000000) + 100000000;
    return String(n);
  }

  _getAdventureEnrichment() {
    if (typeof window === 'undefined' || !window.Ultrascripts?.ws) return null;
    const shortId = window.Ultrascripts.ws.getAdventureShortId?.();
    if (!shortId) return null;
    return { shortId, contentType: 'adventure' };
  }

  _findExistingCardByTitle(title) {
    if (typeof window === 'undefined' || !window.Ultrascripts?.ws?.getCards) return null;
    for (const card of window.Ultrascripts.ws.getCards().values()) {
      if (card?.title === title) return card;
    }
    return null;
  }

  _findExistingCardById(id) {
    if (id == null || typeof window === 'undefined' || !window.Ultrascripts?.ws?.getCards) return null;
    const target = String(id);
    for (const card of window.Ultrascripts.ws.getCards().values()) {
      if (String(card?.id) === target) return card;
    }
    return null;
  }

  async upsertStoryCard(title, value, opts = {}) {
    const {
      type = '',
      keys = '',
      description = '',
      id: forceId = null,
      useForCharacterCreation = false,
    } = opts;

    const ws = (typeof window !== 'undefined') ? window.Ultrascripts?.ws : null;
    const hasBase = ws?.hasBaseCredentials ? ws.hasBaseCredentials() : false;
    if (!hasBase) {
      throw new Error(
        `[AIDungeonService] Waiting for website credentials to load. Please wait or reload.`
      );
    }

    const adventure = this._getAdventureEnrichment();
    if (!adventure?.shortId) {
      throw new Error(
        `[AIDungeonService] Adventure shortId is unknown. Ensure you're on an adventure URL.`
      );
    }

    const existing = forceId
      ? (this._findExistingCardById(forceId) || { id: forceId })
      : this._findExistingCardByTitle(title);

    const targetId = existing?.id || forceId || this._mintCardId();
    const isCreate = !existing;

    const overrides = {
      id: targetId,
      type: type || existing?.type || '',
      title,
      description: description || existing?.description || '',
      keys: keys || existing?.keys || '',
      value,
      shortId: adventure.shortId,
      contentType: adventure.contentType,
      useForCharacterCreation: typeof useForCharacterCreation === 'boolean'
        ? useForCharacterCreation
        : !!existing?.useForCharacterCreation,
      operationName: isCreate ? 'SaveQueueStoryCard' : 'UseAutoSaveStoryCard',
    };

    const result = await this._replayMutation(overrides);
    const card = result.storyCard || result;
    if (card && typeof card === 'object') card.__ultrascriptsCreated = isCreate;
    return card;
  }

  // ==================== UTILITIES ====================

  // Simple delay promise
  wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Polls a condition function until it returns a truthy value or timeout
  async waitFor(conditionFn, { interval = 100, timeout = 2000 } = {}) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const result = conditionFn();
      if (result) return result;
      await this.wait(interval);
    }
    return null;
  }

  // Returns a promise that resolves when a matching element appears in the DOM
  async waitForElement(selector, { timeout = 3000, root = document } = {}) {
    const existing = root.querySelector(selector);
    if (existing) return existing;

    return new Promise((resolve) => {
      let resolved = false;
      const timer = setTimeout(() => {
        if (!resolved) { resolved = true; observer.disconnect(); resolve(null); }
      }, timeout);

      const observer = new MutationObserver(() => {
        const el = root.querySelector(selector);
        if (el && !resolved) {
          resolved = true;
          clearTimeout(timer);
          observer.disconnect();
          resolve(el);
        }
      });
      observer.observe(root, { childList: true, subtree: true });
    });
  }
}

// ==================== GLOBAL & MODULE EXPORTS ====================

if (typeof window !== 'undefined') {
  window.AIDungeonService = AIDungeonService;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AIDungeonService;
}
