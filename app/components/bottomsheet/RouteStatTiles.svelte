<script lang="ts">
    // the route's totals as compact tiles, an icon for a label; on the route, each also shows what is
    // left to the end, behind the finish flag, in the accent
    import { View } from '@nativescript/core';
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import { onDestroy } from 'svelte';
    import { convertDurationSeconds, convertElevation, formatDistance } from '~/helpers/formatter';
    import { isEInk } from '~/helpers/theme';
    import { getMapContext } from '~/mapModules/MapModule';
    import type { Item } from '~/models/Item';
    import { leaveNow, routeAnalysisChanges } from '~/routeFeatures/analysisRunner';
    import { focusKeyOf } from '~/routeFeatures/lens/routeFocusStore';
    import { selectLens } from '~/routeFeatures/lens/routeLensStore';
    import { type LensId, routeFeatures, routeLenses, routeTiles } from '~/routeFeatures/registry';
    import { DismissReasons } from '@nativescript-community/ui-snackbar';
    import { showSnack } from '@shared/utils/ui';
    import { lc } from '~/helpers/locale';
    import { showToolTip } from '~/utils/ui';
    import { colors, fonts } from '~/variables';
    import { classes } from '../ui/classes';

    const DOCKED_TILE_HEIGHT = 44;

    export let item: Item;
    /** the sheet's width: a narrow one has no room for the icon of the first tiles */
    export let sheetWidth: number;
    /** the tiles, by key, shown elsewhere */
    export let omit: string[] = [];
    /** the tiles of the docked item sheet (v8): drawn by `.info-tile`, 44 high; the route page keeps its own look */
    export let docked = false;

    // no payload: the listener gets `undefined`
    interface $$Events {
        lens: undefined;
        when: undefined;
    }
    const dispatch = createEventDispatcher<$$Events>();
    const NARROW_WIDTH = 360;

    let { colorError, colorHairline, colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSurfaceFill } = $colors;
    $: ({ colorError, colorHairline, colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSurfaceFill } = $colors);

    let remaining: { distance?: string; time?: string; ascent?: string } = null;

    // the same event the elevation chart feeds, from a tap on it or a location on the route
    function onRouteData(event) {
        // another route's profile: nothing to do with these tiles
        if (focusKeyOf(event.item) !== focusKeyOf(item)) {
            return;
        }
        if (!event.remainingDistance) {
            remaining = null;
            return;
        }
        const data = event.itemData;
        remaining = {
            distance: formatDistance(event.remainingDistance),
            time: !isNaN(event.remainingTime) ? convertDurationSeconds(event.remainingTime) : null,
            ascent: data && !isNaN(data.dp) && event.dplus - data.dp > 0 ? convertElevation(event.dplus - data.dp) : null
        };
    }
    const itemsModule = getMapContext().mapModule('items');
    itemsModule.on('user_onroute_data', onRouteData);
    onDestroy(() => itemsModule.off('user_onroute_data', onRouteData));
    $: if (item) {
        remaining = null;
    }

    // the clock moves a departure on: one that was ahead may have gone
    let now = Date.now();
    const clockTimer = setInterval(() => (now = Date.now()), 60000);
    onDestroy(() => clearInterval(clockTimer));
    // `>= 0` is always true: it reruns this when the analysis changed in place, the arrival under the time follows
    $: tiles = $routeAnalysisChanges >= 0 && now > 0 ? routeTiles($routeFeatures, { item }).filter((tile) => !omit.includes(tile.key)) : [];
    $: narrow = sheetWidth < NARROW_WIDTH;

    // the red outline alone does not say why: the snackbar does, and offers leaving now; a long press plans another time
    async function explainStale(tile: (typeof tiles)[number]) {
        const result = await showSnack({ message: `${tile.label}. ${lc('when_departure_hint')}`, actionText: lc('when_use_now'), hideDelay: 10000 });
        if (result?.reason === DismissReasons.ACTION) {
            leaveNow(item);
        }
    }
    function onTileTap(tile: (typeof tiles)[number]) {
        if (tile.stale) {
            explainStale(tile);
        } else if (tile.opensWhen) {
            dispatch('when');
        } else if (tile.lens) {
            showLens(tile.lens);
        }
    }

    // a tile with a lens reads the route in it, and the sheet shows the card that has it
    function showLens(id: LensId) {
        if (routeLenses($routeFeatures, { item }).some((lens) => lens.id === id)) {
            selectLens(id);
            dispatch('lens');
        }
    }
</script>

<gridlayout columns={tiles.map((tile) => (tile.weight ?? 1) + '*').join(',') || '*'} height={docked ? DOCKED_TILE_HEIGHT : 40} padding={docked ? '0 12' : '0 7'} {...$$restProps}>
    {#each tiles as tile, index}
        <!-- the second line: what is left to the end for the selected point, else the tile's own -->
        {@const hideIcon = narrow && (tile.key === 'distance' || tile.key === 'time')}
        {@const second = remaining?.[tile.key] ? { icon: 'mdi-flag-checkered', text: remaining[tile.key], remaining: true } : tile.sub && { ...tile.sub, remaining: false }}
        {@const color = second?.remaining ? (isEInk ? colorOnSurface : colorPrimary) : colorOnSurfaceVariant}
        {@const box = docked
            ? { class: classes('info-tile', tile.alert && 'alert') }
            : {
                  backgroundColor: colorSurfaceFill,
                  borderColor: tile.alert ? (isEInk ? colorOnSurface : colorError) : colorHairline,
                  borderRadius: 10,
                  borderWidth: tile.alert ? (isEInk ? 2.5 : 1.5) : isEInk ? 1 : 0,
                  height: 40,
                  margin: '0 3',
                  padding: '0 6'
              }}
        <gridlayout
            {...box}
            col={index}
            rippleColor={tile.lens || tile.opensWhen ? colorPrimary : null}
            rows="*,auto,auto,*"
            on:tap={() => onTileTap(tile)}
            on:longPress={(event) => (tile.stale ? dispatch('when') : event.object instanceof View && showToolTip(tile.label, event.object))}>
            <!-- the value and the line under it, centred together -->
            <canvaslabel fontSize={14} height={18} row={1}>
                <cspan color={colorOnSurfaceVariant} fontFamily={$fonts.mdi} fontSize={14} text={hideIcon ? '' : tile.icon} verticalAlignment="middle" />
                <cspan color={colorOnSurface} fontWeight="bold" paddingLeft={hideIcon ? 0 : 17} text={tile.value} verticalAlignment="middle" />
            </canvaslabel>
            <!-- always there, so a cursor showing or leaving does not change what the tile holds -->
            <canvaslabel fontSize={11} height={15} row={2} visibility={second ? 'visible' : 'collapse'}>
                <cspan {color} fontFamily={$fonts.mdi} fontSize={11} text={second?.icon ?? ''} verticalAlignment="middle" />
                <cspan {color} fontWeight={second?.remaining ? 'bold' : 'normal'} paddingLeft={14} text={second?.text ?? ''} verticalAlignment="middle" />
            </canvaslabel>
        </gridlayout>
    {/each}
</gridlayout>
