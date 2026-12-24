<script lang="ts">
    // The page of a place (v8): its map, what it says about itself as tiles and cards, and the way to edit it once it is saved.
    // The cards come from the place's OSM tags (`infoCards.ts`), loaded online the first time and kept with the saved place.
    import { AccessibilityRole } from '@nativescript/core';
    import { loopPanelOpen } from '~/features/loops/loopStore';
    import { openUrl } from '@akylas/nativescript/utils';
    import { share } from '@akylas/nativescript-app-utils/share';
    import { confirm } from '@nativescript-community/ui-dialogs';
    import type { EventData } from '@nativescript/core';
    import { compose } from '@nativescript/email';
    import { showError } from '@shared/utils/showError';
    import { goBack, navigate } from '@shared/utils/svelte/ui';
    import { showSnack } from '@shared/utils/ui';
    import { onDestroy, onMount } from 'svelte';
    import AppBar from '~/components/ui/AppBar.svelte';
    import AppBarItem from '~/components/ui/AppBarItem.svelte';
    import { convertElevation, getAddress, openingHoursText } from '~/helpers/formatter';
    import { lc } from '~/helpers/locale';
    import { isEInk } from '~/helpers/theme';
    import { formatter } from '~/mapModules/ItemFormatter';
    import { getMapContext } from '~/mapModules/MapModule';
    import { Item } from '~/models/Item';
    import { packageService } from '~/services/PackageService';
    import { copyTextToClipboard, openURL } from '~/utils/ui/index.common';
    import { colors, fonts, screenWidthDips, windowInset } from '~/variables';
    import Button from '~/components/ui/Button.svelte';
    import Progress from '~/components/ui/Progress.svelte';
    import PinnedMap from '~/components/ui/PinnedMap.svelte';
    import InfoCard from './InfoCard.svelte';
    import { type InfoLink, infoCards, infoTiles } from './infoCards';
    import ItemMap from './ItemMap.svelte';
    import JsonViewer from './JSONViewer.svelte';
    import OpeningHoursTable from './OpeningHoursTable.svelte';

    export let item: Item;
    export let openHoursExpanded = false;

    $: ({ colorCanvas, colorPrimary } = $colors);

    const mapContext = getMapContext();
    const itemsModule = mapContext.mapModule('items');
    const MAP_HEIGHT = 120;
    // what the bar keeps for its buttons on each side of the title
    const TITLE_SIDE = 110;
    const devMode = mapContext.mapModule('customLayers').devMode;

    let loading = false;
    let expanded: Record<string, boolean> = { hours: openHoursExpanded };
    function toggle(id: string) {
        expanded = { ...expanded, [id]: !expanded[id] };
    }

    $: properties = item.properties ?? {};
    $: saved = !!item.id;
    $: title = formatter.getItemTitle(item) || '';
    $: subtitle = [formatter.getItemSubtitle(item, formatter.getItemName(item)), properties.ele !== undefined ? convertElevation(properties.ele) : null].filter(Boolean).join(' · ');
    $: tiles = infoTiles(properties, { elevation: convertElevation, label: lc });
    $: cards = infoCards(properties, lc);
    $: hours = openingHoursText(item);
    $: address = properties.address ? getAddress(item).join(' ') : null;
    $: canGetAddress = !item.route && !properties.address && item.geometry?.type === 'Point';
    $: attribution = properties.osmid ? [lc('place_attribution'), ...(saved ? [lc('place_attribution_saved')] : [])].join('\n') : null;
    // three to a row, as drawn: fewer keep the width of one third
    const tileColumns = 3;
    $: tileRows = Math.ceil(tiles.length / tileColumns) || 1;

    async function refresh(force = false) {
        try {
            if (force || !item.properties.osmid) {
                loading = true;
                const details = await itemsModule.fetchOSMDetails(item, mapContext.getMap().camera().zoom(), force);
                if (details) {
                    // the selected item gets them too, so its header and cards follow
                    await itemsModule.mergeSelectedItemProperties(item, details.properties);
                    item = { ...item, properties: { ...item.properties, ...details.properties } };
                }
                if (saved) {
                    await saveItem(false);
                }
            }
        } catch (error) {
            showError(error);
        } finally {
            loading = false;
        }
    }
    onMount(() => {
        refresh();
        itemsModule.on('itemChanged', onItemChanged);
    });
    onDestroy(() => itemsModule.off('itemChanged', onItemChanged));
    // the form of the place saved it: the page shows what it says now
    function isItem(value: unknown): value is Item {
        return !!value && typeof value === 'object' && 'id' in value;
    }
    function onItemChanged(event: EventData) {
        const changed: unknown = 'item' in event ? event.item : null;
        if (isItem(changed) && changed.id && changed.id === item.id) {
            item = changed;
        }
    }

    async function saveItem(peek = true) {
        try {
            item = await itemsModule.saveItem(item);
            mapContext.selectItem({ item, isFeatureInteresting: true, peek, preventZoom: false });
        } catch (error) {
            showError(error);
        }
    }
    async function removeItem() {
        try {
            const result = await confirm({ title: lc('delete'), message: lc('confirm_remove_saved_place'), okButtonText: lc('delete'), cancelButtonText: lc('cancel') });
            if (result) {
                await itemsModule.deleteItem(item);
                goBack();
            }
        } catch (error) {
            showError(error);
        }
    }
    function onBookmark() {
        return saved ? removeItem() : saveItem();
    }
    async function editItem() {
        try {
            const ItemEdit = (await import('~/components/items/ItemEdit.svelte')).default;
            navigate({ page: ItemEdit, props: { item } });
        } catch (error) {
            showError(error);
        }
    }

    async function getItemAddress() {
        try {
            loading = true;
            const found = await packageService.getItemAddress(item, true);
            if (!found) {
                showSnack({ message: lc('no_result_found') });
                return;
            }
            const toUpdate: Record<string, unknown> = { address: found };
            if (found.name && !item.properties.name) {
                toUpdate.name = found.name;
            }
            await itemsModule.mergeSelectedItemProperties(item, toUpdate);
            item = { ...item, properties: { ...item.properties, ...toUpdate } };
        } catch (error) {
            showError(error);
        } finally {
            loading = false;
        }
    }

    async function onLinkTap(link: InfoLink) {
        try {
            switch (link.id) {
                case 'website':
                    await openURL(link.value);
                    break;
                case 'phone':
                    openUrl('tel:' + link.value);
                    break;
                case 'email':
                    await compose({ to: [link.value] });
                    break;
                case 'wikipedia':
                    await openURL(`https://en.wikipedia.org/wiki/${link.value}`);
                    break;
                case 'wikidata':
                    await openURL(`https://www.wikidata.org/wiki/${link.value}`);
                    break;
                case 'mapillary':
                    await openURL(`https://www.mapillary.com/app/?pKey=${link.value}&focus=photo`);
                    break;
                default:
                    await share({ message: link.value }, { dialogTitle: lc('share') });
            }
        } catch (error) {
            showError(error);
        }
    }
    async function onLinkSecondaryTap(link: InfoLink) {
        try {
            if (link.id === 'phone') {
                openUrl('sms:' + link.value);
            } else if (link.wikidata) {
                await openURL(`https://www.wikidata.org/wiki/${link.wikidata}`);
            }
        } catch (error) {
            showError(error);
        }
    }
    function chipsOf(links: InfoLink[]) {
        return links.map((link) => ({
            label: link.id === 'operator' || link.id === 'network' ? link.value : link.title,
            icon: link.icon,
            onTap: () => onLinkTap(link),
            onLongPress: () => copyTextToClipboard(link.value)
        }));
    }

    // the main map, wherever the page was opened from
    function showOnMap() {
        goBack({ to: mapContext.getMainPage() });
        mapContext.selectItem({ item, isFeatureInteresting: true });
    }
    function getDirections() {
        if (item.geometry?.type === 'Point') {
            const [lon, lat] = item.geometry.coordinates;
            goBack({ to: mapContext.getMainPage() });
            mapContext.mapModules.directionsPanel.addStartOrStopPoint({ lat, lon }, item.properties);
        }
    }
    $: canGetDirections = item.geometry?.type === 'Point' && !$loopPanelOpen;
