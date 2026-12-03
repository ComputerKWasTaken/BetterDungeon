// BetterDungeon - Navigator Feature
//
// Adventure-page AI agent shell with a transcript and composer.
//
// NavigatorSession owns live streaming chat, adventure context, and confirmed
// mutation proposals assembled from Plot Components, Story Cards, and actions.

class NavigatorFeature {
  static id = 'navigator';
  static launcherPositionKey = 'bd-navigator-launcher-position';

  constructor() {
    this.enabled = true;
    this.debug = false;
    this.currentAdventureId = null;
    this.session = null;
    this.chatSession = null;
    this.routines = null;
    this.routinesView = null;
    this.unsubscribe = null;

    this.drawer = null;
    this.launcher = null;
    this.launcherBadge = null;
    this.launcherStatus = null;
    this.launcherDrag = null;
    this.transcriptEl = null;
    this.inputEl = null;
    this.composerEl = null;
    this.sendBtn = null;
    this.stopBtn = null;
    this.emptyEl = null;
    this.settingsPanel = null;
    this.settingsToggle = null;
    this.settingsReturnFocus = null;
    this.inspectionPanel = null;
    this.inspectionToggle = null;
    this.inspectionReturnFocus = null;
    this.confirmationPanel = null;
    this.confirmationResolve = null;
    this.confirmationReturnFocus = null;
    this.inspectionRound = 0;
    this.messageNodes = new Map();
    this.proposalExpansion = new Map();

    this.isOpen = false;
    this.autoScroll = true;

    this.boundUrlChange = null;
    this.boundResize = null;
    this.boundVisualViewportChange = null;
    this.boundKeydown = null;
    this.adventureObserver = null;
    this.detectionDebounce = null;
    this.originalPushState = null;
    this.originalReplaceState = null;
    this.visualViewportFrame = null;
    this.androidBackHandler = null;
    this.inputComposing = false;
  }

  log(message, ...args) {
    if (this.debug) console.log(message, ...args);
  }

