// Navigator's Routines editor and activity navigation. All adventure work stays
// in NavigatorSession; this view only selects conversations and queues work.
(function () {
  'use strict';
  if (globalThis.NavigatorRoutinesView) return;
  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (label, fn) => {
    const node = element('button', 'bd-routine-button', label);
    node.type = 'button';
    node.addEventListener('click', fn);
    return node;
  };
  const ACTIVITY_STATUS_LABELS = { approval: 'Approval needed', expired: 'Approval expired', complete: 'Complete', error: 'Needs attention', stopped: 'Stopped', interrupted: 'Interrupted', running: 'Working' };

  class NavigatorRoutinesView {
    constructor(feature) {
      this.feature = feature;
      this.runner = feature.routines;
      this.view = 'chat';
      this.listTab = 'rules';
      this.renderVersion = 0;
      this.rulesRenderVersion = 0;
      this.fileRequests = new Map();
      this.nav = feature.drawer.querySelector('.bd-navigator-primary-nav');
      if (!this.nav) throw new Error('Navigator view navigation could not be initialized. Reload the page and try again.');
      const views = [
        ['chat', 'Chat', 'icon-message-square'],
        ['routines', 'Routines', 'icon-bot']
      ];
      for (const [view, label, icon] of views) {
        const tab = button('', () => this.show(view));
        tab.dataset.view = view;
        const glyph = element('span', icon);
        glyph.setAttribute('aria-hidden', 'true');
        tab.append(glyph, element('span', 'bd-routine-view-label', label));
        this.nav.append(tab);
      }
      this.panel = element('section', 'bd-routine-panel');
      this.panel.hidden = true;
      feature.transcriptEl.before(this.panel);
      this.threadLabel = element('div', 'bd-routine-thread-label');
      this.threadLabel.hidden = true;
      feature.transcriptEl.before(this.threadLabel);
      this.status = element('div', 'bd-routine-status');
      this.status.setAttribute('role', 'group');
      this.status.setAttribute('aria-label', 'Navigator activity');
      this.status.hidden = true;
      this.workButton = button('', () => this.openActiveWork());
      this.workButton.classList.add('bd-routine-work-button');
      const workDot = element('span', 'bd-navigator-work-dot');
      workDot.setAttribute('aria-hidden', 'true');
      this.workLabel = element('span', 'bd-routine-work-label');
      this.workButton.append(workDot, this.workLabel);
      this.stopButton = button('Stop', () => this.runner.stop());
      this.stopButton.setAttribute('aria-label', 'Stop Navigator work');
      this.waitingButton = button('', () => this.cancelWaiting());
      this.status.append(this.workButton, this.stopButton, this.waitingButton);
      this.nav.parentElement.after(this.status);
      this.notice = element('div', 'bd-routine-notice');
      this.notice.setAttribute('role', 'status');
      this.notice.hidden = true;
      document.body.append(this.notice);
      this.nativeCallback = (requestId, result) => {
        const pending = this.fileRequests.get(requestId);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.fileRequests.delete(requestId);
        if (result?.error) pending.reject(new Error(result.error));
        else pending.resolve(result?.cancelled ? null : result?.text ?? '');
      };
      if (globalThis.BetterDungeonPlatform?.has('nativeBridge')) globalThis.__bdRoutineFileResult = this.nativeCallback;
      this.show('chat');
    }

    owns(node) { return this.status.contains(node) || this.notice.contains(node); }

    async show(view, routineId = null, runId = null) {
      const version = ++this.renderVersion;
      this.view = view;
      this.editing = false;
      const feature = this.feature;
      feature.setInspectorOpen(false, { focus: false });
      feature.setSettingsOpen(false, { focus: false });
      this.panel.replaceChildren();
      this.panel.hidden = view !== 'routines';
      feature.drawer.dataset.routineView = view;
      feature.transcriptEl.hidden = this.panel.hidden === false;
      feature.composerEl.hidden = this.panel.hidden === false;
      feature.inspectionToggle.disabled = !this.panel.hidden;
      feature.settingsToggle.disabled = !this.panel.hidden;
      this.threadLabel.hidden = view !== 'thread';
      for (const tab of this.nav.children) {
        tab.setAttribute('aria-current', String(tab.dataset.view === (view === 'thread' ? 'routines' : view)));
      }
      try {
        if (view === 'chat') feature.selectSession(feature.chatSession);
        else if (view === 'routines') {
          if (this.listTab === 'activity') await this.renderActivity(version);
          else await this.renderRules();
        }
        else if (view === 'thread') {
          const session = await this.runner.sessionFor(routineId);
          if (version !== this.renderVersion) return;
          if (!session.isBusy) await session.refreshStoredConversation();
          if (version !== this.renderVersion) return;
          feature.selectSession(session);
          const name = this.runner.rules.find(rule => rule.id === routineId)?.name || 'Routine history';
          this.threadLabel.replaceChildren(button('← Activity', () => { this.listTab = 'activity'; this.show('routines'); }), element('span', '', name));
          if (runId) {
            const message = session.getMessages().find(item => item.runId === runId);
            feature.messageNodes.get(message?.id)?.node.scrollIntoView({ block: 'start' });
          }
        }
      } catch (error) { this.error(error); }
      feature.updateComposerState();
    }

    error(error) {
      const node = element('p', 'bd-routine-error', error?.message || 'Routines could not complete that action.');
      node.setAttribute('role', 'alert');
      this.panel.querySelector('.bd-routine-error')?.remove();
      this.panel.prepend(node);
    }

    async act(operation) {
      try { await operation(); } catch (error) { this.error(error); }
    }

    renderListSwitch() {
      const group = element('div', 'bd-routine-scope-toggle bd-routine-list-switch');
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-label', 'Routines or Activity');
      for (const [value, text] of [['rules', 'Routines'], ['activity', 'Activity']]) {
        const option = element('label', 'bd-routine-scope-option');
        const input = element('input');
        input.type = 'radio';
        input.name = 'bd-routine-list';
        input.value = value;
        input.checked = this.listTab === value;
        input.addEventListener('change', () => {
          if (!input.checked || this.listTab === value) return;
          this.listTab = value;
          void this.show('routines');
        });
        option.append(input, element('span', 'bd-routine-scope-segment', text));
        group.append(option);
      }
      return group;
    }

    async renderRules() {
      const version = ++this.rulesRenderVersion;
      let activity = this.runner.activity;
      try { activity = await this.runner.readActivity(); } catch { /* The in-memory activity still shows the latest known runs. */ }
      if (version !== this.rulesRenderVersion || this.view !== 'routines' || this.listTab !== 'rules' || this.editing) return;
      this.panel.replaceChildren();
      this.panel.append(this.renderListSwitch());
      this.panel.append(element('p', 'bd-routine-hint', 'Routines are standing instructions for Navigator. Enabled Routines run on their own every few actions while you play.'));
      const setup = button('Set up a Routine in Chat', () => {
        void this.show('chat').then(() => this.feature.handleQuickAction('Help me set up a Routine. Ask me what I want it to do and how often it should run, then propose one for me to approve.'));
      });
      setup.classList.add('bd-routine-setup-cta');
      this.panel.append(setup);
      const changeMode = this.feature.session?.getSettings?.()?.changeMode;
      if (changeMode === 'none') this.panel.append(element('p', 'bd-routine-hint', 'Navigator is set to No changes: Routines can review, not edit. Change it in Settings.'));
      else if (changeMode === 'proposed') this.panel.append(element('p', 'bd-routine-hint', 'Routine changes will ask for approval first (see Settings).'));
      const actions = element('div', 'bd-routine-actions');
      actions.append(button('New Routine', () => this.editor()), button('Import', () => this.act(() => this.importFile())), button('Export', () => this.act(() => this.exportFile())));
      this.panel.append(actions);
      if (this.runner.error) this.panel.append(element('p', 'bd-routine-error', this.runner.error));
      if (!this.runner.rules.length) this.panel.append(element('p', 'bd-routine-hint', 'Create a Routine with instructions for Navigator.'));
      for (const rule of this.runner.rules) {
        const card = element('article', 'bd-routine-card');
        const row = element('div', 'bd-routine-row');
        const label = element('label', 'bd-routine-toggle');
        const input = element('input');
        input.type = 'checkbox';
        input.checked = this.runner.isEnabled(rule);
        input.setAttribute('aria-label', `Enable ${rule.name}`);
        input.addEventListener('change', () => this.act(async () => {
          input.disabled = true;
          try { await this.runner.setRuleEnabled(rule, input.checked); this.renderRules(); }
          finally { input.disabled = false; }
        }));
        label.append(input, element('strong', '', rule.name));
        const runNow = button('Run now', () => {
          try { this.runner.requestRun(rule.id); } catch (error) { this.error(error); }
        });
        runNow.classList.add('bd-routine-run-now');
        row.append(label, runNow, button('Edit', () => this.editor(rule)));
        card.append(row, element('p', 'bd-routine-hint', `Every ${rule.interval} action${rule.interval === 1 ? '' : 's'}`));
        const pulse = [];
        const lastRun = activity.find(record => record.routineId === rule.id);
        if (lastRun) {
          pulse.push(lastRun.milestone ? `Last run at action ${lastRun.milestone}` : 'Last run · Requested');
          if (lastRun.applied) pulse.push(`${lastRun.applied} change${lastRun.applied === 1 ? '' : 's'}`);
        }
        const schedule = this.runner.scheduleInfo(rule);
        if (schedule) pulse.push(`Next at action ${schedule.nextAt}`);
        if (pulse.length) card.append(element('p', 'bd-routine-hint', pulse.join(' · ')));
        if (rule.interval <= 2) card.append(element('p', 'bd-routine-hint', 'Frequent runs can use substantial provider quota or paid usage.'));
        card.append(element('p', 'bd-routine-preview', rule.summary || rule.instruction));
        this.panel.append(card);
      }
      const scope = element('fieldset', 'bd-routine-scope');
      scope.append(element('legend', 'bd-navigator-sr-only', 'On/off applies to'));
      const heading = element('div', 'bd-routine-scope-heading');
      heading.append(
        element('span', '', 'On/off applies to'),
        element('span', 'bd-routine-scope-value', this.runner.overrideMode ? 'This adventure' : 'Every adventure')
      );
      scope.append(heading);
      const group = element('div', 'bd-routine-scope-toggle');
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-label', 'Which adventures the on/off switches apply to');
      for (const [value, text, title] of [
        ['shared', 'Every adventure', 'Share the on/off switches across every adventure on this device'],
        ['adventure', 'This adventure', 'Give only this adventure its own on/off switches']
      ]) {
        const option = element('label', 'bd-routine-scope-option');
        option.title = title;
        const input = element('input');
        input.type = 'radio';
        input.name = 'bd-routine-scope';
        input.value = value;
        input.checked = (value === 'adventure') === (this.runner.overrideMode === true);
        input.addEventListener('change', () => {
          if (!input.checked) return;
          this.act(async () => {
            input.disabled = true;
            try { await this.runner.setAdventureSwitches(value === 'adventure'); this.renderRules(); }
            finally { input.disabled = false; }
          });
        });
        option.append(input, element('span', 'bd-routine-scope-segment', text));
        group.append(option);
      }
      scope.append(group, element('p', 'bd-routine-hint', this.runner.overrideMode
        ? 'This adventure has its own switches. Names, instructions, and intervals stay shared.'
        : 'On/off applies in every adventure on this device.'));
      this.panel.append(scope);
    }

    editor(existing = null) {
      this.editing = true;
      this.panel.replaceChildren();
      const rule = existing || { id: NavigatorRoutines.createId(), name: '', instruction: '', interval: 5, enabled: false };
      this.panel.append(element('h3', '', existing ? 'Edit Routine' : 'New Routine'));
      const field = (label, tag, value, maxLength) => {
        const wrapper = element('label', 'bd-routine-field');
        const input = element(tag);
        input.value = value;
        if (maxLength) input.maxLength = maxLength;
        wrapper.append(element('span', '', label), input);
        this.panel.append(wrapper);
        return input;
      };
      const name = field('Name', 'input', rule.name, 80);
      this.panel.append(element('p', 'bd-routine-hint', 'What should Navigator check, what may it change, and when should it leave things alone?'));
      const instruction = field('Instructions for Navigator', 'textarea', rule.instruction, 7000);
      instruction.rows = 8;
      instruction.placeholder = 'Review the recent story and the Story Cards. Read what exists before changing anything. Update only what has clearly changed, and skip when nothing needs it. Report briefly what changed.';
      const intervalField = element('label', 'bd-routine-field');
      const intervalLabel = element('span', '', 'Run every');
      const intervalWrap = element('span', 'bd-routine-interval');
      const interval = element('input');
      interval.value = rule.interval;
      interval.type = 'number'; interval.min = '1'; interval.max = '100'; interval.step = '1';
      interval.setAttribute('aria-label', 'Run every number of actions');
      intervalWrap.append(interval, element('span', '', 'actions'));
      intervalField.append(intervalLabel, intervalWrap);
      this.panel.append(intervalField);
      this.panel.append(element('p', 'bd-routine-hint', 'Counts every story entry, yours and the AI\'s, including Continue and Retry. No catch-up for time away: enabling starts counting from now.'));
      const enabled = element('input'); enabled.type = 'checkbox';
      enabled.checked = existing ? this.runner.isEnabled(rule) : rule.enabled;
      const toggle = element('label', 'bd-routine-toggle');
      toggle.append(enabled, element('span', '', this.runner.overrideMode ? 'Enabled in this adventure' : 'Enabled'));
      this.panel.append(toggle);
      const warning = element('p', 'bd-routine-hint', 'Frequent runs can use substantial provider quota or paid usage.');
      const updateWarning = () => { warning.hidden = Number(interval.value) > 2; };
      interval.addEventListener('input', updateWarning); updateWarning();
      this.panel.append(warning);
      const actions = element('div', 'bd-routine-actions');
      const save = button('Save Routine', () => this.act(async () => {
        save.disabled = true;
        try {
          await this.runner.saveScopedRule({ id: rule.id, name: name.value, instruction: instruction.value, interval: Number(interval.value), enabled: enabled.checked });
          this.show('routines');
        } finally { save.disabled = false; }
      }));
      actions.append(save, button('Cancel', () => this.show('routines')));
      if (existing) actions.append(button('Delete', () => this.act(async () => {
        const confirmed = await this.feature.showConfirmation({ title: 'Delete Routine?', message: 'Remove this Routine from every adventure on this device? Past activity is retained. A current run will finish.', confirmLabel: 'Delete Routine', danger: true });
        if (confirmed) { await this.runner.removeRule(rule.id); this.show('routines'); }
      })));
      this.panel.append(actions);
      name.focus();
    }

    async renderActivity(version = this.renderVersion) {
      const activity = await this.runner.readActivity();
      if (this.view !== 'routines' || this.listTab !== 'activity' || version !== this.renderVersion) return;
      this.panel.replaceChildren();
      this.panel.append(this.renderListSwitch());
      this.panel.append(element('p', 'bd-routine-hint', 'Routine activity for this adventure. Open a run to review its changes or reply in that Routine’s conversation. History is kept locally and older entries are trimmed.'));
      if (!activity.length) this.panel.append(element('p', '', 'No Routine runs yet.'));
      for (const record of activity) {
        const card = element('article', 'bd-routine-card');
        const row = element('div', 'bd-routine-row');
        row.append(element('strong', '', record.name), button('Open', () => this.show('thread', record.routineId, record.id)));
        card.append(row, element('p', 'bd-routine-hint', `${ACTIVITY_STATUS_LABELS[record.status] || record.status} · ${record.kind === 'requested' ? 'Requested in Chat' : record.milestone ? `Scheduled · action ${record.milestone}` : 'Follow-up reply'} · ${new Date(record.startedAt).toLocaleString()}`));
        if (record.applied) card.append(element('p', 'bd-routine-hint', `${record.applied} change${record.applied === 1 ? '' : 's'} applied`));
        if (record.summary) card.append(element('p', 'bd-routine-preview', record.summary));
        if (record.status === 'expired') card.append(element('p', 'bd-routine-hint', 'The page reloaded before review. Open the conversation and ask Navigator for a fresh proposal.'));
        this.panel.append(card);
      }
    }

    async openActivity(record = null) {
      if (!record?.routineId) this.listTab = 'activity';
      await this.show(record?.routineId ? 'thread' : 'routines', record?.routineId, record?.id);
      if (!this.destroyed) this.feature.openDrawer();
    }

    openActiveWork() {
      const active = this.runner.active;
      if (!active) return;
      const routineId = active.session?.routineId || active.ruleId;
      if (routineId) return this.openActivity(active.record || { routineId });
      return this.openChat();
    }

    cancelWaiting() {
      const waiting = this.runner.cancelWaiting().find(task => task.text && task.session === this.feature.session);
      if (waiting && !this.feature.inputEl.value) {
        this.feature.inputEl.value = waiting.text;
        this.feature.autosizeInput();
        this.feature.updateComposerState();
      }
    }

    changed(notice) {
      if (this.destroyed) return;
      const active = this.runner.active;
      const waiting = this.runner.manual.length > 0;
      this.status.hidden = !active && !waiting;
      this.workButton.hidden = this.stopButton.hidden = !active;
      this.waitingButton.hidden = !waiting;
      if (active) {
        const routineId = active.session?.routineId || active.ruleId;
        const name = active.record?.name || this.runner.rules.find(rule => rule.id === routineId)?.name || 'Chat';
        const label = 'Working · ' + name;
        if (this.workLabel.textContent !== label) this.workLabel.textContent = label;
        this.workButton.title = label;
      }
      if (waiting) {
        const label = this.runner.manual.some(task => task.kind === 'manual')
          ? 'Cancel queued message' : 'Cancel queued Routine';
        if (this.waitingButton.textContent !== label) this.waitingButton.textContent = label;
      }
      if (notice?.record) {
        const record = notice.record;
        const result = record.status === 'error' ? 'needs attention' : record.pending ? 'approval needed' : `${record.applied} change${record.applied === 1 ? '' : 's'} applied`;
        this.notice.replaceChildren(button(`${record.name}: ${result}`, () => record.routineId ? this.openActivity(record) : this.openChat()), button('Dismiss', () => { this.notice.hidden = true; }));
        this.notice.hidden = false;
        clearTimeout(this.noticeTimer);
        this.noticeTimer = setTimeout(() => { this.notice.hidden = true; }, 10000);
      }
      // Avoid replacing editor inputs while storage or streaming events arrive.
      if (this.view === 'routines' && !this.editing) {
        if (this.listTab === 'activity') void this.renderActivity().catch(error => this.error(error));
        else this.renderRules();
      }
      this.feature.updateComposerState();
    }

    async openChat() {
      await this.show('chat');
      if (!this.destroyed) this.feature.openDrawer();
    }

    nativeFile(operation, text = '') {
      return new Promise((resolve, reject) => {
        const requestId = NavigatorRoutines.createId();
        const timer = setTimeout(() => {
          this.fileRequests.delete(requestId);
          reject(new Error('The file operation timed out. Try again.'));
        }, 300000);
        this.fileRequests.set(requestId, { resolve, reject, timer });
        try {
          if (operation === 'import') globalThis.BetterDungeonBridge.openRoutineFile(requestId);
          else globalThis.BetterDungeonBridge.saveRoutineFile(requestId, text);
        } catch (error) { clearTimeout(timer); this.fileRequests.delete(requestId); reject(error); }
      });
    }

    async importFile() {
      let text;
      if (globalThis.BetterDungeonPlatform?.has('nativeBridge')) text = await this.nativeFile('import');
      else text = await new Promise((resolve, reject) => {
        const input = element('input');
        input.type = 'file'; input.accept = '.json,application/json'; input.hidden = true;
        this.panel.append(input);
        input.addEventListener('cancel', () => { input.remove(); resolve(null); }, { once: true });
        input.addEventListener('change', async () => {
          try {
            const file = input.files?.[0];
            if (!file) return resolve(null);
            if (file.size > NavigatorRoutines.MAX_FILE_BYTES) throw new Error('Choose a Routine file smaller than 1 MB.');
            resolve(await file.text());
          } catch (error) { reject(error); } finally { input.remove(); }
        }, { once: true });
        input.click();
      });
      if (text === null || this.destroyed) return;
      await this.runner.importRules(text);
      await this.show('routines');
      this.panel.prepend(element('p', 'bd-routine-hint', 'Imported as new, disabled copies. Review each Routine before enabling it.'));
    }

    async exportFile() {
      const text = this.runner.exportRules();
      if (globalThis.BetterDungeonPlatform?.has('nativeBridge')) { await this.nativeFile('export', text); return; }
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const link = element('a'); link.href = url; link.download = 'BetterDungeon-Routines.json';
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    destroy() {
      this.destroyed = true;
      this.renderVersion++;
      clearTimeout(this.noticeTimer);
      for (const pending of this.fileRequests.values()) { clearTimeout(pending.timer); pending.resolve(null); }
      this.fileRequests.clear();
      if (globalThis.__bdRoutineFileResult === this.nativeCallback) delete globalThis.__bdRoutineFileResult;
      // The view buttons live in Navigator's persistent header. The drawer is
      // reused across adventure navigation, so leave the host in place.
      this.nav.replaceChildren(); this.panel.remove(); this.threadLabel.remove(); this.status.remove(); this.notice.remove();
    }
  }
  globalThis.NavigatorRoutinesView = NavigatorRoutinesView;
})();
