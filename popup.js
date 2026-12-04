// BetterDungeon - Popup Script (Revamped)
// Cleaner architecture with modular organization

// ============================================
// CONSTANTS & STATE
// ============================================

const DEBUG = false;
const popupExtension = window.BetterDungeonPlatform.extension;
const FEEDBACK_RECIPIENT = 'computerk1337@gmail.com';
const FEEDBACK_TOPICS = Object.freeze({
  bug: 'Bug',
  idea: 'Idea',
  question: 'Question',
  other: 'Other'
});

const STORAGE_KEYS = {
  features: 'betterDungeonFeatures',
  settings: 'betterDungeonSettings',
  presets: 'betterDungeon_favoritePresets',
  characters: 'betterDungeon_characterPresets',
  activeCharacter: 'betterDungeon_activeCharacterPreset',
  ultrascriptsDebug: 'ultrascripts_debug',
  ultrascriptsModules: 'ultrascripts_enabled_modules',
  customHotkeys: 'betterDungeon_customHotkeys',
  customModeColors: 'betterDungeon_customModeColors',
  commandSubMode: 'betterDungeon_commandSubMode',
  customDynamicConfig: 'betterDungeon_customDynamicConfig',
  customDynamicRuntime: 'betterDungeon_customDynamicRuntime',
  adventureNotesPrefix: 'betterDungeon_notes_',
};

// Default mode colors (hex format)
const DEFAULT_MODE_COLORS = {
  do: '#ef4444',       // Red - Primary action
  try: '#a855f7',      // Purple - Uncertainty, magic, RNG
  say: '#22c55e',      // Green - Dialogue, communication
  story: '#fbbf24',    // Amber/Gold - Authorial, creativity
  guide: '#ec4899',    // Pink - Direction, guidance, navigation
  image: '#06b6d4',    // Cyan - Image generation (formerly See)
  video: '#6366f1',    // Indigo - Video generation
  command: '#f97316'   // Orange - Authority, directives
};

// Hotkey action definitions (must match hotkey_feature.js)
const HOTKEY_ACTIONS = {
  'takeATurn': { description: 'Take a Turn', category: 'actions' },
  'continue': { description: 'Continue', category: 'actions' },
  'retry': { description: 'Retry', category: 'actions' },
  'erase': { description: 'Erase', category: 'actions' },
  'exitInput': { description: 'Exit Input', category: 'actions' },
  'undo': { description: 'Undo', category: 'history' },
  'redo': { description: 'Redo', category: 'history' },
  'modeDo': { description: 'Do Mode', category: 'modes' },
  'modeTry': { description: 'Try Mode*', category: 'modes' },
  'modeSay': { description: 'Say Mode', category: 'modes' },
  'modeStory': { description: 'Story Mode', category: 'modes' },
  'modeGuide': { description: 'Guide Mode', category: 'modes' },
  'generateImage': { description: 'Generate Image', category: 'modes' },
  'generateVideo': { description: 'Generate Video', category: 'modes' },
  'modeCommand': { description: 'Command Mode*', category: 'modes' }
};

// Default hotkey bindings (key -> action ID)
const DEFAULT_HOTKEY_BINDINGS = {
  't': 'takeATurn',
  'c': 'continue',
  'r': 'retry',
  'e': 'erase',
  'escape': 'exitInput',
  'z': 'undo',
  'y': 'redo',
  '1': 'modeDo',
  '2': 'modeTry',
  '3': 'modeSay',
  '4': 'modeStory',
  '5': 'modeGuide',
  '6': 'generateImage',
  '7': 'modeCommand',
  '8': 'generateVideo'
};

// Saved bindings may still name actions that have since been renamed
// (must match hotkey_feature.js)
const RENAMED_HOTKEY_ACTIONS = {
  modeSee: 'generateImage'
};

function migrateHotkeyBindings(bindings) {
  const migrated = {};
  for (const [key, actionId] of Object.entries(bindings)) {
    migrated[key] = RENAMED_HOTKEY_ACTIONS[actionId] || actionId;
  }
  return migrated;
}

const DEFAULT_FEATURES = {
  ultrascripts: true,
  command: true,
  try: true,
  triggerHighlight: true,
  hotkey: true,
  favoriteInstructions: true,
  inputModeColor: true,
  characterPreset: true,
  notes: true,
  inputHistory: true,
  customDynamic: false,
  navigator: true
};

const ULTRASCRIPTS_PUBLIC_MODULES = [
  'widget',
  'webfetch',
  'clock',
  'sdk',
  'weather',
  'network',
  'system',
  'audio',
  'ai'
];

const DEFAULT_SETTINGS = {
  tryCriticalChance: 5
};

const DEFAULT_CUSTOM_DYNAMIC_CONFIG = {
  enabled: true,
  turnInterval: 1,
  pool: []
};

const CUSTOM_DYNAMIC_CATALOG_SCHEMA_VERSION = 2;

const DEFAULT_CUSTOM_DYNAMIC_RUNTIME = {
  lastModelId: '',
  lastModelLabel: '',
  lastVersionName: '',
  lastVersionLabel: '',
  turnsOnModel: 0,
  lastRoutedAt: '',
  visibleVersionsSchemaVersion: CUSTOM_DYNAMIC_CATALOG_SCHEMA_VERSION,
  visibleVersions: [],
  visibleVersionsRefreshedAt: ''
};

// State
let currentEditingPreset = null;
let currentEditingCharacter = null;
let currentMainCharacterId = null;
let lastUndoState = null;

// Hotkey editor state
let currentHotkeyBindings = { ...DEFAULT_HOTKEY_BINDINGS };
let editingHotkeyAction = null;
let hotkeyKeyListener = null;

// Mode color editor state
let currentModeColors = { ...DEFAULT_MODE_COLORS };

// Custom Dynamic settings state
let currentCustomDynamicConfig = { ...DEFAULT_CUSTOM_DYNAMIC_CONFIG };
let currentCustomDynamicRuntime = { ...DEFAULT_CUSTOM_DYNAMIC_RUNTIME };
let customDynamicCatalogLoading = false;

// Adventure Notes state
let activeAdventureNotesKey = null;
let adventureNotesSaveTimer = null;

// ============================================
// INITIALIZATION
// ============================================

document.addEventListener('DOMContentLoaded', async () => {
  console.log('[Popup] Initializing popup...');
  initPlatformSurface();
  await window.BetterDungeonPlatform?.whenReady?.();
  initNavigation();
  initFeedbackForm();
  initFeatureCards();
  initToggles();
  void initAdventureNotes();
  initSettings();
  initCustomDynamicSettings();
  initPresets();
  initCharacters();
  initModals();
  initTools();
  if (window.BetterDungeonPlatform?.supportsFeature('hotkey') !== false) initHotkeys();
  initModeColors();
  initUltrascriptsSettings();
  initWhatsNew();
  initUpdateCheck();
  initAnnouncements();
  initCollapsibleSections();
  initFeatureSearch();
  initQuickToggles();
  initTutorial();
});

// ============================================
// HELPERS
// ============================================

function log(message, ...args) {
  if (DEBUG) {
    console.log(message, ...args);
  }
}

// ============================================
// NAVIGATION
// ============================================

function initNavigation() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      activateTab(item.dataset.tab);
    });
  });
}

function activateTab(tab) {
  if (!tab) return;
  const navItems = document.querySelectorAll('.nav-item');
  const panels = document.querySelectorAll('.tab-panel');
  navItems.forEach(item => {
    item.classList.toggle('active', item.dataset.tab === tab);
  });
  panels.forEach(panel => {
    panel.classList.toggle('active', panel.id === `tab-${tab}`);
  });
}

