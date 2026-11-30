(() => {
    'use strict';

    const MODULE_KEY = 'character_groups_ui';
    const TOOLBAR_ID = 'cg-extension-toolbar';
    const LIST_ID = 'rm_print_characters_block';
    const UNGROUPED_ID = '__ungrouped__';

    let context;
    let settings;
    let rendering = false;

    const defaults = () => ({ groups: [], assignments: {} });

    function loadSettings() {
        const all = context.extensionSettings;
        if (!all[MODULE_KEY]) {
            all[MODULE_KEY] = defaults();
            context.saveSettingsDebounced?.();
        }
        const value = all[MODULE_KEY];
        if (!Array.isArray(value.groups)) value.groups = [];
        if (!value.assignments || typeof value.assignments !== 'object') value.assignments = {};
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

    function createToolbar(list) {
        let toolbar = document.getElementById(TOOLBAR_ID);
        if (toolbar) return toolbar;

        toolbar = document.createElement('div');
        toolbar.id = TOOLBAR_ID;
        toolbar.className = 'cg-toolbar';

        const label = document.createElement('strong');
        label.textContent = '角色分组';

        const actions = document.createElement('div');
        actions.className = 'cg-toolbar-actions';
        actions.append(
            button('＋ 新建分组', 'cg-button cg-primary', '创建分组', createGroup),
            button('全部展开', 'cg-button', '展开全部分组', () => collapseAll(false)),
            button('全部折叠', 'cg-button', '折叠全部分组', () => collapseAll(true))
        );

        toolbar.append(label, actions);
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
            if (cardContainer) cardContainer.append(makeMoveSelect(card));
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
        console.info('[Character Groups] 0.1.0 loaded. Character card data is not modified.');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
