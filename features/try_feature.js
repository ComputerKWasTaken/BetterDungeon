// BetterDungeon - Try Input Feature
// Adds a "Try" input mode that uses RNG to determine success/failure

class TryFeature {
  static id = 'try';

  constructor() {
    this.observer = null;
    this.aid = new AIDungeonService();
    this.activationTimer = null;
    this.pendingInjection = null;
    this.tryButton = null;
    this.isTryMode = false;
    this.boundKeyHandler = null;
    this.submitClickHandler = null;
    this.modeChangeHandler = null;
    this.criticalChance = 5; // Default 5%
    this.pendingTryText = null; // Track the try text we're waiting for
    this.actionIconObserver = null; // Observer for updating action icons
    this.weight = 0; // Weight modifier: -9 (5% success) to +9 (95% success)
    this.weightKeyHandler = null; // Handler for Up/Down arrow keys
    this.successBar = null; // The visible success chance bar element
    this._lastSpriteState = null; // track sprite/dynamic theme for reactive re-injection
    this.settingsChangeHandler = null; // chrome.storage.onChanged listener (removed on destroy)
    this.debug = false;

    // Outcome phrase pools for variety
    this.phrases = {
      crit_success: [
        'succeed beyond expectations',
        'achieve it perfectly',
        'pull it off with incredible style',
        'succeed spectacularly',
        'masterfully succeed',
        'accomplish it with flair',
        'execute it flawlessly',
        'triumph with brilliance',
        'excel beyond measure',
        'perform with extraordinary skill'
      ],
      success: [
        'manage to do it',
        'are successful',
        'pull it off',
        'succeed',
        'make it happen',
        'get it done',
        'accomplish the task',
        'achieve your goal',
        'bring it to fruition',
        'complete it successfully'
      ],
      failure: [
        'can\'t quite manage it',
        'fall short',
        'don\'t succeed',
        'fail',
        'falter',
        'miss the mark',
        'come up empty',
        'are unable to do it',
        'fall short of success',
        'don\'t make the cut'
      ],
      crit_fail: [
        'fail catastrophically',
        'make a complete mess of it',
        'fail in the worst way possible',
        'fail miserably',
        'suffer a disastrous failure',
        'botch it completely',
        'fail spectacularly',
        'suffer a total collapse',
        'fail beyond all hope',
        'end in utter disaster'
      ]
    };

    // Sentence templates for variety
    // {action} = the user's action
    // {outcome} = the result phrase
    // {connector} = 'and' or 'but'
    this.templates = [
      'try to {action}, {connector} you {outcome}.',
      'In an attempt to {action}, you {outcome}.',
      'You {outcome} in your attempt to {action}.',
      '{action}... you {outcome}.',
      'Attempting to {action}, you {outcome}.',
      'You try to {action}, {connector} you {outcome}.',
      'As you try to {action}, you {outcome}.',
      'While trying to {action}, you {outcome}.',
      'You make an attempt to {action} {connector} {outcome}.',
      'When you try to {action}, you {outcome}.',
      'Your attempt to {action} results in you {outcome}.',
      'You set out to {action}, {connector} you {outcome}.'
    ];
  }

  log(message, ...args) {
    if (this.debug) {
      console.log(message, ...args);
    }
  }

  init() {
    console.log('[Try] Initializing Try feature...');
    this.loadSettings();
    this.setupObserver();
    this.injectTryButton();
  }

  destroy() {
    clearTimeout(this.activationTimer);
    this.activationTimer = null;
    if (this.settingsChangeHandler && typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(this.settingsChangeHandler);
      this.settingsChangeHandler = null;
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.pendingInjection !== null) {
      cancelAnimationFrame(this.pendingInjection);
      this.pendingInjection = null;
    }
    if (this.actionIconObserver) {
      this.actionIconObserver.disconnect();
      this.actionIconObserver = null;
    }
    if (this.modeChangeHandler) {
      document.removeEventListener('click', this.modeChangeHandler, true);
      this.modeChangeHandler = null;
    }
    if (this.boundKeyHandler) {
      document.removeEventListener('keydown', this.boundKeyHandler, true);
      this.boundKeyHandler = null;
    }
    if (this.submitClickHandler) {
      document.removeEventListener('click', this.submitClickHandler, true);
      this.submitClickHandler = null;
    }
    if (this.weightKeyHandler) {
      document.removeEventListener('keydown', this.weightKeyHandler, true);
      this.weightKeyHandler = null;
    }
    this.removeSuccessBar();
    if (this.isTryMode) this.restoreModeDisplay();
    this.isTryMode = false;
    this.removeTryButton();
    this.pendingTryText = null;
    this.weight = 0;
  }

