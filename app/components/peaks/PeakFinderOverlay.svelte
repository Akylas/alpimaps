<script lang="ts">
    // Peak finder chrome: everything here writes a store and the module does the work.
    // Mounted by `Map.svelte` only the first time the mode is entered.
    import { onDestroy } from 'svelte';
    import Button from '~/components/ui/Button.svelte';
    import FloatingCard from '~/components/ui/FloatingCard.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import { MAP_GAP, bottomSafeInset } from '~/components/ui/metrics';
    import { convertElevation, formatDistance } from '~/helpers/formatter';
    import { getCompassInfo } from '~/helpers/geolib';
    import { l, lc } from '~/helpers/locale';
    import { applyViewpointElevation, exitPeakFinder, flyToSelectedPeak, showPeakFinderSettings, toggleArMode, toggleHeadingFollowing } from '~/mapModules/features/peakFinder';
    import { openSkyWikipedia } from '~/mapModules/features/peakFinderCelestial';
    import {
        PEAK_FINDER_ELEVATION_GROWTH,
        PEAK_FINDER_ELEVATION_MAX,
        PEAK_FINDER_ELEVATION_RATE,
        PEAK_FINDER_ELEVATION_RATE_MAX,
        PEAK_FINDER_ELEVATION_STEP,
        peakFinderArActive,
        peakFinderArDark,
        peakFinderCalibrationNeeded,
        peakFinderDark,
        peakFinderDarkActive,
        peakFinderElevation,
        peakFinderHeading,
        peakFinderHeadingFollowing,
        peakFinderLook,
        peakFinderMinElevation,
        peakFinderSelectedPeak,
        peakFinderSelectedSky,
        peakFinderSelectedSkyPass
    } from '~/stores/terrainStore';
    import { clearInterval, setInterval } from '~/utils/utils';
    import { showToolTip } from '@shared/utils/ui';
    import { colors, fonts, screenHeightDips, screenWidthDips, windowInset } from '~/variables';

    // the size of the map's own round buttons
    const buttonSize = __ANDROID__ ? 'large' : 'normal';
    // the shorter side, so the cards fit either way the phone is held
    const cardWidth = Math.min(460, Math.min(screenWidthDips, screenHeightDips) - 2 * MAP_GAP);

    $: compass = getCompassInfo($peakFinderHeading);

    // under the home indicator or the gesture bar: iOS reports it apart from the window inset
    $: bottomInset = __IOS__ ? bottomSafeInset() : $windowInset.bottom;
    $: ({ colorError } = $colors);
    $: peakDetail = $peakFinderSelectedPeak
        ? [$peakFinderSelectedPeak.elevation !== undefined ? convertElevation($peakFinderSelectedPeak.elevation) : null, l('peak_away', formatDistance($peakFinderSelectedPeak.distance))].filter(Boolean).join(' · ')
        : '';

    // elevation arrows (as peakfinder.com): tap = one step, hold = accelerating climb,
    // dragging while held takes the direction over from the arrow that was pressed
    const ELEVATION_TICK_MS = 50;
    /** Before the continuous climb starts, so a tap stays a single step. */
    const ELEVATION_HOLD_DELAY_MS = 300;
    /** How far the finger has to travel before it, and not the arrow, decides the direction (dip). */
    const ELEVATION_DRAG_THRESHOLD = 12;

    let holdTimer = null;
    let holdDirection = 0;
    let holdStartY = 0;
    let holdSeconds = 0;

    function changeElevation(delta: number) {
        const value = Math.max($peakFinderMinElevation, Math.min(PEAK_FINDER_ELEVATION_MAX, $peakFinderElevation + delta));
        if (value === $peakFinderElevation) {
            return;
        }
        peakFinderElevation.set(value);
        // a terrain property write, not a camera move, so it lands on the next frame
        applyViewpointElevation(value);
    }

    function startHolding(direction: number) {
        stopHolding();
        holdDirection = direction;
        holdSeconds = 0;
        holdTimer = setInterval(() => {
            holdSeconds += ELEVATION_TICK_MS / 1000;
            if (holdSeconds * 1000 < ELEVATION_HOLD_DELAY_MS) {
                return;
            }
            // geometric on the current height, not on hold time: a constant fraction per second
            const rate = Math.min(PEAK_FINDER_ELEVATION_RATE_MAX, PEAK_FINDER_ELEVATION_RATE + $peakFinderElevation * PEAK_FINDER_ELEVATION_GROWTH);
            changeElevation((holdDirection * rate * ELEVATION_TICK_MS) / 1000);
        }, ELEVATION_TICK_MS);
    }

    function stopHolding() {
        if (holdTimer) {
            clearInterval(holdTimer);
            holdTimer = null;
        }
        holdDirection = 0;
    }
    onDestroy(stopHolding);

    function onElevationTouch(event, direction: number) {
        switch (event.action) {
            case 'down':
                holdStartY = event.getY();
                changeElevation(direction * PEAK_FINDER_ELEVATION_STEP);
                startHolding(direction);
                break;
            case 'move': {
                // Screen y grows downwards, so a finger moving UP is a positive travel.
                const travel = holdStartY - event.getY();
                if (Math.abs(travel) > ELEVATION_DRAG_THRESHOLD) {
                    holdDirection = travel > 0 ? 1 : -1;
                }
                break;
            }
            default:
                stopHolding();
                break;
        }
    }