function initFeedbackForm() {
  const form = document.getElementById('feedback-form');
  if (!form) return;

  const modal = document.getElementById('feedback-modal');
  const topicInput = document.getElementById('feedback-topic');
  const messageInput = document.getElementById('feedback-message');
  const status = document.getElementById('feedback-status');

  const openFeedback = () => {
    openModal('feedback-modal');
    modal.querySelector('.modal-close')?.focus();
  };
  document.getElementById('feedback-open-btn')?.addEventListener('click', openFeedback);
  document.getElementById('whats-new-contact-btn')?.addEventListener('click', openFeedback);

  modal?.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeModal('feedback-modal');
  });

  modal?.querySelectorAll('[data-feedback-external]').forEach(link => {
    link.addEventListener('click', event => {
      if (typeof popupExtension.tabs?.create !== 'function') return;
      event.preventDefault();
      popupExtension.tabs.create({ url: link.href });
    });
  });

  [topicInput, messageInput].forEach(input => {
    input.addEventListener('input', () => {
      input.setCustomValidity('');
      status.hidden = true;
      status.classList.remove('error');
    });
  });

  form.addEventListener('submit', event => {
    event.preventDefault();

    const topic = FEEDBACK_TOPICS[topicInput.value];
    const message = messageInput.value.trim();
    messageInput.value = message;

    if (!topic) {
      topicInput.setCustomValidity('Choose a topic.');
      topicInput.reportValidity();
      return;
    }
    if (!message) {
      messageInput.setCustomValidity('Enter a message.');
      messageInput.reportValidity();
      return;
    }

    const subject = `BetterDungeon feedback: ${topic}`;
    const body = `Topic: ${topic}\r\n\r\n${message}`;
    const mailto = `mailto:${FEEDBACK_RECIPIENT}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    status.textContent = 'Check your email app for the draft, then press Send there. If it did not open, you can use the address above.';
    status.hidden = false;
    status.classList.remove('error');
    try {
      window.location.assign(mailto);
    } catch (error) {
      status.textContent = 'Could not open an email app. Use the address above to send your message manually.';
      status.classList.add('error');
    }
  });
}

// ============================================
// FEATURE CARDS (Expandable)
// ============================================

function initFeatureCards() {
  const cards = document.querySelectorAll('.feature-card');

  cards.forEach(card => {
    const row = card.querySelector('.feature-row');
    if (!row || card.classList.contains('static-card')) return;

    row.addEventListener('click', (e) => {
      // Don't toggle if clicking on the toggle switch
      if (e.target.closest('.toggle')) return;

      card.classList.toggle('expanded');
    });
  });
}

// ============================================
// ADVENTURE NOTES
// ============================================

function setAdventureNotesState(label, state = '') {
  const status = document.getElementById('adventure-notes-state');
  if (!status) return;
  status.textContent = label;
  status.classList.toggle('ready', state === 'ready');
  status.classList.toggle('error', state === 'error');
}

async function initAdventureNotes() {
  const editor = document.getElementById('adventure-notes-editor');
  if (!editor) return;

  try {
    const response = await sendToActiveAIDungeon('GET_ACTIVE_ADVENTURE');
    if (!response?.success || !response.adventureId) {
      throw new Error('Open an adventure to use Notes');
    }

    activeAdventureNotesKey = `${STORAGE_KEYS.adventureNotesPrefix}${response.adventureId}`;
    const stored = await window.BetterDungeonPlatform.storage.get('local', activeAdventureNotesKey);
    editor.value = typeof stored?.[activeAdventureNotesKey] === 'string'
      ? stored[activeAdventureNotesKey]
      : '';
    editor.disabled = false;
    setAdventureNotesState('Saved', 'ready');

    editor.addEventListener('input', scheduleAdventureNotesSave);
    editor.addEventListener('blur', () => void saveAdventureNotes());
    window.addEventListener('pagehide', () => void saveAdventureNotes());
  } catch (error) {
    activeAdventureNotesKey = null;
    editor.disabled = true;
    editor.placeholder = 'Open an AI Dungeon adventure to use Notes.';
    setAdventureNotesState('No adventure', 'error');
    log('[Popup] Adventure Notes unavailable:', error);
  }
}

function scheduleAdventureNotesSave() {
  setAdventureNotesState('Unsaved');
  clearTimeout(adventureNotesSaveTimer);
  adventureNotesSaveTimer = setTimeout(() => void saveAdventureNotes(), 400);
}

async function saveAdventureNotes() {
  const editor = document.getElementById('adventure-notes-editor');
  const storageKey = activeAdventureNotesKey;
  if (!editor || editor.disabled || !storageKey) return;

  clearTimeout(adventureNotesSaveTimer);
  adventureNotesSaveTimer = null;
  setAdventureNotesState('Saving');
  try {
    await window.BetterDungeonPlatform.storage.set('local', { [storageKey]: editor.value });
    if (storageKey === activeAdventureNotesKey) setAdventureNotesState('Saved', 'ready');
  } catch (error) {
    setAdventureNotesState('Save failed', 'error');
    console.error('[Popup] Unable to save Adventure Notes:', error);
  }
}

// ============================================
// FEATURE TOGGLES
// ============================================

function initToggles() {
  console.log('[Popup] Initializing toggles...');
  // Load saved states
  popupExtension.storage.sync.get(STORAGE_KEYS.features, (result) => {
    const savedFeatures = (result || {})[STORAGE_KEYS.features] || {};
    const features = { ...DEFAULT_FEATURES, ...savedFeatures };
    
    Object.entries(features).forEach(([id, enabled]) => {
      const toggle = document.getElementById(`feature-${id}`);
      if (toggle) {
        toggle.checked = enabled;
      }

      const quickToggle = document.querySelector(`[data-quick-toggle="${id}"]`);
      if (quickToggle) {
        quickToggle.checked = enabled;
      }
    });

    setUltrascriptsModuleControlsEnabled(features.ultrascripts !== false);
  });

  // Setup change handlers
  document.querySelectorAll('input[type="checkbox"][id^="feature-"]').forEach(toggle => {
    toggle.addEventListener('change', () => {
      const featureId = toggle.id.replace('feature-', '');
      saveFeatureState(featureId, toggle.checked);
    });
  });

  // Ultrascripts debug toggle
  popupExtension.storage.sync.get(STORAGE_KEYS.ultrascriptsDebug, (result) => {
    const toggle = document.getElementById('ultrascripts-debug');
    if (toggle) toggle.checked = (result || {})[STORAGE_KEYS.ultrascriptsDebug] ?? false;
  });

  document.getElementById('ultrascripts-debug')?.addEventListener('change', (e) => {
    popupExtension.storage.sync.set({ [STORAGE_KEYS.ultrascriptsDebug]: e.target.checked });
    notifyContentScript('SET_ULTRASCRIPTS_DEBUG', { enabled: e.target.checked });
  });

}

function initUltrascriptsSettings() {
  loadUltrascriptsModuleToggles();
  initAIEndpointSettings();
  refreshUltrascriptsState();

  document.querySelectorAll('[data-ultrascripts-module-toggle]').forEach(toggle => {
    toggle.addEventListener('change', () => {
      saveUltrascriptsModuleState(toggle.dataset.ultrascriptsModuleToggle, toggle.checked);
    });
  });

  document.getElementById('ultrascripts-refresh')?.addEventListener('click', refreshUltrascriptsState);
}

function defaultUltrascriptsModuleState() {
  return ULTRASCRIPTS_PUBLIC_MODULES.reduce((out, id) => {
    out[id] = true;
    return out;
  }, {});
}

function normalizeUltrascriptsModuleState(saved = {}) {
  const raw = saved && typeof saved === 'object' ? saved : {};
  const modules = { ...defaultUltrascriptsModuleState(), ...raw };
  for (const key of Object.keys(modules)) {
    if (!ULTRASCRIPTS_PUBLIC_MODULES.includes(key)) delete modules[key];
  }
  return modules;
}

function loadUltrascriptsModuleToggles() {
  popupExtension.storage.sync.get(STORAGE_KEYS.ultrascriptsModules, (result) => {
    const saved = (result || {})[STORAGE_KEYS.ultrascriptsModules] || {};
    const modules = normalizeUltrascriptsModuleState(saved);

    document.querySelectorAll('[data-ultrascripts-module-toggle]').forEach(toggle => {
      const moduleId = toggle.dataset.ultrascriptsModuleToggle;
      toggle.checked = modules[moduleId] !== false;
    });
    if (Object.keys(saved).some(key => !ULTRASCRIPTS_PUBLIC_MODULES.includes(key))) {
      popupExtension.storage.sync.set({ [STORAGE_KEYS.ultrascriptsModules]: modules });
    }
  });
}

function saveUltrascriptsModuleState(moduleId, enabled) {
  if (!ULTRASCRIPTS_PUBLIC_MODULES.includes(moduleId)) return;

  popupExtension.storage.sync.get(STORAGE_KEYS.ultrascriptsModules, (result) => {
    const saved = (result || {})[STORAGE_KEYS.ultrascriptsModules] || {};
    const modules = { ...normalizeUltrascriptsModuleState(saved), [moduleId]: !!enabled };

    popupExtension.storage.sync.set({ [STORAGE_KEYS.ultrascriptsModules]: modules }, () => {
      sendToActiveAIDungeon('SET_ULTRASCRIPTS_MODULE_ENABLED', { moduleId, enabled: !!enabled })
        .then(refreshUltrascriptsState)
        .catch(() => {
          updateUltrascriptsStatus(null, 'Changes will apply next time Ultrascripts starts.');
        });
    });
  });
}

async function refreshUltrascriptsState() {
  try {
    const state = await sendToActiveAIDungeon('GET_ULTRASCRIPTS_STATE');
    updateUltrascriptsStatus(state);
  } catch {
    updateUltrascriptsStatus(null, 'Open AI Dungeon to inspect live module state.');
  }
}

function updateUltrascriptsStatus(state, fallbackDetail = '') {
  const dot = document.getElementById('ultrascripts-status-dot');
  const label = document.getElementById('ultrascripts-status-label');
  const detail = document.getElementById('ultrascripts-status-detail');
  if (!dot || !label || !detail) return;

  dot.classList.remove('online', 'offline');

  if (!state) {
    dot.classList.add('offline');
    label.textContent = 'Ultrascripts not connected';
    detail.textContent = fallbackDetail || 'Open AI Dungeon to inspect live module state.';
    return;
  }

  const mounted = (state.modules || []).filter(module => module.mounted && ULTRASCRIPTS_PUBLIC_MODULES.includes(module.id));
  const enabled = (state.modules || []).filter(module => module.enabled && ULTRASCRIPTS_PUBLIC_MODULES.includes(module.id));
  const ultrascriptsOn = state.ultrascriptsEnabled !== false && state.core?.enabled !== false;

  dot.classList.add(ultrascriptsOn ? 'online' : 'offline');
  label.textContent = ultrascriptsOn ? 'Ultrascripts online' : 'Ultrascripts off';
  detail.textContent = `${mounted.length}/${ULTRASCRIPTS_PUBLIC_MODULES.length} modules mounted, ${enabled.length} enabled.`;
}

function saveFeatureState(featureId, enabled) {
  log('[Popup] Saving feature state:', featureId, enabled);
  popupExtension.storage.sync.get(STORAGE_KEYS.features, (result) => {
    const savedFeatures = (result || {})[STORAGE_KEYS.features] || {};
    const features = { ...DEFAULT_FEATURES, ...savedFeatures };
    features[featureId] = enabled;
    
    popupExtension.storage.sync.set({ [STORAGE_KEYS.features]: features }, () => {
      notifyContentScript('FEATURE_TOGGLE', { featureId, enabled });
      if (featureId === 'ultrascripts') {
        setUltrascriptsModuleControlsEnabled(enabled);
        setTimeout(refreshUltrascriptsState, 300);
      }
    });
  });
}

function setUltrascriptsModuleControlsEnabled(enabled) {
  document.querySelectorAll('[data-ultrascripts-module-toggle], #ultrascripts-debug')
    .forEach(control => {
      control.disabled = !enabled;
    });
}

// ============================================
// SETTINGS
// ============================================

function initSettings() {
  // Load settings
  popupExtension.storage.sync.get(STORAGE_KEYS.settings, (result) => {
    const settings = (result || {})[STORAGE_KEYS.settings] || DEFAULT_SETTINGS;
    
    const slider = document.getElementById('critical-chance');
    const display = document.getElementById('critical-chance-value');
    
    if (slider && display) {
      slider.value = settings.tryCriticalChance;
      display.textContent = `${settings.tryCriticalChance}%`;
    }
  });

  // Slider handler
  const slider = document.getElementById('critical-chance');
  const display = document.getElementById('critical-chance-value');
  
  if (slider && display) {
    slider.addEventListener('input', () => {
      const value = parseInt(slider.value);
      display.textContent = `${value}%`;
      
      popupExtension.storage.sync.get(STORAGE_KEYS.settings, (result) => {
        const settings = (result || {})[STORAGE_KEYS.settings] || DEFAULT_SETTINGS;
        settings.tryCriticalChance = value;
        popupExtension.storage.sync.set({ [STORAGE_KEYS.settings]: settings });
      });
    });
  }
}

function initCustomDynamicSettings() {
  if (!document.getElementById('custom-dynamic-save')) return;

  populateCustomDynamicModelSelect();
  loadCustomDynamicSettings();

  document.getElementById('custom-dynamic-add-model')?.addEventListener('click', () => {
    const select = document.getElementById('custom-dynamic-model-select');
    const modelId = (select?.value || '').trim();
    if (!modelId) {
      setCustomDynamicStatus('Choose a model first.', true);
      return;
    }
    const group = getCustomDynamicModelGroups().find((item) => canonicalPopupModelName(item.modelId) === canonicalPopupModelName(modelId));
    if (!group) {
      setCustomDynamicStatus('Refresh the AI Dungeon model list and try again.', true);
      return;
    }
    const version = group.versions.find((item) =>
      !customDynamicPoolContainsVersion(group.modelId, item.versionName)
    );
    if (!version) {
      setCustomDynamicStatus(`Every version of ${group.modelTitle} is already in the pool.`, true);
      return;
    }
    addCustomDynamicModelRow({
      enabled: true,
      modelId: group.modelId,
      label: group.modelTitle,
      versionName: version?.versionName || group.modelId,
      versionLabel: version?.versionTitle || version?.versionName || group.modelTitle,
      weight: 1
    });
    if (select) select.value = '';
    updateCustomDynamicPoolSummary();
    setCustomDynamicStatus('Unsaved changes.');
  });

  document.getElementById('custom-dynamic-save')?.addEventListener('click', saveCustomDynamicSettings);
  document.getElementById('custom-dynamic-refresh-models')?.addEventListener('click', () => {
    void refreshCustomDynamicModels();
  });

  const turnInterval = document.getElementById('custom-dynamic-turn-interval');
  turnInterval?.addEventListener('input', () => {
    updateCustomDynamicTurnInterval(Number(turnInterval.value));
    setCustomDynamicStatus('Unsaved changes.');
  });
}

function loadCustomDynamicSettings() {
  popupExtension.storage.sync.get(STORAGE_KEYS.customDynamicConfig, (configResult) => {
    currentCustomDynamicConfig = normalizeCustomDynamicConfig((configResult || {})[STORAGE_KEYS.customDynamicConfig]);

    popupExtension.storage.local.get(STORAGE_KEYS.customDynamicRuntime, (runtimeResult) => {
      currentCustomDynamicRuntime = normalizeCustomDynamicRuntime((runtimeResult || {})[STORAGE_KEYS.customDynamicRuntime]);
      renderCustomDynamicConfig();
      updateCustomDynamicRuntimeStatus();
      void refreshCustomDynamicModels({ silent: true });
      warnIfCustomDynamicFeatureOff();
    });
  });
}

// The pool config and the feature toggle are separate switches: the config
// alone never engages routing (FeatureManager only initialises the feature
// when its toggle is on). If a pool exists while the toggle is off, say so
// instead of letting the saved pool look active.
function warnIfCustomDynamicFeatureOff() {
  const hasEnabledModel = (currentCustomDynamicConfig.pool || []).some((model) => model.enabled !== false);
  if (!hasEnabledModel) return;
  popupExtension.storage.sync.get(STORAGE_KEYS.features, (result) => {
    const features = (result || {})[STORAGE_KEYS.features] || {};
    if (features.customDynamic === true) return;
    setCustomDynamicStatus('Custom Dynamic is off — this pool is saved but will not route until the feature is enabled above.', true);
  });
}

async function refreshCustomDynamicModels(options = {}) {
  const button = document.getElementById('custom-dynamic-refresh-models');
  customDynamicCatalogLoading = true;
  populateCustomDynamicModelSelect();
  if (button) button.disabled = true;
  if (!options.silent) setCustomDynamicStatus('Refreshing AI Dungeon models...');

  try {
    const pendingConfig = document.querySelector('#custom-dynamic-model-list .custom-dynamic-model-row')
      ? collectCustomDynamicConfig()
      : currentCustomDynamicConfig;
    const response = await sendToActiveAIDungeon('REFRESH_CUSTOM_DYNAMIC_MODELS', { force: true });
    if (!response?.success) throw new Error(response?.error || 'Model refresh failed.');

    currentCustomDynamicRuntime = normalizeCustomDynamicRuntime({
      ...currentCustomDynamicRuntime,
      visibleVersionsSchemaVersion: response.catalogSchemaVersion,
      visibleVersions: Array.isArray(response.versions) ? response.versions : [],
      visibleVersionsRefreshedAt: response.refreshedAt || new Date().toISOString()
    });
    currentCustomDynamicConfig = pendingConfig;
    renderCustomDynamicConfig();
    setCustomDynamicStatus(`Loaded ${getCustomDynamicModelGroups().length} current AI Dungeon models.`);
  } catch (error) {
    if (!options.silent || !currentCustomDynamicRuntime.visibleVersions.length) {
      setCustomDynamicStatus(error?.message || 'Open AI Dungeon to refresh its model list.', true);
    }
  } finally {
    customDynamicCatalogLoading = false;
    populateCustomDynamicModelSelect();
    if (button) button.disabled = false;
  }
}

function renderCustomDynamicConfig() {
  const config = currentCustomDynamicConfig;
  const turnInterval = document.getElementById('custom-dynamic-turn-interval');
  const list = document.getElementById('custom-dynamic-model-list');

  if (turnInterval) turnInterval.value = String(config.turnInterval);
  updateCustomDynamicTurnInterval(config.turnInterval);

  if (list) {
    list.innerHTML = '';
    (config.pool || []).forEach(addCustomDynamicModelRow);
  }

  populateCustomDynamicModelSelect();
  updateCustomDynamicPoolSummary();
}

function addCustomDynamicModelRow(model = {}) {
  const list = document.getElementById('custom-dynamic-model-list');
  if (!list) return;
  const resolved = resolveCustomDynamicPoolModel(model);

  const row = document.createElement('div');
  row.className = 'custom-dynamic-model-row';

  const enabledLabel = document.createElement('label');
  enabledLabel.className = 'toggle xs';
  const enabledInput = document.createElement('input');
  enabledInput.type = 'checkbox';
  enabledInput.dataset.field = 'enabled';
  enabledInput.checked = resolved.enabled !== false;
  const enabledSlider = document.createElement('span');
  enabledSlider.className = 'toggle-slider';
  enabledLabel.append(enabledInput, enabledSlider);

  const modelId = cleanPopupModelName(resolved.modelId || resolved.id || '');
  const modelName = document.createElement('span');
  modelName.className = 'custom-dynamic-model-name';
  modelName.dataset.field = 'modelId';
  modelName.dataset.modelId = modelId;
  modelName.dataset.label = cleanPopupModelName(resolved.label || modelId);
  modelName.textContent = modelName.dataset.label;
  modelName.title = modelName.dataset.label;

  const versionSelect = document.createElement('select');
  versionSelect.className = 'form-select form-select-sm custom-dynamic-version-select';
  versionSelect.dataset.field = 'versionName';
  const group = getCustomDynamicModelGroups()
    .find((item) => canonicalPopupModelName(item.modelId) === canonicalPopupModelName(modelId));
  const versions = group?.versions?.length ? group.versions : [{
    versionName: cleanPopupModelName(resolved.versionName || modelId),
    versionTitle: cleanPopupModelName(resolved.versionLabel || resolved.versionName || modelId)
  }];
  versions.forEach((version) => {
    const option = document.createElement('option');
    option.value = version.versionName;
    option.textContent = version.versionTitle || version.versionName;
    versionSelect.appendChild(option);
  });
  const selectedVersion = getPreferredCustomDynamicVersion(group, resolved);
  versionSelect.value = selectedVersion?.versionName || versions[0]?.versionName || '';
  versionSelect.title = 'Exact AI Dungeon model version';

  const weightSelect = document.createElement('select');
  weightSelect.className = 'form-select form-select-sm custom-dynamic-weight-select';
  weightSelect.dataset.field = 'weight';
  [
    ['0.5', 'Less often'],
    ['1', 'Normal'],
    ['2', 'More often'],
    ['4', 'Favorite']
  ].forEach(([value, label]) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    weightSelect.appendChild(option);
  });
  weightSelect.value = getCustomDynamicWeightOption(resolved.weight);
  weightSelect.title = 'Relative chance of selecting this model';

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'btn btn-icon btn-ghost custom-dynamic-remove';
  remove.setAttribute('aria-label', 'Remove model');
  remove.title = 'Remove';
  remove.innerHTML = '<span class="icon-trash-2"></span>';

  const markDirty = () => {
    updateCustomDynamicPoolSummary();
    setCustomDynamicStatus('Unsaved changes.');
  };

  enabledInput.addEventListener('change', markDirty);
  versionSelect.addEventListener('change', markDirty);
  weightSelect.addEventListener('change', markDirty);
  remove.addEventListener('click', () => {
    row.remove();
    markDirty();
  });

  row.append(enabledLabel, modelName, versionSelect, weightSelect, remove);
  list.appendChild(row);
}

function collectCustomDynamicConfig() {
  const rows = Array.from(document.querySelectorAll('#custom-dynamic-model-list .custom-dynamic-model-row'));
  const pool = rows.map((row) => {
    const modelField = row.querySelector('[data-field="modelId"]');
    const modelId = cleanPopupModelName(modelField?.dataset?.modelId || modelField?.value || modelField?.textContent || '');
    const versionField = row.querySelector('[data-field="versionName"]');
    const versionName = cleanPopupModelName(versionField?.value || modelId);
    const versionLabel = cleanPopupModelName(versionField?.selectedOptions?.[0]?.textContent || versionName);
    return {
      enabled: row.querySelector('[data-field="enabled"]')?.checked !== false,
      modelId,
      label: cleanPopupModelName(modelField?.dataset?.label || modelField?.textContent || modelId),
      versionName,
      versionLabel,
      weight: Number(row.querySelector('[data-field="weight"]')?.value || 1)
    };
  }).filter((model) => model.modelId);

  return normalizeCustomDynamicConfig({
    ...currentCustomDynamicConfig,
    enabled: true,
    turnInterval: Number(document.getElementById('custom-dynamic-turn-interval')?.value || 1),
    pool
  });
}

function validateCustomDynamicConfig(config) {
  const seen = new Set();
  for (const model of config.pool) {
    const key = `${canonicalPopupModelName(model.modelId)}\u0000${canonicalPopupModelName(model.versionName)}`;
    if (!model.modelId) return 'Every pool row needs a model.';
    if (!model.versionName) return `Choose a version for ${model.label || model.modelId}.`;
    if (seen.has(key)) return `Duplicate model version: ${model.versionLabel || model.versionName}`;
    seen.add(key);
    if (!Number.isFinite(model.weight) || model.weight <= 0) return `Chance must be set for ${model.modelId}.`;
  }
  if (!config.pool.some((model) => model.enabled !== false)) {
    return 'Add and enable at least one model before saving.';
  }
  return '';
}

function saveCustomDynamicSettings() {
  const config = collectCustomDynamicConfig();
  const error = validateCustomDynamicConfig(config);
  if (error) {
    setCustomDynamicStatus(error, true);
    showToast(error, 'error');
    return;
  }

  popupExtension.storage.sync.set({ [STORAGE_KEYS.customDynamicConfig]: config }, () => {
    currentCustomDynamicConfig = config;
    renderCustomDynamicConfig();
    // Saving a pool is an explicit intent to route, but the config alone
    // does not turn the feature on — enable the toggle too, otherwise the
    // saved pool silently never engages.
    const hasEnabledModel = config.pool.some((model) => model.enabled !== false);
    const toggle = document.getElementById('feature-customDynamic');
    if (hasEnabledModel && toggle && !toggle.checked) {
      toggle.checked = true;
      saveFeatureState('customDynamic', true);
      setCustomDynamicStatus('Custom Dynamic saved and enabled.');
      showToast('Custom Dynamic saved and enabled', 'success');
      return;
    }
    setCustomDynamicStatus('Custom Dynamic saved.');
    showToast('Custom Dynamic saved', 'success');
  });
}

function normalizeCustomDynamicConfig(value = {}) {
  const raw = value && typeof value === 'object' ? value : {};
  return {
    ...DEFAULT_CUSTOM_DYNAMIC_CONFIG,
    enabled: true,
    turnInterval: clampPopupInteger(raw.turnInterval, DEFAULT_CUSTOM_DYNAMIC_CONFIG.turnInterval, 1, 20),
    pool: Array.isArray(raw.pool)
      ? raw.pool.map((model) => ({
        enabled: model?.enabled !== false,
        modelId: cleanPopupModelName(model?.modelId || model?.id || ''),
        label: cleanPopupModelName(model?.label || model?.modelId || model?.id || ''),
        versionName: cleanPopupModelName(model?.versionName || model?.modelId || model?.id || ''),
        versionLabel: cleanPopupModelName(model?.versionLabel || model?.versionName || model?.modelId || model?.id || ''),
        weight: clampPopupNumber(model?.weight, 1, 0.01, 100)
      })).filter((model) => model.modelId)
      : []
  };
}

function normalizeCustomDynamicRuntime(value = {}) {
  const raw = value && typeof value === 'object' ? value : {};
  const hasCurrentCatalog = Number(raw.visibleVersionsSchemaVersion) === CUSTOM_DYNAMIC_CATALOG_SCHEMA_VERSION;
  return {
    lastModelId: cleanPopupModelName(raw.lastModelId || ''),
    lastModelLabel: cleanPopupModelName(raw.lastModelLabel || raw.lastModelId || ''),
    lastVersionName: cleanPopupModelName(raw.lastVersionName || raw.lastModelId || ''),
    lastVersionLabel: cleanPopupModelName(raw.lastVersionLabel || raw.lastVersionName || raw.lastModelId || ''),
    turnsOnModel: clampPopupInteger(raw.turnsOnModel, 0, 0, 1000000),
    lastRoutedAt: cleanPopupModelName(raw.lastRoutedAt || ''),
    visibleVersionsSchemaVersion: CUSTOM_DYNAMIC_CATALOG_SCHEMA_VERSION,
    visibleVersions: hasCurrentCatalog && Array.isArray(raw.visibleVersions) ? raw.visibleVersions : [],
    visibleVersionsRefreshedAt: hasCurrentCatalog
      ? cleanPopupModelName(raw.visibleVersionsRefreshedAt || '')
      : ''
  };
}

function populateCustomDynamicModelSelect() {
  const select = document.getElementById('custom-dynamic-model-select');
  if (!select) return;
  const selected = select.value;
  const groups = getCustomDynamicModelGroups();
  select.innerHTML = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = customDynamicCatalogLoading
    ? 'Refreshing current models...'
    : groups.length
      ? 'Choose a model family'
      : 'Open AI Dungeon to load models';
  select.appendChild(placeholder);
  groups.forEach((group) => {
    const option = document.createElement('option');
    option.value = group.modelId;
    option.textContent = formatCustomDynamicModelOption(group);
    select.appendChild(option);
  });
  if (groups.some((group) => group.modelId === selected)) select.value = selected;
  select.disabled = customDynamicCatalogLoading || !groups.length;
  const addButton = document.getElementById('custom-dynamic-add-model');
  if (addButton) addButton.disabled = customDynamicCatalogLoading || !groups.length;
}

function formatCustomDynamicModelOption(group) {
  const title = cleanPopupModelName(group?.modelTitle || group?.modelId || '');
  const versions = Array.isArray(group?.versions) ? group.versions : [];
  if (versions.length <= 1) {
    const versionTitle = cleanPopupModelName(versions[0]?.versionTitle || '');
    if (versionTitle && canonicalPopupModelName(versionTitle) !== canonicalPopupModelName(title)) {
      return `${title} - ${versionTitle}`;
    }
    return title;
  }
  return `${title} (${versions.length} versions)`;
}

function getCustomDynamicModelGroups() {
  const groups = new Map();
  (currentCustomDynamicRuntime.visibleVersions || [])
    .filter((version) => version?.available !== false && version?.isDeprecated !== true)
    .forEach((version) => {
      const modelId = cleanPopupModelName(version.modelId || '');
      const versionName = cleanPopupModelName(version.versionName || '');
      if (!modelId || !versionName) return;
      const key = canonicalPopupModelName(modelId);
      if (!groups.has(key)) {
        groups.set(key, {
          modelId,
          modelTitle: cleanPopupModelName(version.modelTitle || version.modelId || version.versionName),
          modelOrder: customDynamicOrderNumber(version.modelOrder),
          versions: []
        });
      }
      const group = groups.get(key);
      group.modelOrder = Math.min(group.modelOrder, customDynamicOrderNumber(version.modelOrder));
      group.versions.push({
        ...version,
        versionName,
        versionTitle: cleanPopupModelName(version.versionTitle || version.versionName),
        versionOrder: customDynamicOrderNumber(version.versionOrder)
      });
    });

  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      versions: group.versions.sort((left, right) =>
        left.versionOrder - right.versionOrder
        || left.versionTitle.localeCompare(right.versionTitle)
      )
    }))
    .sort((left, right) =>
      left.modelOrder - right.modelOrder
      || left.modelTitle.localeCompare(right.modelTitle)
    );
}

function resolveCustomDynamicPoolModel(model = {}) {
  const fallback = {
    enabled: model?.enabled !== false,
    modelId: cleanPopupModelName(model?.modelId || model?.id || ''),
    label: cleanPopupModelName(model?.label || model?.modelId || model?.id || ''),
    versionName: cleanPopupModelName(model?.versionName || model?.modelId || model?.id || ''),
    versionLabel: cleanPopupModelName(model?.versionLabel || model?.versionName || model?.modelId || model?.id || ''),
    weight: clampPopupNumber(model?.weight, 1, 0.01, 100)
  };
  const groups = getCustomDynamicModelGroups();
  const modelId = canonicalPopupModelName(fallback.modelId);
  const versionName = canonicalPopupModelName(fallback.versionName);

  let group = groups.find((item) => canonicalPopupModelName(item.modelId) === modelId);
  if (!group && versionName) {
    group = findUniqueCustomDynamicMatch(groups, (item) =>
      item.versions.some((version) => canonicalPopupModelName(version.versionName) === versionName)
    );
  }

  if (!group) {
    const titleProbes = [fallback.modelId, fallback.label]
      .map(canonicalPopupModelName)
      .filter(Boolean);
    group = findUniqueCustomDynamicMatch(groups, (item) =>
      titleProbes.includes(canonicalPopupModelName(item.modelTitle))
    );
  }

  if (!group) {
    const migrationProbes = [fallback.modelId, fallback.label, fallback.versionName, fallback.versionLabel]
      .map(canonicalPopupModelName)
      .filter(Boolean);
    group = findUniqueCustomDynamicMatch(groups, (item) => {
      const aliases = item.versions.flatMap((version) => [
        version.versionName,
        version.versionTitle,
        ...(version.aliases || [])
      ]).map(canonicalPopupModelName);
      return migrationProbes.some((probe) => aliases.includes(probe));
    });
  }

  if (!group) return fallback;

  const version = getPreferredCustomDynamicVersion(group, fallback) || group.versions[0];
  return {
    ...fallback,
    modelId: group.modelId,
    label: group.modelTitle,
    versionName: version?.versionName || fallback.versionName,
    versionLabel: version?.versionTitle || fallback.versionLabel
  };
}

function getPreferredCustomDynamicVersion(group, model = {}) {
  if (!group?.versions?.length) return null;
  const versionName = canonicalPopupModelName(model.versionName);
  const exactVersion = group.versions.find((version) =>
    canonicalPopupModelName(version.versionName) === versionName
  );
  if (exactVersion) return exactVersion;

  const probes = [model.versionLabel, model.modelId, model.label]
    .map(canonicalPopupModelName)
    .filter(Boolean);
  return findUniqueCustomDynamicMatch(group.versions, (version) => {
    const aliases = [
      version.versionTitle,
      ...(version.aliases || [])
    ].map(canonicalPopupModelName);
    return probes.some((probe) => aliases.includes(probe));
  }) || group.versions[0];
}

function findUniqueCustomDynamicMatch(items, predicate) {
  let match = null;
  for (const item of items || []) {
    if (!predicate(item)) continue;
    if (match) return null;
    match = item;
  }
  return match;
}

function getCustomDynamicWeightOption(weight) {
  const value = Number(weight);
  if (!Number.isFinite(value)) return '1';
  if (value >= 3) return '4';
  if (value >= 1.5) return '2';
  if (value < 0.75) return '0.5';
  return '1';
}

function updateCustomDynamicPoolSummary() {
  const summary = document.getElementById('custom-dynamic-pool-summary');
  if (!summary) return;
  const rows = Array.from(document.querySelectorAll('#custom-dynamic-model-list .custom-dynamic-model-row'));
  const active = rows.filter((row) => row.querySelector('[data-field="enabled"]')?.checked !== false).length;
  summary.textContent = rows.length
    ? `${rows.length} model${rows.length === 1 ? '' : 's'} / ${active} active`
    : '0 models';
}

function updateCustomDynamicRuntimeStatus() {
  if (currentCustomDynamicRuntime.lastModelId) {
    const model = currentCustomDynamicRuntime.lastModelLabel || currentCustomDynamicRuntime.lastModelId;
    const version = currentCustomDynamicRuntime.lastVersionLabel || currentCustomDynamicRuntime.lastVersionName;
    setCustomDynamicStatus(`Last routed: ${model}${version ? ` - ${version}` : ''}`);
    return;
  }
  if (currentCustomDynamicRuntime.visibleVersions?.length) {
    setCustomDynamicStatus(`Loaded ${getCustomDynamicModelGroups().length} current AI Dungeon models.`);
    return;
  }
  setCustomDynamicStatus(`Changes stay local to this ${window.BetterDungeonPlatform?.kind === 'android-webview' ? 'device' : 'browser'}.`);
}

function setCustomDynamicStatus(message, isError = false) {
  const status = document.getElementById('custom-dynamic-status');
  if (!status) return;
  status.textContent = message;
  status.style.color = isError ? 'var(--error)' : '';
}

function customDynamicPoolContainsVersion(modelId, versionName) {
  const modelKey = canonicalPopupModelName(modelId);
  const versionKey = canonicalPopupModelName(versionName);
  return Array.from(document.querySelectorAll('#custom-dynamic-model-list .custom-dynamic-model-row'))
    .some((row) => {
      const modelField = row.querySelector('[data-field="modelId"]');
      const versionField = row.querySelector('[data-field="versionName"]');
      const rowModelId = modelField?.dataset?.modelId || modelField?.value || modelField?.textContent;
      return canonicalPopupModelName(rowModelId) === modelKey
        && canonicalPopupModelName(versionField?.value) === versionKey;
    });
}

function updateCustomDynamicTurnInterval(value) {
  const output = document.getElementById('custom-dynamic-turn-interval-value');
  if (!output) return;
  const interval = clampPopupInteger(value, 1, 1, 20);
  output.textContent = interval === 1 ? 'Every turn' : `${interval} turns`;
}

function customDynamicOrderNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : Number.MAX_SAFE_INTEGER;
}

function cleanPopupModelName(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function canonicalPopupModelName(value) {
  return cleanPopupModelName(value)
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/[\u2010-\u2015]/g, '-')
    .toLowerCase();
}

function clampPopupNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function clampPopupInteger(value, fallback, min, max) {
  return Math.round(clampPopupNumber(value, fallback, min, max));
}

// ============================================
// TOOLS
// ============================================

function initTools() {
  // Open Analytics button (in Tools section)
  const analyticsBtn = document.getElementById('open-analytics-btn');
  if (analyticsBtn) {
    analyticsBtn.addEventListener('click', () => openAnalyticsDashboard(analyticsBtn));
  }
}

async function openAnalyticsDashboard(btn) {
  const originalText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span class="icon-loader"></span> Opening...';

  try {
    const [tab] = await popupExtension.tabs.query({ active: true, currentWindow: true });
    
    if (!tab?.url?.includes('aidungeon.com')) {
      showButtonStatus(btn, 'error', 'Not on AI Dungeon', originalText);
      return;
    }

    popupExtension.tabs.sendMessage(tab.id, { type: 'OPEN_STORY_CARD_ANALYTICS' }, (response) => {
      if (popupExtension.runtime.lastError || !response?.success) {
        showButtonStatus(btn, 'error', response?.error || 'Failed', originalText);
      } else {
        // Close the popup after opening the dashboard
        btn.disabled = false;
        btn.innerHTML = originalText;
        window.close();
      }
    });
  } catch (error) {
    showButtonStatus(btn, 'error', 'Error', originalText);
  }
}

function showButtonStatus(btn, status, text, originalText) {
  btn.classList.remove('success', 'error');
  btn.classList.add(status);
  btn.innerHTML = text;

  setTimeout(() => {
    btn.disabled = false;
    btn.classList.remove('success', 'error');
    btn.innerHTML = originalText;
  }, 2000);
}

// ============================================
// HOTKEYS
// ============================================

function initHotkeys() {
  loadHotkeyBindings();
  
  // Customize button
  document.getElementById('customize-hotkeys-btn')?.addEventListener('click', openHotkeyModal);
  
  // Modal buttons
  document.getElementById('hotkey-modal-save')?.addEventListener('click', saveHotkeyBindings);
  document.getElementById('hotkey-modal-cancel')?.addEventListener('click', () => closeModal('hotkey-modal'));
  document.getElementById('hotkey-modal-close')?.addEventListener('click', () => closeModal('hotkey-modal'));
  document.getElementById('hotkey-reset-btn')?.addEventListener('click', resetHotkeyBindings);
  
  // Close modal on backdrop click
  document.getElementById('hotkey-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'hotkey-modal') closeModal('hotkey-modal');
  });
}

// Load hotkey bindings from storage
function loadHotkeyBindings() {
  popupExtension.storage.sync.get(STORAGE_KEYS.customHotkeys, (result) => {
    const customBindings = (result || {})[STORAGE_KEYS.customHotkeys];
    if (customBindings && typeof customBindings === 'object') {
      // Use custom bindings as-is (full replacement, not merge)
      // so that unbound hotkeys stay unbound.
      currentHotkeyBindings = migrateHotkeyBindings(customBindings);
    } else {
      currentHotkeyBindings = { ...DEFAULT_HOTKEY_BINDINGS };
    }
    updateHotkeyDisplay();
  });
}

// Update the hotkey display in the feature card
function updateHotkeyDisplay() {
  const grid = document.getElementById('hotkey-display-grid');
  if (!grid) return;
  
  // Create a reverse map: action -> key
  const actionToKey = {};
  for (const [key, actionId] of Object.entries(currentHotkeyBindings)) {
    actionToKey[actionId] = key;
  }
  
  // Update each hotkey element
  grid.querySelectorAll('.hotkey[data-action]').forEach(el => {
    const actionId = el.dataset.action;
    const key = actionToKey[actionId];
    const kbd = el.querySelector('kbd');
    if (kbd) {
      if (key) {
        kbd.textContent = formatKeyDisplay(key);
        kbd.classList.remove('hotkey-unbound');
      } else {
        kbd.textContent = 'None';
        kbd.classList.add('hotkey-unbound');
      }
    }
  });
}

// Format key for display (capitalize, handle special keys)
function formatKeyDisplay(key) {
  const specialKeys = {
    'escape': 'Esc',
    'arrowup': '↑',
    'arrowdown': '↓',
    'arrowleft': '←',
    'arrowright': '→',
    'backspace': '⌫',
    'delete': 'Del',
    'enter': '↵',
    'space': '␣',
    'tab': 'Tab'
  };
  
  const lowerKey = key.toLowerCase();
  if (specialKeys[lowerKey]) return specialKeys[lowerKey];
  if (key.length === 1) return key.toUpperCase();
  return key.charAt(0).toUpperCase() + key.slice(1);
}

// Open the hotkey customization modal
function openHotkeyModal() {
  // Reset to current saved bindings
  popupExtension.storage.sync.get(STORAGE_KEYS.customHotkeys, (result) => {
    const customBindings = (result || {})[STORAGE_KEYS.customHotkeys];
    if (customBindings && typeof customBindings === 'object') {
      // Use custom bindings as-is (full replacement, not merge)
      // so that unbound hotkeys stay unbound.
      currentHotkeyBindings = migrateHotkeyBindings(customBindings);
    } else {
      currentHotkeyBindings = { ...DEFAULT_HOTKEY_BINDINGS };
    }
    renderHotkeyEditor();
    openModal('hotkey-modal');
  });
}

// Render the hotkey editor lists
function renderHotkeyEditor() {
  const containers = {
    actions: document.getElementById('hotkey-editor-actions'),
    history: document.getElementById('hotkey-editor-history'),
    modes: document.getElementById('hotkey-editor-modes')
  };
  
  // Clear existing content
  Object.values(containers).forEach(c => { if (c) c.innerHTML = ''; });
  
  // Create reverse map: action -> key
  const actionToKey = {};
  for (const [key, actionId] of Object.entries(currentHotkeyBindings)) {
    actionToKey[actionId] = key;
  }
  
  // Render each action
  for (const [actionId, config] of Object.entries(HOTKEY_ACTIONS)) {
    const container = containers[config.category];
    if (!container) continue;
    
    const key = actionToKey[actionId] || '';
    const isUnbound = !key;
    const item = document.createElement('div');
    item.className = 'hotkey-editor-item';
    item.dataset.action = actionId;
    
    const displayText = isUnbound ? 'None' : formatKeyDisplay(key);
    item.innerHTML = `
      <span class="hotkey-editor-action">${config.description}</span>
      <button class="hotkey-editor-key${isUnbound ? ' hotkey-unbound' : ''}" data-action="${actionId}">${displayText}</button>
    `;
    
    // Add click handler for key button
    const keyBtn = item.querySelector('.hotkey-editor-key');
    keyBtn.addEventListener('click', () => startRecordingKey(actionId, keyBtn));
    
    container.appendChild(item);
  }
}

// Start recording a new key for an action
function startRecordingKey(actionId, keyBtn) {
  // Cancel any existing recording
  stopRecordingKey();
  
  editingHotkeyAction = actionId;
  keyBtn.classList.add('recording');
  keyBtn.textContent = '';
  keyBtn.closest('.hotkey-editor-item').classList.add('recording');
  
  // Listen for key press
  hotkeyKeyListener = (e) => {
    e.preventDefault();
    e.stopPropagation();
    
    // Escape cancels recording
    if (e.key === 'Escape') {
      stopRecordingKey();
      renderHotkeyEditor();
      return;
    }
    
    // Backspace or Delete unbinds the hotkey
    if (e.key === 'Backspace' || e.key === 'Delete') {
      // Remove old key binding for this action
      for (const [key, action] of Object.entries(currentHotkeyBindings)) {
        if (action === actionId) {
          delete currentHotkeyBindings[key];
          break;
        }
      }
      stopRecordingKey();
      renderHotkeyEditor();
      return;
    }
    
    // Get the key
    const newKey = e.key.toLowerCase();
    
    // Check for conflicts
    const existingAction = findActionForKey(newKey);
    if (existingAction && existingAction !== actionId) {
      // Swap the keys - remove the key from the existing action
      removeKeyBinding(newKey);
    }
    
    // Remove old key binding for this action
    for (const [key, action] of Object.entries(currentHotkeyBindings)) {
      if (action === actionId) {
        delete currentHotkeyBindings[key];
        break;
      }
    }
    
    // Set new binding
    currentHotkeyBindings[newKey] = actionId;
    
    stopRecordingKey();
    renderHotkeyEditor();
  };
  
  document.addEventListener('keydown', hotkeyKeyListener, true);
}

// Stop recording key
function stopRecordingKey() {
  if (hotkeyKeyListener) {
    document.removeEventListener('keydown', hotkeyKeyListener, true);
    hotkeyKeyListener = null;
  }
  editingHotkeyAction = null;
  
  // Remove recording classes
  document.querySelectorAll('.hotkey-editor-item.recording').forEach(el => {
    el.classList.remove('recording');
  });
  document.querySelectorAll('.hotkey-editor-key.recording').forEach(el => {
    el.classList.remove('recording');
  });
}

// Find which action is bound to a key
function findActionForKey(key) {
  return currentHotkeyBindings[key.toLowerCase()];
}

// Remove a key binding
function removeKeyBinding(key) {
  delete currentHotkeyBindings[key.toLowerCase()];
}

// Save hotkey bindings
async function saveHotkeyBindings() {
  log('[Popup] Saving hotkey bindings:', currentHotkeyBindings);
  // Save to storage
  await popupExtension.storage.sync.set({ [STORAGE_KEYS.customHotkeys]: currentHotkeyBindings });
  
  // Notify content script
  try {
    const [tab] = await popupExtension.tabs.query({ active: true, currentWindow: true });
    if (tab?.url?.includes('aidungeon.com')) {
      popupExtension.tabs.sendMessage(tab.id, {
        type: 'HOTKEY_BINDINGS_UPDATED',
        bindings: currentHotkeyBindings
      });
    }
  } catch (e) {
    // Tab might not be on AI Dungeon, that's fine
  }
  
  updateHotkeyDisplay();
  closeModal('hotkey-modal');
  showToast('Hotkeys saved!', 'success');
}

// Reset hotkey bindings to defaults
async function resetHotkeyBindings() {
  const confirmed = await showDialog({
    title: 'Reset Hotkeys',
    message: 'Reset all hotkeys to their default values?',
    confirmText: 'Reset',
    confirmClass: 'btn-danger'
  });
  if (!confirmed) return;
  
  currentHotkeyBindings = { ...DEFAULT_HOTKEY_BINDINGS };
  renderHotkeyEditor();
  showToast('Reset to defaults', 'success');
}

// ============================================
// MODE COLORS
// ============================================

function initModeColors() {
  loadModeColors();
  
  // Customize button
  document.getElementById('customize-colors-btn')?.addEventListener('click', openColorModal);
  
  // Modal buttons
  document.getElementById('color-modal-done')?.addEventListener('click', () => closeModal('color-modal'));
  document.getElementById('color-modal-close')?.addEventListener('click', () => closeModal('color-modal'));
  document.getElementById('color-reset-btn')?.addEventListener('click', resetModeColors);
  
  // Close modal on backdrop click
  document.getElementById('color-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'color-modal') closeModal('color-modal');
  });
  
  // Color input change handlers
  document.querySelectorAll('.color-editor-input').forEach(input => {
    input.addEventListener('input', (e) => {
      const mode = e.target.dataset.mode;
      const color = e.target.value;
      currentModeColors[mode] = color;
      updateModeColorDisplay();
      saveModeColors();
    });
  });
}

// Load mode colors from storage
function loadModeColors() {
  popupExtension.storage.sync.get(STORAGE_KEYS.customModeColors, (result) => {
    const customColors = (result || {})[STORAGE_KEYS.customModeColors];
    if (customColors && typeof customColors === 'object') {
      currentModeColors = { ...DEFAULT_MODE_COLORS, ...customColors,
        image: customColors.image || customColors.see || DEFAULT_MODE_COLORS.image };
    } else {
      currentModeColors = { ...DEFAULT_MODE_COLORS };
    }
    updateModeColorDisplay();
    updateColorEditorInputs();
  });
}

// Update the color display in the feature card
function updateModeColorDisplay() {
  const grid = document.getElementById('mode-color-display');
  if (!grid) return;
  
  grid.querySelectorAll('.color-chip[data-mode]').forEach(chip => {
    const mode = chip.dataset.mode;
    const color = currentModeColors[mode];
    if (color) {
      chip.style.setProperty('--chip-color', color);
    }
  });
}

// Update the color inputs in the modal
function updateColorEditorInputs() {
  document.querySelectorAll('.color-editor-input').forEach(input => {
    const mode = input.dataset.mode;
    const color = currentModeColors[mode];
    if (color) {
      input.value = color;
    }
  });
}

// Open the color customization modal
function openColorModal() {
  // Reload from storage to ensure we have latest
  popupExtension.storage.sync.get(STORAGE_KEYS.customModeColors, (result) => {
    const customColors = (result || {})[STORAGE_KEYS.customModeColors];
    if (customColors && typeof customColors === 'object') {
      currentModeColors = { ...DEFAULT_MODE_COLORS, ...customColors,
        image: customColors.image || customColors.see || DEFAULT_MODE_COLORS.image };
    } else {
      currentModeColors = { ...DEFAULT_MODE_COLORS };
    }
    updateColorEditorInputs();
    openModal('color-modal');
  });
}

// Save mode colors to storage and notify content script
async function saveModeColors() {
  log('[Popup] Saving mode colors:', currentModeColors);
  // Save to storage
  await popupExtension.storage.sync.set({ [STORAGE_KEYS.customModeColors]: currentModeColors });
  
  // Notify content script
  try {
    const [tab] = await popupExtension.tabs.query({ active: true, currentWindow: true });
    if (tab?.url?.includes('aidungeon.com')) {
      popupExtension.tabs.sendMessage(tab.id, {
        type: 'MODE_COLORS_UPDATED',
        colors: currentModeColors
      });
    }
  } catch (e) {
    // Tab might not be on AI Dungeon, that's fine
  }
}

// Reset mode colors to defaults
async function resetModeColors() {
  const confirmed = await showDialog({
    title: 'Reset Colors',
    message: 'Reset all colors to their default values?',
    confirmText: 'Reset',
    confirmClass: 'btn-danger'
  });
  if (!confirmed) return;
  
  currentModeColors = { ...DEFAULT_MODE_COLORS };
  updateColorEditorInputs();
  updateModeColorDisplay();
  await saveModeColors();
  showToast('Colors reset to defaults', 'success');
}

// ============================================
// PRESETS
// ============================================

function initPresets() {
  initPresetViews();
  loadPresets();
  
  // Save button
  document.getElementById('save-current-preset-btn')?.addEventListener('click', () => {
    openModal('save-modal');
    document.getElementById('save-preset-name')?.focus();
  });

  // Undo button
  document.getElementById('undo-preset-btn')?.addEventListener('click', undoLastApply);
}

function initPlatformSurface() {
  const platform = window.BetterDungeonPlatform;
  if (!platform) return;

  document.body.classList.toggle('mobile', platform.formFactor === 'mobile');
  document.querySelectorAll('[data-bd-requires-capability]').forEach(element => {
    element.hidden = !platform.has(element.dataset.bdRequiresCapability);
  });
  document.querySelectorAll('[data-bd-requires-feature]').forEach(element => {
    const supported = platform.supportsFeature(element.dataset.bdRequiresFeature);
    element.hidden = !supported;
    element.querySelectorAll('input, button, select, textarea').forEach(control => {
      control.disabled = !supported;
    });
  });
  document.querySelectorAll('[data-bd-browser-copy]').forEach(element => {
    element.hidden = platform.kind !== 'browser';
  });
  document.querySelectorAll('[data-bd-android-copy]').forEach(element => {
    element.hidden = platform.kind !== 'android-webview';
  });

  const badge = document.getElementById('platform-badge');
  if (badge) {
    const android = platform.kind === 'android-webview';
    badge.textContent = android ? 'Android' : 'PC';
    badge.classList.toggle('android', android);
    badge.classList.toggle('pc', !android);
  }
}

function switchPresetView(view, shouldFocus = false) {
  const tabs = [...document.querySelectorAll('[data-preset-view]')];
  const panels = [...document.querySelectorAll('[data-preset-panel]')];
  const selectedView = tabs.some(tab => tab.dataset.presetView === view) ? view : 'characters';

  tabs.forEach((tab) => {
    const isSelected = tab.dataset.presetView === selectedView;
    tab.classList.toggle('active', isSelected);
    tab.setAttribute('aria-selected', String(isSelected));
    tab.tabIndex = isSelected ? 0 : -1;
    if (isSelected && shouldFocus) tab.focus();
  });

  panels.forEach((panel) => {
    panel.hidden = panel.dataset.presetPanel !== selectedView;
  });
}

function initPresetViews() {
  const tabs = [...document.querySelectorAll('[data-preset-view]')];
  if (tabs.length === 0) return;

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => switchPresetView(tab.dataset.presetView));
    tab.addEventListener('keydown', (event) => {
      let nextIndex = null;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = tabs.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      switchPresetView(tabs[nextIndex].dataset.presetView, true);
    });
  });

  switchPresetView('characters');
}

async function loadPresets() {
  // Read from local storage (content script writes here after sync→local migration)
  popupExtension.storage.local.get(STORAGE_KEYS.presets, (localResult) => {
    const localPresets = (localResult || {})[STORAGE_KEYS.presets];

    if (localPresets && localPresets.length > 0) {
      renderPresets(localPresets);
      return;
    }

    // One-time migration: pull legacy presets from sync storage
    popupExtension.storage.sync.get(STORAGE_KEYS.presets, (syncResult) => {
      const syncPresets = (syncResult || {})[STORAGE_KEYS.presets] || [];
      if (syncPresets.length > 0) {
        popupExtension.storage.local.set({ [STORAGE_KEYS.presets]: syncPresets }, () => {
          if (!window.BetterDungeonPlatform?.has('storageAreasAliased')) {
            popupExtension.storage.sync.remove(STORAGE_KEYS.presets);
          }
          log('[Popup] Migrated presets from sync to local storage');
        });
      }
      renderPresets(syncPresets);
    });
  });
}

function renderPresets(presets) {
  const container = document.getElementById('preset-list');
  const emptyState = document.getElementById('preset-empty');
  if (!container) return;

  // Clear existing cards
  container.querySelectorAll('.preset-card').forEach(c => c.remove());

  if (presets.length === 0) {
    if (emptyState) emptyState.style.display = 'flex';
    return;
  }

  if (emptyState) emptyState.style.display = 'none';

  // Sort by use count
  const sorted = [...presets].sort((a, b) => b.useCount - a.useCount);

  sorted.forEach(preset => {
    const card = createPresetCard(preset);
    container.appendChild(card);
  });
}

function createPresetCard(preset) {
  const card = document.createElement('div');
  card.className = 'preset-card';
  card.dataset.presetId = preset.id;

  const components = [];
  if (preset.components.aiInstructions) components.push('AI');
  if (preset.components.plotEssentials) components.push('Plot');
  if (preset.components.authorsNote) components.push('Note');

  card.innerHTML = `
    <div class="preset-header">
      <div>
        <h4 class="preset-name">${escapeHtml(preset.name)}</h4>
        <div class="preset-meta">
          <span class="preset-uses">${preset.useCount} uses</span>
          <span class="preset-components">${components.join(' • ')}</span>
        </div>
      </div>
      <div class="preset-menu-wrapper">
        <button class="preset-menu-btn" aria-label="Options">⋮</button>
        <div class="preset-menu">
          <button class="preset-menu-item preset-edit-btn">Edit</button>
          <button class="preset-menu-item danger preset-delete-btn">Delete</button>
        </div>
      </div>
    </div>
    <div class="preset-actions">
      <button class="btn btn-primary" data-mode="replace">Replace</button>
      <button class="btn btn-ghost" data-mode="append">Append</button>
    </div>
  `;

  // Menu toggle
  const menuBtn = card.querySelector('.preset-menu-btn');
  const menu = card.querySelector('.preset-menu');
  
  menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('.preset-menu.open').forEach(m => m.classList.remove('open'));
    menu.classList.toggle('open');
  });

  // Close menu on outside click
  document.addEventListener('click', () => menu.classList.remove('open'));

  // Apply buttons
  card.querySelectorAll('[data-mode]').forEach(btn => {
    btn.addEventListener('click', () => applyPreset(preset.id, btn.dataset.mode));
  });

  // Edit button
  card.querySelector('.preset-edit-btn').addEventListener('click', () => {
    menu.classList.remove('open');
    openPresetEditModal(preset);
  });

  // Delete button
  card.querySelector('.preset-delete-btn').addEventListener('click', async () => {
    menu.classList.remove('open');
    const confirmed = await showDialog({
      title: 'Delete Preset',
      message: `Delete "${preset.name}"? This cannot be undone.`,
      confirmText: 'Delete',
      confirmClass: 'btn-danger'
    });
    if (confirmed) deletePreset(preset.id);
  });

  return card;
}

async function applyPreset(presetId, mode) {
  log('[Popup] Applying preset:', presetId, mode);
  try {
    const [tab] = await popupExtension.tabs.query({ active: true, currentWindow: true });
    
    if (!tab?.url?.includes('aidungeon.com')) {
      showToast('Navigate to AI Dungeon first', 'error');
      return;
    }

    const response = await popupExtension.tabs.sendMessage(tab.id, {
      type: 'APPLY_PRESET',
      presetId,
      mode
    });

    if (response?.success) {
      if (response.previousState) {
        lastUndoState = response.previousState;
        updateUndoButton();
      }
      showToast(`Preset applied (${mode})`, 'success');
      loadPresets();
    } else {
      showToast(response?.error || 'Failed to apply', 'error');
    }
  } catch {
    showToast('Error applying preset', 'error');
  }
}

async function saveNewPreset() {
  const nameInput = document.getElementById('save-preset-name');
  const name = nameInput?.value.trim();
  
  if (!name) {
    nameInput?.focus();
    return;
  }

  const includeAi = document.getElementById('save-check-ai')?.checked;
  const includeEssentials = document.getElementById('save-check-essentials')?.checked;
  const includeNote = document.getElementById('save-check-note')?.checked;

  if (!includeAi && !includeEssentials && !includeNote) {
    showToast('Select at least one component', 'error');
    return;
  }

  try {
    const [tab] = await popupExtension.tabs.query({ active: true, currentWindow: true });
    
    if (!tab?.url?.includes('aidungeon.com')) {
      showToast('Navigate to AI Dungeon first', 'error');
      return;
    }

    closeModal('save-modal');

    const response = await popupExtension.tabs.sendMessage(tab.id, {
      type: 'SAVE_CURRENT_AS_PRESET',
      name,
      includeComponents: {
        aiInstructions: includeAi,
        plotEssentials: includeEssentials,
        authorsNote: includeNote
      }
    });

    if (response?.success) {
      showToast('Preset saved!', 'success');
      loadPresets();
    } else {
      showToast(response?.error || 'Failed to save', 'error');
    }
  } catch {
    showToast('Error saving preset', 'error');
  }
}

function openPresetEditModal(preset) {
  currentEditingPreset = preset;
  
  document.getElementById('modal-preset-name').value = preset.name;
  document.getElementById('modal-ai-instructions').value = preset.components.aiInstructions || '';
  document.getElementById('modal-plot-essentials').value = preset.components.plotEssentials || '';
  document.getElementById('modal-authors-note').value = preset.components.authorsNote || '';
  
  document.getElementById('modal-check-ai').checked = !!preset.components.aiInstructions;
  document.getElementById('modal-check-essentials').checked = !!preset.components.plotEssentials;
  document.getElementById('modal-check-note').checked = !!preset.components.authorsNote;

  updateTextareaStates();
  openModal('preset-modal');
}

function savePresetChanges() {
  if (!currentEditingPreset) return;

  const updates = {
    name: document.getElementById('modal-preset-name').value.trim() || currentEditingPreset.name,
    components: {}
  };

  if (document.getElementById('modal-check-ai').checked) {
    updates.components.aiInstructions = document.getElementById('modal-ai-instructions').value;
  }
  if (document.getElementById('modal-check-essentials').checked) {
    updates.components.plotEssentials = document.getElementById('modal-plot-essentials').value;
  }
  if (document.getElementById('modal-check-note').checked) {
    updates.components.authorsNote = document.getElementById('modal-authors-note').value;
  }

  popupExtension.storage.local.get(STORAGE_KEYS.presets, (result) => {
    const presets = (result || {})[STORAGE_KEYS.presets] || [];
    const index = presets.findIndex(p => p.id === currentEditingPreset.id);
    
    if (index !== -1) {
      presets[index] = { ...presets[index], ...updates, updatedAt: Date.now() };
      popupExtension.storage.local.set({ [STORAGE_KEYS.presets]: presets }, () => {
        loadPresets();
        showToast('Preset updated', 'success');
        closeModal('preset-modal');
      });
    }
  });
}

function deletePreset(presetId) {
  popupExtension.storage.local.get(STORAGE_KEYS.presets, (result) => {
    const presets = ((result || {})[STORAGE_KEYS.presets] || []).filter(p => p.id !== presetId);
    popupExtension.storage.local.set({ [STORAGE_KEYS.presets]: presets }, () => {
      loadPresets();
      showToast('Preset deleted', 'success');
    });
  });
}

async function undoLastApply() {
  if (!lastUndoState) return;

  try {
    const [tab] = await popupExtension.tabs.query({ active: true, currentWindow: true });
    
    if (!tab?.url?.includes('aidungeon.com')) {
      showToast('Navigate to AI Dungeon first', 'error');
      return;
    }

    const response = await popupExtension.tabs.sendMessage(tab.id, {
      type: 'UNDO_PRESET_APPLY',
      previousState: lastUndoState
    });

    if (response?.success) {
      showToast('Undone!', 'success');
      lastUndoState = null;
      updateUndoButton();
    } else {
      showToast(response?.error || 'Failed to undo', 'error');
    }
  } catch {
    showToast('Error undoing', 'error');
  }
}

function updateUndoButton() {
  const btn = document.getElementById('undo-preset-btn');
  if (btn) btn.style.display = lastUndoState ? 'flex' : 'none';
}

function updateTextareaStates() {
  ['ai', 'essentials', 'note'].forEach(type => {
    const check = document.getElementById(`modal-check-${type}`);
    const textarea = document.getElementById(
      type === 'ai' ? 'modal-ai-instructions' :
      type === 'essentials' ? 'modal-plot-essentials' : 'modal-authors-note'
    );
    if (check && textarea) {
      textarea.disabled = !check.checked;
    }
  });
}

// ============================================
// CHARACTERS
// ============================================

function initCharacters() {
  loadCharacters();
  
  document.getElementById('create-character-btn')?.addEventListener('click', async () => {
    openCharacterModal(createBlankCharacter(), true);
  });
}

async function loadCharacters() {
  if (!window.BetterDungeonPlatform?.has('storageAreasAliased')) {
    popupExtension.storage.sync.remove(STORAGE_KEYS.characters);
    popupExtension.storage.sync.remove(STORAGE_KEYS.activeCharacter);
  }
  popupExtension.storage.local.get([STORAGE_KEYS.characters, STORAGE_KEYS.activeCharacter], (localResult) => {
    const raw = Array.isArray((localResult || {})[STORAGE_KEYS.characters])
      ? (localResult || {})[STORAGE_KEYS.characters]
      : [];
    const characters = normalizeCharacterList(raw);
    const storedMainId = typeof (localResult || {})[STORAGE_KEYS.activeCharacter] === 'string'
      ? (localResult || {})[STORAGE_KEYS.activeCharacter]
      : null;
    const nextMainId = characters.some(char => char.id === storedMainId)
      ? storedMainId
      : (characters[0]?.id || null);

    currentMainCharacterId = nextMainId;

    const updates = {};
    if (characters.length !== raw.length) updates[STORAGE_KEYS.characters] = characters;
    if (storedMainId !== nextMainId) updates[STORAGE_KEYS.activeCharacter] = nextMainId;

    if (Object.keys(updates).length > 0) {
      popupExtension.storage.local.set(updates);
    }
    renderCharacters(characters);
  });
}

function createCharacterId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
}

function createBlankCharacter() {
  const now = Date.now();
  return {
    schemaVersion: 2,
    id: createCharacterId(),
    name: '',
    description: '',
    createdAt: now,
    updatedAt: now,
    _isNew: true
  };
}

function normalizeCharacterList(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(char => (
      char &&
      char.schemaVersion === 2 &&
      typeof char.id === 'string' &&
      typeof char.name === 'string' &&
      typeof char.description === 'string' &&
      !char.fields
    ))
    .map(char => ({
      schemaVersion: 2,
      id: char.id,
      name: char.name.trim() || 'Unnamed Character',
      description: char.description || '',
      createdAt: Number(char.createdAt) || Date.now(),
      updatedAt: Number(char.updatedAt) || Date.now()
    }));
}

function renderCharacters(characters) {
  const container = document.getElementById('character-list');
  const emptyState = document.getElementById('character-empty');
  const count = document.getElementById('character-count');
  if (!container) return;

  container.querySelectorAll('.character-card').forEach(c => c.remove());
  if (count) count.textContent = `${characters.length} saved`;

  if (characters.length === 0) {
    if (emptyState) emptyState.style.display = 'flex';
    return;
  }

  if (emptyState) emptyState.style.display = 'none';

  const sortedCharacters = [...characters].sort((a, b) => {
    if (a.id === currentMainCharacterId) return -1;
    if (b.id === currentMainCharacterId) return 1;
    return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
  });

  sortedCharacters.forEach(char => {
    const card = createCharacterCard(char);
    container.appendChild(card);
  });
}

function createCharacterCard(character) {
  const card = document.createElement('div');
  card.className = 'character-card';
  const isMain = character.id === currentMainCharacterId;
  if (isMain) card.classList.add('character-card-is-main');
  
  const preview = character.description?.trim()
    ? character.description.trim()
    : 'No description yet';

  card.innerHTML = `
    <div class="character-card-header">
      <div class="character-title-row">
        <h4 class="character-name">${escapeHtml(character.name)}</h4>
        ${isMain ? '<span class="character-main-badge"><span class="icon-check"></span>Selected</span>' : ''}
      </div>
      <button class="character-edit-btn" type="button" aria-label="Edit character" title="Edit character">
        <span class="icon-pencil"></span>
      </button>
    </div>
    <p class="character-description-preview">${escapeHtml(preview)}</p>
    <div class="character-card-actions">
      <button class="character-select-btn${isMain ? ' active' : ''}" type="button"${isMain ? ' disabled' : ''}>
        <span class="${isMain ? 'icon-check' : 'icon-user-check'}"></span>
        ${isMain ? 'Selected for Prefill' : 'Use for Prefill'}
      </button>
    </div>
  `;

  card.querySelector('.character-select-btn')?.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!isMain) setMainCharacter(character.id);
  });

  card.querySelector('.character-edit-btn').addEventListener('click', () => {
    openCharacterModal(character);
  });

  return card;
}

function setMainCharacter(characterId) {
  currentMainCharacterId = characterId || null;
  popupExtension.storage.local.set({ [STORAGE_KEYS.activeCharacter]: currentMainCharacterId }, () => {
    loadCharacters();
    showToast('Character selected for prefill', 'success');
  });
}

function createCharacter(name) {
  popupExtension.storage.local.get(STORAGE_KEYS.characters, (result) => {
    const characters = normalizeCharacterList((result || {})[STORAGE_KEYS.characters] || []);
    const now = Date.now();
    
    const newChar = {
      schemaVersion: 2,
      id: createCharacterId(),
      name,
      description: '',
      createdAt: now,
      updatedAt: now
    };
    
    characters.unshift(newChar);
    
    const updates = { [STORAGE_KEYS.characters]: characters };
    if (!currentMainCharacterId) {
      updates[STORAGE_KEYS.activeCharacter] = newChar.id;
      currentMainCharacterId = newChar.id;
    }

    popupExtension.storage.local.set(updates, () => {
      loadCharacters();
      showToast('Character created!', 'success');
    });
  });
}

function openCharacterModal(character, isNew = false) {
  currentEditingCharacter = { ...character, _isNew: isNew };
  
  const title = document.getElementById('character-modal-title');
  const nameInput = document.getElementById('character-name-input');
  const descriptionInput = document.getElementById('character-description-input');
  const deleteBtn = document.getElementById('character-delete-btn');
  const saveBtn = document.getElementById('character-modal-save');

  if (title) title.textContent = isNew ? 'New Character' : 'Edit Character';
  if (nameInput) nameInput.value = character.name || '';
  if (descriptionInput) descriptionInput.value = character.description || '';
  if (deleteBtn) deleteBtn.style.display = isNew ? 'none' : '';
  if (saveBtn) saveBtn.textContent = isNew ? 'Create Character' : 'Save Changes';
  
  openModal('character-modal');
  requestAnimationFrame(() => nameInput?.focus());
}

function saveCharacterChanges() {
  if (!currentEditingCharacter) return;

  const nameInput = document.getElementById('character-name-input');
  const descriptionInput = document.getElementById('character-description-input');
  const name = nameInput?.value?.trim() || '';
  const description = descriptionInput?.value?.trim() || '';

  if (!name) {
    nameInput?.focus();
    showToast('Character name is required', 'error');
    return;
  }

  const savedCharacter = {
    schemaVersion: 2,
    id: currentEditingCharacter.id || createCharacterId(),
    name,
    description,
    createdAt: Number(currentEditingCharacter.createdAt) || Date.now(),
    updatedAt: Date.now()
  };

  popupExtension.storage.local.get(STORAGE_KEYS.characters, (result) => {
    const characters = normalizeCharacterList((result || {})[STORAGE_KEYS.characters] || []);
    const index = characters.findIndex(c => c.id === savedCharacter.id);
    
    if (index !== -1) {
      characters[index] = savedCharacter;
    } else {
      characters.unshift(savedCharacter);
    }

    const updates = { [STORAGE_KEYS.characters]: characters };
    if (!currentMainCharacterId) {
      updates[STORAGE_KEYS.activeCharacter] = savedCharacter.id;
      currentMainCharacterId = savedCharacter.id;
    }

    popupExtension.storage.local.set(updates, () => {
      loadCharacters();
      showToast(currentEditingCharacter._isNew ? 'Character created' : 'Character updated', 'success');
      closeModal('character-modal');
    });
  });
}

async function deleteCharacter() {
  if (!currentEditingCharacter || currentEditingCharacter._isNew) return;
  const confirmed = await showDialog({
    title: 'Delete Character',
    message: `Delete "${currentEditingCharacter.name}"? This cannot be undone.`,
    confirmText: 'Delete',
    confirmClass: 'btn-danger'
  });
  if (!confirmed) return;

  popupExtension.storage.local.get(STORAGE_KEYS.characters, (result) => {
    const characters = normalizeCharacterList((result || {})[STORAGE_KEYS.characters] || [])
      .filter(c => c.id !== currentEditingCharacter.id);
    const updates = { [STORAGE_KEYS.characters]: characters };
    if (currentMainCharacterId === currentEditingCharacter.id) {
      currentMainCharacterId = characters[0]?.id || null;
      updates[STORAGE_KEYS.activeCharacter] = currentMainCharacterId;
    }

    popupExtension.storage.local.set(updates, () => {
      loadCharacters();
      showToast('Character deleted', 'success');
      closeModal('character-modal');
    });
  });
}

// ============================================
// MODALS
// ============================================

function initModals() {
  // Close buttons
  document.querySelectorAll('.modal-close, [id$="-cancel"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const modal = btn.closest('.modal-backdrop');
      if (modal) closeModal(modal.id);
    });
  });

  // Backdrop click to close (exclude dialog-modal since its Promise handles its own cleanup)
  document.querySelectorAll('.modal-backdrop:not(#dialog-modal)').forEach(backdrop => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop.id);
    });
  });

  // Preset modal
  document.getElementById('modal-save')?.addEventListener('click', savePresetChanges);
  
  // Checkbox toggles for textareas
  ['ai', 'essentials', 'note'].forEach(type => {
    document.getElementById(`modal-check-${type}`)?.addEventListener('change', updateTextareaStates);
  });

  // Save modal
  document.getElementById('save-modal-confirm')?.addEventListener('click', saveNewPreset);

  // Character modal
  document.getElementById('character-modal-save')?.addEventListener('click', saveCharacterChanges);
  document.getElementById('character-delete-btn')?.addEventListener('click', deleteCharacter);
}

function openModal(id) {
  document.getElementById(id)?.classList.add('open');
}

function closeModal(id) {
  document.getElementById(id)?.classList.remove('open');
  if (id === 'feedback-modal') document.getElementById('feedback-open-btn')?.focus();
  
  if (id === 'preset-modal') currentEditingPreset = null;
  if (id === 'character-modal') currentEditingCharacter = null;
}

// ============================================
// REUSABLE DIALOG (replaces alert/confirm/prompt)
// ============================================

/**
 * Show a dialog modal that replaces native alert/confirm/prompt.
 * @param {Object} options
 * @param {string} options.title - Dialog title
 * @param {string} options.message - Dialog message
 * @param {string} [options.confirmText='Confirm'] - Confirm button text
 * @param {string} [options.cancelText='Cancel'] - Cancel button text
 * @param {string} [options.confirmClass='btn-primary'] - CSS class for confirm button
 * @param {string} [options.inputPlaceholder] - If set, shows an input field (prompt mode)
 * @param {string} [options.inputValue=''] - Default value for the input field
 * @returns {Promise<boolean|string|null>} true/false for confirm, string/null for prompt
 */
function showDialog(options = {}) {
  return new Promise((resolve) => {
    const {
      title = 'Confirm',
      message = '',
      confirmText = 'Confirm',
      cancelText = 'Cancel',
      confirmClass = 'btn-primary',
      inputPlaceholder,
      inputValue = ''
    } = options;
    
    const titleEl = document.getElementById('dialog-title');
    const messageEl = document.getElementById('dialog-message');
    const inputEl = document.getElementById('dialog-input');
    const confirmBtn = document.getElementById('dialog-confirm');
    const cancelBtn = document.getElementById('dialog-cancel');
    
    // Set content
    if (titleEl) titleEl.textContent = title;
    if (messageEl) messageEl.textContent = message;
    if (confirmBtn) {
      confirmBtn.textContent = confirmText;
      confirmBtn.className = `btn ${confirmClass} btn-sm`;
    }
    if (cancelBtn) cancelBtn.textContent = cancelText;
    
    // Prompt mode: show input field
    const isPrompt = inputPlaceholder !== undefined;
    if (inputEl) {
      inputEl.style.display = isPrompt ? 'block' : 'none';
      inputEl.value = inputValue;
      if (isPrompt) inputEl.placeholder = inputPlaceholder;
    }
    
    // Backdrop element for click-outside-to-cancel
    const backdropEl = document.getElementById('dialog-modal');
    
    // Cleanup function to remove listeners and close
    let resolved = false;
    const cleanup = () => {
      if (resolved) return;
      resolved = true;
      closeModal('dialog-modal');
      confirmBtn?.removeEventListener('click', onConfirm);
      cancelBtn?.removeEventListener('click', onCancel);
      backdropEl?.removeEventListener('click', onBackdropClick);
      document.removeEventListener('keydown', onKeydown);
    };
    
    const onConfirm = () => {
      cleanup();
      if (isPrompt) {
        const val = inputEl?.value?.trim();
        resolve(val || null);
      } else {
        resolve(true);
      }
    };
    
    const onCancel = () => {
      cleanup();
      resolve(isPrompt ? null : false);
    };
    
    const onBackdropClick = (e) => {
      if (e.target === backdropEl) onCancel();
    };
    
    const onKeydown = (e) => {
      if (e.key === 'Escape') onCancel();
      if (e.key === 'Enter') onConfirm();
    };
    
    confirmBtn?.addEventListener('click', onConfirm);
    cancelBtn?.addEventListener('click', onCancel);
    backdropEl?.addEventListener('click', onBackdropClick);
    document.addEventListener('keydown', onKeydown);
    
    openModal('dialog-modal');
    
    // Focus the input in prompt mode, otherwise focus confirm button
    if (isPrompt && inputEl) {
      setTimeout(() => inputEl.focus(), 100);
    } else {
      setTimeout(() => confirmBtn?.focus(), 100);
    }
  });
}

// ============================================
// WHAT'S NEW BANNER
// ============================================

function initWhatsNew() {
  const banner = document.getElementById('whats-new-banner');
  if (!banner) return;

  const versionEl = document.getElementById('app-version');
  const titleEl = document.getElementById('whats-new-title');
  const summaryEl = banner.querySelector('.whats-new-compact-summary');
  const badgeEl = banner.querySelector('.whats-new-badge');
  const toggleBtn = document.getElementById('whats-new-toggle');
  const expandable = document.getElementById('whats-new-expandable');
  const versionTabs = [...banner.querySelectorAll('[data-whats-new-version]')];
  const releasePanels = [...banner.querySelectorAll('[data-whats-new-panel]')];
  // An unpacked extension can keep an older runtime manifest until the browser reloads it.
  const currentVersion = versionTabs.find(tab => tab.getAttribute('aria-selected') === 'true')?.dataset.whatsNewVersion
    || popupExtension.runtime.getManifest().version;
  const displayVersion = `v${currentVersion}`;
  const storageKey = `bd_whats_new_expanded_${currentVersion}`;

  if (versionEl) versionEl.textContent = displayVersion;
  if (titleEl) titleEl.textContent = `What's New in ${displayVersion}`;

  const setExpanded = (isExpanded) => {
    toggleBtn?.setAttribute('aria-expanded', String(isExpanded));
    expandable?.setAttribute('aria-hidden', String(!isExpanded));
    if (expandable) expandable.inert = !isExpanded;
    expandable?.classList.toggle('expanded', isExpanded);
  };

  const selectRelease = (version, shouldFocus = false) => {
    const selectedTab = versionTabs.find(tab => tab.dataset.whatsNewVersion === version);
    versionTabs.forEach((tab) => {
      const isSelected = tab.dataset.whatsNewVersion === version;
      tab.classList.toggle('active', isSelected);
      tab.setAttribute('aria-selected', String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      if (isSelected && shouldFocus) tab.focus();
    });

    releasePanels.forEach((panel) => {
      panel.hidden = panel.dataset.whatsNewPanel !== version;
    });

    if (titleEl) titleEl.textContent = `What's New in v${version}`;
    if (summaryEl && selectedTab?.dataset.whatsNewSummary) summaryEl.textContent = selectedTab.dataset.whatsNewSummary;
    if (badgeEl) badgeEl.textContent = version === currentVersion ? 'Latest' : 'Archive';

    if (expandable) expandable.scrollTop = 0;
  };

  setExpanded(false);
  popupExtension.storage.local.get(storageKey, (result) => {
    if (popupExtension.runtime.lastError) return;
    setExpanded(result?.[storageKey] === true);
  });

  toggleBtn?.addEventListener('click', () => {
    const isExpanded = toggleBtn.getAttribute('aria-expanded') !== 'true';
    setExpanded(isExpanded);
    popupExtension.storage.local.set({ [storageKey]: isExpanded });
  });

  versionTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectRelease(tab.dataset.whatsNewVersion));
    tab.addEventListener('keydown', (event) => {
      let nextIndex = null;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % versionTabs.length;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + versionTabs.length) % versionTabs.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = versionTabs.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      selectRelease(versionTabs[nextIndex].dataset.whatsNewVersion, true);
    });
  });
}