  loadSettings() {
    // Load critical chance from storage
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.sync.get('betterDungeonSettings', (result) => {
        const settings = (result || {}).betterDungeonSettings || {};
        this.criticalChance = settings.tryCriticalChance ?? 5;
      });

      // Listen for settings changes. FeatureManager creates a fresh instance
      // on every enable, so the listener must be removable: keep a named
      // handler, never stack duplicates, and drop it in destroy().
      if (this.settingsChangeHandler) {
        chrome.storage.onChanged.removeListener(this.settingsChangeHandler);
      }
      this.settingsChangeHandler = (changes, namespace) => {
        if (namespace === 'sync' && changes.betterDungeonSettings) {
          const newSettings = changes.betterDungeonSettings.newValue || {};
          this.criticalChance = newSettings.tryCriticalChance ?? 5;
        }
      };
      chrome.storage.onChanged.addListener(this.settingsChangeHandler);
    }
  }

  setupObserver() {
    this.observer = new MutationObserver(() => {
      if (this.pendingInjection !== null) return;
      this.pendingInjection = requestAnimationFrame(() => {
        this.pendingInjection = null;
        this.injectTryButton();
      });
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  injectTryButton() {
    this.tryButton = this.aid.injectCustomModeButton(this, {
      name: 'try', base: 'do', label: 'Try', icon: 'w_controller',
      activate: () => this.activateTryMode()
    });
    if (this.isTryMode && !this.activationTimer && this.aid.detectCurrentMode() === 'do') {
      this.updateModeDisplay();
    }
    const bar = document.getElementById('bd-success-bar-container');
    if (this.isTryMode && !this.activationTimer && !bar) {
      this.injectSuccessBar();
    }
  }

  // Scale the cloned button's sprite viewport to match its rendered width,
  // then wire up hover to shift the sprite to its hover region.
  // If the clone's sprite is empty (cloned before AI Dungeon populated it),
  // we re-clone the sprite content from the reference button.
  applySpriteTheming(customButton, referenceButton) {
    if (!customButton || !referenceButton) return;

    setTimeout(() => {
      if (!customButton.isConnected || !referenceButton.isConnected) return;
      // Check the reference button to determine if a sprite theme is active
      const refWrapper = referenceButton.querySelector('div[style*="position: absolute"]');
      if (!refWrapper) return;

      const refViewport = refWrapper.querySelector('div[class*="_ox-hidden"]');
      if (!refViewport) return;

      const refWidth = parseFloat(window.getComputedStyle(refViewport).width);
      if (refWidth === 0) return; // Dynamic theme — no sprites

      // Get our button's sprite wrapper
      const spriteWrapper = customButton.querySelector('div[style*="position: absolute"]');
      if (!spriteWrapper) return;

      let viewport = spriteWrapper.querySelector('div[class*="_ox-hidden"]');
      let srcWidth = viewport ? parseFloat(window.getComputedStyle(viewport).width) : 0;

      // If our sprite is empty (cloned before sprites loaded), clone from reference
      if (srcWidth === 0) {
        while (spriteWrapper.firstChild) spriteWrapper.removeChild(spriteWrapper.firstChild);
        for (const child of refWrapper.children) {
          spriteWrapper.appendChild(child.cloneNode(true));
        }
        spriteWrapper.style.justifyContent = window.getComputedStyle(refWrapper).justifyContent;

        // Re-query the now-populated viewport
        viewport = spriteWrapper.querySelector('div[class*="_ox-hidden"]');
        srcWidth = viewport ? parseFloat(window.getComputedStyle(viewport).width) : 0;
        if (srcWidth === 0) return; // Still empty, bail
      }

      const buttonWidth = customButton.getBoundingClientRect().width;
      if (buttonWidth === 0) return;

      // Scale viewport + positioner if button width differs from source
      if (Math.abs(buttonWidth - srcWidth) >= 1) {
        const scale = buttonWidth / srcWidth;
        viewport.style.width = `${buttonWidth}px`;

        const positioner = viewport.firstElementChild;
        if (positioner?.style) {
          const w = parseFloat(positioner.style.width) || 0;
          const l = parseFloat(positioner.style.left) || 0;
          if (w > 0) {
            positioner.style.width = `${w * scale}px`;
            positioner.style.left = `${l * scale}px`;
          }
        }
      }

      // Wire up hover state (shift sprite to hover region)
      this.addSpriteHover(customButton);
    }, 100);
  }

  // Shift the sprite positioner on hover to reveal the hover-state region.
  // Native buttons displace left by 17/90 of positioner width — a fixed
  // fraction that maps to the horizontal offset between non-hover and hover
  // regions in every AI Dungeon sprite sheet.
  addSpriteHover(button) {
    if (button.dataset.bdSpriteHover) return;
    button.dataset.bdSpriteHover = 'true';

    const spriteWrapper = button.querySelector('div[style*="position: absolute"]');
    if (!spriteWrapper) return;

    const viewport = spriteWrapper.querySelector('div[class*="_ox-hidden"]');
    if (!viewport) return;

    const positioner = viewport.firstElementChild;
    if (!positioner?.style) return;

    const posWidth = parseFloat(positioner.style.width) || 0;
    const restLeft = parseFloat(positioner.style.left) || 0;
    if (posWidth === 0) return;

    // Hover region offset: 17/90 of positioner width (empirically derived)
    const hoverLeft = restLeft - (posWidth * 17 / 90);

    button.addEventListener('mouseenter', () => {
      positioner.style.left = `${hoverLeft}px`;
    });
    button.addEventListener('mouseleave', () => {
      positioner.style.left = `${restLeft}px`;
    });
  }

  removeTryButton() {
    this.aid.removeCustomModeButton('try');
    const button = document.querySelector('[aria-label="Set to \'Try\' mode"]');
    if (button) {
      button.remove();
    }
    this.tryButton = null;
  }

  activateTryMode() {
    const baseButton = this.aid.getModeButtonByName('do');
    if (!baseButton || baseButton.getAttribute('aria-disabled') === 'true') return;
    // Let existing mode-change handlers restore the previous mode before the
    // native click changes React state, then enable our overlay.
    baseButton.click();
    this.isTryMode = true;
    clearTimeout(this.activationTimer);
    this.activationTimer = setTimeout(() => {
      this.activationTimer = null;
      if (!this.isTryMode) return;
      this.aid.closeModeMenu();
      this.updateModeDisplay();
      this.injectSuccessBar();
    }, 100);

    // Setup interception for the next submission
    this.setupSubmitInterception();
    
    // Setup weight adjustment keys (Up/Down arrows)
    this.setupWeightKeyHandler();
    
    // Watch for mode changes (user clicking on input mode button)
    this.watchForModeChanges();
  }

  showFirstUseHint() {
    // Hint service removed - tutorial covers this
  }

  setupWeightKeyHandler() {
    // Clean up any existing handler
    if (this.weightKeyHandler) {
      document.removeEventListener('keydown', this.weightKeyHandler, true);
    }

    const handleWeightKey = (e) => {
      if (!this.isTryMode) return;
      
      const textarea = document.querySelector('#game-text-input');
      if (!textarea || document.activeElement !== textarea) return;
      
      // Only handle Up/Down arrows (ignore if Ctrl/Cmd is held for input history navigation)
      if (e.ctrlKey || e.metaKey) return;
      
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.adjustWeight(1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.adjustWeight(-1);
      }
    };

    this.weightKeyHandler = handleWeightKey;
    document.addEventListener('keydown', handleWeightKey, true);
  }

  adjustWeight(delta) {
    const oldWeight = this.weight;
    this.weight = Math.max(-9, Math.min(9, this.weight + delta));
    
    if (this.weight !== oldWeight) {
      this.updateSuccessBar();
    }
  }

  getSuccessChance() {
    // Weight shifts the success threshold by 5% per level
    // Weight -9: 5% success, Weight 0: 50% success, Weight +9: 95% success
    const baseChance = 50;
    const weightShift = this.weight * 5;
    return Math.max(5, Math.min(95, baseChance + weightShift));
  }

  injectSuccessBar() {
    this.removeSuccessBar();

    const textarea = document.querySelector('#game-text-input');
    if (!textarea) return;

    // The input row (textarea's parent) clips overflow — the pill docks to
    // the controller on every layout instead.
    const inputRow = textarea.parentElement;
    if (!inputRow) return;

    const bar = document.createElement('div');
    bar.id = 'bd-success-bar-container';
    bar.className = 'bd-compact-mode-controls bd-try-controls';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Try success chance');
    bar.title = 'Adjust with ↑ and ↓';
    bar.innerHTML = `
      <button type="button" id="bd-weight-down" aria-label="Decrease success chance"><span class="icon-minus" aria-hidden="true"></span></button>
      <div class="bd-mode-control-value">
        <div class="bd-mode-control-caption"><span>Success</span><span id="bd-success-percent" aria-live="polite"></span></div>
        <div class="bd-success-track" aria-hidden="true"><div id="bd-success-bar-fill"></div></div>
      </div>
      <button type="button" id="bd-weight-up" aria-label="Increase success chance"><span class="icon-plus" aria-hidden="true"></span></button>
    `;

    const wireButton = (element, delta) => {
      if (!element) return;
      element.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        this.adjustWeight(delta);
      });
    };
    wireButton(bar.querySelector('#bd-weight-down'), -1);
    wireButton(bar.querySelector('#bd-weight-up'), 1);

    (inputRow.closest('#game-text-input-controller') || inputRow.parentElement).appendChild(bar);
    this.successBar = bar;
    this.updateSuccessBar();
  }

  updateSuccessBar() {
    const fill = document.querySelector('#bd-success-bar-fill');
    const percentText = document.querySelector('#bd-success-percent');
    if (!fill || !percentText) return;

    const chance = this.getSuccessChance();
    const down = document.getElementById('bd-weight-down');
    const up = document.getElementById('bd-weight-up');
    if (down) down.disabled = chance <= 5;
    if (up) up.disabled = chance >= 95;
    percentText.textContent = `${chance}%`;
    fill.style.width = `${chance}%`;

    // Color gradient: red (low) -> yellow (mid) -> green (high)
    let color;
    if (chance <= 25) {
      color = '#ef4444';
    } else if (chance <= 40) {
      color = '#f97316';
    } else if (chance <= 60) {
      color = '#eab308';
    } else if (chance <= 75) {
      color = '#84cc16';
    } else {
      color = '#22c55e';
    }
    fill.style.background = color;
    // Tint the percentage text to match the bar fill
    percentText.style.color = color;
  }

  removeSuccessBar() {
    const bar = document.querySelector('#bd-success-bar-container');
    if (bar) {
      bar.remove();
    }
    this.successBar = null;
  }

  watchForModeChanges() {
    // Clean up any existing handler
    if (this.modeChangeHandler) {
      document.removeEventListener('click', this.modeChangeHandler, true);
    }

    // Watch for clicks on the "Change input mode" button or any mode selection
    const handleModeChange = (e) => {
      if (!this.isTryMode) return;

      const selected = this.aid.getInputMenuEntryName(e.target);
      // Opening/dismissing the menu or generating media doesn't change the
      // underlying text mode. Only selecting another mode ends the overlay.
      if (selected && Object.hasOwn(AIDungeonService.MODES, selected) && selected !== 'try') {
        this.deactivateTryMode();
      }
    };

    document.addEventListener('click', handleModeChange, true);
    
    // Store reference for cleanup
    this.modeChangeHandler = handleModeChange;
  }

  updateModeDisplay() {
    // Update the current input mode button text from "do" to "try"
    const modeButton = document.querySelector('[aria-label="Change input mode"]');
    if (modeButton) {
      const modeText = this.aid.getModeLabelElement(modeButton);
      if (modeText && modeText.textContent.toLowerCase() === 'do') {
        modeText.textContent = 'try';
      }
      
      // Update the icon to w_controller
      const iconElement = this.aid.getIconGlyphElement(modeButton);
      if (iconElement && iconElement.textContent === 'w_run') {
        iconElement.textContent = 'w_controller';
      }
    }

    // Update the placeholder text
    const textarea = document.querySelector('#game-text-input');
    if (textarea) {
      textarea.placeholder = 'What do you try to do?';
    }

    // Update the send button icon
    const submitButton = document.querySelector('[aria-label="Submit action"]');
    if (submitButton) {
      const iconElement = this.aid.getIconGlyphElement(submitButton);
      if (iconElement && iconElement.textContent === 'w_run') {
        iconElement.textContent = 'w_controller';
      }
    }
  }

  restoreModeDisplay() {
    // Restore the original mode text
    const modeButton = document.querySelector('[aria-label="Change input mode"]');
    if (modeButton) {
      const modeText = this.aid.getModeLabelElement(modeButton);
      if (modeText && modeText.textContent.toLowerCase() === 'try') {
        modeText.textContent = 'do';
      }
      
      // Restore the icon
      const iconElement = this.aid.getIconGlyphElement(modeButton);
      if (iconElement && iconElement.textContent === 'w_controller') {
        iconElement.textContent = 'w_run';
      }
    }

    // Restore the placeholder text
    const textarea = document.querySelector('#game-text-input');
    if (textarea) {
      textarea.placeholder = 'What do you do?';
      textarea.setAttribute('data-placeholder', 'What do you do?');
    }

    // Restore the send button icon
    const submitButton = document.querySelector('[aria-label="Submit action"]');
    if (submitButton) {
      const iconElement = this.aid.getIconGlyphElement(submitButton);
      if (iconElement && iconElement.textContent === 'w_controller') {
        iconElement.textContent = 'w_run';
      }
    }
    
    // Remove success bar
    this.removeSuccessBar();
  }

  setupSubmitInterception() {
    // Intercept Enter key for submission
    this.setupKeyboardListener();
    
    // Intercept click on submit button
    this.setupSubmitButtonListener();
  }

  _setTextareaValue(textarea, value) {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype, 'value'
    )?.set;
    if (setter) setter.call(textarea, value);
    else textarea.value = value;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(new Event('change', { bubbles: true }));
  }

  setupKeyboardListener() {
    if (window.BetterDungeonPlatform?.has('touchControls')) return;
    const handleKeyDown = (e) => {
      if (!this.isTryMode) {
        document.removeEventListener('keydown', handleKeyDown, true);
        return;
      }

      // Check for Enter without Shift (submit)
      if (e.key === 'Enter' && !e.shiftKey) {
        const textarea = document.querySelector('#game-text-input');
        if (textarea && e.target === textarea) {
          const content = textarea.value || '';
          
          if (content.trim()) {
            // Format the content as a try with RNG result
            const formattedContent = this.formatAsTry(content);
            this._setTextareaValue(textarea, formattedContent);
            
            // Watch for the new action element to appear and update its icon
            this.watchForTryAction(formattedContent);
            
            // Reset try mode after submission
            this.deactivateTryMode();
          }
        }
      }
    };

    // Remove any existing listener first
    if (this.boundKeyHandler) {
      document.removeEventListener('keydown', this.boundKeyHandler, true);
    }
    this.boundKeyHandler = handleKeyDown;
    document.addEventListener('keydown', handleKeyDown, true);
  }

  setupSubmitButtonListener() {
    const handleClick = (e) => {
      if (!this.isTryMode) return;
      
      // Check if the click is on the submit button
      const submitButton = e.target.closest('[aria-label="Submit action"]');
      if (!submitButton) return;

      const textarea = document.querySelector('#game-text-input');
      if (textarea) {
        const content = textarea.value || '';
        if (content.trim()) {
          // Format the content as a try with RNG result
          const formattedContent = this.formatAsTry(content);
          this._setTextareaValue(textarea, formattedContent);
          
          // Watch for the new action element to appear and update its icon
          this.watchForTryAction(formattedContent);
          
          // Reset try mode after submission
          this.deactivateTryMode();
        }
      }
    };

    // Store reference and add listener
    if (this.submitClickHandler) {
      document.removeEventListener('click', this.submitClickHandler, true);
    }
    this.submitClickHandler = handleClick;
    document.addEventListener('click', handleClick, true);
    
    // Try stays active until the user submits or picks a native mode — an
    // idle auto-revert made the mode feel like it dropped on its own.
  }

  deactivateTryMode() {
    clearTimeout(this.activationTimer);
    this.activationTimer = null;
    this.isTryMode = false;
    this.restoreModeDisplay();
    
    // Reset weight for next try
    this.weight = 0;
    
    // Clean up listeners
    if (this.boundKeyHandler) {
      document.removeEventListener('keydown', this.boundKeyHandler, true);
      this.boundKeyHandler = null;
    }
    if (this.submitClickHandler) {
      document.removeEventListener('click', this.submitClickHandler, true);
      this.submitClickHandler = null;
    }
    if (this.modeChangeHandler) {
      document.removeEventListener('click', this.modeChangeHandler, true);
      this.modeChangeHandler = null;
    }
    if (this.weightKeyHandler) {
      document.removeEventListener('keydown', this.weightKeyHandler, true);
      this.weightKeyHandler = null;
    }
  }

  rollOutcome() {
    // Two-roll system: more intuitive odds
    // Roll 1: Success or fail based on success chance slider
    // Roll 2: Was it a critical?
    
    const roll = Math.random() * 100;
    const successChance = this.getSuccessChance();
    const succeeded = roll < successChance;
    
    // Second roll for critical
    const critRoll = Math.random() * 100;
    const isCrit = critRoll < this.criticalChance;
    
    let status = '';
    if (succeeded) {
      status = isCrit ? 'crit_success' : 'success';
    } else {
      status = isCrit ? 'crit_fail' : 'failure';
    }

    // Pick a random phrase from the pool
    const phrasePool = this.phrases[status];
    const phrase = phrasePool[Math.floor(Math.random() * phrasePool.length)];
    
    return {
      status,
      succeeded,
      isCrit,
      phrase
    };
  }

  watchForTryAction(tryText) {
    // Store the text we're looking for (partial match since AI Dungeon may modify it)
    this.pendingTryText = tryText.toLowerCase().substring(0, 30);
    
    // Clean up any existing observer
    if (this.actionIconObserver) {
      this.actionIconObserver.disconnect();
    }
    
    // Count existing action elements so we can detect new ones
    const existingActionCount = document.querySelectorAll('#action-text').length;
    
    // Create observer to watch for new action elements
    this.actionIconObserver = new MutationObserver((mutations) => {
      // Look for new action-text elements
      const actionTexts = document.querySelectorAll('#action-text');
      
      if (actionTexts.length > existingActionCount) {
        // New action element appeared - check if it's our try
        const latestAction = actionTexts[actionTexts.length - 1];
        const actionContent = latestAction.textContent?.toLowerCase() || '';
        
        // Check if this action contains our try text
        if (actionContent.includes('try to') || 
            (this.pendingTryText && actionContent.includes(this.pendingTryText.substring(0, 15)))) {
          
          // Find the action icon in the parent container
          const actionContainer = latestAction.closest('.is_Row, [id="transition-opacity"]');
          if (actionContainer) {
            const iconElement = actionContainer.querySelector('#action-icon');
            if (iconElement && iconElement.textContent === 'w_run') {
              iconElement.textContent = 'w_controller';
            }
          }
          
          // Clean up
          this.pendingTryText = null;
          this.actionIconObserver.disconnect();
          this.actionIconObserver = null;
        }
      }
    });
    
    // Start observing
    const storyOutput = document.querySelector('#gameplay-output') || document.body;
    this.actionIconObserver.observe(storyOutput, {
      childList: true,
      subtree: true
    });
    
    // Auto-cleanup after 30 seconds if action never appears
    setTimeout(() => {
      if (this.actionIconObserver) {
        this.actionIconObserver.disconnect();
        this.actionIconObserver = null;
        this.pendingTryText = null;
      }
    }, 30000);
  }

  formatAsTry(content) {
    // Clean up the content - remove leading "I " or "You " if present
    let action = content.trim();
    
    // Remove common prefixes that would make the sentence awkward
    const prefixPatterns = [
      /^(I\s+)/i,
      /^(You\s+)/i,
      /^(to\s+)/i,
      /^(attempt\s+to\s+)/i,
      /^(try\s+to\s+)/i
    ];
    
    for (const pattern of prefixPatterns) {
      action = action.replace(pattern, '');
    }
    
    // Ensure the action starts lowercase (since it follows "try to" in some templates)
    if (action.length > 0) {
      action = action.charAt(0).toLowerCase() + action.slice(1);
    }
    
    // Remove trailing punctuation
    action = action.replace(/[.!?]+$/, '');
    
    // Roll for the outcome
    const result = this.rollOutcome();
    
    // Select a random template
    const template = this.templates[Math.floor(Math.random() * this.templates.length)];
    
    // Prepare variables for template replacement
    const connector = result.succeeded ? 'and' : 'but';
    
    // If the template starts with {action}, we might want to capitalize it
    let formattedAction = action;
    if (template.startsWith('{action}')) {
      formattedAction = action.charAt(0).toUpperCase() + action.slice(1);
    }

    // Perform replacement
    let finalOutput = template
      .replace('{action}', formattedAction)
      .replace('{outcome}', result.phrase)
      .replace('{connector}', connector);

    // Ensure it ends with a period
    if (!finalOutput.endsWith('.')) {
      finalOutput += '.';
    }

    return finalOutput;
  }
}

// Make available globally
if (typeof window !== 'undefined') {
  window.TryFeature = TryFeature;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TryFeature;
}