</script>

<appPage backgroundColor={colorCanvas}>
    <AppBar scrollBehavior="lift">
        <!-- the title on two lines, which the bar's own title does not do -->
        <stacklayout horizontalAlignment={__ANDROID__ ? 'left' : 'center'} verticalAlignment="middle" width={__IOS__ ? screenWidthDips - 2 * TITLE_SIDE : null}>
            <label class="ui-bar-title" lineBreak="end" maxLines={1} text={title} />
            <label class="ui-bar-subtitle" lineBreak="end" maxLines={1} text={subtitle} visibility={subtitle ? 'visible' : 'collapse'} />
        </stacklayout>
        <AppBarItem icon="res://ph_arrows_clockwise" label={lc('refresh')} onTap={() => refresh(true)} />
        <AppBarItem icon={saved ? 'res://phf_bookmark_simple' : 'res://ph_bookmark_simple'} label={saved ? lc('saved_place') : lc('save')} onTap={onBookmark} />
        {#if saved}
            <AppBarItem icon="res://ph_pencil_simple" label={lc('edit')} onTap={editItem} />
        {/if}
    </AppBar>
    <PinnedMap height={MAP_HEIGHT} onMainMap={showOnMap}>
        <ItemMap slot="map" id="itemInfo" {item} />
        <scrollview>
            <stacklayout class="item-page" paddingBottom={88 + (__ANDROID__ ? $windowInset.bottom : 0)}>
                <Progress indeterminate={true} visibility={loading ? 'visible' : 'collapse'} />
                <gridlayout class="item-tiles" columns={Array(tileColumns).fill('*').join(',')} rows={Array(tileRows).fill('auto').join(',')} visibility={tiles.length ? 'visible' : 'collapse'}>
                    {#each tiles as tile, index}
                        <stacklayout class="item-tile" col={index % tileColumns} row={Math.floor(index / tileColumns)}>
                            <label class="item-tile-value" lineBreak="end" maxLines={1}>
                                <span fontFamily={$fonts.ph} text={tile.icon + ' '} />
                                <span text={tile.value} />
                            </label>
                            <label class="item-tile-label" text={tile.label ?? ''} visibility={tile.label ? 'visible' : 'collapse'} />
                        </stacklayout>
                    {/each}
                </gridlayout>

                {#if saved}
                    <stacklayout class="item-card">
                        <gridlayout class="item-card-head" columns="auto,*,auto">
                            <label class="item-card-icon" fontFamily={$fonts.phf} text="phf-bookmark-simple" />
                            <label class="item-card-title" col={1} text={lc('saved_place')} verticalAlignment="middle" />
                            <Button col={2} icon="ph-pencil-simple" kind="tonal" label={lc('edit')} size="small" verticalAlignment="middle" onTap={editItem} />
                        </gridlayout>
                        <stacklayout class="item-notes" visibility={properties.notes ? 'visible' : 'collapse'}>
                            <label class="item-notes-label" text={lc('notes')} />
                            <label class="item-notes-text" text={properties.notes ?? ''} />
                        </stacklayout>
                    </stacklayout>
                {/if}

                {#if properties.opening_hours}
                    <InfoCard
                        expandable={!!hours}
                        expanded={!!expanded.hours}
                        hoursItem={hours ? item : null}
                        icon="ph-clock"
                        subtitle={hours ? null : properties.opening_hours}
                        title={lc('opening_hours')}
                        onToggle={() => toggle('hours')}
                    >
                        <OpeningHoursTable openingHours={hours?.oh} />
                    </InfoCard>
                {/if}

                {#if address}
                    <stacklayout class="item-card item-address" on:tap={() => share({ message: address }, { dialogTitle: lc('share') })}>
                        <gridlayout class="item-card-head" columns="auto,*">
                            <label class="item-card-icon" fontFamily={$fonts.ph} text="ph-map-pin" />
                            <stacklayout col={1} verticalAlignment="middle">
                                <label class="item-card-title" text={address} />
                                <label class="item-card-subtitle" text={lc('address')} />
                            </stacklayout>
                        </gridlayout>
                    </stacklayout>
                {:else if canGetAddress}
                    <stacklayout class="item-card item-address" on:tap={getItemAddress}>
                        <gridlayout class="item-card-head" columns="auto,*">
                            <label class="item-card-icon" fontFamily={$fonts.ph} text="ph-house-line" />
                            <stacklayout col={1} verticalAlignment="middle">
                                <label class="item-card-title" text={lc('address')} />
                                <label class="item-card-subtitle" color={colorPrimary} text={lc('get_address')} />
                            </stacklayout>
                        </gridlayout>
                    </stacklayout>
                {/if}

                {#each cards as card (card.id)}
                    <InfoCard
                        chips={expanded[card.id] ? [] : chipsOf(card.links)}
                        expandable={true}
                        expanded={!!expanded[card.id]}
                        icon={card.icon}
                        title={card.title}
                        onToggle={() => toggle(card.id)}
                    >
                        {#each card.links as link}
                            <gridlayout class="item-link" columns="auto,*,auto" on:tap={() => onLinkTap(link)} on:longPress={() => copyTextToClipboard(link.value)}>
                                <label class="item-link-icon" fontFamily={$fonts.ph} text={link.icon} />
                                <stacklayout col={1} verticalAlignment="middle">
                                    <label class="item-link-value" text={link.value} />
                                    <label class="item-card-subtitle" text={link.title} />
                                </stacklayout>
                                <label
                                    class="item-link-action"
                                    accessibilityLabel={link.id === 'phone' ? lc('sms') : lc('wikidata')}
                                    accessibilityRole={AccessibilityRole.Button}
                                    col={2}
                                    fontFamily={$fonts.ph}
                                    text={link.secondaryIcon ?? ''}
                                    visibility={link.secondaryIcon ? 'visible' : 'collapse'}
                                    on:tap={() => onLinkSecondaryTap(link)}
                                />
                            </gridlayout>
                        {/each}
                    </InfoCard>
                {/each}

                {#if devMode}
                    <JsonViewer backgroundColor={colorCanvas} jsonText={JSON.stringify(item, null, 4)} margin="8 12 0 12" padding={10} />
                {/if}

                <label class="item-attribution" text={attribution ?? ''} visibility={attribution ? 'visible' : 'collapse'} />
            </stacklayout>
        </scrollview>
    </PinnedMap>
    <appPageOverlay>
        <Button
            horizontalAlignment="right"
            icon="ph-navigation-arrow"
            kind={isEInk ? 'outline' : __IOS__ ? 'filled' : 'tonal'}
            label={lc('directions')}
            margin={`0 16 ${16 + (__ANDROID__ ? $windowInset.bottom : 0)} 0`}
            verticalAlignment="bottom"
            visibility={canGetDirections ? 'visible' : 'collapse'}
            onTap={getDirections}
        />
    </appPageOverlay>
</appPage>
