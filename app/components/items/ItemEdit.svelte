<script lang="ts">
    // The form of an item (v8): its map with the icon and colour choices over it, its group, its fields and its notes, ending in Cancel and Save.
    // What is typed is only drawn on the map until Save.
    import SqlQuery from '@akylas/kiss-orm/dist/Queries/SqlQuery';
    import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
    import { showPopover } from '@nativescript-community/ui-popover/svelte';
    import { Color, Utils, View } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import { goBack } from '@shared/utils/svelte/ui';
    import { onMount } from 'svelte';
    import { GeoLocation } from '~/handlers/GeoHandler';
    import { osmicon } from '~/helpers/formatter';
    import { lc } from '~/helpers/locale';
    import { formatter } from '~/mapModules/ItemFormatter';
    import { getMapContext } from '~/mapModules/MapModule';
    import { Group, Item } from '~/models/Item';
    import { showSliderPopover } from '~/utils/ui';
    import { promptForGroup } from '~/utils/ui/index.common';
    import { pickColor } from '~/utils/utils';
    import { colors, fonts, windowInset } from '~/variables';
    import Button from '~/components/ui/Button.svelte';
    import Chip from '~/components/ui/Chip.svelte';
    import Field from '~/components/ui/Field.svelte';
    import IconTile from '~/components/ui/IconTile.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import { trackChange } from './editChanges';
    import ItemMap from './ItemMap.svelte';

    export let item: Item;

    interface FormField {
        id: string;
        name: string;
        value: string;
        /** what the item says now: typing it back is no change */
        original: string;
        multiline?: boolean;
        /** picked, not typed */
        onTap?: (field: FormField, event) => void;
    }

    const mapContext = getMapContext();
    const itemsModule = mapContext.mapModule('items');
    const MAP_HEIGHT = 170;
    const propsToFilter = [
        'hasRealName',
        'notes',
        'name',
        'address',
        'extent',
        'profile',
        'zoomBounds',
        'osm_value',
        'osm_key',
        'class',
        'layer',
        'rank',
        'provider',
        'categories',
        'route',
        'ele',
        'style',
        'id'
    ];

    // what the form changed, drawn over the item's properties until it is saved
    let updatedProperties: Record<string, unknown> = {};
    $: canSave = Object.keys(updatedProperties).length > 0;
    let updatingItem = false;
    $: itemIsRoute = !!item?.route;

    function styleOf(properties: Record<string, unknown>, key: string) {
        const style = properties['style'];
        return style && typeof style === 'object' ? style[key] : undefined;
    }
    function currentStyle(key: string) {
        return styleOf(updatedProperties, key) ?? styleOf(item.properties, key);
    }
    $: itemColor = currentStyle('color') || (itemIsRoute ? new Color($colors.colorPrimary).darken(10).hex : $colors.colorPrimary);
    $: itemIcon = currentStyle('icon');
    $: itemIconFontFamily = currentStyle('fontFamily');
    $: itemIconSize = currentStyle('iconSize');
    $: osmIcon = osmicon(formatter.geItemIcon(item));
    $: itemUsingMdi = itemIconFontFamily === $fonts.mdiData;
    $: itemUsingDefault = itemUsingMdi && itemIcon === 'mdid-map-marker';
    $: itemUsingOsm = itemIcon === osmIcon && itemIconFontFamily === 'osm';

    // the style is an object of its own: a change copies it, so the map sees it, and keeps what the item already had
    function setStyle(values: Record<string, unknown>) {
        const style = updatedProperties['style'] ?? item.properties['style'];
        updatedProperties = { ...updatedProperties, style: { ...(style && typeof style === 'object' ? style : {}), ...values } };
    }

    async function updateItem() {
        try {
            if (!canSave) {
                return;
            }
            updatingItem = true;
            const savedItem = await itemsModule.updateItem(item, { properties: { ...item.properties, ...updatedProperties } });
            if (mapContext.getSelectedItem()?.id === item.id) {
                mapContext.setSelectedItem(savedItem);
            }
            goBack();
        } catch (error) {
            showError(error);
        } finally {
            updatingItem = false;
        }
    }
    // nothing to undo: the form is left
    function cancel() {
        if (canSave) {
            updatedProperties = {};
            fields = buildFields();
        } else {
            goBack();
        }
    }

    function onFieldChange(field: FormField, value: string) {
        updatedProperties = trackChange(updatedProperties, field.id, value, field.original);
    }

    async function pickOptionColor() {
        try {
            const newColor = await pickColor(itemColor, { alpha: false });
            if (newColor) {
                setStyle({ color: newColor.hex });
            }
        } catch (error) {
            showError(error);
        }
    }
    function setOSMIcon() {
        setStyle({ fontFamily: 'osm', mapFontFamily: 'osm', icon: osmIcon });
    }
    function setDefaultIcon() {
        setStyle({ fontFamily: $fonts.mdiData, mapFontFamily: MATERIAL_MAP_FONT_FAMILY, icon: 'mdid-map-marker' });
    }
    async function setCustomIconSize(event) {
        try {
            await showSliderPopover({
                anchor: event.object,
                value: itemIconSize || 0,
                step: 1,
                min: 10,
                max: 100,
                debounceDuration: 100,
                vertPos: VerticalPosition.BELOW,
                title: lc('icon_size'),
                icon: 'ph-text-aa',
                valueFormatter: (value) => value.toFixed(),
                onChange(value) {
                    // no size: the map's own
                    setStyle({ iconSize: value === 0 ? null : value });
                }
            });
        } catch (error) {
            showError(error);
        }
    }
    async function selectCustomIcon(event) {
        try {
            const IconChooser = (await import('~/components/items/IconChooser.svelte')).default;
            const results = await showPopover({
                view: IconChooser,
                vertPos: VerticalPosition.ALIGN_TOP,
                horizPos: HorizontalPosition.ALIGN_LEFT,
                anchor: event.object,
                props: {
                    elevation: 4,
                    margin: 10
                }
            });
            const result = Array.isArray(results) ? results[0] : results;
            if (result) {
                setStyle({ fontFamily: result.fontFamily, mapFontFamily: result.fontFamily === $fonts.mdiData ? MATERIAL_MAP_FONT_FAMILY : 'osm', icon: result.icon });
            }
        } catch (error) {
            showError(error);
        }
    }

    function hasAddress(value: unknown): value is { properties: { address: unknown } } {
        return !!value && typeof value === 'object' && 'properties' in value && !!value.properties && typeof value.properties === 'object' && 'address' in value.properties;
    }
    async function fetchAddress(field: FormField, event) {
        try {
            const SearchModal = (await import('~/components/search/SearchModal.svelte')).default;
            if (item.geometry.type !== 'Point') {
                return;
            }
            const [lon, lat, altitude] = item.geometry.coordinates;
            const position = { lat, lon, altitude } as GeoLocation;
            const anchorView = event.object as View;
            const result = await showPopover({
                vertPos: VerticalPosition.ALIGN_TOP,
                horizPos: HorizontalPosition.ALIGN_LEFT,
                view: SearchModal,
                anchor: anchorView,
                props: {
                    height: 56,
                    elevation: 4,
                    margin: 10,
                    query: event.object.text,
                    width: Utils.layout.toDeviceIndependentPixels(anchorView.getMeasuredWidth()),
                    position
                }
            });
            if (hasAddress(result)) {
                updatedProperties = { ...updatedProperties, address: result.properties.address };
                fields = fields.map((candidate) => (candidate.id === field.id ? { ...candidate, value: formatter.getItemAddress({ properties: { ...item.properties, ...updatedProperties } }) } : candidate));
            }
        } catch (error) {
            showError(error);
        }
    }

    function buildFields(): FormField[] {
        const props = { ...item.properties, ...updatedProperties };
        const title = formatter.getItemTitle({ ...item, properties: { ...item.properties, ...updatedProperties } });
        return [
            { id: 'name', name: lc('name'), value: title, original: title },
            ...(itemIsRoute
                ? []
                : [{ id: 'address', name: lc('address'), value: formatter.getItemAddress({ properties: { ...item.properties, ...updatedProperties } }) ?? '', original: '', onTap: fetchAddress }]),
            ...Object.keys(props)
                .filter((key) => propsToFilter.indexOf(key) === -1)
                .map((key) => ({ id: key, name: lc(key), value: `${props[key] ?? ''}`, original: `${item.properties[key] ?? ''}` })),
            { id: 'notes', name: lc('notes'), value: `${props['notes'] ?? ''}`, original: `${item.properties['notes'] ?? ''}`, multiline: true }
        ];
    }
    let fields = buildFields();

    // the groups, the item's own ringed
    let groups: Group[] = [];
    $: currentGroup = item.groups?.[0];
    onMount(async () => {
        try {
            groups = await itemsModule.groupsRepository.search({ where: SqlQuery.createFromTemplateString`name <> 'none'` });
        } catch (error) {
            showError(error);
        }
    });
    async function setGroup(name: string) {
        if (name === undefined || name === currentGroup) {
            return;
        }
        try {
            updatingItem = true;
            await itemsModule.setItemGroup(item, name);
            item = item;
        } catch (error) {
            showError(error);
        } finally {
            updatingItem = false;
        }
    }
    async function newGroup() {
        const name = await promptForGroup(currentGroup, groups);
        if (typeof name === 'string' && name.length) {
            await setGroup(name);
            if (!groups.some((group) => group.name === name)) {
                groups = await itemsModule.groupsRepository.search({ where: SqlQuery.createFromTemplateString`name <> 'none'` });
            }
        }
    }

    async function fetchOSMDetails() {
        try {
            const ignoredKeys = itemsModule.ignoredOSMKeys;
            const result = await itemsModule.getOSMDetails(item, mapContext.getMap().camera().zoom());
            if (result) {
                const toAdd = { ...result.tags, osmid: result.id };
                const added = {};
                Object.keys(toAdd).forEach((key) => {
                    const value = toAdd[key];
                    if (key.indexOf(':') === -1 && ignoredKeys.indexOf(key) === -1 && value !== item.properties.class) {
                        added[key] = value;
                    }
                });
                updatedProperties = { ...updatedProperties, ...added };
                // the new tags are fields too
                fields = buildFields();
            }
        } catch (error) {
            showError(error);
        }
    }
    // a new field is not offered yet: the button of the board is kept
    function addField() {}
