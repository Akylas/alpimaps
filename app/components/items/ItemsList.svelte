<script context="module" lang="ts">
    import { confirm } from '@nativescript-community/ui-dialogs';
    import { CollectionView } from '@nativescript-community/ui-collectionview';
    import { VerticalPosition } from '@nativescript-community/ui-popover';
    import { AndroidActivityBackPressedEventData, Application, EventData, NavigatedData, ObservableArray, Page } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import { goBack, navigate } from '@shared/utils/svelte/ui';
    import SqlQuery from 'kiss-orm/dist/Queries/SqlQuery';
    import { onDestroy, onMount } from 'svelte';
    import { Template } from '@nativescript-community/svelte-native/components';
    import { showRoutePage } from '~/routeFeatures/page/index';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { OptionType } from '@shared/components/OptionSelect.svelte';
    import AppBar from '~/components/ui/AppBar.svelte';
    import { convertElevation, formatDistance } from '~/helpers/formatter';
    import { convertDurationSeconds, lc, onLanguageChanged } from '~/helpers/locale';
    import { onThemeChanged } from '~/helpers/theme';
    import { formatter } from '~/mapModules/ItemFormatter';
    import { getMapContext } from '~/mapModules/MapModule';
    import { type ItemMenuAction, getItemMenuHeader, getSharePage } from '~/mapModules/itemActions';
    import { Group, Item } from '~/models/Item';
    import { isServiceStarted, onServiceStarted } from '~/services/BgService.common';
    import { onBackButton, showSnack } from '~/utils/ui';
    import { hideLoading, promptForGroup, showActionMenu, showLoading } from '~/utils/ui/index.common';
    import { colors, fonts, windowInset } from '~/variables';
    import Row from '../ui/Row.svelte';
    import RoundButton from '../ui/RoundButton.svelte';
    import Segmented from '../ui/Segmented.svelte';
    import { type RowPosition, rowPosition } from '../ui/classes';
    import SelectionToolbar from '../common/SelectionToolbar.svelte';
    import { activityIcon, groupStats, matchesQuery, routeStats } from './itemsListRows';
    type MapGroup = Group;
    type CollectionGroup = MapGroup & { type: 'group'; count: number; selected?: boolean; totalTime?: number; totalDistance?: number; dplus?: number; dmin?: number };
    type CollectionItem = Item & { selected?: boolean; position?: RowPosition };
    type CollectionTabs = { type: 'tabs'; selected?: boolean; onMap?: number };
    type CollectionItemOrGroup = CollectionItem | CollectionGroup;
    type CollectionRow = CollectionItemOrGroup | CollectionTabs;

    const formats = { distance: formatDistance, duration: convertDurationSeconds, elevation: convertElevation };
    // saving a marker used to store the text 'null' as its route: those rows are markers too
    const isMarker = SqlQuery.createFromTemplateString`("route" IS NULL OR "route" = 'null')`;
    const isRoute = SqlQuery.createFromTemplateString`("route" IS NOT NULL AND "route" != 'null')`;
</script>