// ============================================
// UPDATE CHECK
// ============================================

let updateStatusCache = null;

function renderUpdateStatus(status) {
  const banner = document.getElementById('update-banner');
  const row = document.getElementById('update-checks-row');
  if (!banner || !status) return;

  const show = status.shouldNotify === true;
  banner.hidden = !show;
  if (show) {
    const titleEl = document.getElementById('update-banner-title');
    const detailEl = document.getElementById('update-banner-detail');
    const viewLabel = document.getElementById('update-banner-view-label');
    if (titleEl) titleEl.textContent = `BetterDungeon v${status.latestVersion} is available`;
    if (detailEl) {
      const hint = status.channel === 'android'
        ? 'Download the latest APK from GitHub Releases.'
        : 'A new release is available on GitHub.';
      detailEl.textContent = status.releaseName ? `${status.releaseName} — ${hint}` : hint;
    }
    if (viewLabel) viewLabel.textContent = status.channel === 'android' ? 'Download' : 'View';
  }

  if (row) {
    row.hidden = !status.manual;
    const toggle = document.getElementById('update-checks-toggle');
    if (toggle) toggle.checked = status.enabled !== false;
  }
}

async function sendUpdateCheckOp(op, extra = {}) {
  const updateCheck = window.BetterDungeonUpdateCheck;
  if (!updateCheck) return null;

  // Android has no background worker — run the module directly in the popup.
  if (window.BetterDungeonPlatform?.kind === 'android-webview') {
    try {
      if (op === 'status') return await updateCheck.getStatus();
      if (op === 'checkNow') return await updateCheck.checkNow();
      if (op === 'checkIfDue') return await updateCheck.checkIfDue();
      if (op === 'dismiss') return await updateCheck.dismiss(extra.version);
      if (op === 'setEnabled') return await updateCheck.setEnabled(extra.enabled);
      return null;
    } catch (error) {
      return null;
    }
  }

  try {
    const response = await window.BetterDungeonPlatform.runtime.sendMessage({
      type: updateCheck.MESSAGE_TYPE,
      op,
      ...extra
    });
    return response?.ok ? response.data : null;
  } catch (error) {
    return null;
  }
}

