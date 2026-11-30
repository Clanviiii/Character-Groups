(() => {
    'use strict';

    const MODULE_KEY = 'character_groups_ui';
    const TOOLBAR_ID = 'cg-extension-toolbar';
    const LIST_ID = 'rm_print_characters_block';
    const UNGROUPED_ID = '__ungrouped__';
    const NATIVE_MENU_ID = 'cg-native-menu';
    const EXTENSION_FOLDER = 'Character-Groups';
    const REMOTE_MANIFEST = 'https://raw.githubusercontent.com/Clanviiii/Character-Groups/main/manifest.json';

    let context;
    let settings;
    let rendering = false;

    const defaults = () => ({ groups: [], assignments: {}, moveMode: false, pluginEnabled: true });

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
        if (document.getElementById(NATIVE_MENU_ID)) return;
        const panel = document.getElementById('rm_characters_block');
        if (!panel) return;
        const fixedTop = panel.querySelector('#charListFixedTop');
        const pagination = panel.querySelector('#rm_print_characters_pagination');
        if (!fixedTop && !pagination) return;

        const menu = document.createElement('div');
        menu.id = NATIVE_MENU_ID;
        menu.className = 'cg-native-menu';

        const content = document.createElement('div');
        content.className = 'cg-native-content';
        content.hidden = true;

        const toggle = button('☰ 角色工具', 'cg-native-toggle', '展开或收起角色列表工具', () => {
            content.hidden = !content.hidden;
            toggle.setAttribute('aria-expanded', String(!content.hidden));
        });
        toggle.setAttribute('aria-expanded', 'false');

        if (fixedTop) content.append(fixedTop);
        if (pagination) content.append(pagination);
        menu.append(toggle, content);
        list.parentElement?.insertBefore(menu, list);
    }

    function toggleMoveMode() {
        settings.moveMode = !settings.moveMode;
        save();
        const toggle = document.getElementById('cg-move-toggle');
        if (toggle) toggle.textContent = settings.moveMode ? '移动模式：开' : '移动模式：关';
        render();
    }


    function togglePluginEnabled() {
        settings.pluginEnabled = !settings.pluginEnabled;
        save();
        const toggle = document.getElementById('cg-plugin-toggle');
        if (toggle) toggle.textContent = settings.pluginEnabled ? '分组功能：开' : '分组功能：关';
        render();
    }

    async function checkForUpdates() {
        try {
            const response = await fetch(REMOTE_MANIFEST, { cache: 'no-store' });
            if (!response.ok) throw new Error('GitHub HTTP ' + response.status);
            const remote = await response.json();
            const current = '0.2.0';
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
            const scriptModule = await import('/scripts/script.js');
            const updateResponse = await fetch('/api/extensions/update', {
                method: 'POST',
                headers: scriptModule.getRequestHeaders(),
                body: JSON.stringify({ extensionName: EXTENSION_FOLDER, global: false })
            });
            if (!updateResponse.ok) throw new Error(await updateResponse.text() || updateResponse.statusText);
            const result = await updateResponse.json();
            window.alert(result.isUpToDate ? '扩展已经是最新版本。' : '更新完成，页面即将刷新。');
            if (!result.isUpToDate) window.location.reload();
        } catch (error) {
            console.error('[Character Groups] Update check failed:', error);
            window.alert('检查更新失败：' + error.message);
        }
    }

    function createToolbar(list) {
        let toolbar = document.getElementById(TOOLBAR_ID);
        if (toolbar) return toolbar;

        toolbar = document.createElement('div');
        toolbar.id = TOOLBAR_ID;
        toolbar.className = 'cg-toolbar';

        const label = document.createElement('strong');
        label.textContent = '角色分组';
        const manageButton = button('⚙ 管理', 'cg-button cg-manage-button', '插件开关与更新', () => {
            const menu = toolbar.querySelector('.cg-manage-menu');
            if (menu) menu.hidden = !menu.hidden;
        });

        const actions = document.createElement('div');
        actions.className = 'cg-toolbar-actions';
        actions.append(
            button('＋ 新建分组', 'cg-button cg-primary', '创建分组', createGroup),
            button('全部展开', 'cg-button', '展开全部分组', () => collapseAll(false)),
            button('全部折叠', 'cg-button', '折叠全部分组', () => collapseAll(true))
        );

        const moveToggle = button(settings.moveMode ? '移动模式：开' : '移动模式：关',
            'cg-button cg-move-toggle', '开启后显示每张角色卡的移动分组选项', toggleMoveMode);
        moveToggle.id = 'cg-move-toggle';
        actions.append(moveToggle);

        const heading = document.createElement('div');
        heading.className = 'cg-toolbar-heading';
        heading.append(label, manageButton);
        const manageMenu = document.createElement('div');
        manageMenu.className = 'cg-manage-menu';
        manageMenu.hidden = true;
        const pluginToggle = button(settings.pluginEnabled ? '分组功能：开' : '分组功能：关', 'cg-button', '关闭或恢复角色分组显示', togglePluginEnabled);
        pluginToggle.id = 'cg-plugin-toggle';
        manageMenu.append(
            pluginToggle,
            button('检查更新', 'cg-button', '检查 GitHub 是否有新版本', checkForUpdates)
        );
        const toolbarTop = document.createElement('div');
        toolbarTop.className = 'cg-toolbar-top';
        toolbarTop.append(heading, actions);
        toolbar.append(toolbarTop, manageMenu);
        list.parentElement?.insertBefore(toolbar, list);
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

        const toggle = button(group.collapsed ? '▶' : '▼', 'cg-toggle',
            group.collapsed ? '展开分组' : '折叠分组', () => {
                if (!isUngrouped) group.collapsed = !group.collapsed;
                save();
                render();
            });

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
            header.append(
                button('改名', 'cg-mini-button', '重命名分组', () => renameGroup(group.id)),
                button('删除', 'cg-mini-button cg-danger', '删除分组', () => deleteGroup(group.id))
            );
        }

        const content = document.createElement('div');
        content.className = 'cg-group-content';
        content.hidden = Boolean(group.collapsed);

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
        const cards = [
            ...Array.from(list.querySelectorAll(':scope > .character_select')),
            ...Array.from(list.querySelectorAll(':scope > .cg-group > .cg-group-content > .character_select'))
        ];
        if (!cards.length) return;

        rendering = true;
        try {
            const otherItems = Array.from(list.children).filter(child =>
                !child.classList.contains('character_select') && !child.classList.contains('cg-group')
            );

            if (!settings.pluginEnabled) {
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
                list.append(makeSection({ id: UNGROUPED_ID, name: '未分组', collapsed: false }, ungrouped, true));
            }

            // Keep native non-character entries (e.g. folder/back-navigation blocks).
            for (const item of otherItems) list.append(item);
        } finally {
            rendering = false;
        }
    }

    function onCharacterPageLoaded() {
        const list = getList();
        if (!list) return;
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

        if (eventSource?.on) {
            eventSource.on(eventName, onCharacterPageLoaded);
        } else {
            console.warn('[Character Groups] Event API unavailable; the extension will only try the initial page.');
        }

        requestAnimationFrame(onCharacterPageLoaded);
        console.info('[Character Groups] 0.2.0 loaded. Character card data is not modified.');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