  isOwnNode(node) {
    if (!node) return false;
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!element) return false;
    return !!(
      this.drawer?.contains(element) || this.launcher?.contains(element)
      || this.launcherStatus?.contains(element) || this.routinesView?.owns(element)
    );
  }

  installNativeBackHandler() {
    if (!window.BetterDungeonPlatform?.has('physicalBack')) return;
    this.androidBackHandler = () => this.handleNativeBack();
    window.__bdNavigatorHandleBack = this.androidBackHandler;
  }

  uninstallNativeBackHandler() {
    if (window.__bdNavigatorHandleBack === this.androidBackHandler) {
      delete window.__bdNavigatorHandleBack;
    }
    this.androidBackHandler = null;
  }

  handleNativeBack() {
    if (!this.isOpen) return false;
    if (this.confirmationPanel && !this.confirmationPanel.hidden) {
      this.resolveConfirmation(false);
      return true;
    }
    if (this.inspectionPanel && !this.inspectionPanel.hidden) {
      this.setInspectorOpen(false, { focus: false });
      return true;
    }
    if (this.settingsPanel && !this.settingsPanel.hidden) {
      this.setSettingsOpen(false, { focus: false });
      return true;
    }
    this.closeDrawer();
    return true;
  }

  scheduleVisualViewportSync() {
    if (!window.BetterDungeonPlatform?.has('imeViewportHandling')) return;
    if (this.visualViewportFrame !== null) {
      window.cancelAnimationFrame?.(this.visualViewportFrame);
      window.clearTimeout?.(this.visualViewportFrame);
    }
    const schedule = window.requestAnimationFrame?.bind(window) || (callback => window.setTimeout(callback, 0));
    this.visualViewportFrame = schedule(() => {
      this.visualViewportFrame = null;
      this.syncVisualViewport();
    });
  }

  syncVisualViewport() {
    if (!this.drawer) return;
    const viewport = window.visualViewport;
    const height = Math.max(1, Number(viewport?.height) || window.innerHeight);
    this.drawer.style.setProperty('--bd-navigator-viewport-height', `${height}px`);
    this.drawer.classList.toggle('bd-navigator-ime-visible', height < window.innerHeight - 96);
    if (this.isOpen && document.activeElement === this.inputEl) this.scrollToBottom(true);
  }

  // ==================== LIFECYCLE ====================

  async init() {
    console.log('[Navigator] Initializing Navigator feature...');
    this.installNativeBackHandler();
    this.detectCurrentAdventure();
    this.startAdventureChangeDetection();
    console.log('[Navigator] Initialization complete');
  }

  destroy() {
    console.log('[Navigator] Destroying Navigator feature...');
    this.stopAdventureChangeDetection();
    this.teardownSession();
    this.removeUI();
    this.uninstallNativeBackHandler();
    console.log('[Navigator] Cleanup complete');
  }

  // ==================== ADVENTURE DETECTION ====================

  isAdventureUIPresent() {
    const gameplayOutput = document.querySelector('#gameplay-output');
    const settingsButton = document.querySelector(
      '[aria-label="Game settings"], [aria-label="Game Settings"], [aria-label="Game Menu"], [aria-label="Game menu"], [aria-label="Settings"], [aria-label="Close settings"]'
    );
    const navigationBar = document.querySelector('[aria-label="Navigation bar"]');
    const textInput = document.querySelector('#game-text-input');
    return !!(gameplayOutput && (settingsButton || navigationBar || textInput));
  }

  getAdventureIdFromUrl() {
    // The stream can briefly retain the old identity across SPA navigation.
    const match = window.location.pathname.match(/\/(?:adventures?|play)\/([^/]+)/);
    return match ? match[1] : null;
  }

  detectCurrentAdventure() {
    const adventureId = this.getAdventureIdFromUrl();
    const onAdventure = !!(adventureId && (this.currentAdventureId === adventureId || this.isAdventureUIPresent()));

    if (!onAdventure) {
      if (this.currentAdventureId) {
        this.teardownSession();
        this.removeUI();
        this.currentAdventureId = null;
      }
      return;
    }

    if (adventureId !== this.currentAdventureId) {
      this.teardownSession();
      this.currentAdventureId = adventureId;
      this.closeDrawer();
      this.startSession(adventureId);
    }

    this.createUI();
  }

  startAdventureChangeDetection() {
    this.boundUrlChange = () => this.detectCurrentAdventure();
    window.addEventListener('popstate', this.boundUrlChange);
    window.addEventListener('pageshow', this.boundUrlChange);
    this.boundPageHide = () => {
      this.teardownSession();
      this.removeUI();
      this.currentAdventureId = null;
    };
    window.addEventListener('pagehide', this.boundPageHide);

    this.originalPushState = history.pushState;
    this.originalReplaceState = history.replaceState;

    history.pushState = (...args) => {
      this.originalPushState.apply(history, args);
      this.detectCurrentAdventure();
    };
    history.replaceState = (...args) => {
      this.originalReplaceState.apply(history, args);
      this.detectCurrentAdventure();
    };

    // Navigator's own DOM churn (notably streaming deltas) must not feed back
    // into adventure detection.
    this.adventureObserver = new MutationObserver((mutations) => {
      if (mutations.every(mutation => this.isOwnNode(mutation.target))) return;
      if (this.detectionDebounce) clearTimeout(this.detectionDebounce);
      this.detectionDebounce = setTimeout(() => this.detectCurrentAdventure(), 150);
    });
    this.adventureObserver.observe(document.body, { childList: true, subtree: true });

    this.boundResize = () => {
      this.launcherDrag?.update();
      this.scheduleVisualViewportSync();
    };
    window.addEventListener('resize', this.boundResize);

    if (window.BetterDungeonPlatform?.has('imeViewportHandling')) {
      this.boundVisualViewportChange = () => this.scheduleVisualViewportSync();
      window.visualViewport?.addEventListener('resize', this.boundVisualViewportChange);
      window.visualViewport?.addEventListener('scroll', this.boundVisualViewportChange);
    }

    this.boundKeydown = (event) => this.handleGlobalKeydown(event);
    document.addEventListener('keydown', this.boundKeydown);
  }

  stopAdventureChangeDetection() {
    if (this.boundUrlChange) {
      window.removeEventListener('popstate', this.boundUrlChange);
      window.removeEventListener('pageshow', this.boundUrlChange);
      this.boundUrlChange = null;
    }
    if (this.boundPageHide) {
      window.removeEventListener('pagehide', this.boundPageHide);
      this.boundPageHide = null;
    }
    if (this.originalPushState) {
      history.pushState = this.originalPushState;
      this.originalPushState = null;
    }
    if (this.originalReplaceState) {
      history.replaceState = this.originalReplaceState;
      this.originalReplaceState = null;
    }
    if (this.adventureObserver) {
      this.adventureObserver.disconnect();
      this.adventureObserver = null;
    }
    if (this.detectionDebounce) {
      clearTimeout(this.detectionDebounce);
      this.detectionDebounce = null;
    }
    if (this.boundResize) {
      window.removeEventListener('resize', this.boundResize);
      this.boundResize = null;
    }
    if (this.boundVisualViewportChange) {
      window.visualViewport?.removeEventListener('resize', this.boundVisualViewportChange);
      window.visualViewport?.removeEventListener('scroll', this.boundVisualViewportChange);
      this.boundVisualViewportChange = null;
    }
    if (this.visualViewportFrame !== null) {
      window.cancelAnimationFrame?.(this.visualViewportFrame);
      window.clearTimeout?.(this.visualViewportFrame);
      this.visualViewportFrame = null;
    }
    if (this.boundKeydown) {
      document.removeEventListener('keydown', this.boundKeydown);
      this.boundKeydown = null;
    }
  }

  // ==================== SESSION ====================

  startSession(adventureId) {
    if (typeof NavigatorSession === 'undefined') {
      console.warn('[Navigator] NavigatorSession is unavailable.');
      return;
    }

    this.session = new NavigatorSession(adventureId);
    this.chatSession = this.session;
    const session = this.session;
    this.unsubscribe = this.session.subscribe((event, payload) => this.onSessionEvent(event, payload));
    // Clear any previous adventure's transcript immediately rather than
    // leaving it on screen until storage resolves.
    this.renderTranscript();
    this.session.settingsReady?.then(() => this.renderNavigatorSettings());
    session.loadPromise = session.load();
    session.loadPromise.then(() => { if (this.session === session) this.renderTranscript(); });
    this.routines = new NavigatorRoutines(adventureId, session, {
      onChange: notice => this.routinesView?.changed(notice)
    });
    session.routines = this.routines;
    this.routinesReady = this.routines.init();
    session.routinesReady = this.routinesReady;
    session.refreshContext().then(async snapshot => {
      if (!session.isApolloPreviewRetryable?.()) return;
      for (const delay of [250, 500, 1000]) {
        await new Promise(resolve => setTimeout(resolve, delay));
        if (this.session !== session || session.isBusy || session.contextState === 'loading') return;
        await session.refreshContext();
        if (!session.isApolloPreviewRetryable?.()) return;
      }
    }).catch(error => {
      this.log('[Navigator] Initial context refresh failed:', error);
    });
  }

  teardownSession() {
    this.routinesView?.destroy();
    this.routinesView = null;
    this.routines?.destroy();
    this.routines = null;
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    this.chatSession?.destroy();
    this.chatSession = null;
    this.session = null;
    this.messageNodes.clear();
  }

  selectSession(session) {
    if (!session || this.session === session) return;
    this.unsubscribe?.();
    this.session = session;
    this.unsubscribe = session.subscribe((event, payload) => this.onSessionEvent(event, payload));
    this.proposalExpansion.clear();
    if (this.inputEl) {
      this.inputEl.value = '';
      this.autosizeInput();
    }
    this.renderTranscript();
    this.renderNavigatorSettings();
  }

  onSessionEvent(event, payload) {
    if (!this.drawer) return;

    if (event === 'reset') {
      this.renderTranscript();
      if (this.inspectionPanel && !this.inspectionPanel.hidden) {
        this.renderRequestInspection();
      }
    } else if (event === 'append') {
      this.appendMessageNode(payload);
      this.updateEmptyState();
      this.scrollToBottom();
    } else if (event === 'update') {
      this.updateMessageNode(payload);
      this.scrollToBottom();
    } else if (event === 'inspection') {
      if (this.inspectionPanel && !this.inspectionPanel.hidden) this.renderRequestInspection(payload);
    } else if (event === 'permissions' || event === 'idle') {
      this.renderAllProposalStates();
      if (event === 'idle') this.focusComposer();
    } else if (event === 'settings') {
      this.renderNavigatorSettings();
    }

    this.updateComposerState();
  }

  // ==================== UI ====================

  createUI() {
    if (!this.drawer) this.createDrawer();
    if (!this.routinesView && this.routines) {
      this.routinesView = new NavigatorRoutinesView(this);
      this.routinesReady?.then(() => this.routinesView?.changed());
    }
  }

  removeUI() {
    this.routinesView?.destroy();
    this.routinesView = null;
    if (this.confirmationPanel && !this.confirmationPanel.hidden) this.resolveConfirmation(false);
    this.inputEl?.blur();
    this.launcherDrag?.destroy();
    this.launcherDrag = null;
    this.launcher?.remove();
    this.launcherStatus?.remove();
    this.launcher = null;
    this.launcherBadge = null;
    this.launcherStatus = null;
    this.drawer?.remove();
    this.drawer = null;
    this.transcriptEl = null;
    this.inputEl = null;
    this.composerEl = null;
    this.sendBtn = null;
    this.stopBtn = null;
    this.emptyEl = null;
    this.settingsPanel = null;
    this.settingsToggle = null;
    this.settingsReturnFocus = null;
    this.inspectionPanel = null;
    this.inspectionToggle = null;
    this.inspectionReturnFocus = null;
    this.confirmationPanel = null;
    this.confirmationResolve = null;
    this.confirmationReturnFocus = null;
    this.messageNodes.clear();
    this.proposalExpansion.clear();
    this.isOpen = false;
    this.inputComposing = false;
  }

  createDrawer() {
    const drawer = document.createElement('aside');
    drawer.className = 'bd-navigator-drawer';
    drawer.id = 'bd-navigator-drawer';
    drawer.setAttribute('role', 'complementary');
    drawer.setAttribute('aria-labelledby', 'bd-navigator-title');
    drawer.hidden = true;

    const header = document.createElement('header');
    header.className = 'bd-navigator-header';
    header.innerHTML = `
      <div class="bd-navigator-heading">
        <div class="bd-navigator-brand">
          <span class="bd-navigator-brand-icon icon-telescope" aria-hidden="true"></span>
          <h2 id="bd-navigator-title">Navigator</h2>
        </div>
        <div class="bd-navigator-header-actions">
          <button type="button" class="bd-navigator-icon-btn bd-navigator-inspection" aria-label="Open Inspector" title="Open Inspector" aria-controls="bd-navigator-inspection-panel" aria-expanded="false">
            <span class="icon-file-braces" aria-hidden="true"></span>
          </button>
          <button type="button" class="bd-navigator-icon-btn bd-navigator-settings" aria-label="Navigator settings" title="Navigator settings" aria-controls="bd-navigator-settings-panel" aria-expanded="false">
            <span class="icon-sliders-horizontal" aria-hidden="true"></span>
          </button>
          <button type="button" class="bd-navigator-icon-btn bd-navigator-clear" aria-label="Clear conversation" title="Clear conversation">
            <span class="icon-eraser" aria-hidden="true"></span>
          </button>
          <button type="button" class="bd-navigator-icon-btn bd-navigator-close" aria-label="Close Navigator" title="Close Navigator">
            <span class="icon-x" aria-hidden="true"></span>
          </button>
        </div>
      </div>
      <nav class="bd-routine-nav bd-navigator-primary-nav" aria-label="Navigator views"></nav>
    `;
    const settings = document.createElement('section');
    settings.className = 'bd-navigator-settings-panel';
    settings.id = 'bd-navigator-settings-panel';
    settings.hidden = true;
    settings.setAttribute('aria-labelledby', 'bd-navigator-settings-title');
    settings.innerHTML = `
      <div class="bd-navigator-settings-header">
        <button type="button" class="bd-navigator-settings-back" aria-label="Back to chat">
          <span class="icon-arrow-left" aria-hidden="true"></span>
          <span>Back to chat</span>
        </button>
        <div>
          <h3 id="bd-navigator-settings-title">Settings</h3>
          <p>Applies to this adventure</p>
        </div>
      </div>
      <div class="bd-navigator-settings-content">
      <div class="bd-navigator-settings-grid">
        <label class="bd-navigator-setting-control bd-navigator-thinking-control">
          <span class="bd-navigator-setting-heading">
            <span>Thinking level</span>
            <span class="bd-navigator-thinking-value" aria-live="polite"></span>
          </span>
          <input type="range" min="0" max="0" step="1" value="0" data-nav-setting="thinkingLevel" aria-label="Thinking level">
        </label>
        <label class="bd-navigator-setting-control bd-navigator-context-control">
          <span class="bd-navigator-setting-heading">
            <span>Context size</span>
            <span class="bd-navigator-context-value" aria-live="polite"></span>
          </span>
          <input type="range" min="0" max="2" step="1" value="1" data-nav-setting="contextSize" aria-label="Context size">
        </label>
        <fieldset class="bd-navigator-setting-control bd-navigator-change-control">
          <legend class="bd-navigator-sr-only">Changes</legend>
          <span class="bd-navigator-setting-heading">
            <span>Changes</span>
            <span class="bd-navigator-change-value" aria-live="polite">Automatic</span>
          </span>
          <div class="bd-navigator-change-toggle" role="radiogroup" aria-label="How Navigator changes are applied">
            <label class="bd-navigator-change-option" title="Automatic — apply edits immediately (Recommended)">
              <input type="radio" name="bd-navigator-change-mode" value="automatic" data-nav-setting="changeMode" aria-label="Automatic — apply edits immediately (Recommended)">
              <span class="bd-navigator-change-segment">
                <span class="icon-zap" aria-hidden="true"></span>
                <span class="bd-navigator-sr-only">Automatic</span>
              </span>
            </label>
            <label class="bd-navigator-change-option" title="Proposed changes — approve each change">
              <input type="radio" name="bd-navigator-change-mode" value="proposed" data-nav-setting="changeMode" aria-label="Proposed changes — approve each change">
              <span class="bd-navigator-change-segment">
                <span class="icon-badge-check" aria-hidden="true"></span>
                <span class="bd-navigator-sr-only">Proposed changes</span>
              </span>
            </label>
            <label class="bd-navigator-change-option" title="No changes — Navigator cannot make changes">
              <input type="radio" name="bd-navigator-change-mode" value="none" data-nav-setting="changeMode" aria-label="No changes — Navigator cannot make changes">
              <span class="bd-navigator-change-segment">
                <span class="icon-ban" aria-hidden="true"></span>
                <span class="bd-navigator-sr-only">No changes</span>
              </span>
            </label>
          </div>
        </fieldset>
      </div>
      </div>
    `;

    const inspection = document.createElement('section');
    inspection.className = 'bd-navigator-inspection-panel';
    inspection.id = 'bd-navigator-inspection-panel';
    inspection.hidden = true;
    inspection.setAttribute('aria-labelledby', 'bd-navigator-inspection-title');
    inspection.innerHTML = `
      <div class="bd-navigator-inspection-header">
        <button type="button" class="bd-navigator-inspection-back" aria-label="Back to chat">
          <span class="icon-arrow-left" aria-hidden="true"></span>
          <span>Back to chat</span>
        </button>
        <div>
          <h3 id="bd-navigator-inspection-title">Inspector</h3>
          <p>Last request only · replaced on the next request or page reload</p>
        </div>
      </div>
      <div class="bd-navigator-inspection-content"></div>
    `;

    const transcript = document.createElement('div');
    transcript.className = 'bd-navigator-transcript';
    transcript.setAttribute('role', 'log');
    transcript.setAttribute('aria-live', 'polite');

    const empty = document.createElement('div');
    empty.className = 'bd-navigator-empty';
    empty.innerHTML = `
      <span class="bd-navigator-empty-icon icon-telescope" aria-hidden="true"></span>
      <p class="bd-navigator-welcome"><strong>I'm Navigator.</strong> I help you improve and modify your adventures. Let's get started.</p>
      <div class="bd-navigator-quick-actions" role="group" aria-label="Suggested prompts">
        <button type="button" data-prompt="Review my Plot Components and suggest the most important improvements.">Review my plot</button>
        <button type="button" data-prompt="Review my AI Instructions and propose a clearer, more effective version.">Improve AI Instructions</button>
        <button type="button" data-prompt="Check my Story Cards for gaps, contradictions, or weak entries.">Check Story Cards</button>
        <button type="button" data-prompt="Use the recent story and adventure context to suggest what should happen next.">Brainstorm next steps</button>
        <button type="button" class="bd-navigator-quick-action-wide" data-prompt="Help me set up a Routine. Ask me what I want it to do and how often it should run, then propose one for me to approve.">Set up a Routine</button>
      </div>
    `;
    transcript.appendChild(empty);

    // Deliberately not a <form>: a form on the AI Dungeon page risks a stray
    // submit navigating away from the adventure.
    const composer = document.createElement('div');
    composer.className = 'bd-navigator-composer';
    composer.innerHTML = `
      <div class="bd-navigator-input-shell">
        <textarea class="bd-navigator-input" rows="1" placeholder="Ask Navigator..." aria-label="Message Navigator"></textarea>
        <button type="button" class="bd-navigator-stop" aria-label="Stop generating" title="Stop generating" hidden>
          <span class="icon-square" aria-hidden="true"></span>
        </button>
        <button type="button" class="bd-navigator-send" aria-label="Send message" title="Send message" disabled>
          <span class="icon-send" aria-hidden="true"></span>
        </button>
      </div>
    `;

    const confirmation = document.createElement('div');
    confirmation.className = 'bd-navigator-confirmation-backdrop';
    confirmation.hidden = true;
    confirmation.innerHTML = `
      <section class="bd-navigator-confirmation" role="alertdialog" aria-modal="true" aria-labelledby="bd-navigator-confirmation-title" aria-describedby="bd-navigator-confirmation-message">
        <h3 id="bd-navigator-confirmation-title">Confirm action</h3>
        <p id="bd-navigator-confirmation-message"></p>
        <div class="bd-navigator-confirmation-actions">
          <button type="button" class="bd-navigator-confirmation-cancel">Cancel</button>
          <button type="button" class="bd-navigator-confirmation-accept">Confirm</button>
        </div>
      </section>
    `;

    drawer.append(header, settings, inspection, transcript, composer, confirmation);
    const launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.className = 'bd-navigator-launcher';
    launcher.classList.toggle('bd-navigator-launcher-compact', window.BetterDungeonPlatform?.formFactor === 'mobile');
    launcher.innerHTML = `
      <span class="bd-navigator-launcher-icon icon-telescope" aria-hidden="true"></span>
      <span class="bd-navigator-launcher-label">Navigator</span>
      <span class="bd-navigator-launcher-badge" aria-hidden="true" hidden></span>
    `;
    const launcherStatus = document.createElement('span');
    launcherStatus.id = 'bd-navigator-launcher-status';
    launcherStatus.className = 'bd-navigator-sr-only';
    launcherStatus.setAttribute('role', 'status');
    launcher.setAttribute('aria-describedby', launcherStatus.id);
    launcher.setAttribute('aria-label', 'Navigator');
    launcher.setAttribute('aria-controls', drawer.id);
    launcher.setAttribute('aria-expanded', 'false');
    header.querySelector('.bd-navigator-close').addEventListener('click', () => this.closeDrawer({ restoreFocus: true }));
    document.body.append(launcher, launcherStatus, drawer);
    this.launcher = launcher;
    this.launcherBadge = launcher.querySelector('.bd-navigator-launcher-badge');
    this.launcherStatus = launcherStatus;
    this.launcherDrag = DOMUtils.makeDraggableButton(launcher, NavigatorFeature.launcherPositionKey);
    launcher.addEventListener('click', () => this.openDrawer());

    this.drawer = drawer;
    this.transcriptEl = transcript;
    this.composerEl = composer;
    this.emptyEl = empty;
    this.inputEl = composer.querySelector('.bd-navigator-input');
    this.sendBtn = composer.querySelector('.bd-navigator-send');
    this.stopBtn = composer.querySelector('.bd-navigator-stop');
    this.settingsPanel = settings;
    this.inspectionPanel = inspection;
    this.confirmationPanel = confirmation;

    const inspectionToggle = header.querySelector('.bd-navigator-inspection');
    this.inspectionToggle = inspectionToggle;
    const settingsToggle = header.querySelector('.bd-navigator-settings');
    this.settingsToggle = settingsToggle;

    inspectionToggle.addEventListener('click', () => {
      this.setInspectorOpen(inspection.hidden);
    });
    inspection.querySelector('.bd-navigator-inspection-back')?.addEventListener('click', () => this.setInspectorOpen(false));
    settings.querySelector('.bd-navigator-settings-back')?.addEventListener('click', () => this.setSettingsOpen(false));
    header.querySelector('.bd-navigator-clear').addEventListener('click', () => this.handleClear());
    settingsToggle.addEventListener('click', () => {
      this.setSettingsOpen(settings.hidden);
    });
    settings.querySelectorAll('[data-nav-setting]').forEach(control => {
      control.addEventListener('change', () => {
        if (control.type === 'radio' && !control.checked) return;
        const value = control.type === 'checkbox' ? control.checked : control.value;
        this.saveNavigatorSetting(control.dataset.navSetting, value);
      });
    });
    settings.querySelector('[data-nav-setting="thinkingLevel"]')?.addEventListener('input', event => {
      this.updateThinkingLevelLabel(Number(event.target.value));
    });
    settings.querySelector('[data-nav-setting="contextSize"]')?.addEventListener('input', event => {
      this.updateContextSizeLabel(Number(event.target.value));
    });
    this.stopBtn.addEventListener('click', () => this.routines ? this.routines.stop() : this.session?.abort());
    confirmation.querySelector('.bd-navigator-confirmation-cancel').addEventListener('click', () => this.resolveConfirmation(false));
    confirmation.querySelector('.bd-navigator-confirmation-accept').addEventListener('click', () => this.resolveConfirmation(true));
    confirmation.addEventListener('click', event => {
      if (event.target === confirmation) this.resolveConfirmation(false);
    });

    this.sendBtn.addEventListener('click', () => this.handleSend());
    empty.querySelectorAll('.bd-navigator-quick-actions button').forEach(button => {
      button.addEventListener('click', () => this.handleQuickAction(button.dataset.prompt));
    });

    this.inputEl.addEventListener('input', () => {
      this.autosizeInput();
      this.updateComposerState();
    });
    this.inputEl.addEventListener('compositionstart', () => {
      this.inputComposing = true;
    });
    this.inputEl.addEventListener('compositionend', () => {
      this.inputComposing = false;
    });
    this.inputEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !this.inputComposing) {
        event.preventDefault();
        this.handleSend();
      }
    });

    // Pausing auto-scroll when the player scrolls up keeps long answers readable.
    transcript.addEventListener('scroll', () => {
      const distanceFromBottom = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight;
      this.autoScroll = distanceFromBottom < 48;
    });

    this.syncVisualViewport();
    this.updateComposerState();
    this.renderTranscript();
  }

  renderNavigatorSettings() {
    if (!this.settingsPanel || !this.session) return;
    const settings = this.session.getSettings?.();
    if (!settings) return;
    const supported = settings.providerThinkingLevels || [];
    const thinking = this.settingsPanel.querySelector('[data-nav-setting="thinkingLevel"]');
    if (thinking) {
      const index = supported.indexOf(settings.thinkingLevel);
      const preferredLevels = ['minimal', 'low', 'medium', 'high'];
      const storedRank = preferredLevels.indexOf(settings.thinkingLevel);
      const nearestIndex = index >= 0
        ? index
        : supported.reduce((best, level, candidate) => {
          if (best < 0) return candidate;
          const rank = preferredLevels.indexOf(level);
          const bestRank = preferredLevels.indexOf(supported[best]);
          if (storedRank < 0 || rank < 0 || bestRank < 0) return best;
          return Math.abs(rank - storedRank) < Math.abs(bestRank - storedRank)
            ? candidate
            : best;
        }, -1);
      thinking.min = '0';
      thinking.max = String(Math.max(0, supported.length - 1));
      thinking.value = String(nearestIndex >= 0 ? nearestIndex : 0);
      thinking.disabled = supported.length === 0;
      thinking.title = supported.length
        ? index >= 0 ? '' : 'The stored thinking level is not advertised by the configured provider.'
        : 'The configured provider advertises no thinking-level support.';
      this.updateThinkingLevelLabel(nearestIndex);
    }
    const contextSizes = ['efficient', 'balanced', 'generous'];
    const contextSize = this.settingsPanel.querySelector('[data-nav-setting="contextSize"]');
    if (contextSize) {
      const contextIndex = contextSizes.indexOf(settings.contextSize);
      contextSize.value = String(contextIndex >= 0 ? contextIndex : 1);
      this.updateContextSizeLabel(contextIndex >= 0 ? contextIndex : 1);
    }
    const changeMode = ['automatic', 'proposed', 'none'].includes(settings.changeMode)
      ? settings.changeMode
      : 'automatic';
    this.settingsPanel.querySelectorAll('input[data-nav-setting="changeMode"]').forEach(control => {
      control.checked = control.value === changeMode;
    });
    const modeLabels = { automatic: 'Automatic', proposed: 'Approval', none: 'No changes' };
    const changeValue = this.settingsPanel.querySelector('.bd-navigator-change-value');
    if (changeValue) changeValue.textContent = modeLabels[changeMode];
  }

  updateContextSizeLabel(index) {
    const label = this.settingsPanel?.querySelector('.bd-navigator-context-value');
    if (!label) return;
    label.textContent = ['Efficient', 'Balanced', 'Generous'][Number(index)] || 'Balanced';
  }

  updateThinkingLevelLabel(index) {
    const label = this.settingsPanel?.querySelector('.bd-navigator-thinking-value');
    if (!label) return;
    const supported = this.session?.getSettings?.()?.providerThinkingLevels || [];
    label.textContent = supported[Number(index)] || 'Unavailable';
  }

  async saveNavigatorSetting(key, rawValue) {
    if (!this.session) return;
    if (key === 'thinkingLevel') {
      const supported = this.session.getSettings?.().providerThinkingLevels || [];
      const selected = supported[Number(rawValue)];
      if (!selected) return;
      await this.session.saveSettings({ [key]: selected });
      this.renderNavigatorSettings();
      return;
    }
    if (key === 'contextSize') {
      const selected = ['efficient', 'balanced', 'generous'][Number(rawValue)];
      if (!selected) return;
      await this.session.saveSettings({ [key]: selected });
      this.renderNavigatorSettings();
      return;
    }
    await this.session.saveSettings({ [key]: rawValue });
    this.renderNavigatorSettings();
  }

  setSettingsOpen(open, { focus = true } = {}) {
    if (!this.settingsPanel || !this.transcriptEl || !this.composerEl) return;
    const nextOpen = open === true;
    if (nextOpen) {
      this.settingsReturnFocus = document.activeElement;
      this.setInspectorOpen(false, { focus: false });
    }
    this.settingsPanel.hidden = !nextOpen;
    this.transcriptEl.hidden = nextOpen;
    this.composerEl.hidden = nextOpen;
    this.drawer?.classList.toggle('bd-navigator-settings-active', nextOpen);
    this.settingsToggle?.setAttribute('aria-expanded', String(nextOpen));
    if (this.settingsToggle) {
      this.settingsToggle.title = nextOpen ? 'Back to chat' : 'Navigator settings';
      this.settingsToggle.setAttribute('aria-label', nextOpen ? 'Back to chat' : 'Navigator settings');
    }
    if (nextOpen) {
      this.renderNavigatorSettings();
      this.session?.checkReady?.().then(() => this.renderNavigatorSettings());
      if (focus) setTimeout(() => this.settingsPanel?.querySelector('.bd-navigator-settings-back')?.focus(), 0);
    } else if (focus) {
      const returnFocus = this.settingsReturnFocus;
      this.settingsReturnFocus = null;
      if (returnFocus?.isConnected && returnFocus !== this.settingsToggle) {
        setTimeout(() => returnFocus.focus(), 0);
      } else {
        this.focusComposer(true);
      }
    }
  }

  setInspectorOpen(open, { focus = true } = {}) {
    if (!this.inspectionPanel || !this.transcriptEl || !this.composerEl) return;
    const nextOpen = open === true;
    if (nextOpen) this.inspectionReturnFocus = document.activeElement;
    this.inspectionPanel.hidden = !nextOpen;
    this.transcriptEl.hidden = nextOpen;
    this.composerEl.hidden = nextOpen;
    this.drawer?.classList.toggle('bd-navigator-inspector-active', nextOpen);
    this.inspectionToggle?.setAttribute('aria-expanded', String(nextOpen));
    if (this.inspectionToggle) {
      this.inspectionToggle.title = nextOpen ? 'Back to chat' : 'Open Inspector';
      this.inspectionToggle.setAttribute('aria-label', nextOpen ? 'Back to chat' : 'Open Inspector');
    }
    if (nextOpen) {
      if (this.settingsPanel) this.settingsPanel.hidden = true;
      this.drawer?.classList.remove('bd-navigator-settings-active');
      if (this.settingsToggle) {
        this.settingsToggle.setAttribute('aria-expanded', 'false');
        this.settingsToggle.title = 'Navigator settings';
        this.settingsToggle.setAttribute('aria-label', 'Navigator settings');
      }
      this.renderRequestInspection();
      if (focus) setTimeout(() => this.inspectionPanel?.querySelector('.bd-navigator-inspection-back')?.focus(), 0);
    } else if (focus) {
      const returnFocus = this.inspectionReturnFocus;
      this.inspectionReturnFocus = null;
      if (returnFocus?.isConnected && returnFocus !== this.inspectionToggle) {
        setTimeout(() => returnFocus.focus(), 0);
      } else {
        this.focusComposer(true);
      }
    }
  }

  createInspectionDisclosure(title, { open = false, meta = '', className = '', icon = '' } = {}) {
    const details = document.createElement('details');
    details.className = `bd-navigator-inspection-disclosure ${className}`.trim();
    details.open = open;
    const summary = document.createElement('summary');
    const heading = document.createElement('span');
    heading.className = 'bd-navigator-inspection-disclosure-heading';
    if (icon) {
      const iconEl = document.createElement('span');
      iconEl.className = icon;
      iconEl.setAttribute('aria-hidden', 'true');
      heading.appendChild(iconEl);
    }
    const label = document.createElement('strong');
    label.textContent = title;
    heading.appendChild(label);
    summary.appendChild(heading);
    if (meta) {
      const description = document.createElement('span');
      description.className = 'bd-navigator-inspection-disclosure-meta';
      description.textContent = meta;
      summary.appendChild(description);
    }
    details.appendChild(summary);
    return details;
  }

  createInspectionPre(value, fallback = '(Nothing was sent.)') {
    const pre = document.createElement('pre');
    pre.textContent = value === undefined || value === null || value === ''
      ? fallback
      : typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    return pre;
  }

  inspectionWarnings(inspection) {
    const warnings = [...(inspection.snapshot?.warnings || [])];
    const meta = inspection.meta || {};
    if (inspection.snapshot?.partial && !warnings.length) warnings.push('Some adventure context was reduced or unavailable for this request.');
    if (inspection.conversation?.truncated) warnings.push(`${inspection.conversation.omittedMessages || 0} older conversation messages were omitted to fit the provider input limit.`);
    if (meta.toolsDropped) warnings.push('Some tool definitions were removed because the request was close to the provider input limit.');
    if (Number(meta.toolResultsOmitted || 0) > 0) warnings.push(`${meta.toolResultsOmitted} tool result${meta.toolResultsOmitted === 1 ? ' was' : 's were'} omitted from a later round to stay within the input limit.`);
    if (meta.inputLimitReached) warnings.push('Navigator reached the provider input limit before it could complete the final response.');
    if (meta.toolLimitReached) warnings.push('Navigator reached its tool-round limit before it could complete the final response.');
    if (meta.outputTruncated) warnings.push('The provider stopped output at its token limit.');
    if (inspection.error?.message) warnings.push(inspection.error.message);
    return [...new Set(warnings.filter(Boolean))];
  }

  renderRequestInspection(inspection = this.session?.getLastRequestInspection?.()) {
    const content = this.inspectionPanel?.querySelector('.bd-navigator-inspection-content');
    if (!content) return;
    content.replaceChildren();
    if (!inspection) {
      const empty = document.createElement('div');
      empty.className = 'bd-navigator-inspection-empty';
      empty.innerHTML = '<span class="icon-file-braces" aria-hidden="true"></span><strong>No request captured yet</strong><p>Send Navigator a message to see exactly what context and tools were used. Inspector data stays only in this page session.</p>';
      content.appendChild(empty);
      return;
    }

    const charsPerToken = Number(NavigatorSession.CHARS_PER_TOKEN) || 3;
    const formatChars = value => {
      const chars = Number(value);
      return Number.isFinite(chars) && chars >= 0
        ? `${chars.toLocaleString()} chars · ~${Math.round(chars / charsPerToken).toLocaleString()} tokens`
        : 'Unknown';
    };
    const status = ['running', 'complete', 'attention', 'error'].includes(inspection.status)
      ? inspection.status
      : inspection.error ? 'error' : inspection.meta ? 'complete' : 'running';
    const warnings = this.inspectionWarnings(inspection);
    const rounds = Array.isArray(inspection.rounds) ? inspection.rounds : [];
    const activities = rounds.flatMap(round => Array.isArray(round.activity) ? round.activity : []);
    const peak = Number(inspection.meta?.peakInputChars || 0);
    const cap = Number(inspection.inputCap || 0);
    const usage = cap > 0 ? Math.min(100, Math.round(peak / cap * 100)) : null;

    const overview = document.createElement('section');
    overview.className = 'bd-navigator-inspection-overview';
    const statusLine = document.createElement('div');
    statusLine.className = 'bd-navigator-inspection-status-line';
    const statusBadge = document.createElement('span');
    statusBadge.className = 'bd-navigator-inspection-status';
    statusBadge.dataset.status = status;
    statusBadge.textContent = status[0].toUpperCase() + status.slice(1);
    const captured = document.createElement('span');
    const capturedDate = new Date(inspection.capturedAt);
    captured.textContent = Number.isNaN(capturedDate.getTime()) ? 'Capture time unavailable' : capturedDate.toLocaleString();
    statusLine.append(statusBadge, captured);
    overview.appendChild(statusLine);

    const metrics = document.createElement('div');
    metrics.className = 'bd-navigator-inspection-metrics';
    const contextHealth = !inspection.snapshot
      ? 'Loading'
      : inspection.snapshot.partial ? 'Reduced' : 'Complete';
    const metricValues = [
      ['Model', inspection.model || 'Unknown', 'Provider model'],
      ['Thinking', inspection.thinkingLevel || 'Unknown', 'Reasoning level'],
      ['Input usage', usage === null ? 'Unknown' : `${usage}%`, `${formatChars(peak)} of ${formatChars(cap)}`],
      ['Context health', contextHealth, `${warnings.length} ${warnings.length === 1 ? 'notice' : 'notices'}`],
      ['Tool activity', `${activities.length} ${activities.length === 1 ? 'call' : 'calls'}`, `${rounds.length} provider ${rounds.length === 1 ? 'round' : 'rounds'}`],
    ];
    for (const [labelText, valueText, detailText] of metricValues) {
      const card = document.createElement('div');
      card.className = 'bd-navigator-inspection-metric';
      const label = document.createElement('span'); label.textContent = labelText;
      const value = document.createElement('strong'); value.textContent = valueText;
      const detail = document.createElement('small'); detail.textContent = detailText;
      card.append(label, value, detail);
      metrics.appendChild(card);
    }
    overview.appendChild(metrics);

    if (warnings.length) {
      const notice = document.createElement('div');
      notice.className = 'bd-navigator-inspection-warnings';
      const heading = document.createElement('strong');
      heading.textContent = 'What needs attention';
      const list = document.createElement('ul');
      warnings.forEach(message => { const item = document.createElement('li'); item.textContent = message; list.appendChild(item); });
      notice.append(heading, list);
      overview.appendChild(notice);
    }
    const privacy = document.createElement('p');
    privacy.className = 'bd-navigator-inspection-privacy';
    privacy.textContent = 'Inspector contains adventure and conversation text sent to the model. It is kept only until the next request or page reload and is never stored with the transcript.';
    overview.appendChild(privacy);
    content.appendChild(overview);

    const contextDetails = this.createInspectionDisclosure('Context sent', {
      open: true,
      icon: 'icon-book-open-text',
      meta: !inspection.snapshot
        ? 'Preparing bounded snapshot'
        : inspection.snapshot.partial ? 'Reduced or partially unavailable' : 'Complete bounded snapshot',
      className: 'bd-navigator-inspection-section',
    });
    const contextBody = document.createElement('div');
    contextBody.className = 'bd-navigator-inspection-section-body';
    const sections = inspection.snapshot?.sections || {};
    const coverage = document.createElement('div');
    coverage.className = 'bd-navigator-inspection-coverage';
    const coverageLabel = document.createElement('strong'); coverageLabel.textContent = 'Coverage';
    coverage.append(coverageLabel, this.createInspectionPre(sections.coverage, 'Coverage was not captured.'));
    contextBody.appendChild(coverage);
    const segmentMap = [
      ['identity', 'Adventure identity', inspection.snapshot?.segments?.identity],
      ['plotComponents', 'Plot Components', inspection.snapshot?.segments?.plotComponents],
      ['recentActions', 'Recent story', inspection.snapshot?.segments?.recentActions],
      ['memoryBank', 'Memory Bank', inspection.snapshot?.segments?.memoryBank],
      ['storyCardDirectory', 'Story Card directory', inspection.snapshot?.segments?.storyCardDirectory],
    ];
    for (const [key, label, segment] of segmentMap) {
      const reduced = segment?.truncated === true || segment?.dropped === true || Number(segment?.omitted || 0) > 0;
      const unavailable = segment?.unavailable === true || segment?.available === false;
      const state = unavailable ? 'Unavailable' : reduced ? 'Reduced' : 'Complete';
      const sizes = Number.isFinite(segment?.includedChars) && Number.isFinite(segment?.sourceChars)
        ? `${state} · ${Number(segment.includedChars).toLocaleString()} of ${Number(segment.sourceChars).toLocaleString()} chars`
        : state;
      const detail = this.createInspectionDisclosure(label, { meta: sizes, className: 'bd-navigator-inspection-context-item' });
      detail.appendChild(this.createInspectionPre(sections[key], unavailable ? '(Unavailable for this request.)' : '(Not sent due to the request budget.)'));
      contextBody.appendChild(detail);
    }
    contextDetails.appendChild(contextBody);
    content.appendChild(contextDetails);

    const conversation = inspection.conversation || {};
    const sentMessages = Array.isArray(conversation.messages) ? conversation.messages : [];
    const conversationDetails = this.createInspectionDisclosure('Conversation sent', {
      icon: 'icon-messages-square',
      meta: `${sentMessages.length} ${sentMessages.length === 1 ? 'message' : 'messages'}${conversation.omittedMessages ? ` · ${conversation.omittedMessages} omitted` : ''}`,
      className: 'bd-navigator-inspection-section',
    });
    const conversationBody = document.createElement('div');
    conversationBody.className = 'bd-navigator-inspection-conversation';
    if (!sentMessages.length) conversationBody.appendChild(this.createInspectionPre(null, '(No conversation history was sent.)'));
    sentMessages.forEach(message => {
      const item = document.createElement('article');
      item.className = 'bd-navigator-inspection-message';
      const role = document.createElement('strong'); role.textContent = message.role === 'assistant' ? 'Navigator' : message.role === 'user' ? 'You' : message.role;
      const text = document.createElement('pre'); text.textContent = message.content || '(empty message)';
      item.append(role, text);
      conversationBody.appendChild(item);
    });
    conversationDetails.appendChild(conversationBody);
    content.appendChild(conversationDetails);

    const toolErrors = activities.filter(activity => activity.status === 'error').length;
    const toolsDetails = this.createInspectionDisclosure('Tool activity', {
      open: activities.length > 0 || toolErrors > 0,
      icon: 'icon-wrench',
      meta: activities.length ? `${activities.length} calls${toolErrors ? ` · ${toolErrors} failed` : ''}` : 'No tools called',
      className: 'bd-navigator-inspection-section',
    });
    const toolsBody = document.createElement('div');
    toolsBody.className = 'bd-navigator-inspection-tools';
    if (!activities.length) toolsBody.appendChild(this.createInspectionPre(null, '(Navigator answered without calling a tool.)'));
    rounds.forEach(round => {
      if (!round.activity?.length) return;
      const roundGroup = document.createElement('div');
      roundGroup.className = 'bd-navigator-inspection-tool-round';
      const heading = document.createElement('strong'); heading.textContent = `Round ${Number(round.round || 0) + 1}`;
      const list = document.createElement('ul');
      round.activity.forEach(activity => {
        const item = document.createElement('li'); item.dataset.status = activity.status || 'error';
        const label = document.createElement('strong'); label.textContent = this.toolActivityLabel(activity.name);
        const detail = document.createElement('span'); detail.textContent = this.toolActivityMeta(activity) || (activity.status === 'error' ? activity.errorCode || 'Failed' : 'Completed');
        item.append(label, detail); list.appendChild(item);
      });
      roundGroup.append(heading, list); toolsBody.appendChild(roundGroup);
    });
    toolsDetails.appendChild(toolsBody);
    content.appendChild(toolsDetails);

    const technical = this.createInspectionDisclosure('Technical details', {
      icon: 'icon-file-braces',
      meta: 'Exact request payloads · no clipboard export',
      className: 'bd-navigator-inspection-section bd-navigator-inspection-technical',
    });
    const technicalBody = document.createElement('div');
    technicalBody.className = 'bd-navigator-inspection-technical-body';
    if (!rounds.length) {
      technicalBody.appendChild(this.createInspectionPre(null, '(No provider round was captured.)'));
    } else {
      const roundLabel = document.createElement('label');
      roundLabel.textContent = 'Provider round';
      const select = document.createElement('select');
      select.className = 'bd-navigator-inspection-round';
      rounds.forEach((round, index) => {
        const option = document.createElement('option'); option.value = String(index);
        option.textContent = `${Number(round.round || 0) + 1}${round.omitted ? ' · raw text omitted' : ''}`;
        select.appendChild(option);
      });
      const selectedIndex = Math.min(this.inspectionRound, rounds.length - 1);
      select.value = String(selectedIndex);
      select.addEventListener('change', () => { this.inspectionRound = Number(select.value); this.renderRequestInspection(inspection); });
      roundLabel.appendChild(select);
      technicalBody.appendChild(roundLabel);
      const round = rounds[selectedIndex];
      if (round.omitted && !round.truncated) {
        technicalBody.appendChild(this.createInspectionPre(round.omissionReason));
      } else {
        const rawBlocks = [
          ['System instruction', round.systemInstruction],
          ['Messages', round.messages],
          ['Tool schemas', round.tools],
          ['Tool results sent', round.toolResults],
          ['Provider tool calls', round.toolCalls],
          ['Tool execution results', round.executionResults],
          ['Round budget', { budget: round.budget, thinking: round.thinking, continuationPresent: round.continuationPresent, projectedInputChars: round.projectedInputChars }],
          ['Response metadata', round.responseMeta],
        ];
        rawBlocks.forEach(([title, value]) => {
          const block = this.createInspectionDisclosure(title, { className: 'bd-navigator-inspection-raw-block' });
          block.appendChild(this.createInspectionPre(value));
          technicalBody.appendChild(block);
        });
      }
    }
    technical.appendChild(technicalBody);
    content.appendChild(technical);
  }

  // ==================== OPEN / CLOSE ====================

  openDrawer() {
    if (!this.drawer || !this.launcher) return;
    this.isOpen = true;
    this.drawer.hidden = false;
    this.launcher.setAttribute('aria-expanded', 'true');
    this.launcher.hidden = true;
    this.syncVisualViewport();
    this.scrollToBottom(true);
    if (!this.focusComposer(true)) this.drawer.querySelector('.bd-navigator-close')?.focus();
  }

  closeDrawer({ restoreFocus = false } = {}) {
    if (!this.drawer) return;
    this.setInspectorOpen(false, { focus: false });
    this.setSettingsOpen(false, { focus: false });
    this.inputEl?.blur();
    this.inputComposing = false;
    this.isOpen = false;
    this.drawer.hidden = true;
    if (this.launcher) {
      this.launcher.hidden = false;
      this.launcherDrag?.update();
      this.launcher.setAttribute('aria-expanded', 'false');
      if (restoreFocus) this.launcher.focus();
    }
  }

  handleGlobalKeydown(event) {
    if (this.confirmationPanel && !this.confirmationPanel.hidden) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.resolveConfirmation(false);
        return;
      }
      if (event.key === 'Tab') {
        const controls = [...this.confirmationPanel.querySelectorAll('button:not(:disabled)')];
        if (!controls.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && (document.activeElement === first || !this.confirmationPanel.contains(document.activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !this.confirmationPanel.contains(document.activeElement))) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (event.key !== 'Escape' || !this.isOpen || !this.drawer?.contains(event.target)) return;

    event.preventDefault();
    event.stopPropagation();
    if (!this.inspectionPanel.hidden) {
      this.setInspectorOpen(false);
      return;
    }
    if (!this.settingsPanel.hidden) {
      this.setSettingsOpen(false);
      return;
    }
    this.closeDrawer({ restoreFocus: true });
  }

  // ==================== COMPOSER ====================

  autosizeInput() {
    if (!this.inputEl) return;
    this.inputEl.style.height = 'auto';
    this.inputEl.style.height = `${Math.min(this.inputEl.scrollHeight, 160)}px`;
  }

  focusComposer(force = false) {
    const input = this.inputEl;
    if (!input || input.disabled || !this.isOpen || this.composerEl?.hidden) return false;
    if (!this.settingsPanel?.hidden || !this.inspectionPanel?.hidden || !this.confirmationPanel?.hidden) return false;
    const active = document.activeElement;
    const mayRestore = force
      || !active
      || active === document.body
      || active === this.inputEl
      || active === this.sendBtn
      || active === this.stopBtn;
    if (mayRestore) setTimeout(() => {
      if (this.isOpen && this.inputEl === input && !this.composerEl?.hidden) input.focus();
    }, 0);
    return mayRestore;
  }

  showConfirmation({ title, message, confirmLabel = 'Confirm', danger = false }) {
    if (!this.confirmationPanel) return Promise.resolve(false);
    if (this.confirmationResolve) this.resolveConfirmation(false);
    this.confirmationReturnFocus = document.activeElement;
    this.inputEl?.blur();
    this.inputComposing = false;
    this.confirmationPanel.querySelector('#bd-navigator-confirmation-title').textContent = title;
    this.confirmationPanel.querySelector('#bd-navigator-confirmation-message').textContent = message;
    const accept = this.confirmationPanel.querySelector('.bd-navigator-confirmation-accept');
    accept.textContent = confirmLabel;
    accept.classList.toggle('bd-navigator-confirmation-danger', danger);
    this.confirmationPanel.hidden = false;
    this.confirmationPanel.querySelector('.bd-navigator-confirmation-cancel')?.focus();
    return new Promise(resolve => {
      this.confirmationResolve = resolve;
    });
  }

  resolveConfirmation(accepted) {
    if (!this.confirmationPanel || this.confirmationPanel.hidden) return;
    const resolve = this.confirmationResolve;
    const returnFocus = this.confirmationReturnFocus;
    this.confirmationResolve = null;
    this.confirmationReturnFocus = null;
    this.confirmationPanel.hidden = true;
    resolve?.(accepted === true);
    if (!accepted && returnFocus?.isConnected) setTimeout(() => returnFocus.focus(), 0);
  }

  async handleSend() {
    if (!this.session || !this.inputEl) return;
    if (this.inputComposing) return;
    const text = this.inputEl.value;
    if (!text.trim() || this.session.isBusy || this.routines?.manual.some(task => task.kind === 'manual')) return;

    this.inputEl.value = '';
    this.autosizeInput();
    this.autoScroll = true;
    const request = this.routines ? this.routines.enqueueManual(this.session, text) : this.session.send(text);
    request.catch(error => {
      if (error?.name !== 'AbortError') this.routinesView?.changed({ record: { name: 'Navigator', status: 'error' } });
    }).finally(() => this.focusComposer());
    this.updateComposerState();
  }

  handleQuickAction(prompt) {
    if (!this.inputEl || !prompt || this.session?.isBusy) return;
    this.inputEl.value = prompt;
    this.autosizeInput();
    this.handleSend();
  }

  async handleClear() {
    if (!this.session || this.session.isBusy || this.routines?.active || !this.session.getMessages().length) return;
    const confirmed = await this.showConfirmation({
      title: 'Clear conversation?',
      message: 'This permanently removes this adventure\'s Navigator messages and proposal history.',
      confirmLabel: 'Clear conversation',
      danger: true,
    });
    if (!confirmed) return;
    this.session.clear();
    this.autoScroll = true;
    this.focusComposer(true);
  }

  updateLauncherActivity() {
    if (!this.launcher || !this.launcherBadge || !this.launcherStatus) return;

    const working = this.routines?.active || this.chatSession?.isBusy || this.session?.isBusy;
    const queued = this.routines?.manual.length > 0;
    const state = working ? 'working' : queued ? 'queued' : 'idle';
    if (this.launcher.dataset.activity === state) return;

    this.launcher.dataset.activity = state;
    this.launcherBadge.hidden = state === 'idle';
    this.launcherBadge.textContent = working ? 'Working' : queued ? 'Queued' : '';
    this.launcherDrag?.update();
    this.launcherStatus.textContent = working ? 'Navigator is working.'
      : queued ? 'Navigator has work queued.' : '';
  }

  updateComposerState() {
    this.updateLauncherActivity();
    const busy = !!this.session?.isBusy;
    const chatBusy = !!this.session?.isChatBusy;
    if (this.sendBtn) {
      this.sendBtn.disabled = !this.session || !this.inputEl?.value.trim()
        || busy || !!this.routines?.manual.some(task => task.kind === 'manual');
      this.sendBtn.hidden = chatBusy;
    }
    if (this.stopBtn) this.stopBtn.hidden = !chatBusy;
    if (this.inputEl) this.inputEl.disabled = busy && !chatBusy;
    const clear = this.drawer?.querySelector?.('.bd-navigator-clear');
    if (clear) clear.disabled = busy || !!this.routines?.active || this.routinesView?.panel.hidden === false || !(this.session?.getMessages().length > 0);
    this.emptyEl?.querySelectorAll('.bd-navigator-quick-actions button').forEach(button => {
      button.disabled = busy;
    });
  }

  // ==================== TRANSCRIPT RENDERING ====================

  renderTranscript() {
    if (!this.transcriptEl) return;

    this.messageNodes.clear();
    this.transcriptEl.replaceChildren();
    if (this.emptyEl) this.transcriptEl.appendChild(this.emptyEl);

    for (const message of this.session?.getMessages() || []) {
      this.appendMessageNode(message);
    }

    this.updateEmptyState();
    this.updateComposerState();
    this.scrollToBottom(true);
  }

  updateEmptyState() {
    if (!this.emptyEl) return;
    this.emptyEl.hidden = (this.session?.getMessages().length || 0) > 0;
  }

  appendMessageNode(message) {
    if (!this.transcriptEl || this.messageNodes.has(message.id)) return;

    const node = document.createElement('article');
    node.className = `bd-navigator-message bd-navigator-message-${message.role}`;
    node.dataset.messageId = message.id;

    const body = document.createElement('div');
    body.className = 'bd-navigator-message-body';

    const toolTrail = document.createElement('section');
    toolTrail.className = 'bd-navigator-tool-trail';
    toolTrail.hidden = true;

    const status = document.createElement('div');
    status.className = 'bd-navigator-message-status';

    const proposals = document.createElement('div');
    proposals.className = 'bd-navigator-proposals';

    node.append(toolTrail, body, proposals, status);
    this.transcriptEl.appendChild(node);
    this.messageNodes.set(message.id, { node, body, toolTrail, proposals, status });
    this.updateMessageNode(message);
  }

  updateMessageNode(message) {
    const parts = this.messageNodes.get(message.id);
    if (!parts) {
      this.appendMessageNode(message);
      return;
    }

    const { node, body, toolTrail, proposals, status } = parts;
    node.dataset.status = message.status;

    const isAssistant = message.role === 'assistant';
    body.classList.toggle('bd-navigator-markdown', isAssistant);
    if (isAssistant) this.renderMarkdown(body, message.content || '');
    else if (message.source === 'routine') {
      const details = document.createElement('details');
      details.className = 'bd-routine-prompt';
      const summary = document.createElement('summary');
      summary.textContent = `${message.routineName || 'Routine'} · ${message.milestone == null ? 'Requested run' : `Scheduled run at action ${message.milestone}`}`;
      const content = document.createElement('div');
      this.renderText(content, message.content || '');
      details.append(summary, content);
      body.replaceChildren(details);
    } else this.renderText(body, message.content || '');
    this.renderToolTrail(toolTrail, message);
    this.renderProposals(proposals, message);

    const hasRunningTool = Array.isArray(message.toolActivityTrail)
      && message.toolActivityTrail.some(activity => activity.status === 'running');
    const stopped = message.status === 'aborted'
      || (message.status === 'error' && message.error?.code === 'aborted');
    status.classList.toggle('bd-navigator-status-muted', stopped);
    if (stopped) {
      status.textContent = 'Stopped.';
    } else if (message.status === 'error') {
      status.replaceChildren(this.createErrorNode(message.error));
    } else if (message.status === 'pending' && !hasRunningTool) {
      if (!status.firstElementChild?.classList.contains('bd-navigator-thinking')) {
        status.replaceChildren(this.createThinkingIndicator());
      }
    } else {
      status.replaceChildren();
    }
  }

  renderAllProposalStates() {
    for (const message of this.session?.getMessages?.() || []) {
      const parts = this.messageNodes.get(message.id);
      if (parts?.proposals) this.renderProposals(parts.proposals, message);
    }
  }

  toolActivityLabel(name) {
    const labels = {
      search_story_cards: 'Search Story Cards',
      get_story_card: 'Read Story Card',
      search_story_history: 'Search story history',
      get_story_actions: 'Read story actions',
      search_memory_bank: 'Search Memory Bank',
      get_memory: 'Read Memory Bank entry',
      propose_plot_component_change: 'Change Plot Component',
      propose_third_person_change: 'Change Third Person setting',
      propose_story_card_create: 'Create Story Card',
      propose_story_card_update: 'Update Story Card',
      propose_story_card_delete: 'Delete Story Card',
      propose_memory_update: 'Update Memory Bank entry',
      propose_memory_delete: 'Delete Memory Bank entry',
    };
    return labels[name] || 'Use Navigator tool';
  }

  toolActivityMeta(activity) {
    const summary = activity?.summary || {};
    const parts = [];
    if (summary.query) parts.push(`“${summary.query}”`);
    if (summary.target) parts.push(summary.target);
    if (Number.isFinite(summary.resultCount)) {
      parts.push(Number.isFinite(summary.resultTotal)
        ? `${summary.resultCount} of ${summary.resultTotal} results`
        : `${summary.resultCount} ${summary.resultCount === 1 ? 'result' : 'results'}`);
    }
    if (summary.detail) parts.push(summary.detail);
    if (Number.isFinite(activity?.durationMs)) {
      parts.push(activity.durationMs < 1000 ? `${activity.durationMs} ms` : `${(activity.durationMs / 1000).toFixed(1)} s`);
    }
    return parts.join(' · ');
  }

  renderToolTrail(container, message) {
    if (!container) return;
    const activities = Array.isArray(message.toolActivityTrail)
      ? message.toolActivityTrail.filter(activity => activity && !String(activity.name || '').startsWith('propose_'))
      : [];
    if (!activities.length) {
      container.hidden = true;
      container.replaceChildren();
      return;
    }

    const wasLive = container.dataset.live === 'true';
    const isLive = activities.some(activity => activity.status === 'running');
    const failures = activities.filter(activity => activity.status === 'error').length;
    container.hidden = false;
    container.dataset.live = String(isLive);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'bd-navigator-tool-trail-toggle';
    const summary = document.createElement('span');
    summary.className = 'bd-navigator-tool-trail-summary';
    summary.textContent = isLive
      ? `Using ${activities.length} ${activities.length === 1 ? 'tool' : 'tools'}`
      : `Used ${activities.length} ${activities.length === 1 ? 'tool' : 'tools'}${failures ? ` · ${failures} failed` : ''}`;
    const chevron = document.createElement('span');
    chevron.className = 'icon-chevron-down bd-navigator-tool-trail-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    toggle.append(summary, chevron);

    const region = document.createElement('div');
    region.className = 'bd-navigator-tool-trail-region';
    const list = document.createElement('ol');
    list.className = 'bd-navigator-tool-steps';
    for (const activity of activities) {
      const item = document.createElement('li');
      item.className = 'bd-navigator-tool-step';
      item.dataset.status = activity.status || 'error';
      const icon = document.createElement('span');
      icon.className = activity.status === 'running'
        ? 'bd-navigator-tool-step-icon bd-navigator-tool-step-running'
        : activity.status === 'success'
          ? 'icon-circle-check bd-navigator-tool-step-icon'
          : 'icon-triangle-alert bd-navigator-tool-step-icon';
      icon.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      text.className = 'bd-navigator-tool-step-text';
      const label = document.createElement('strong');
      label.textContent = this.toolActivityLabel(activity.name);
      text.appendChild(label);
      const metaText = this.toolActivityMeta(activity);
      if (metaText) {
        const meta = document.createElement('small');
        meta.textContent = metaText;
        text.appendChild(meta);
      }
      item.append(icon, text);
      list.appendChild(item);
    }
    region.appendChild(list);
    container.replaceChildren(toggle, region);

    const setExpanded = expanded => {
      container.dataset.expanded = String(expanded);
      toggle.setAttribute('aria-expanded', String(expanded));
    };
    if (isLive) {
      delete container.dataset.manuallyToggled;
      setExpanded(true);
    } else if (wasLive) {
      setExpanded(true);
      requestAnimationFrame(() => {
        if (container.isConnected && container.dataset.live === 'false') setExpanded(false);
      });
    } else if (container.dataset.manuallyToggled !== 'true') {
      setExpanded(false);
    } else {
      setExpanded(container.dataset.expanded === 'true');
    }
    toggle.addEventListener('click', () => {
      container.dataset.manuallyToggled = 'true';
      setExpanded(container.dataset.expanded !== 'true');
    });
  }

  renderProposals(container, message) {
    container.replaceChildren();
    const proposals = Array.isArray(message.proposals) ? message.proposals : [];
    if (!proposals.length) return;

    const changesDisabled = this.session?.getPermissionState?.().changeMode === 'none';
    const chatBusy = this.session?.isBusy === true;
    for (const proposal of proposals) {
      container.appendChild(this.createProposalCard(message.id, proposal, { changesDisabled, chatBusy }));
    }
  }

  createProposalCard(messageId, proposal, state) {
    const card = document.createElement('section');
    card.className = 'bd-navigator-proposal';
    card.dataset.status = proposal.status;

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'bd-navigator-proposal-toggle';
    const action = document.createElement('span');
    action.className = 'bd-navigator-proposal-action';
    action.textContent = this.proposalActionLabel(proposal);
    const target = document.createElement('strong');
    target.className = 'bd-navigator-proposal-target';
    target.textContent = proposal.targetLabel || 'Change';
    toggle.append(action, target);
    if (proposal.irreversible) {
      const flag = document.createElement('span');
      flag.className = 'bd-navigator-proposal-flag';
      flag.textContent = 'Permanent';
      toggle.appendChild(flag);
    }
    const status = document.createElement('span');
    status.className = 'bd-navigator-proposal-status';
    status.textContent = this.proposalStatusLabel(proposal.status);
    const chevron = document.createElement('span');
    chevron.className = 'icon-chevron-down bd-navigator-proposal-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    toggle.append(status, chevron);
    card.appendChild(toggle);

    const region = document.createElement('div');
    region.className = 'bd-navigator-proposal-region';
    const details = document.createElement('div');
    details.className = 'bd-navigator-proposal-details';
    region.appendChild(details);
    card.appendChild(region);

    if (proposal.reason) {
      const reason = document.createElement('p');
      reason.className = 'bd-navigator-proposal-reason';
      reason.textContent = proposal.reason;
      details.appendChild(reason);
    }

    const changes = document.createElement('div');
    changes.className = 'bd-navigator-proposal-changes';
    for (const change of proposal.changes || []) {
      changes.appendChild(this.createProposalChange(change));
    }
    details.appendChild(changes);

    if (proposal.irreversible) {
      const warning = document.createElement('p');
      warning.className = 'bd-navigator-proposal-warning';
      warning.textContent = 'Deletion is permanent. Navigator cannot undo this action.';
      details.appendChild(warning);
    }

    if (proposal.error?.message) {
      const error = document.createElement('p');
      error.className = 'bd-navigator-proposal-error';
      error.textContent = proposal.error.message;
      details.appendChild(error);
    }
    if (proposal.updatedAtDrift) {
      const drift = document.createElement('p');
      drift.className = 'bd-navigator-proposal-note';
      drift.textContent = 'The card had an unrelated timestamp update while Navigator applied this change.';
      details.appendChild(drift);
    }
    const hasPlotUILimitation = proposal.kind === 'plot_component' && (
      proposal.field === 'memory'
      || proposal.field === 'authorsNote'
      || proposal.targetLabel === 'Plot Essentials'
      || proposal.targetLabel === "Author's Note"
    );
    if (hasPlotUILimitation && proposal.status === 'applied') {
      const limitation = document.createElement('p');
      limitation.className = 'bd-navigator-proposal-note';
      limitation.appendChild(document.createTextNode("Plot Essentials and Author's Note changes don't update the UI due to technical limitations. "));
      const refresh = document.createElement('button');
      refresh.type = 'button';
      refresh.className = 'bd-navigator-proposal-refresh';
      refresh.textContent = 'Refresh';
      refresh.setAttribute('aria-label', 'Refresh AI Dungeon to show the applied Plot changes');
      refresh.addEventListener('click', () => window.location.reload());
      limitation.appendChild(refresh);
      details.appendChild(limitation);
    }

    if (proposal.status === 'pending') {
      const actions = document.createElement('div');
      actions.className = 'bd-navigator-proposal-buttons';
      const reject = document.createElement('button');
      reject.type = 'button';
      reject.className = 'bd-navigator-proposal-reject';
      reject.textContent = 'Reject';
      const apply = document.createElement('button');
      apply.type = 'button';
      const destructive = proposal.irreversible === true || proposal.action === 'delete';
      apply.className = destructive
        ? 'bd-navigator-proposal-apply bd-navigator-proposal-delete'
        : 'bd-navigator-proposal-apply';
      apply.textContent = destructive ? 'Delete' : proposal.kind === 'routine_create' ? 'Create disabled Routine' : 'Apply';

      reject.disabled = state.chatBusy;
      apply.disabled = state.chatBusy || state.changesDisabled;
      if (state.changesDisabled) apply.title = 'Navigator No changes mode is enabled.';
      else if (state.chatBusy) apply.title = 'Wait for Navigator to finish this response.';
      const session = this.session;
      const queue = operation => {
        if (!this.routines) return operation();
        return this.routines.enqueueManual(session, null, operation).catch(() => {});
      };
      reject.addEventListener('click', () => queue(() => session.rejectProposal(messageId, proposal.id)));
      apply.addEventListener('click', () => queue(() => session.applyProposal(messageId, proposal.id)));
      actions.append(reject, apply);
      details.appendChild(actions);
    }

    const defaultExpanded = proposal.status === 'pending'
      || proposal.status === 'conflict'
      || proposal.status === 'error';
    const stored = this.proposalExpansion.get(proposal.id);
    const setExpanded = expanded => {
      card.dataset.expanded = String(expanded);
      toggle.setAttribute('aria-expanded', String(expanded));
    };
    setExpanded(typeof stored === 'boolean' ? stored : defaultExpanded);
    toggle.addEventListener('click', () => {
      const expanded = card.dataset.expanded !== 'true';
      this.proposalExpansion.set(proposal.id, expanded);
      setExpanded(expanded);
    });
    return card;
  }

  createProposalChange(change) {
    const row = document.createElement('div');
    row.className = 'bd-navigator-proposal-change';
    const label = document.createElement('span');
    label.className = 'bd-navigator-proposal-field';
    label.textContent = change.label || 'Value';
    const comparison = document.createElement('div');
    comparison.className = 'bd-navigator-proposal-comparison';
    comparison.append(
      this.createProposalValue('Before', change.before),
      this.createProposalValue('After', change.after)
    );
    row.append(label, comparison);
    return row;
  }

  createProposalValue(labelText, value) {
    const wrap = document.createElement('div');
    wrap.className = 'bd-navigator-proposal-value';
    const label = document.createElement('span');
    label.textContent = labelText;
    const content = document.createElement('pre');
    const normalized = value === null || value === undefined ? '' : String(value);
    content.textContent = normalized || '(empty)';
    wrap.append(label, content);
    return wrap;
  }

  proposalActionLabel(proposal) {
    const labels = {
      add: 'Add',
      modify: 'Modify',
      remove: 'Remove',
      enable: 'Enable',
      disable: 'Disable',
      create: 'Create',
      delete: 'Delete',
    };
    return labels[proposal.action] || 'Change';
  }

  proposalStatusLabel(status) {
    const labels = {
      pending: 'Needs approval',
      queued: 'Applying…',
      applying: 'Applying…',
      applied: 'Applied',
      rejected: 'Rejected',
      conflict: 'Conflict',
      error: 'Failed',
      expired: 'Expired',
    };
    return labels[status] || String(status || 'Pending');
  }

  renderText(container, text) {
    container.replaceChildren();
    if (!text) return;

    for (const block of text.split(/\n{2,}/)) {
      if (!block.trim()) continue;
      const paragraph = document.createElement('p');
      paragraph.className = 'bd-navigator-paragraph';

      const lines = block.split('\n');
      lines.forEach((line, index) => {
        if (index > 0) paragraph.appendChild(document.createElement('br'));
        paragraph.appendChild(document.createTextNode(line));
      });

      container.appendChild(paragraph);
    }
  }

  // Model output is untrusted. Markdown is converted with DOM nodes only;
  // raw HTML is never parsed or assigned to innerHTML.
  renderMarkdown(container, text) {
    container.replaceChildren();
    if (!text) return;

    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    let index = 0;

    while (index < lines.length) {
      const line = lines[index];
      if (!line.trim()) {
        index++;
        continue;
      }

      const fence = this.matchMarkdownFence(line);
      if (fence) {
        const codeLines = [];
        index++;
        while (index < lines.length && !this.isMarkdownFenceClose(lines[index], fence)) {
          codeLines.push(lines[index]);
          index++;
        }
        if (index < lines.length) index++;

        const pre = document.createElement('pre');
        const code = document.createElement('code');
        if (fence.language) code.dataset.language = fence.language;
        codeLines.forEach((codeLine, lineIndex) => {
          if (lineIndex > 0) code.appendChild(document.createElement('br'));
          code.appendChild(document.createTextNode(codeLine));
        });
        pre.appendChild(code);
        container.appendChild(pre);
        continue;
      }

      const heading = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (heading) {
        const level = Math.min(heading[1].length + 2, 6);
        const node = document.createElement(`h${level}`);
        this.renderInlineMarkdown(node, heading[2]);
        container.appendChild(node);
        index++;
        continue;
      }

      if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        container.appendChild(document.createElement('hr'));
        index++;
        continue;
      }

      const tableHeader = this.splitMarkdownTableRow(line);
      const tableDivider = this.parseMarkdownTableDivider(lines[index + 1]);
      if (tableHeader && tableDivider && tableHeader.length === tableDivider.length) {
        const table = document.createElement('table');
        const head = document.createElement('thead');
        const headRow = document.createElement('tr');
        tableHeader.forEach((cellText, cellIndex) => {
          const cell = document.createElement('th');
          if (tableDivider[cellIndex]) cell.dataset.align = tableDivider[cellIndex];
          this.renderInlineMarkdown(cell, cellText);
          headRow.appendChild(cell);
        });
        head.appendChild(headRow);
        table.appendChild(head);
        index += 2;

        const body = document.createElement('tbody');
        while (index < lines.length) {
          const cells = this.splitMarkdownTableRow(lines[index]);
          if (!cells || cells.length !== tableHeader.length) break;
          const row = document.createElement('tr');
          cells.forEach((cellText, cellIndex) => {
            const cell = document.createElement('td');
            if (tableDivider[cellIndex]) cell.dataset.align = tableDivider[cellIndex];
            this.renderInlineMarkdown(cell, cellText);
            row.appendChild(cell);
          });
          body.appendChild(row);
          index++;
        }
        if (body.children.length) table.appendChild(body);
        container.appendChild(table);
        continue;
      }

      if (/^\s*>\s?/.test(line)) {
        const quoted = [];
        while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
          quoted.push(lines[index].replace(/^\s*>\s?/, ''));
          index++;
        }
        const quote = document.createElement('blockquote');
        this.renderMarkdown(quote, quoted.join('\n'));
        container.appendChild(quote);
        continue;
      }

      const listMatch = this.matchMarkdownListItem(line);
      if (listMatch) {
        const parsedList = this.parseMarkdownList(lines, index);
        container.appendChild(parsedList.node);
        index = parsedList.index;
        continue;
      }

      const paragraphLines = [];
      while (
        index < lines.length &&
        lines[index].trim() &&
        !this.isMarkdownBlockStart(lines[index], lines[index + 1])
      ) {
        paragraphLines.push(lines[index]);
        index++;
      }
      if (!paragraphLines.length) {
        paragraphLines.push(lines[index]);
        index++;
      }

      const paragraph = document.createElement('p');
      paragraph.className = 'bd-navigator-paragraph';
      paragraphLines.forEach((paragraphLine, lineIndex) => {
        const visibleLine = paragraphLine.replace(/(?: {2,}|\\)$/, '');
        this.renderInlineMarkdown(paragraph, visibleLine);
        if (lineIndex >= paragraphLines.length - 1) return;
        paragraph.appendChild(document.createElement('br'));
      });
      container.appendChild(paragraph);
    }
  }

  matchMarkdownFence(line) {
    const match = String(line || '').match(/^\s{0,3}(`{3,}|~{3,})[ \t]*([^\s`]*)[^\r\n]*$/);
    if (!match) return null;
    return {
      marker: match[1][0],
      length: match[1].length,
      language: (match[2] || '').toLowerCase(),
    };
  }

  isMarkdownFenceClose(line, fence) {
    const match = String(line || '').match(/^\s{0,3}(`+|~+)\s*$/);
    return !!(
      match &&
      match[1][0] === fence.marker &&
      match[1].length >= fence.length
    );
  }

  splitMarkdownTableRow(line) {
    const source = String(line || '').trim();
    if (!source || !source.includes('|')) return null;

    const value = source.replace(/^\|/, '').replace(/\|$/, '');
    const cells = [];
    let cell = '';
    let escaped = false;
    for (const char of value) {
      if (escaped) {
        cell += char;
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '|') {
        cells.push(cell.trim());
        cell = '';
      } else {
        cell += char;
      }
    }
    if (escaped) cell += '\\';
    cells.push(cell.trim());
    return cells.length > 1 ? cells : null;
  }

  parseMarkdownTableDivider(line) {
    const cells = this.splitMarkdownTableRow(line);
    if (!cells || cells.some(cell => !/^:?-{3,}:?$/.test(cell))) return null;
    return cells.map(cell => {
      const left = cell.startsWith(':');
      const right = cell.endsWith(':');
      if (left && right) return 'center';
      if (right) return 'right';
      return 'left';
    });
  }

  markdownIndent(value) {
    return String(value || '').replace(/\t/g, '    ').length;
  }

  matchMarkdownListItem(line) {
    const match = String(line || '').match(/^([ \t]*)(?:([-+*])|(\d+)[.)])[ \t]+(.+)$/);
    if (!match) return null;
    return {
      indent: this.markdownIndent(match[1]),
      ordered: !!match[3],
      start: match[3] ? Number(match[3]) : null,
      content: match[4],
    };
  }

  parseMarkdownList(lines, startIndex) {
    const first = this.matchMarkdownListItem(lines[startIndex]);
    const list = document.createElement(first.ordered ? 'ol' : 'ul');
    if (first.ordered && first.start > 1) list.start = first.start;

    const baseIndent = first.indent;
    const ordered = first.ordered;
    let index = startIndex;

    while (index < lines.length) {
      const itemMatch = this.matchMarkdownListItem(lines[index]);
      if (!itemMatch || itemMatch.indent !== baseIndent || itemMatch.ordered !== ordered) break;

      const item = document.createElement('li');
      this.renderInlineMarkdown(item, itemMatch.content);
      index++;

      while (index < lines.length) {
        let contentIndex = index;
        while (contentIndex < lines.length && !lines[contentIndex].trim()) contentIndex++;

        const nestedItem = this.matchMarkdownListItem(lines[contentIndex]);
        if (nestedItem && nestedItem.indent > baseIndent) {
          const nested = this.parseMarkdownList(lines, contentIndex);
          item.appendChild(nested.node);
          index = nested.index;
          continue;
        }

        const nestedBlock = String(lines[contentIndex] || '').match(/^([ \t]+)>\s?(.*)$/);
        if (nestedBlock && this.markdownIndent(nestedBlock[1]) > baseIndent) {
          const quoted = [];
          index = contentIndex;
          while (index < lines.length) {
            const quoteLine = String(lines[index] || '').match(/^([ \t]+)>\s?(.*)$/);
            if (!quoteLine || this.markdownIndent(quoteLine[1]) <= baseIndent) break;
            quoted.push(quoteLine[2]);
            index++;
          }
          const quote = document.createElement('blockquote');
          this.renderMarkdown(quote, quoted.join('\n'));
          item.appendChild(quote);
          continue;
        }

        const continuation = String(lines[contentIndex] || '').match(/^([ \t]+)(\S.*)$/);
        if (continuation && this.markdownIndent(continuation[1]) > baseIndent) {
          item.appendChild(document.createElement('br'));
          this.renderInlineMarkdown(item, continuation[2]);
          index = contentIndex + 1;
          continue;
        }
        break;
      }

      list.appendChild(item);

      let nextItemIndex = index;
      while (nextItemIndex < lines.length && !lines[nextItemIndex].trim()) nextItemIndex++;
      const nextItem = this.matchMarkdownListItem(lines[nextItemIndex]);
      if (!nextItem || nextItem.indent !== baseIndent || nextItem.ordered !== ordered) break;
      index = nextItemIndex;
    }

    return { node: list, index };
  }

  isMarkdownBlockStart(line, nextLine = '') {
    if (!line || !line.trim()) return true;
    if (this.matchMarkdownFence(line)) return true;
    if (/^\s*#{1,6}\s+/.test(line)) return true;
    if (/^\s*>\s?/.test(line)) return true;
    if (this.matchMarkdownListItem(line)) return true;
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return true;
    const tableHeader = this.splitMarkdownTableRow(line);
    const tableDivider = this.parseMarkdownTableDivider(nextLine);
    if (tableHeader && tableDivider && tableHeader.length === tableDivider.length) return true;
    return false;
  }

  renderInlineMarkdown(container, text) {
    let remaining = String(text || '');
    let plain = '';

    const flushPlain = () => {
      if (!plain) return;
      container.appendChild(document.createTextNode(plain));
      plain = '';
    };

    while (remaining) {
      const escaped = remaining.match(/^\\([\\`*_[\]~])/);
      if (escaped) {
        plain += escaped[1];
        remaining = remaining.slice(escaped[0].length);
        continue;
      }

      const code = remaining.match(/^`([^`\n]+)`/);
      if (code) {
        flushPlain();
        const node = document.createElement('code');
        node.textContent = code[1];
        container.appendChild(node);
        remaining = remaining.slice(code[0].length);
        continue;
      }

      const link = remaining.match(/^\[([^\]\n]+)]\(([^)\s]+)\)/);
      if (link) {
        const node = this.createSafeMarkdownLink(link[1], link[2]);
        if (node) {
          flushPlain();
          container.appendChild(node);
          remaining = remaining.slice(link[0].length);
          continue;
        }
      }

      const formats = [
        { pattern: /^\*\*\*([^*\n]+)\*\*\*/, tag: 'strong', nested: 'em' },
        { pattern: /^___([^_\n]+)___/, tag: 'strong', nested: 'em', underscore: true },
        { pattern: /^\*\*([^*\n]+)\*\*/, tag: 'strong' },
        { pattern: /^__([^_\n]+)__/, tag: 'strong', underscore: true },
        { pattern: /^~~([^~\n]+)~~/, tag: 'del' },
        { pattern: /^\*([^*\n]+)\*/, tag: 'em' },
        { pattern: /^_([^_\n]+)_/, tag: 'em', underscore: true },
      ];
      let formatted = false;
      for (const format of formats) {
        const match = remaining.match(format.pattern);
        if (!match) continue;
        if (format.underscore) {
          const previous = plain.slice(-1) || container.textContent.slice(-1);
          const following = remaining[match[0].length] || '';
          if (/^[\p{L}\p{N}]$/u.test(previous) || /^[\p{L}\p{N}]$/u.test(following)) continue;
        }
        flushPlain();
        const node = document.createElement(format.tag);
        const target = format.nested ? document.createElement(format.nested) : node;
        this.renderInlineMarkdown(target, match[1]);
        if (target !== node) node.appendChild(target);
        container.appendChild(node);
        remaining = remaining.slice(match[0].length);
        formatted = true;
        break;
      }
      if (formatted) continue;

      plain += remaining[0];
      remaining = remaining.slice(1);
    }

    flushPlain();
  }

  createSafeMarkdownLink(label, href) {
    try {
      const url = new URL(href, window.location.href);
      if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) return null;
      const link = document.createElement('a');
      link.textContent = label;
      link.href = url.href;
      link.rel = 'noopener noreferrer';
      if (url.protocol !== 'mailto:') link.target = '_blank';
      return link;
    } catch {
      return null;
    }
  }

  createThinkingIndicator() {
    const wrap = document.createElement('span');
    wrap.className = 'bd-navigator-thinking';
    wrap.setAttribute('aria-label', 'Navigator is thinking');

    const label = document.createElement('span');
    label.className = 'bd-navigator-activity-label';
    label.textContent = 'Thinking';
    wrap.appendChild(label);

    const dots = document.createElement('span');
    dots.className = 'bd-navigator-thinking-dots';
    dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) {
      dots.appendChild(document.createElement('i'));
    }
    wrap.appendChild(dots);
    return wrap;
  }

  createErrorNode(error) {
    const wrap = document.createElement('div');
    wrap.className = 'bd-navigator-error';

    const icon = document.createElement('span');
    icon.className = 'icon-triangle-alert';
    icon.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.textContent = error?.message || 'Navigator could not complete that request.';

    wrap.append(icon, text);
    return wrap;
  }

  scrollToBottom(force = false) {
    if (!this.transcriptEl) return;
    if (!force && !this.autoScroll) return;
    this.transcriptEl.scrollTop = this.transcriptEl.scrollHeight;
  }
}

if (typeof window !== 'undefined') {
  window.NavigatorFeature = NavigatorFeature;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = NavigatorFeature;
}