function initUpdateCheck() {
  const banner = document.getElementById('update-banner');
  if (!banner || !window.BetterDungeonUpdateCheck) return;

  document.getElementById('update-banner-view')?.addEventListener('click', () => {
    const url = updateStatusCache?.downloadUrl || updateStatusCache?.releaseUrl;
    if (url) popupExtension.tabs.create({ url });
  });

  document.getElementById('update-banner-dismiss')?.addEventListener('click', async () => {
    banner.hidden = true;
    const status = await sendUpdateCheckOp('dismiss', { version: updateStatusCache?.latestVersion });
    if (status) {
      updateStatusCache = status;
      renderUpdateStatus(status);
    }
  });

  document.getElementById('update-checks-toggle')?.addEventListener('change', async (event) => {
    const enabled = event.target.checked;
    const status = await sendUpdateCheckOp('setEnabled', { enabled });
    if (status) {
      updateStatusCache = status;
      renderUpdateStatus(status);
    }
    showToast(`Update checks ${enabled ? 'enabled' : 'disabled'}`, 'success');
  });

  document.getElementById('update-check-now')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const status = await sendUpdateCheckOp('checkNow');
      if (status) {
        updateStatusCache = status;
        renderUpdateStatus(status);
        showToast(
          status.updateAvailable ? `v${status.latestVersion} is available` : 'You are on the latest release',
          status.updateAvailable ? 'success' : 'info'
        );
      }
    } finally {
      button.disabled = false;
    }
  });

  sendUpdateCheckOp('status')
    .then((status) => {
      if (!status) return null;
      updateStatusCache = status;
      renderUpdateStatus(status);
      return status.manual ? sendUpdateCheckOp('checkIfDue') : null;
    })
    .then((status) => {
      if (!status) return;
      updateStatusCache = status;
      renderUpdateStatus(status);
    });
}

