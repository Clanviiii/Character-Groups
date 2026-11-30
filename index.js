(() => {
    'use strict';

    const MODULE_KEY = 'character_groups_ui';
    const TOOLBAR_ID = 'cg-extension-toolbar';
    const SETTINGS_ID = 'cg-extension-settings';
    const LIST_ID = 'rm_print_characters_block';
    const UNGROUPED_ID = '__ungrouped__';
    const NATIVE_MENU_ID = 'cg-native-menu';
    const EXTENSION_FOLDER = 'Character-Groups';
    const REMOTE_MANIFEST = 'https://raw.githubusercontent.com/Clanviiii/Character-Groups/main/manifest.json';

    let context;
    let settings;
    let rendering = false;
    let nativePositions = [];

    const defaults = () => ({ groups: [], assignments: {}, moveMode: false, ungroupedCollapsed: false, pluginEnabled: true });

    function loadSettings() {
        const all = context.extensionSettings;
        if (!all[MODULE_KEY]) {
            all[MODULE_KEY] = defaults();
            context.saveSettingsDebounced?.();
        }
        const value = all[MODULE_KEY];
        if (!Array.isArray(value.groups)) value.groups = [];
        if (!value.assignments || typeof value.assignments !== 'object') value.assignments = {};
        if (typeof value.moveMode !== 'boolean') value.moveMode = false;
        if (typeof value.ungroupedCollapsed !== 'boolean') value.ungroupedCollapsed = false;
        if (typeof value.pluginEnabled !== 'boolean') value.pluginEnabled = true;
        return value;
    }

    function save() {
        context.saveSettingsDebounced?.();
    }

    function getList() {
        return document.getElementById(LIST_ID);
    }

    function cardKey(card) {
        const index = Number(card.dataset.chid);
        const character = Number.isInteger(index) ? context.characters?.[index] : null;
        if (character?.avatar && character.avatar !== 'none') {
            return `avatar:${character.avatar}`;
        }
        const title = card.querySelector('.avatar')?.getAttribute('title') || '';
        const match = title.match(/File:\s*(.+)$/m);
        if (match?.[1]) return `avatar:${match[1].trim()}`;
        const name = card.querySelector('.ch_name')?.textContent?.trim();
        return name ? `name:${name}` : `dom:${card.id || 'unknown'}`;
    }

    function currentGroup(card) {
        return settings.assignments[cardKey(card)] || UNGROUPED_ID;
    }

    function button(text, className, title, action) {
        const element = document.createElement('button');
        element.type = 'button';
        element.className = className;
        element.textContent = text;
        element.title = title;
        element.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            action();
        });
        return element;
    }

    function createNativeMenu(list) {
        let menu = document.getElementById(NATIVE_MENU_ID);
        if (menu) return menu;
        const panel = document.getElementById('rm_characters_block');
        const anchor = document.getElementById('CharListButtonAndHotSwaps');
        if (!panel || !anchor) return null;

        const fixedTop = panel.querySelector('#charListFixedTop');
        const pagination = panel.querySelector('#rm_print_characters_pagination');
        const hotSwap = anchor.querySelector('#HotSwapWrapper');
        if (!fixedTop && !pagination) return null;

        nativePositions = [fixedTop, pagination].filter(Boolean).map(node => ({
            node, parent: node.parentNode, next: node.nextSibling
        }));
        if (hotSwap) hotSwap.classList.add('cg-hot-swaps-disabled');

        menu = document.createElement('div');
        menu.id = NATIVE_MENU_ID;
        menu.className = 'cg-native-menu';

        // Place the trigger beside the native pin control, sharing its exact parent layout.
        const pin = document.getElementById('rm_button_panel_pin_div');
        const triggerParent = pin?.parentElement || anchor;
        triggerParent.classList.add('cg-native-trigger-row');
        const toggle = document.createElement('div');
        toggle.className = 'fa-solid fa-layer-group right_menu_button interactable cg-native-menu-toggle';
        toggle.title = '展开/收起角色操作与分组菜单';
        toggle.setAttribute('aria-label', toggle.title);
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('tabindex', '0');
        toggle.setAttribute('role', 'button');

        const content = document.createElement('div');
        content.id = 'cg-native-menu-popup';
        content.className = 'cg-native-content';
        content.hidden = true;

        const switchPanel = event => {
            event?.preventDefault();
            event?.stopPropagation();
            content.hidden = !content.hidden;
            toggle.setAttribute('aria-expanded', String(!content.hidden));
            toggle.classList.toggle('cg-active', !content.hidden);
        };
        toggle.addEventListener('click', switchPanel);
        toggle.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') switchPanel(event);
        });

        // Keep the collapsible area inside the character-management panel.
        // This prevents clicks in the menu from being treated as outside clicks
        // by the right drawer and avoids a floating overlay.
        if (pagination) content.append(pagination);
        if (fixedTop) content.append(fixedTop);
        panel.insertBefore(content, panel.firstChild);

        // The wrapper uses display:contents, so the icon itself participates in
        // the same flex layout as the native lock/unlock control.
        menu.append(toggle);
        if (pin?.parentElement === triggerParent) pin.insertAdjacentElement('afterend', menu);
        else triggerParent.append(menu);
        return menu;
    }

    function restoreNativeMenu() {
        const menu = document.getElementById(NATIVE_MENU_ID);
        for (const item of nativePositions) {
            if (!item.node || !item.parent) continue;
            if (item.next && item.next.parentNode === item.parent) item.parent.insertBefore(item.node, item.next);
            else item.parent.append(item.node);
        }
        nativePositions = [];
        document.querySelector('#HotSwapWrapper')?.classList.remove('cg-hot-swaps-disabled');
        document.querySelector('#CharListButtonAndHotSwaps .cg-native-trigger-row')?.classList.remove('cg-native-trigger-row');
        menu?.remove();
        document.querySelector('#cg-native-menu-popup')?.remove();
        document.querySelector('#cg-native-menu .cg-native-content')?.remove();
        document.getElementById(TOOLBAR_ID)?.remove();
    }

    function toggleMoveMode() {
        settings.moveMode = !settings.moveMode;
        save();
        const toggle = document.getElementById('cg-move-toggle');
        if (toggle) {
            toggle.classList.toggle('cg-active', settings.moveMode);
            toggle.title = settings.moveMode ? '关闭角色移动模式' : '开启角色移动模式';
            toggle.setAttribute('aria-label', toggle.title);
        }
        render();
    }


    function togglePluginEnabled(enabled) {
        settings.pluginEnabled = typeof enabled === 'boolean' ? enabled : !settings.pluginEnabled;
        save();
        syncExtensionSettings();
        if (!settings.pluginEnabled) {
            restoreNativeMenu();
            render();
        } else {
            onCharacterPageLoaded();
        }
    }

    function syncExtensionSettings() {
        const input = document.querySelector('#cg-plugin-enabled');
        const state = document.querySelector('#cg-plugin-state');
        if (input) input.checked = settings.pluginEnabled;
        if (state) state.textContent = settings.pluginEnabled ? '已启用' : '已停用';
    }

    function createExtensionSettings() {
        const host = document.querySelector('#extensions_settings') || document.querySelector('#extensions_settings2');
        if (!host || document.getElementById(SETTINGS_ID)) return;

        const drawer = document.createElement('div');
        drawer.id = SETTINGS_ID;
        drawer.className = 'extension_container inline-drawer';
        drawer.innerHTML = `
            <div class="inline-drawer-toggle inline-drawer-header">
                <b>[qianyiii]角色分组</b>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down"></div>
            </div>
            <div class="inline-drawer-content">
                <div class="flex-container alignitemscenter justifyspacebetween">
                    <label for="cg-plugin-enabled">启用角色分组</label>
                    <input id="cg-plugin-enabled" type="checkbox" class="checkbox">
                </div>
                <div class="flex-container alignitemscenter justifyspacebetween">
                    <small id="cg-plugin-state" class="notes">已启用</small>
                    <button id="cg-check-updates" class="menu_button">检查更新</button>
                </div>
                <small class="notes">分组数据保存在酒馆扩展设置中，不修改角色卡文件。</small>
            </div>`;
        const header = drawer.querySelector('.inline-drawer-toggle');
        const body = drawer.querySelector('.inline-drawer-content');
        body.hidden = true;
        header.addEventListener('click', () => {
            body.hidden = !body.hidden;
            drawer.querySelector('.inline-drawer-icon').classList.toggle('fa-circle-chevron-down', body.hidden);
            drawer.querySelector('.inline-drawer-icon').classList.toggle('fa-circle-chevron-up', !body.hidden);
        });
        drawer.querySelector('#cg-plugin-enabled').addEventListener('change', event => togglePluginEnabled(event.target.checked));
        drawer.querySelector('#cg-check-updates').addEventListener('click', checkForUpdates);
        host.append(drawer);
        syncExtensionSettings();
    }

    async function checkForUpdates() {
        try {
            const response = await fetch(REMOTE_MANIFEST, { cache: 'no-store' });
            if (!response.ok) throw new Error('GitHub HTTP ' + response.status);
            const remote = await response.json();
            const current = '0.3.13';
            const parse = value => String(value || '0').split('.').map(Number);
            const a = parse(remote.version), b = parse(current);
            let newer = false;
            for (let i = 0; i < Math.max(a.length, b.length); i++) {
                if ((a[i] || 0) > (b[i] || 0)) { newer = true; break; }
                if ((a[i] || 0) < (b[i] || 0)) break;
            }
            if (!newer) {
                window.alert('当前已是最新版本（' + current + '）。');
                return;
            }
            if (!window.confirm('发现新版本 ' + remote.version + '，当前版本 ' + current + '。现在更新吗？')) return;
            // Detect whether the extension was installed for this user or for all users.
            const discoverResponse = await fetch('/api/extensions/discover', { cache: 'no-store' });
            if (!discoverResponse.ok) throw new Error('无法读取酒馆扩展安装列表（HTTP ' + discoverResponse.status + '）。');
            const installedExtensions = await discoverResponse.json();
            const extensionEntry = installedExtensions.find(item =>
                item.name === 'third-party/' + EXTENSION_FOLDER &&
                (item.type === 'local' || item.type === 'global')
            );
            if (!extensionEntry) {
                throw new Error('酒馆扩展列表中没有找到 ' + EXTENSION_FOLDER + '。请确认扩展仍已安装，或通过扩展管理器重新安装。');
            }

            const isGlobal = extensionEntry.type === 'global';
            const scriptModule = await import('/script.js');
            const updateResponse = await fetch('/api/extensions/update', {
                method: 'POST',
                headers: { ...scriptModule.getRequestHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ extensionName: EXTENSION_FOLDER, global: isGlobal })
            });
            if (!updateResponse.ok) {
                const detail = await updateResponse.text();
                throw new Error('酒馆更新接口返回 HTTP ' + updateResponse.status + '：' + (detail || updateResponse.statusText));
            }
            const result = await updateResponse.json();
            window.alert(result.isUpToDate ? '扩展已经是最新版本。' : '更新完成，页面即将刷新。');
            if (!result.isUpToDate) window.location.reload();
        } catch (error) {
            console.error('[Character Groups] Update check failed:', error);
            window.alert('检查更新失败：' + error.message);
        }
    }

    function createToolbar(list) {
        const menu = document.getElementById(NATIVE_MENU_ID);
        if (!menu) return null;
        let toolbar = document.getElementById(TOOLBAR_ID);
        if (toolbar) return toolbar;

        toolbar = document.createElement('div');
        toolbar.id = TOOLBAR_ID;
        toolbar.className = 'flex-container alignitemscenter cg-group-toolbar';

        const bar = document.getElementById('rm_button_bar');
        if (!bar) return null;

        const sort = bar.querySelector('#character_sort_order');
        const search = bar.querySelector('#rm_button_search');
        const makeIcon = (icon, title, action, id = '') => {
            const control = button('', 'menu_button cg-icon-button', title, action);
            const glyph = document.createElement('i');
            glyph.className = icon;
            control.append(glyph);
            control.setAttribute('aria-label', title);
            control.setAttribute('role', 'button');
            if (id) control.id = id;
            return control;
        };

        toolbar.classList.add('cg-icon-toolbar');
        toolbar.setAttribute('aria-label', '分组管理');
        toolbar.append(
            makeIcon('fa-solid fa-folder-plus', '新建分组', createGroup),
            makeIcon('fa-solid fa-angles-down', '展开全部分组', () => collapseAll(false)),
            makeIcon('fa-solid fa-angles-up', '折叠全部分组', () => collapseAll(true)),
            makeIcon(settings.moveMode ? 'fa-solid fa-folder-open' : 'fa-solid fa-folder',
                settings.moveMode ? '关闭角色移动模式' : '开启角色移动模式', toggleMoveMode, 'cg-move-toggle')
        );
        const moveToggle = toolbar.querySelector('#cg-move-toggle');
        moveToggle.classList.toggle('cg-active', settings.moveMode);
        if (sort) bar.insertBefore(toolbar, search || sort.nextSibling);
        else bar.append(toolbar);
        return toolbar;
    }

    function createGroup() {
        const input = window.prompt('请输入分组名称：');
        if (!input?.trim()) return;
        const name = input.trim().slice(0, 40);
        if (settings.groups.some(group => group.name.toLowerCase() === name.toLowerCase())) {
            window.alert('已经存在同名分组。');
            return;
        }
        settings.groups.push({
            id: `cg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
            name,
            collapsed: false
        });
        save();
        render();
    }

    function renameGroup(id) {
        const group = settings.groups.find(item => item.id === id);
        if (!group) return;
        const input = window.prompt('修改分组名称：', group.name);
        if (!input?.trim()) return;
        group.name = input.trim().slice(0, 40);
        save();
        render();
    }

    function deleteGroup(id) {
        const group = settings.groups.find(item => item.id === id);
        if (!group) return;
        if (!window.confirm(`删除「${group.name}」分组？其中的角色会移至未分组，不会删除角色卡。`)) return;
        for (const [key, groupId] of Object.entries(settings.assignments)) {
            if (groupId === id) delete settings.assignments[key];
        }
        settings.groups = settings.groups.filter(item => item.id !== id);
        save();
        render();
    }

    function collapseAll(value) {
        settings.groups.forEach(group => { group.collapsed = value; });
        save();
        render();
    }

    function moveGroup(id, direction) {
        const index = settings.groups.findIndex(group => group.id === id);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= settings.groups.length) return;
        const [group] = settings.groups.splice(index, 1);
        settings.groups.splice(target, 0, group);
        save();
        render();
    }

    function moveCard(card, groupId) {
        const key = cardKey(card);
        if (groupId === UNGROUPED_ID) delete settings.assignments[key];
        else if (settings.groups.some(group => group.id === groupId)) settings.assignments[key] = groupId;
        save();
        render();
    }

    function makeMoveSelect(card) {
        const select = document.createElement('select');
        select.className = 'cg-move-select';
        select.setAttribute('aria-label', '移动角色到分组');

        const options = [{ id: UNGROUPED_ID, name: '未分组' }, ...settings.groups.map(group => ({
            id: group.id, name: group.name
        }))];

        for (const item of options) {
            const option = document.createElement('option');
            option.value = item.id;
            option.textContent = `移至：${item.name}`;
            select.append(option);
        }
        select.value = currentGroup(card);
        for (const eventName of ['pointerdown', 'click', 'keydown']) {
            select.addEventListener(eventName, event => event.stopPropagation());
        }
        select.addEventListener('change', event => {
            event.stopPropagation();
            moveCard(card, select.value);
        });
        return select;
    }

    function makeSection(group, cards, isUngrouped = false) {
        const section = document.createElement('section');
        section.className = 'cg-group';
        section.dataset.groupId = group.id;

        const header = document.createElement('div');
        header.className = 'cg-group-header';

        const collapsed = isUngrouped ? settings.ungroupedCollapsed : Boolean(group.collapsed);
        const toggle = button('', 'cg-toggle menu_button interactable', collapsed ? '展开分组' : '折叠分组', () => {
            if (isUngrouped) settings.ungroupedCollapsed = !settings.ungroupedCollapsed;
            else group.collapsed = !group.collapsed;
            save();
            render();
        });
        const toggleIcon = document.createElement('i');
        toggleIcon.className = collapsed ? 'fa-solid fa-chevron-right' : 'fa-solid fa-chevron-down';
        toggle.append(toggleIcon);

        const name = document.createElement('span');
        name.className = 'cg-group-name';
        name.textContent = group.name;

        const count = document.createElement('span');
        count.className = 'cg-group-count';
        count.textContent = String(cards.length);

        const spacer = document.createElement('span');
        spacer.className = 'cg-spacer';
        header.append(toggle, name, count, spacer);

        if (!isUngrouped) {
            const index = settings.groups.findIndex(item => item.id === group.id);
            const up = button('', 'cg-mini-button menu_button interactable', '分组上移', () => moveGroup(group.id, -1));
            up.innerHTML = '<i class="fa-solid fa-arrow-up"></i>';
            up.disabled = index <= 0;
            const down = button('', 'cg-mini-button menu_button interactable', '分组下移', () => moveGroup(group.id, 1));
            down.innerHTML = '<i class="fa-solid fa-arrow-down"></i>';
            down.disabled = index >= settings.groups.length - 1;
            const rename = button('', 'cg-mini-button menu_button interactable', '重命名分组', () => renameGroup(group.id));
            rename.innerHTML = '<i class="fa-solid fa-pen"></i>';
            const remove = button('', 'cg-mini-button menu_button interactable cg-danger', '删除分组', () => deleteGroup(group.id));
            remove.innerHTML = '<i class="fa-solid fa-trash"></i>';
            header.append(up, down, rename, remove);
        }

        const content = document.createElement('div');
        content.className = 'cg-group-content';
        content.hidden = collapsed;

        for (const card of cards) {
            card.querySelector('.cg-move-select')?.remove();
            const cardContainer = card.querySelector('.character_select_container');
            if (settings.moveMode && cardContainer) cardContainer.append(makeMoveSelect(card));
            content.append(card);
        }

        section.append(header, content);
        return section;
    }

    function render() {
        if (rendering) return;
        const list = getList();
        if (!list || !context) return;

        // Supports both freshly printed native cards and cards already inside our groups.
        const cards = Array.from(list.querySelectorAll('.character_select')).filter(card => card.closest('#' + LIST_ID) === list);
        if (!cards.length) return;

        rendering = true;
        try {
            const otherItems = Array.from(list.children).filter(child =>
                !child.classList.contains('character_select') && !child.classList.contains('cg-group')
            );

            if (!settings.pluginEnabled) {
                for (const card of cards) card.querySelector('.cg-move-select')?.remove();
                list.replaceChildren(...cards, ...otherItems);
                return;
            }

            const buckets = new Map(settings.groups.map(group => [group.id, []]));
            buckets.set(UNGROUPED_ID, []);

            for (const card of cards) {
                const id = currentGroup(card);
                (buckets.get(id) || buckets.get(UNGROUPED_ID)).push(card);
            }

            list.replaceChildren();

            for (const group of settings.groups) {
                const groupCards = buckets.get(group.id) || [];
                if (groupCards.length) list.append(makeSection(group, groupCards));
            }

            const ungrouped = buckets.get(UNGROUPED_ID) || [];
            if (ungrouped.length) {
                list.append(makeSection({ id: UNGROUPED_ID, name: '未分组', collapsed: settings.ungroupedCollapsed }, ungrouped, true));
            }

            // Keep native non-character entries (e.g. folder/back-navigation blocks).
            for (const item of otherItems) list.append(item);
        } finally {
            rendering = false;
        }
    }

    function setCharacterListHeaderState(isListView) {
        // The native selected-character name belongs to the chat/editor header.
        // Hide only that name while the character-management list is active.
        document.getElementById('rm_PinAndTabs')?.classList.toggle('cg-character-list-view', isListView);
    }

    function onCharacterPageLoaded() {
        setCharacterListHeaderState(true);
        createExtensionSettings();
        const list = getList();
        if (!list) return;
        if (!settings.pluginEnabled) {
            restoreNativeMenu();
            render();
            return;
        }
        createNativeMenu(list);
        createToolbar(list);
        render();
    }

    function init() {
        if (!window.SillyTavern?.getContext) {
            console.warn('[Character Groups] SillyTavern.getContext() unavailable.');
            return;
        }

        context = window.SillyTavern.getContext();
        settings = loadSettings();

        const eventSource = context.eventSource;
        const types = context.eventTypes || context.event_types || {};
        const eventName = types.CHARACTER_PAGE_LOADED || 'character_page_loaded';
        const editorOpenedEvent = types.CHARACTER_EDITOR_OPENED || 'character_editor_opened';

        if (eventSource?.on) {
            eventSource.on(eventName, onCharacterPageLoaded);
            eventSource.on(editorOpenedEvent, () => setCharacterListHeaderState(false));
        } else {
            console.warn('[Character Groups] Event API unavailable; the extension will only try the initial page.');
        }

        createExtensionSettings();
        requestAnimationFrame(() => {
            createExtensionSettings();
            onCharacterPageLoaded();
        });
        console.info('[Character Groups] 0.3.14 loaded. Character card data is not modified.');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