</script>

<!-- the top bar, the controls over the middle and the bottom stack: a docked sheet for a peak, the card of the sky object above it -->
<gridlayout isPassThroughParentEnabled={true} rows="auto,*,auto" {...$$restProps}>
    <!-- close is a corner button on every platform: a Mac window has no back gesture -->
    <gridlayout
        columns="auto,*,auto"
        isPassThroughParentEnabled={true}
        margin={`${$windowInset.top + MAP_GAP} ${$windowInset.right + MAP_GAP} 0 ${$windowInset.left + MAP_GAP}`}
        verticalAlignment="top">
        <RoundButton accessibilityLabel={lc('close')} floating={true} icon="ph-x" onLongPress={() => showToolTip(lc('close'))} onTap={() => exitPeakFinder()} size={buttonSize} />
        <Surface class="ui-status-pill" col={1} horizontalAlignment="center" kind="floating" shape="capsule" verticalAlignment="middle">
            <gridlayout columns="auto,auto">
                <label class="ph pk-heading-icon" text="ph-compass" />
                <label class="ui-status-pill-text" col={1} text={`${compass.exact} ${Math.round($peakFinderHeading)}°`} />
            </gridlayout>
        </Surface>
        <RoundButton
            accessibilityLabel={lc('settings')}
            col={2}
            floating={true}
            icon="ph-gear"
            onLongPress={() => showToolTip(lc('settings'))}
            onTap={() => showPeakFinderSettings()}
            size={buttonSize} />
    </gridlayout>

    <!-- a toggle that is on is filled and bold: a tint alone would be invisible on e-ink -->
    <Surface
        class="pk-bar"
        horizontalAlignment="left"
        kind="floating"
        marginLeft={$windowInset.left + MAP_GAP}
        padding="4"
        row={1}
        rowSpan={2}
        shape="capsule"
        verticalAlignment="middle">
        <stacklayout>
            <!-- a Mac has no sensors: nothing to follow, no camera to overlay -->
            {#if !__CATALYST__}
                <RoundButton
                    accessibilityLabel={lc('compass')}
                    icon="ph-compass"
                    onLongPress={() => showToolTip(lc('compass'))}
                    onTap={() => toggleHeadingFollowing()}
                    plain={true}
                    selected={$peakFinderHeadingFollowing}
                    size="bar" />
                <RoundButton
                    accessibilityLabel={lc('ar_mode')}
                    icon="ph-camera"
                    onLongPress={() => showToolTip(lc('ar_mode'))}
                    onTap={() => toggleArMode()}
                    plain={true}
                    selected={$peakFinderArActive}
                    size="bar" />
            {/if}
            <RoundButton
                accessibilityLabel={lc('toggle_look')}
                icon="ph-mountains"
                onLongPress={() => showToolTip(lc('toggle_look'))}
                onTap={() => peakFinderLook.set($peakFinderLook === 'realistic' ? 'relief' : 'realistic')}
                plain={true}
                selected={$peakFinderLook === 'realistic'}
                size="bar" />
            <RoundButton
                accessibilityLabel={lc('dark_mode')}
                icon="ph-circle-half"
                onLongPress={() => showToolTip(lc('dark_mode'))}
                onTap={() => ($peakFinderArActive ? peakFinderArDark.set(!$peakFinderArDark) : peakFinderDark.set(!$peakFinderDark))}
                plain={true}
                selected={$peakFinderDarkActive}
                size="bar" />
            <RoundButton
                accessibilityLabel={lc('sky')}
                icon="ph-shooting-star"
                onLongPress={() => showToolTip(lc('sky'))}
                onTap={() => showPeakFinderSettings('sky')}
                plain={true}
                size="bar" />
        </stacklayout>
    </Surface>

    <!-- the arrows of the elevation, one capsule with the height between them -->
    <Surface class="pk-stepper" horizontalAlignment="right" kind="floating" marginRight={$windowInset.right + MAP_GAP} row={1} rowSpan={2} shape="capsule" verticalAlignment="middle">
        <stacklayout>
            <label class="ph pk-step" text="ph-caret-up" on:touch={(event) => onElevationTouch(event, 1)} />
            <label class="pk-step-value" text={`+${Math.round($peakFinderElevation)}`} />
            <label class="pk-step-unit" text="m" />
            <label class="ph pk-step" text="ph-caret-down" on:touch={(event) => onElevationTouch(event, -1)} />
        </stacklayout>
    </Surface>

    <RoundButton
        accessibilityLabel={lc('calibration_needed')}
        color={colorError}
        floating={true}
        horizontalAlignment="right"
        icon="alpimaps-compass-calibrate"
        iconFontFamily={$fonts.app}
        marginBottom={MAP_GAP}
        marginRight={$windowInset.right + MAP_GAP}
        onTap={() => showToolTip(lc('calibration_needed'))}
        row={1}
        size={buttonSize}
        verticalAlignment="bottom"
        visibility={$peakFinderCalibrationNeeded ? 'visible' : 'collapse'} />

    <!-- the docked peak sheet reaches under the home indicator itself, the cards above the screen edge need its room -->
    <stacklayout isPassThroughParentEnabled={true} paddingBottom={$peakFinderSelectedPeak ? 0 : bottomInset} row={2} verticalAlignment="bottom">
        <FloatingCard
            horizontalAlignment="center"
            marginBottom={MAP_GAP}
            width={Math.min(cardWidth, 340)}
            visibility={$peakFinderSelectedSky ? 'visible' : 'collapse'}>
            <gridlayout columns="auto,*,auto">
                <label class="ph pk-card-icon" text="ph-sparkle" />
                <stacklayout col={1} verticalAlignment="middle">
                    <label class="pk-card-title" lineBreak="end" maxLines={1} text={$peakFinderSelectedSky?.name ?? ''} />
                    <label class="pk-card-subtitle" lineBreak="end" maxLines={1} text={$peakFinderSelectedSky?.detail ?? ''} visibility={$peakFinderSelectedSky?.detail ? 'visible' : 'collapse'} />
                    <label class="pk-card-subtitle" lineBreak="end" maxLines={1} text={$peakFinderSelectedSkyPass ?? ''} visibility={$peakFinderSelectedSkyPass ? 'visible' : 'collapse'} />
                </stacklayout>
                <RoundButton
                    accessibilityLabel={lc('open_wikipedia')}
                    col={2}
                    icon="ph-book-open-text"
                    onLongPress={() => showToolTip(lc('open_wikipedia'))}
                    onTap={() => $peakFinderSelectedSky && openSkyWikipedia($peakFinderSelectedSky)}
                    size="bar"
                    tonal={true} />
            </gridlayout>
        </FloatingCard>

        <!-- the selected peak: docked, under the home indicator -->
        <Surface class="pk-peak" kind="sheet" visibility={$peakFinderSelectedPeak ? 'visible' : 'collapse'}>
            <gridlayout class="pk-peak-content" columns="auto,*,auto" paddingBottom={bottomInset + 8} rows="auto,auto">
                <absolutelayout class="ui-grabber" colSpan={3} marginTop={-6} />
                <label class="ph pk-tile" row={1} text="ph-mountains" />
                <stacklayout col={1} row={1} verticalAlignment="middle">
                    <label class="pk-peak-name" lineBreak="end" maxLines={1} text={$peakFinderSelectedPeak?.name ?? ''} />
                    <label class="pk-card-subtitle" lineBreak="end" maxLines={1} text={peakDetail} />
                </stacklayout>
                <Button col={2} icon="ph-paper-plane-tilt" kind="filled" label={lc('fly_there')} onTap={() => flyToSelectedPeak()} row={1} verticalAlignment="middle" />
            </gridlayout>
        </Surface>
    </stacklayout>
</gridlayout>