// ============================================
// DEVELOPER ANNOUNCEMENTS
// ============================================

let activeAnnouncement = null;

function renderAnnouncement(message) {
  const banner = document.getElementById('announcement-banner');
  if (!banner) return;
  activeAnnouncement = message || null;
  if (!message) {
    banner.hidden = true;
    return;
  }

  banner.dataset.type = message.type === 'warning' ? 'warning' : 'info';
  const textEl = document.getElementById('announcement-banner-text');
  if (textEl) textEl.textContent = message.text;
  const linkEl = document.getElementById('announcement-banner-link');
  if (linkEl) {
    if (message.url) {
      linkEl.href = message.url;
      linkEl.textContent = message.urlLabel || 'Learn more';
      linkEl.hidden = false;
    } else {
      linkEl.hidden = true;
    }
  }
  const dismissBtn = document.getElementById('announcement-banner-dismiss');
  if (dismissBtn) dismissBtn.hidden = message.dismissible === false;
  banner.hidden = false;
}

function initAnnouncements() {
  const banner = document.getElementById('announcement-banner');
  const announcements = window.BetterDungeonAnnouncements;
  if (!banner || !announcements) return;

  document.getElementById('announcement-banner-dismiss')?.addEventListener('click', async () => {
    const id = activeAnnouncement?.id;
    banner.hidden = true;
    if (id) renderAnnouncement(await announcements.dismiss(id));
  });

  // The module runs directly in the popup on every platform; there is no
  // background badge or worker state to keep in sync.
  announcements.checkIfDue()
    .then((message) => renderAnnouncement(message))
    .catch(() => {});
}