<script lang="ts">
    $: ({ colorCanvas, colorError } = $colors);
    $: ({ bottom: windowInsetBottom, keyboard: keyboardInset } = $windowInset);
    let page: NativeViewElementNode<Page>;
    let collectionView: NativeViewElementNode<CollectionView>;
    let items: ObservableArray<CollectionRow>;
    let groupedItems: { [k: string]: CollectionItem[] };
    let groups: { [k: string]: MapGroup };
    let itemsCount = 0;
    let query = '';
    // what the database gave for the tab: the search filters it without asking again
    let loadedItems: CollectionItem[] = [];
    let routesCount: number = null;
    let markersCount: number = null;
    function tabLabel(name: string, count: number) {
        return count === null ? name : `${name} · ${count}`;
    }
    $: tabOptions = [
        { value: 0, title: tabLabel(lc('routes'), routesCount) },
        { value: 1, title: tabLabel(lc('markers'), markersCount) }
    ];
    async function refreshCounts() {
        const database = itemsModule.itemRepository.database;
        const [routes, markers] = await Promise.all([
            database.query(SqlQuery.createFromTemplateString`SELECT COUNT(*) AS count FROM Items WHERE ${isRoute}`),
            database.query(SqlQuery.createFromTemplateString`SELECT COUNT(*) AS count FROM Items WHERE ${isMarker}`)
        ]);
        routesCount = routes[0]?.['count'] ?? 0;
        markersCount = markers[0]?.['count'] ?? 0;
        // the tabs row is a template of the list: it shows the new counts once its row is set again
        const tabsRow = items?.length ? items.getItem(0) : null;
        if (tabsRow?.type === 'tabs') {
            items.setItem(0, tabsRow);
        }
    }
    let tabIndex = 0;
    let nbSelected = 0;
    const itemsModule = getMapContext().mapModule('items');
    let needsFirstRefresh = true;
    let navigatedTo = false;
    let loading = false;

    function onNavigatedTo(args: NavigatedData) {
        DEV_LOG && console.log('onNavigatedTo', args.isBackNavigation, navigatedTo);
        if (!args.isBackNavigation && !navigatedTo) {
            navigatedTo = true;
            if (isServiceStarted()) {
                refresh();
            }
        }
    }
    onServiceStarted(() => {
        DEV_LOG && console.log('onServiceStarted', needsFirstRefresh, navigatedTo);
        if (navigatedTo && needsFirstRefresh) {
            refresh();
        }
    });

    function groupBy<T>(items: readonly T[], keyGetter: (item: T) => string) {
        const result = {};
        items.forEach((item) => {
            const key = keyGetter(item);
            result[key] = item;
        });
        return result;
    }
    function groupByArray<T>(items: T[], keyGetter: (item: T) => string[]) {
        const result = {};
        items.forEach((item) => {
            const keys = keyGetter(item) || ['none'];
            keys.forEach((key) => {
                const collection = result[key];
                if (!collection) {
                    result[key] = [item];
                } else {
                    collection.push(item);
                }
            });
        });
        return result;
    }

    function updateGroupItemData(groupItem: CollectionGroup, group?: MapGroup) {
        let totalDistance = 0;
        let totalTime = 0;
        let dplus = 0;
        let dmin = 0;
        const groupKey = groupItem.name || 'none';
        const subItems = groupedItems[groupKey];

        subItems.forEach((item: Item) => {
            const profile = item.profile;
            const itemProps = item.properties;
            const hasProfile = !!profile?.max;
            totalDistance += item.route?.totalDistance || (itemProps?.hasOwnProperty('distance') ? itemProps.distance * 1000 : 0);
            totalTime += item.route?.totalTime || 0;
            if (!hasProfile) {
                if (itemProps?.ascent > 0) {
                    dplus += itemProps.ascent;
                }
                if (itemProps?.descent > 0) {
                    dmin += itemProps.descent;
                }
            } else {
                const profile = item.profile;
                dplus += profile.dplus;
                dmin += profile.dmin;
            }
        });
        Object.assign(groupItem, { totalDistance, totalTime, dplus, dmin });
    }

    async function refresh() {
        if (loading) {
            return;
        }
        DEV_LOG && console.log('refresh');
        needsFirstRefresh = false;
        loading = true;
        // if itemslist is opened too fast the db might not be fully initialized
        itemsModule.onDbInit(async () => {
            try {
                const searchArgs = {
                    where: tabIndex === 1 ? isMarker : isRoute,
                    postfix: SqlQuery.createFromTemplateString`i
LEFT JOIN  (
   SELECT it.item_id AS id,group_concat(t.name) AS groups
   FROM   ItemsGroups it
   JOIN   Groups       t  ON t.id = it.group_id
   GROUP  BY it.item_id
   ) t USING (id)`
                };
                loadedItems = (await itemsModule.itemRepository.searchItem(searchArgs)).map((i) => ({ ...i }));
                groups = groupBy<Group>(await itemsModule.groupsRepository.search(), (i) => i.name);
                if (!groups['none']) {
                    await itemsModule.groupsRepository.create({ id: Date.now() + '', name: 'none', onMap: 1, collapse: 0 });
                    groups['none'] = { name: 'none', onMap: 1, id: 'none', collapse: 0 };
                }
                nbSelected = 0;
                buildItems();
                await refreshCounts();
            } catch (error) {
                showError(error);
            } finally {
                loading = false;
            }
        });
    }

    // the rows of a group are one card: each knows its place in it
    function setPositions(subItems: CollectionItem[]) {
        subItems.forEach((subItem, index) => (subItem.position = rowPosition(index, subItems.length)));
    }

    function buildItems() {
        const sqlItems = loadedItems.filter((item) => matchesQuery(formatter.getItemTitle(item) ?? '', item.groups?.[0], query));
        groupedItems = groupByArray<Item>(sqlItems, (i) => i.groups);
        const groupsCount = Object.keys(groupedItems).length;
        const noneGroupItems: CollectionItem[] = groupsCount > 1 ? [] : groupedItems['none'] || [];
        if (groupsCount === 1) {
            delete groupedItems['none'];
        }
        setPositions(noneGroupItems);
        const rows: CollectionRow[] = Object.keys(groupedItems).reduce(
            (acc, key) => {
                const group = groups[key];
                const subItems = groupedItems[key];
                setPositions(subItems);
                const onMap = subItems.some((i) => i.onMap === 1) ? 1 : 0;
                const groupItem = { type: 'group', ...group, onMap, count: subItems.length } as CollectionGroup;
                updateGroupItemData(groupItem, group);
                acc.push(groupItem, ...(group.collapse ? [] : subItems));
                return acc;
            },
            [{ type: 'tabs' }, ...noneGroupItems] as CollectionRow[]
        );
        if (items) {
            // the tabs row stays: its native bar would come back with no tab chosen
            items.splice(1, items.length - 1, ...rows.slice(1));
        } else {
            items = new ObservableArray(rows);
        }
        itemsCount = rows.length - 1;
    }

    function onSearch(text: string) {
        if (text !== query) {
            query = text;
            // what was picked may be out of sight now
            loadedItems.forEach((item) => (item.selected = false));
            nbSelected = 0;
            buildItems();
        }
    }

    function switchGroupCollapsed(item: Group) {
        const groupKey = item.name || 'none';
        const group = groups[groupKey];
        const collapse = group.collapse ? 0 : 1;
        group.collapse = collapse;
        itemsModule.groupsRepository.update(group, { collapse });
        const groupIndex = items.findIndex((i) => i.type === 'group' && i.id === item.id);
        if (groupIndex >= 0) {
            const groupItem = items.getItem(groupIndex) as CollectionGroup;
            groupItem.collapse = collapse;
            items.setItem(groupIndex, groupItem);
            const subItems = groupedItems[groupKey];
            if (collapse) {
                items.splice(groupIndex + 1, subItems.length);
            } else {
                items.splice(groupIndex + 1, 0, ...subItems);
            }
        }
    }

    // sets the rows' state from the items, which `ItemsModule.setItemsOnMap` has just updated
    async function setItemsOnMap(targets: Item[], onMap: 0 | 1) {
        await itemsModule.setItemsOnMap(targets, !!onMap);
        const targetSet = new Set<CollectionRow>(targets);
        for (let index = 0; index < items.length; index++) {
            const row = items.getItem(index);
            if (row.type === 'group') {
                const groupOnMap = groupedItems[(row as CollectionGroup).name || 'none']?.some((subItem) => subItem.onMap === 1) ? 1 : 0;
                if (groupOnMap !== row.onMap) {
                    row.onMap = groupOnMap;
                    items.setItem(index, row);
                }
            } else if (targetSet.has(row)) {
                items.setItem(index, row);
            }
        }
    }
    async function switchGroupOnMap(item: Group) {
        try {
            const groupKey = item.name || 'none';
            const groupIndex = items.findIndex((i) => i.type === 'group' && i.id === item.id);
            if (groupIndex >= 0) {
                await setItemsOnMap(groupedItems[groupKey] as Item[], items.getItem(groupIndex).onMap ? 0 : 1);
            }
        } catch (error) {
            showError(error);
        }
    }
    // async function refresh() {
    //     const sqlItems = await itemsModule.itemRepository.searchItem(tabIndex === 1 ? SqlQuery.createFromTemplateString`"route" IS NULL` : SqlQuery.createFromTemplateString`"route" IS NOT NULL`);
    //     for (let index = 0; index < sqlItems.length; index++) {
    //         await itemsModule.itemRepository.loadGroupsRelationship(sqlItems[index]);
    //     }
    //     items = new ObservableArray(sqlItems);
    //     itemsCount = items.length;
    // }

    function setTabIndex(value: number) {
        if (tabIndex !== value) {
            tabIndex = value;
            refresh();
        }
    }

    async function deleteItem(item: CollectionItemOrGroup) {
        try {
            // DEV_LOG && console.log('deleteItem', item.type, item.id);
            if (item.type === 'group') {
                // const groupKey = (item as CollectionGroup).name || 'none';
                // const collapsed = (item as CollectionGroup).collapse;
                // const subItems = groupedItems[groupKey];
                // const groupIndex = items.findIndex((i) => i.type === 'group' && i.id === (item as CollectionGroup).id);
                // for (let index = 0; index < subItems.length; index++) {
                //     const item = subItems[index];
                //     await itemsModule.deleteItem(item);
                //     items.splice(index + groupIndex + 1, 1);
                // }
            } else {
                // the list follows in `onItemDeleted`
                await itemsModule.deleteItem(item as CollectionItem);
            }
        } catch (error) {
            showError(error);
        }
    }

    // an item is deleted from here or from its own page: the row, its group and the tab counts follow
    async function onItemDeleted(event: EventData) {
        try {
            const deleted: unknown = 'item' in event ? event.item : null;
            const item = deleted && typeof deleted === 'object' && 'id' in deleted ? loadedItems.find((row) => row.id === deleted.id) : undefined;
            if (!item) {
                return;
            }
            loadedItems = loadedItems.filter((row) => row !== item);
            const index = items.indexOf(item);
            if (index !== -1) {
                items.splice(index, 1);
            }
            const itemGroup = item.groups?.[0] || 'none';
            const group = groups[itemGroup];
            const groupedForItem = groupedItems[itemGroup];
            if (group && groupedForItem) {
                const itemInGroupIndex = groupedForItem.findIndex((row) => row === item);
                if (itemInGroupIndex >= 0) {
                    groupedForItem.splice(itemInGroupIndex, 1);
                }
                const groupIndex = items.findIndex((row) => row.type === 'group' && row.id === group.id);
                if (groupIndex >= 0) {
                    const groupItem = items.getItem(groupIndex) as CollectionGroup;
                    groupItem.count = groupedForItem.length;
                    updateGroupItemData(groupItem);
                    items.setItem(groupIndex, groupItem);
                }
                // the rows left close the card again
                setPositions(groupedForItem);
                groupedForItem.forEach((subItem) => {
                    const subIndex = items.indexOf(subItem);
                    if (subIndex !== -1) {
                        items.setItem(subIndex, subItem);
                    }
                });
            }
            itemsCount = items.length - 1;
            await refreshCounts();
        } catch (error) {
            showError(error);
        }
    }

    function showItemOnMap(item: Item) {
        DEV_LOG && console.log('showItemOnMap', item.onMap);
        if (item.onMap) {
            itemsModule.hideItem(item);
            item.onMap = 0;
        } else {
            itemsModule.showItem(item);
            item.onMap = 1;
        }
        const index = items.indexOf(item);
        if (index !== -1) {
            items.setItem(index, item);
        }
        // setMenuVisible(item, false);
        showSnack({ message: item.onMap ? lc('item_now_visible') : lc('item_now_hidden') });
    }

    // a button's tap reaches the row too, which would open the item or toggle its group
    function ignoreRowTap() {
        ignoreTap = true;
        setTimeout(() => (ignoreTap = false), 300);
    }
    function showItemOnMapAfterTap(item: Item) {
        ignoreRowTap();
        showItemOnMap(item);
    }

    function startEditingItem(item: Item) {
        getMapContext().startEditingItem(item);
        goBack();
    }

    onLanguageChanged(refresh);
    onThemeChanged(refresh);

    function drawerTranslationFunction(side, width, value, delta, progress) {
        const result = {
            mainContent: {
                translateX: side === 'right' ? -delta : delta
            },
            backDrop: {
                translateX: side === 'right' ? -delta : delta,
                opacity: progress * 0.1
            }
        } as any;

        return result;
    }

    async function showDetails(item: CollectionItem) {
        try {
            const ItemInfo = (await import('~/components/items/ItemInfo.svelte')).default;
            navigate({ page: ItemInfo, props: { item: item as Item } });
        } catch (error) {
            showError(error);
        }
    }

    function selectItem(item: CollectionItemOrGroup) {
        if (!item.selected) {
            items.some((d, index) => {
                if (d === item) {
                    if (item.type === 'group') {
                        const groupKey = (item as CollectionGroup).name || 'none';
                        const collapsed = (item as CollectionGroup).collapse;
                        const subItems = groupedItems[groupKey];
                        item.selected = true;
                        items.setItem(index, item);
                        // const groupIndex = items.findIndex((i) => i.type === 'group' && i.id === item.id);
                        const groupCount = subItems.length;
                        // console.log('selecting group', groupCount, index);
                        for (let j = 0; j < groupCount; j++) {
                            const subItem = subItems[j];
                            if (!subItem.selected) {
                                subItem.selected = true;
                                // console.log('updating subItem', j, subItem);
                                if (!collapsed) {
                                    items.setItem(index + 1 + j, subItem);
                                }
                                nbSelected++;
                            }
                        }
                    } else {
                        nbSelected++;
                        d.selected = true;
                        items.setItem(index, d);
                        if ((item as Item).groups?.length) {
                            const group = groups[(item as Item).groups[0]];
                            if (group) {
                                const groupIndex = items.findIndex((i) => i.type === 'group' && i.id === group.id);
                                if (groupIndex >= 0) {
                                    const groupItem = items.getItem(groupIndex) as CollectionGroup;
                                    let groupSelectedCount = 0;
                                    for (let j = groupIndex + 1; j <= groupIndex + groupItem.count; j++) {
                                        const subItem = items.getItem(j);
                                        // console.log('test', j, index, subItem)
                                        if (subItem.selected) {
                                            groupSelectedCount++;
                                        }
                                    }
                                    if (groupSelectedCount === groupItem.count) {
                                        groupItem.selected = true;
                                        items.setItem(groupIndex, groupItem);
                                    }
                                    // items.setItem(groupIndex, groupItem);
                                }
                            }
                        }
                    }
                    return true;
                }
            });
        }
    }
    function unselectItem(item: CollectionItemOrGroup) {
        if (item.selected) {
            items.some((d, index) => {
                if (d === item) {
                    if (item.type === 'group') {
                        const groupKey = (item as CollectionGroup).name || 'none';
                        const collapsed = (item as CollectionGroup).collapse;
                        const subItems = groupedItems[groupKey];
                        item.selected = false;
                        items.setItem(index, item);
                        // const groupIndex = items.findIndex((i) => i.type === 'group' && i.id === item.id);
                        const groupCount = subItems.length;
                        for (let j = 0; j < groupCount; j++) {
                            const subItem = subItems[j];
                            if (subItem.selected) {
                                subItem.selected = false;
                                if (!collapsed) {
                                    items.setItem(index + 1 + j, subItem);
                                }
                                nbSelected--;
                            }
                        }
                    } else {
                        nbSelected--;
                        d.selected = false;
                        items.setItem(index, d);
                        if ((item as Item).groups?.length) {
                            const group = groups[(item as Item).groups[0]];
                            if (group) {
                                const groupIndex = items.findIndex((i) => i.type === 'group' && i.id === group.id);
                                if (groupIndex >= 0) {
                                    const groupItem = items.getItem(groupIndex) as CollectionGroup;
                                    let groupSelectedCount = 0;
                                    for (let j = groupIndex + 1; j <= groupIndex + groupItem.count; j++) {
                                        const subItem = items.getItem(j);
                                        if (subItem.selected) {
                                            groupSelectedCount++;
                                        }
                                    }
                                    if (groupSelectedCount === 0) {
                                        groupItem.selected = false;
                                        items.setItem(groupIndex, groupItem);
                                    }
                                    // items.setItem(groupIndex, groupItem);
                                }
                            }
                        }
                    }
                    return true;
                }
            });
        }
    }
    function unselectAll() {
        nbSelected = 0;
        // in place: the rows and `groupedItems` share the same objects
        Object.values(groupedItems ?? {}).forEach((list) => list.forEach((subItem) => (subItem.selected = false)));
        for (let index = 0; index < items.length; index++) {
            const row = items.getItem(index);
            if (row.selected) {
                row.selected = false;
                items.setItem(index, row);
            }
        }
    }
    let ignoreTap = false;
    function onItemLongPress(item: CollectionItemOrGroup, event?) {
        // console.log('onItemLongPress', event && event.ios && event.ios.state);
        // if (event && event.ios && event.ios.state !== 1) {
        //     return;
        // }
        if (event && event.ios) {
            ignoreTap = true;
        }
        // console.log('onItemLongPress', item, Object.keys(event));
        if (item.selected) {
            unselectItem(item);
        } else {
            selectItem(item);
        }
    }
    async function onItemTap(item: CollectionItemOrGroup, event) {
        try {
            if (ignoreTap) {
                ignoreTap = false;
                return;
            }
            // console.log('onItemTap', event && event.ios && event.ios.state, selectedSessions.length);
            if (nbSelected > 0) {
                onItemLongPress(item);
            } else if (item.type === 'group') {
                switchGroupCollapsed(item as CollectionGroup);
            } else if ((item as CollectionItem).route) {
                showRoutePage(item as CollectionItem);
            } else {
                showDetails(item as CollectionItem);
            }
        } catch (error) {
            showError(error);
        }
    }
    const onAndroidBackButton = (data: AndroidActivityBackPressedEventData) =>
        onBackButton(page?.nativeView, () => {
            if (nbSelected > 0) {
                data.cancel = true;
                unselectAll();
            }
        });
    // collapsed rows are not in `items`, so look in every group too
    function getSelected() {
        const selected = new Set<Item>();
        items.forEach((row) => {
            if (row.selected && row.type !== 'group') {
                selected.add(row as Item);
            }
        });
        Object.values(groupedItems ?? {}).forEach((list) => list.forEach((subItem) => subItem.selected && selected.add(subItem as Item)));
        return [...selected];
    }
    async function setSelectedOnMap(onMap: 0 | 1) {
        try {
            await setItemsOnMap(getSelected(), onMap);
        } catch (error) {
            showError(error);
        }
    }
    async function shareSelectedItems() {
        try {
            const selected = getSelected();
            await getMapContext().mapModule('items').shareItemsAsGeoJSON(selected);
        } catch (error) {
            showError(error);
        }
    }
    async function deleteSelectedItems() {
        DEV_LOG && console.log('deleteSelectedItems', nbSelected);
        if (nbSelected > 0) {
            try {
                const result = await confirm({
                    title: lc('delete'),
                    message: lc('confirm_delete_items', nbSelected),
                    okButtonText: lc('delete'),
                    cancelButtonText: lc('cancel')
                });
                showLoading();
                if (result) {
                    const selected = getSelected();
                    for (let index = 0; index < selected.length; index++) {
                        await deleteItem(selected[index]);
                    }
                    unselectAll();
                }
            } catch (error) {
                showError(error);
            } finally {
                hideLoading();
            }
        }
    }

    let selectionOptions: OptionType[];
    $: selectionOptions = [
        { icon: 'mdi-eye', id: 'show', name: lc('show') },
        { icon: 'mdi-eye-off', id: 'hide', name: lc('hide') },
        { icon: 'mdi-share-variant', id: 'share', name: lc('share') },
        { icon: 'mdi-tag-plus-outline', id: 'group', name: lc('group') },
        { color: colorError, icon: 'mdi-delete', id: 'delete', name: lc('delete') }
    ];
    function onSelectionAction(event, option: OptionType) {
        switch (option.id) {
            case 'show':
                return setSelectedOnMap(1);
            case 'hide':
                return setSelectedOnMap(0);
            case 'share':
                return shareSelectedItems();
            case 'group':
                return setSelectedGroup();
            case 'delete':
                return deleteSelectedItems();
        }
    }

    onMount(() => {
        if (__ANDROID__) {
            Application.android.on(Application.android.activityBackPressedEvent, onAndroidBackButton);
        }
        DEV_LOG && console.log('onMount', !!getMapContext(), !!getMapContext().mapModules['items']);
        getMapContext().mapModules['items'].on('itemChanged', refresh);
        getMapContext().mapModules['items'].on('itemDeleted', onItemDeleted);
        // TODO: listen for item change
    });
    onDestroy(() => {
        getMapContext().mapModules['items'].off('itemChanged', refresh);
        getMapContext().mapModules['items'].off('itemDeleted', onItemDeleted);
        if (__ANDROID__) {
            Application.android.off(Application.android.activityBackPressedEvent, onAndroidBackButton);
        }
    });

    async function setSelectedGroup() {
        try {
            // showLoading();
            const selected = getSelected();
            let defaultGroup;
            // if (selected.length === 1) {
            //     defaultGroup = selected[0].groups?.[0];
            // }
            const group = await promptForGroup(
                defaultGroup,
                Object.values(groups).filter((g) => g.name !== 'none')
            );
            if (typeof group === 'string') {
                const itemsModule = getMapContext().mapModules['items'];
                // console.log('group2', typeof group, `"${group}"`, selected.length);
                for (let index = 0; index < selected.length; index++) {
                    const item = selected[index];
                    await itemsModule.setItemGroup(item, group === 'none' ? undefined : group);
                }
            }
            refresh();
        } catch (error) {
            showError(error);
        } finally {
            // hideLoading();
        }
    }

    function onCollectionSwipe(event) {
        if (event.direction === 1 && tabIndex === 1) {
            setTabIndex(0);
        } else if (event.direction === 2 && tabIndex === 0) {
            setTabIndex(1);
        }
    }
    async function showItemMoreMenu(item: CollectionItem, event) {
        ignoreRowTap();
        try {
            const actions: ItemMenuAction[] = [
                ...(item.route ? [{ id: 'edit', icon: 'ph-pencil-simple', name: lc('edit'), group: 0 }] : []),
                { id: 'show_hide_on_map', icon: item.onMap ? 'ph-eye-slash' : 'ph-eye', name: item.onMap ? lc('hide') : lc('show'), group: 0 },
                { id: 'share', icon: 'ph-share-network', name: lc('share'), group: 1, page: getSharePage(item) },
                { id: 'delete', icon: 'ph-trash', name: lc('delete'), danger: true }
            ];
            const action = await showActionMenu({ ...getItemMenuHeader(item), actions }, { anchor: event.object, vertPos: VerticalPosition.BELOW });
            switch (action?.id) {
                case 'delete':
                    deleteItem(item);
                    break;
                case 'show_hide_on_map':
                    showItemOnMap(item);
                    break;
                case 'edit':
                    startEditingItem(item);
                    break;
                default:
                    await action?.run?.();
            }
        } catch (err) {
            showError(err);
        }
    }
    // the glyph of the tile of a row: the activity of a route, the icon its owner chose for a place, else the one of its kind
    function rowIcon(item: CollectionItem) {
        const props = item.properties;
        if (item.route && props?.route && (props.route.type === 'pedestrian' || props.route.type === 'bicycle')) {
            return { icon: activityIcon(props.route.type, props.route.subtype), fontFamily: $fonts.ph };
        }
        const style = props?.style;
        if (style?.icon && style.fontFamily) {
            return { icon: style.icon, fontFamily: style.fontFamily };
        }
        return formatter.getItemIcon(item);
    }
    function rowSubtitle(item: CollectionItem) {
        if (item.route) {
            return routeStats(item, formats).join(' · ');
        }
        const elevation = item.properties?.hasOwnProperty('ele') ? convertElevation(item.properties.ele) : null;
        return [formatter.getItemSubtitle(item, formatter.getItemName(item)), elevation].filter(Boolean).join(' · ');
    }
    function groupSummary(group: CollectionGroup) {
        return groupStats(group, formats).join(' · ');
    }