</script>

<appPage backgroundColor={$colors.colorCanvas}>
    <appBar title={lc('edit')}>
        {#if __ANDROID__}
            <navigationButton icon="res://ph_arrow_left" on:tap={() => goBack()} />
        {/if}
        <appBarItem icon="res://ph_list_plus" android.position="actionBar" ios.position="right" on:tap={addField} />
        {#if !itemIsRoute}
            <appBarItem icon="res://ph_globe_hemisphere_west" android.position="actionBar" ios.position="right" on:tap={fetchOSMDetails} />
        {/if}
    </appBar>
    <gridlayout android:paddingBottom={$windowInset.bottom} paddingLeft={$windowInset.left} paddingRight={$windowInset.right} rows="*,auto">
        <scrollview>
            <stacklayout paddingBottom={__ANDROID__ ? $windowInset.keyboard : 0}>
                <gridlayout height={MAP_HEIGHT}>
                    <ItemMap id="itemEdit" {item} changes={updatedProperties} />
                    {#if !itemIsRoute}
                        <stacklayout class="item-map-tiles" orientation="horizontal">
                            <IconTile
                                icon="mdid-map-marker"
                                iconColor={itemColor}
                                iconFontFamily={$fonts.mdiData}
                                label={lc('marker')}
                                visibility={itemUsingDefault ? 'collapse' : 'visible'}
                                onTap={setDefaultIcon} />
                            <IconTile icon={osmIcon} iconColor={itemColor} iconFontFamily="osm" iconSize={20} label={lc('osm')} visibility={itemUsingOsm ? 'collapse' : 'visible'} onTap={setOSMIcon} />
                            <IconTile icon={itemIcon} iconColor={itemColor} iconFontFamily={itemIconFontFamily} iconSize={itemUsingMdi ? 22 : 18} label={lc('custom')} onTap={selectCustomIcon} />
                            <IconTile icon={`${itemIconSize || '?'}`} iconSize={14} label="px" plain={true} onTap={setCustomIconSize} />
                        </stacklayout>
                    {/if}
                    <RoundButton class="item-map-color" color={itemColor} floating={true} icon="phf-circle" iconFontFamily={$fonts.phf} size="large" onTap={pickOptionColor} />
                </gridlayout>

                <wraplayout class="item-groups">
                    {#each groups as group (group.id)}
                        <Chip icon="ph-bookmark-simple" label={group.name} selected={group.name === currentGroup} onTap={() => setGroup(group.name)} />
                    {/each}
                    <Chip icon="ph-plus" label={lc('group')} onTap={newGroup} />
                </wraplayout>

                {#each fields as field (field.id)}
                    <Field
                        editable={!field.onTap}
                        label={field.name}
                        multiline={field.multiline}
                        text={field.value}
                        onChange={(value) => onFieldChange(field, value)}
                        onTap={(event) => field.onTap?.(field, event)} />
                {/each}
            </stacklayout>
        </scrollview>

        <gridlayout class="item-form-footer" columns="*,*" row={1}>
            <Button horizontalAlignment="stretch" kind="tonal" label={lc('cancel')} margin="0 4 0 0" onTap={cancel} />
            <Button col={1} disabled={!canSave} horizontalAlignment="stretch" label={lc('save')} margin="0 0 0 4" onTap={updateItem} />
        </gridlayout>
    </gridlayout>
</appPage>