// ============================================
// COLLAPSIBLE SECTIONS
// ============================================

function initCollapsibleSections() {
  const headers = document.querySelectorAll('.section-header-collapsible');

  // Load saved collapse states
  popupExtension.storage.sync.get('bd_collapsed_sections', (result) => {
    const collapsed = (result || {})['bd_collapsed_sections'] || [];
    collapsed.forEach(id => {
      const header = document.querySelector(`[data-collapse="${id}"]`);
      const body = document.getElementById(`collapse-${id}`);
      if (header && body) {
        header.setAttribute('aria-expanded', 'false');
        body.classList.add('collapsed');
      }
    });
  });

  headers.forEach(header => {
    header.addEventListener('click', () => {
      const targetId = header.dataset.collapse;
      const body = document.getElementById(`collapse-${targetId}`);
      if (!body) return;

      const isExpanded = header.getAttribute('aria-expanded') === 'true';
      header.setAttribute('aria-expanded', String(!isExpanded));
      body.classList.toggle('collapsed', isExpanded);

      // Persist collapse state
      saveSectionCollapseState();
    });
  });
}

function saveSectionCollapseState() {
  const collapsed = [];
  document.querySelectorAll('.section-header-collapsible').forEach(header => {
    if (header.getAttribute('aria-expanded') === 'false') {
      collapsed.push(header.dataset.collapse);
    }
  });
  popupExtension.storage.sync.set({ 'bd_collapsed_sections': collapsed });
}