</script>

<appPage bind:this={page} backgroundColor={colorCanvas} on:navigatedTo={onNavigatedTo}>
    <AppBar
        onClose={nbSelected ? unselectAll : null}
        scrollBehavior="lift"
        scrollTargetId="itemsCollectionView"
        searchable={true}
        title={nbSelected ? lc('selected', nbSelected) : lc('items')}
        translucent={true}
        {onSearch}
        onSearchCancel={() => onSearch('')} />
    <gridlayout paddingLeft={$windowInset.left} paddingRight={$windowInset.right}>
        <collectionview
            bind:this={collectionView}
            id="itemsCollectionView"
            backgroundColor={colorCanvas}
            itemTemplateSelector={(item) => item.type || 'row'}
            {items}
            android:paddingBottom={windowInsetBottom + keyboardInset}
            ios:contentInsetAdjustmentBehavior={2}
            on:swipe={onCollectionSwipe}>
            <Template key="tabs">
                <Segmented class="items-tabs" options={tabOptions} value={tabIndex} onChange={(value) => setTabIndex(Number(value))} />
            </Template>
            <!-- a label over its card: the name and totals, then the actions of the whole group -->
            <Template key="group" let:item>
                <gridlayout class={item.selected ? 'items-group selected' : 'items-group'} columns="*,auto,auto" on:tap={(event) => onItemTap(item, event)} on:longPress={(event) => onItemLongPress(item, event)}>
                    <stacklayout verticalAlignment="middle">
                        <label class="items-group-name" text={`${item.name} (${item.count})`} />
                        <label class="items-group-summary" text={groupSummary(item)} visibility={groupSummary(item) ? 'visible' : 'collapse'} />
                    </stacklayout>
                    <RoundButton
                        accessibilityLabel={item.onMap === 0 ? lc('show_on_map') : lc('hide')}
                        col={1}
                        icon={item.onMap === 0 ? 'ph-eye-slash' : 'ph-eye'}
                        plain={true}
                        size="compact"
                        verticalAlignment="middle"
                        onTap={() => {
                            ignoreRowTap();
                            switchGroupOnMap(item);
                        }} />
                    <RoundButton
                        accessibilityLabel={item.collapse ? lc('expand') : lc('fold')}
                        col={2}
                        icon={item.collapse ? 'ph-caret-down' : 'ph-caret-up'}
                        plain={true}
                        size="compact"
                        verticalAlignment="middle"
                        onTap={() => {
                            ignoreRowTap();
                            switchGroupCollapsed(item);
                        }} />
                </gridlayout>
            </Template>
            <Template let:item>
                <Row
                    carded={true}
                    icon={rowIcon(item).icon}
                    iconFontFamily={rowIcon(item).fontFamily}
                    opacity={item.onMap || 0.6}
                    position={item.position ?? 'only'}
                    selected={item.selected}
                    subtitle={rowSubtitle(item)}
                    title={formatter.getItemTitle(item)}
                    on:tap={(event) => onItemTap(item, event)}
                    on:longPress={(event) => onItemLongPress(item, event)}>
                    <!-- a hidden item says so, and shows again in one tap -->
                    <RoundButton
                        accessibilityLabel={lc('show_on_map')}
                        icon="ph-eye-slash"
                        plain={true}
                        size="compact"
                        visibility={item.onMap === 0 ? 'visible' : 'collapse'}
                        onTap={() => showItemOnMapAfterTap(item)}
                    />
                    <RoundButton accessibilityLabel={lc('more')} icon="ph-dots-three-vertical" plain={true} size="compact" onTap={(event) => showItemMoreMenu(item, event)} />
                </Row>
            </Template>
        </collectionview>
        <label class="items-empty" text={tabIndex === 1 ? lc('no_marker') : lc('no_route')} visibility={loading || itemsCount ? 'hidden' : 'visible'} />
        <activityindicator busy={true} horizontalAlignment="center" verticalAlignment="middle" visibility={loading ? 'visible' : 'hidden'} />
        {#if nbSelected > 0}
            <SelectionToolbar onAction={onSelectionAction} options={selectionOptions} />
        {/if}
    </gridlayout>
</appPage>