// ============================================
// FEATURE SEARCH
// ============================================

function initFeatureSearch() {
  const searchInput = document.getElementById('feature-search');
  const clearBtn = document.getElementById('feature-search-clear');
  const emptyState = document.getElementById('feature-search-empty');
  if (!searchInput) return;

  searchInput.addEventListener('input', () => {
    const query = searchInput.value.toLowerCase().trim();
    clearBtn.classList.toggle('hidden', !query);
    filterFeatures(query);
  });

  clearBtn?.addEventListener('click', () => {
    searchInput.value = '';
    clearBtn.classList.add('hidden');
    filterFeatures('');
    searchInput.focus();
  });
}

function filterFeatures(query) {
  const sections = document.querySelectorAll('#tab-features .section-collapsible');
  const quickTogglesSection = document.getElementById('quick-toggles-section');
  const emptyState = document.getElementById('feature-search-empty');
  let anyVisible = false;

  // Hide quick toggles and what's new during search
  if (quickTogglesSection) {
    quickTogglesSection.style.display = query ? 'none' : '';
  }
  const whatsNewBanner = document.getElementById('whats-new-banner');
  if (whatsNewBanner && !whatsNewBanner.classList.contains('hidden')) {
    whatsNewBanner.style.display = query ? 'none' : '';
  }

  sections.forEach(section => {
    const cards = section.querySelectorAll('.feature-card');
    let sectionHasMatch = false;

    cards.forEach(card => {
      const title = (card.querySelector('.feature-title')?.textContent || '').toLowerCase();
      const desc = (card.querySelector('.feature-desc')?.textContent || '').toLowerCase();
      const matches = !query || title.includes(query) || desc.includes(query);

      card.classList.toggle('search-hidden', !matches);
      card.classList.toggle('search-match', matches && !!query);
      if (matches) sectionHasMatch = true;
    });

    section.classList.toggle('search-hidden', !sectionHasMatch && !!query);
    if (sectionHasMatch) anyVisible = true;

    // Auto-expand sections with matches during search
    if (query && sectionHasMatch) {
      const header = section.querySelector('.section-header-collapsible');
      const body = section.querySelector('.section-body');
      if (header && body) {
        header.setAttribute('aria-expanded', 'true');
        body.classList.remove('collapsed');
      }
    }
  });

  // Show/hide empty state
  if (emptyState) {
    emptyState.classList.toggle('hidden', !query || anyVisible);
  }

  // If search is cleared, restore saved collapse states
  if (!query) {
    popupExtension.storage.sync.get('bd_collapsed_sections', (result) => {
      const collapsed = (result || {})['bd_collapsed_sections'] || [];
      sections.forEach(section => {
        section.classList.remove('search-hidden');
        section.querySelectorAll('.feature-card').forEach(card => {
          card.classList.remove('search-hidden', 'search-match');
        });
      });
      collapsed.forEach(id => {
        const header = document.querySelector(`[data-collapse="${id}"]`);
        const body = document.getElementById(`collapse-${id}`);
        if (header && body) {
          header.setAttribute('aria-expanded', 'false');
          body.classList.add('collapsed');
        }
      });
    });
  }
}

// ============================================
// QUICK TOGGLES
// ============================================

function initQuickToggles() {
  const quickToggles = document.querySelectorAll('[data-quick-toggle]');

  // Sync quick toggles with main feature toggles on load
  quickToggles.forEach(qt => {
    const featureId = qt.dataset.quickToggle;
    const mainToggle = document.getElementById(`feature-${featureId}`);
    if (mainToggle) {
      qt.checked = mainToggle.checked;
    }
  });

  // Quick toggle → main toggle sync
  quickToggles.forEach(qt => {
    qt.addEventListener('change', () => {
      const featureId = qt.dataset.quickToggle;
      const mainToggle = document.getElementById(`feature-${featureId}`);
      if (mainToggle) {
        mainToggle.checked = qt.checked;
        mainToggle.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  });

  // Main toggle → quick toggle sync (observe changes)
  document.querySelectorAll('.feature-card [id^="feature-"]').forEach(mainToggle => {
    mainToggle.addEventListener('change', () => {
      const featureId = mainToggle.id.replace('feature-', '');
      const qt = document.querySelector(`[data-quick-toggle="${featureId}"]`);
      if (qt) qt.checked = mainToggle.checked;
    });
  });
}

// ============================================
// TUTORIAL
// ============================================

let tutorialService = null;

async function initTutorial() {
  if (typeof TutorialService === 'undefined') return;

  tutorialService = new TutorialService();
  await tutorialService.init();

  tutorialService.onStepChange = handleTutorialStep;
  tutorialService.onComplete = handleTutorialComplete;
  tutorialService.onExit = handleTutorialExit;

  setupTutorialHandlers();

  if (tutorialService.shouldShowWelcome()) {
    showTutorialBanner();
  }
}

function setupTutorialHandlers() {
  document.getElementById('tutorial-help-btn')?.addEventListener('click', startTutorial);
  document.getElementById('tutorial-banner-start')?.addEventListener('click', () => {
    hideTutorialBanner();
    startTutorial();
  });
  document.getElementById('tutorial-banner-dismiss')?.addEventListener('click', () => {
    hideTutorialBanner();
    tutorialService?.markSeenWelcome();
  });
  document.getElementById('tutorial-next')?.addEventListener('click', () => tutorialService?.next());
  document.getElementById('tutorial-prev')?.addEventListener('click', () => tutorialService?.previous());
  document.getElementById('tutorial-skip')?.addEventListener('click', exitTutorial);
  document.getElementById('tutorial-topics')?.addEventListener('click', toggleTutorialTopics);
  document.getElementById('tutorial-topic-panel')?.addEventListener('click', handleTutorialTopicClick);
  document.getElementById('tutorial-modal-topics')?.addEventListener('click', handleTutorialTopicClick);
  
  document.getElementById('tutorial-modal-primary')?.addEventListener('click', () => {
    // Check if we're on the completion modal (shown after all steps)
    const modalTitle = document.getElementById('tutorial-modal-title')?.textContent;
    const completionModal = tutorialService?.getCompletionModal();
    
    if (completionModal && modalTitle === completionModal.title) {
      // This is the completion modal - finish up
      closeTutorialModal();
      switchToTab('features');
    } else {
      // The welcome screen launches the main Premise tutorial.
      closeTutorialModal();
      if (tutorialService?.getCurrentStep()?.id === 'welcome') {
        tutorialService.goToTopic('premise');
      } else {
        tutorialService?.next();
      }
    }
  });
  
  document.getElementById('tutorial-modal-secondary')?.addEventListener('click', () => {
    closeTutorialModal();
    exitTutorial();
  });

  document.addEventListener('keydown', handleTutorialKeydown);
  window.addEventListener('resize', queueTutorialReposition);
  document.querySelector('.main')?.addEventListener('scroll', queueTutorialReposition, { passive: true });
}

function handleTutorialKeydown(event) {
  if (!tutorialService?.isRunning()) return;
  if (event.key !== 'Escape') return;

  const topicPanel = document.getElementById('tutorial-topic-panel');
  if (topicPanel && !topicPanel.classList.contains('hidden')) {
    topicPanel.classList.add('hidden');
    document.getElementById('tutorial-topics')?.setAttribute('aria-expanded', 'false');
    repositionTutorialTooltip();
    return;
  }

  event.preventDefault();
  exitTutorial();
}

function showTutorialBanner() {
  const banner = document.getElementById('tutorial-welcome-banner');
  const main = document.querySelector('.main');
  if (banner && main) {
    banner.classList.remove('hidden');
    main.insertBefore(banner, main.firstChild);
  }
}

function hideTutorialBanner() {
  document.getElementById('tutorial-welcome-banner')?.classList.add('hidden');
}

function startTutorial() {
  if (!tutorialService) return;
  hideTutorialBanner();
  // Always start on Features tab to ensure tutorial elements are visible
  switchToTab('features');
  tutorialService.start();
}

function exitTutorial() {
  tutorialService?.exit();
}

let previouslyExpandedCard = null;
let previouslyExpandedSection = null;
let tutorialRepositionFrame = null;

function handleTutorialStep(step, currentIndex, totalSteps) {
  if (!step) return;
  cleanupTutorialStep();

  if (step.type === 'modal') {
    showTutorialModal(step);
  } else if (step.type === 'spotlight') {
    if (step.action === 'switchTab') {
      switchToTab(step.actionTarget);
      setTimeout(() => showSpotlight(step, currentIndex, totalSteps), 100);
    } else if (step.action === 'switchPresetView') {
      switchToTab('presets');
      switchPresetView(step.actionTarget);
      setTimeout(() => showSpotlight(step, currentIndex, totalSteps), 100);
    } else {
      showSpotlight(step, currentIndex, totalSteps);
    }
  }
}

function showTutorialModal(step) {
  const modal = document.getElementById('tutorial-modal');
  if (!modal) return;

  document.getElementById('tutorial-modal-icon').innerHTML = `<span class="${step.icon || 'icon-sparkles'}"></span>`;
  document.getElementById('tutorial-modal-title').textContent = step.title;
  document.getElementById('tutorial-modal-text').textContent = step.content;

  const primaryBtn = document.getElementById('tutorial-modal-primary');
  const secondaryBtn = document.getElementById('tutorial-modal-secondary');
  const topicList = document.getElementById('tutorial-modal-topics');

  if (step.isComplete) {
    primaryBtn.textContent = 'Got It!';
    secondaryBtn.style.display = 'none';
    topicList?.classList.add('hidden');
    if (topicList) topicList.innerHTML = '';
  } else {
    primaryBtn.textContent = 'Start Premise';
    secondaryBtn.style.display = 'block';
    secondaryBtn.textContent = 'Not Now';
    if (step.id === 'welcome' && topicList) {
      renderTutorialTopics(topicList, { includeHeading: true });
      topicList.classList.remove('hidden');
    } else {
      topicList?.classList.add('hidden');
      if (topicList) topicList.innerHTML = '';
    }
  }

  modal.classList.add('visible');
  requestAnimationFrame(() => primaryBtn?.focus());
}

function closeTutorialModal() {
  document.getElementById('tutorial-modal')?.classList.remove('visible');
}

function renderTutorialTopics(container, options = {}) {
  if (!container || !tutorialService?.getTopics) return;

  const topics = tutorialService.getTopics();
  const currentTopic = tutorialService.getTopicForStep?.();
  container.innerHTML = '';

  if (options.includeHeading) {
    const heading = document.createElement('div');
    heading.className = 'tutorial-topic-heading';
    heading.textContent = 'Jump to a topic';
    container.appendChild(heading);
  }

  topics.forEach(topic => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tutorial-topic-button';
    button.dataset.tutorialTopic = topic.id;
    button.setAttribute('aria-label', `Jump to ${topic.title}`);
    if (currentTopic?.id === topic.id) button.classList.add('active');

    const icon = document.createElement('span');
    icon.className = 'tutorial-topic-icon';
    icon.innerHTML = `<span class="${topic.icon || 'icon-circle'}"></span>`;

    const copy = document.createElement('span');
    copy.className = 'tutorial-topic-copy';

    const title = document.createElement('span');
    title.className = 'tutorial-topic-title';
    title.textContent = topic.title;

    const desc = document.createElement('span');
    desc.className = 'tutorial-topic-desc';
    desc.textContent = topic.description;

    const meta = document.createElement('span');
    meta.className = 'tutorial-topic-meta';
    meta.textContent = `${topic.stepCount} ${topic.stepCount === 1 ? 'step' : 'steps'}`;

    copy.appendChild(title);
    copy.appendChild(desc);
    copy.appendChild(meta);

    const arrow = document.createElement('span');
    arrow.className = 'tutorial-topic-arrow';
    arrow.innerHTML = '<span class="icon-chevron-right"></span>';

    button.appendChild(icon);
    button.appendChild(copy);
    button.appendChild(arrow);
    container.appendChild(button);
  });
}

function handleTutorialTopicClick(event) {
  const button = event.target.closest('[data-tutorial-topic]');
  if (!button || !tutorialService) return;

  closeTutorialModal();
  document.getElementById('tutorial-topic-panel')?.classList.add('hidden');
  tutorialService.goToTopic(button.dataset.tutorialTopic);
}

function toggleTutorialTopics() {
  const panel = document.getElementById('tutorial-topic-panel');
  if (!panel) return;

  renderTutorialTopics(panel);
  panel.classList.toggle('hidden');
  document.getElementById('tutorial-topics')?.setAttribute(
    'aria-expanded',
    String(!panel.classList.contains('hidden'))
  );
  repositionTutorialTooltip();
}

function repositionTutorialTooltip() {
  const tooltip = document.getElementById('tutorial-tooltip');
  const spotlight = document.getElementById('tutorial-spotlight');
  const step = tutorialService?.getCurrentStep?.();
  if (!tooltip || !spotlight || !step?.target || !tutorialService?.isRunning()) return;

  requestAnimationFrame(() => {
    const target = document.querySelector(step.target);
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const padding = 8;
    spotlight.style.left = `${rect.left - padding}px`;
    spotlight.style.top = `${rect.top - padding}px`;
    spotlight.style.width = `${rect.width + padding * 2}px`;
    spotlight.style.height = `${rect.height + padding * 2}px`;
    positionTooltip(tooltip, rect, step.position || 'bottom');
  });
}

function queueTutorialReposition() {
  if (!tutorialService?.isRunning() || tutorialRepositionFrame) return;
  tutorialRepositionFrame = requestAnimationFrame(() => {
    tutorialRepositionFrame = null;
    repositionTutorialTooltip();
  });
}

function showSpotlight(step, currentIndex, totalSteps) {
  const target = document.querySelector(step.target);
  if (!target) {
    tutorialService?.next();
    return;
  }

  const overlay = document.getElementById('tutorial-overlay');
  const spotlight = document.getElementById('tutorial-spotlight');
  const tooltip = document.getElementById('tutorial-tooltip');
  if (!overlay || !spotlight || !tooltip) return;

  const sectionBody = target.closest('.section-body');
  if (sectionBody?.classList.contains('collapsed')) {
    const sectionHeader = sectionBody.previousElementSibling;
    previouslyExpandedSection = { body: sectionBody, header: sectionHeader };
    sectionBody.classList.remove('collapsed');
    sectionHeader?.setAttribute('aria-expanded', 'true');
  }

  // Expand card if needed
  if (step.expandCard) {
    const card = target.closest('.feature-card') || target;
    if (card && !card.classList.contains('expanded')) {
      previouslyExpandedCard = card;
      card.classList.add('expanded');
    }
  }

  // Scroll with extra space for tooltip (scroll to start to leave room below)
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });

  setTimeout(() => {
    const rect = target.getBoundingClientRect();
    const padding = 8;
    const tooltipHeight = 150; // Approximate tooltip height
    const viewportHeight = window.innerHeight;
    
    // If target is too close to bottom, scroll up more to make room for tooltip
    if (rect.bottom + tooltipHeight + 32 > viewportHeight) {
      const main = document.querySelector('.main');
      if (main) {
        main.scrollTop = Math.max(0, main.scrollTop - (rect.bottom + tooltipHeight + 32 - viewportHeight));
      }
    }

    // Re-get rect after potential scroll adjustment
    const finalRect = target.getBoundingClientRect();

    spotlight.style.left = `${finalRect.left - padding}px`;
    spotlight.style.top = `${finalRect.top - padding}px`;
    spotlight.style.width = `${finalRect.width + padding * 2}px`;
    spotlight.style.height = `${finalRect.height + padding * 2}px`;

    target.classList.add('tutorial-highlighted');
    overlay.classList.add('active');

    updateTooltipContent(step, currentIndex, totalSteps);
    positionTooltip(tooltip, finalRect, step.position || 'bottom');

    setTimeout(() => {
      tooltip.classList.add('visible');
      tooltip.focus({ preventScroll: true });
    }, 100);
  }, 300);
}

function positionTooltip(tooltip, targetRect, position) {
  const width = tooltip.offsetWidth || Math.min(286, window.innerWidth - 32);
  const gap = 16;
  const padding = 16;
  const tooltipHeight = tooltip.offsetHeight || 150; // Estimate if not yet rendered
  const viewportHeight = window.innerHeight;
  const viewportWidth = window.innerWidth;
  
  let left, top;
  let actualPosition = position;

  // Calculate positions for both top and bottom
  const bottomTop = targetRect.bottom + gap;
  const topTop = targetRect.top - gap - tooltipHeight;
  
  // Check if preferred position would clip, and flip if needed
  if (position === 'bottom' && bottomTop + tooltipHeight > viewportHeight - padding) {
    // Would clip at bottom, try top instead
    if (topTop >= padding) {
      actualPosition = 'top';
    }
  } else if (position === 'top' && topTop < padding) {
    // Would clip at top, try bottom instead
    if (bottomTop + tooltipHeight <= viewportHeight - padding) {
      actualPosition = 'bottom';
    }
  }

  tooltip.setAttribute('data-position', actualPosition);

  switch (actualPosition) {
    case 'top':
      left = targetRect.left + (targetRect.width / 2) - (width / 2);
      top = targetRect.top - gap - tooltipHeight;
      break;
    case 'bottom':
    default:
      left = targetRect.left + (targetRect.width / 2) - (width / 2);
      top = targetRect.bottom + gap;
      break;
  }

  // Constrain to viewport
  left = Math.max(padding, Math.min(left, viewportWidth - width - padding));
  top = Math.max(padding, Math.min(top, viewportHeight - tooltipHeight - padding));

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function updateTooltipContent(step, currentIndex, totalSteps) {
  document.getElementById('tutorial-tooltip-title').textContent = step.title;
  document.getElementById('tutorial-tooltip-content').textContent = step.content;
  const icon = document.getElementById('tutorial-tooltip-icon');
  if (icon) icon.className = step.icon || 'icon-lightbulb';

  renderTutorialTopics(document.getElementById('tutorial-topic-panel'));

  const progress = ((currentIndex + 1) / totalSteps) * 100;
  const progressFill = document.getElementById('tutorial-progress-fill');
  if (progressFill) {
    progressFill.style.width = `${progress}%`;
    progressFill.parentElement?.setAttribute('aria-valuenow', String(currentIndex + 1));
    progressFill.parentElement?.setAttribute('aria-valuemax', String(totalSteps));
  }
  document.getElementById('tutorial-progress-text').textContent = `Step ${currentIndex + 1} of ${totalSteps}`;

  const prevBtn = document.getElementById('tutorial-prev');
  const nextBtn = document.getElementById('tutorial-next');
  
  if (prevBtn) prevBtn.style.display = currentIndex > 0 ? 'block' : 'none';
  if (nextBtn) nextBtn.textContent = currentIndex === totalSteps - 1 ? 'Finish' : 'Next';
}

function cleanupTutorialStep() {
  document.getElementById('tutorial-overlay')?.classList.remove('active');
  document.getElementById('tutorial-tooltip')?.classList.remove('visible');
  document.getElementById('tutorial-topic-panel')?.classList.add('hidden');
  document.getElementById('tutorial-topics')?.setAttribute('aria-expanded', 'false');
  document.querySelectorAll('.tutorial-highlighted').forEach(el => el.classList.remove('tutorial-highlighted'));

  if (previouslyExpandedCard) {
    previouslyExpandedCard.classList.remove('expanded');
    previouslyExpandedCard = null;
  }

  if (previouslyExpandedSection) {
    previouslyExpandedSection.body.classList.add('collapsed');
    previouslyExpandedSection.header?.setAttribute('aria-expanded', 'false');
    previouslyExpandedSection = null;
  }
}

function switchToTab(tabName) {
  document.querySelector(`[data-tab="${tabName}"]`)?.click();
}

function handleTutorialComplete(completionModal) {
  cleanupTutorialStep();
  
  // If completion modal data is provided, show it
  if (completionModal) {
    showTutorialModal({ ...completionModal, isComplete: true });
  } else {
    closeTutorialModal();
    switchToTab('features');
  }
}

function handleTutorialExit() {
  cleanupTutorialStep();
  closeTutorialModal();
  document.getElementById('tutorial-help-btn')?.focus();
}

// ============================================
// UTILITIES
// ============================================

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function notifyContentScript(type, data = {}) {
  popupExtension.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (tab?.id && tab.url?.includes('aidungeon.com')) {
      popupExtension.tabs.sendMessage(tab.id, { type, ...data }).catch(() => {});
    }
  });
}

function sendToActiveAIDungeon(type, data = {}) {
  return new Promise((resolve, reject) => {
    popupExtension.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (!tab?.id || !tab.url?.includes('aidungeon.com')) {
        reject(new Error('AI Dungeon tab is not active'));
        return;
      }

      popupExtension.tabs.sendMessage(tab.id, { type, ...data }, (response) => {
        const lastError = popupExtension.runtime.lastError;
        if (lastError) {
          reject(new Error(lastError.message));
          return;
        }
        resolve(response);
      });
    });
  });
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('fade-out');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// Setup profile links
document.querySelectorAll('.feature-credit a').forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    popupExtension.tabs.create({ url: link.href });
  });
});
