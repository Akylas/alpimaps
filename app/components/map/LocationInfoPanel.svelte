<script context="module" lang="ts">
    import { getAirportPressureAtLocation, getAltitude, isSensorAvailable, startListeningForSensor, stopListeningForSensor } from '@nativescript-community/sensors';
    import { prompt } from '@nativescript-community/ui-dialogs';
    import type { ApplicationEventData, GridLayout, Label } from '@nativescript/core';
    import { Application } from '@nativescript/core';
    import { onDestroy, onMount } from 'svelte';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import Surface from '~/components/ui/Surface.svelte';
    import type { GeoHandler, GeoLocation, UserLocationdEventData } from '~/handlers/GeoHandler';
    import { UNITS, convertValueToUnit } from '~/helpers/formatter';
    import { l, lc } from '~/helpers/locale';
    import { isEInk } from '~/helpers/theme';
    import { getMapContext } from '~/mapModules/MapModule';
    import { onServiceLoaded } from '~/services/BgService.common';
    import { networkService } from '~/services/NetworkService';
    import { packageService } from '~/services/PackageService';
    import { colors, fonts } from '~/variables';
</script>

<script lang="ts">
    $: ({ colorOnSurface, colorOnSurfaceVariant } = $colors);
    $: iconColor = isEInk ? colorOnSurface : colorOnSurfaceVariant;
    $: unitColor = iconColor;
    let geoHandler: GeoHandler;
    let gridLayout: NativeViewElementNode<GridLayout>;
    let firstCell: NativeViewElementNode<Label>;

    let showLocationInfo = false;
    /** forced off whatever the user toggled, eg while navigating: a passed `visibility` would lose to the one below */
    export let hidden = false;
    const hasBarometer = isSensorAvailable('barometer');
    let listeningForBarometer = false;
    let referencePressure = null;
    let airportRefName: string = null;
    let currentAltitude: number = null;
    let shownAltitude: number | string = null;
    let currentLocation: GeoLocation = null;

    const mapContext = getMapContext();
    // mapContext.onVectorElementClicked((data) => {
    //     const { metaData } = data;
    //     // the user marker is the app's own: `metaData` is what it was registered with
    //     if (metaData['userMarker'] === true || metaData['userMarker'] === 'true') {
    //         switchLocationInfo();
    //         return true;
    //     }
    // });
    export function isLocationInfoShown() {
        return showLocationInfo;
    }
    export function switchLocationInfo() {
        showLocationInfo = !showLocationInfo;
        if (showLocationInfo) {
            loadView();
        }
    }

    function moveToUserLocation() {
        mapContext.mapModule('userLocation')?.moveToUserLocation();
    }

    export function getNativeView() {
        return gridLayout && gridLayout.nativeView;
    }

    $: {
        const module = mapContext.mapModule('userLocation');
        if (module) {
            if (showLocationInfo) {
                module.on('location', onNewLocation);
                onNewLocation({ data: module.lastUserLocation } as any);
            } else {
                module.off('location', onNewLocation);
                if (listeningForBarometer) {
                    stopBarometerAltitudeUpdate();
                }
            }
        }
    }
    $: {
        if (listeningForBarometer) {
            if (!referencePressure) {
                shownAltitude = l('no_ref');
            }
            shownAltitude = currentAltitude !== null ? currentAltitude : '-  ';
        } else if (currentAltitude !== null) {
            shownAltitude = currentAltitude;
        } else {
            shownAltitude = currentLocation && currentLocation.altitude !== undefined ? currentLocation.altitude : '-  ';
        }
    }

    onMount(() => {
        Application.on(Application.backgroundEvent, onAppPause);
        Application.on(Application.foregroundEvent, onAppResume);
    });
    onDestroy(() => {
        Application.off(Application.backgroundEvent, onAppPause);
        Application.off(Application.foregroundEvent, onAppResume);
    });

    onServiceLoaded((handler: GeoHandler) => {
        geoHandler = handler;
    });

    async function onNewLocation(e: UserLocationdEventData) {
        currentLocation = e.data;
        if (currentLocation) {
            currentAltitude = currentLocation.altitude;
        } else {
            currentAltitude = null;
        }
    }
    function startBarometer() {
        if (listeningForBarometer) {
            startListeningForSensor('barometer', onSensor, 1000);
        }
    }
    function stopBarometer() {
        if (listeningForBarometer) {
            stopListeningForSensor('barometer', onSensor);
        }
    }

    function startBarometerAltitudeUpdate() {
        if (!listeningForBarometer) {
            listeningForBarometer = true;
            startBarometer();
        }
    }
    function stopBarometerAltitudeUpdate() {
        if (listeningForBarometer) {
            stopBarometer();
            listeningForBarometer = false;
        }
    }
    function switchBarometer() {
        if (listeningForBarometer) {
            stopBarometerAltitudeUpdate();
        } else {
            startBarometerAltitudeUpdate();
        }
    }
    function resetReference() {
        referencePressure = null;
        airportRefName = null;
    }
    async function getNearestAirportPressure() {
        referencePressure = null;
        airportRefName = null;
        if (!networkService.connected || packageService.hasElevation()) {
            return;
        }
        return geoHandler.enableLocation().then(() => {
            geoHandler
                .getLocation({ maximumAge: 120000 })
                .then((r) => getAirportPressureAtLocation(AVWX_API_KEY, r.lat, r.lon))
                .then((r) => {
                    referencePressure = r.pressure;
                    airportRefName = r.name;
                    alert(`found nearest airport pressure ${r.name} with pressure:${r.pressure} hPa`);
                })
                .catch((err) => {
                    alert(`could not find nearest airport pressure: ${err}`);
                });
        });
    }
    async function onSensor(data, sensor: string) {
        switch (sensor) {
            case 'barometer':
                if (referencePressure != null) {
                    currentAltitude = Math.round(getAltitude(data.pressure, referencePressure));
                    stopBarometer();
                    if (listeningForBarometer) {
                        setTimeout(() => {
                            startBarometer();
                        }, 5000);
                    }
                } else if (currentLocation && Date.now() - currentLocation.timestamp < 60 * 1000 * 10 && currentAltitude) {
                    stopBarometer();
                    let assumedTemp = 15;
                    const result = await prompt({
                        title: lc('current_temperature'),
                        // message: this.$tc('change_glasses_name'),
                        okButtonText: l('set'),
                        cancelButtonText: l('cancel'),
                        autoFocus: true,
                        defaultText: assumedTemp + ''
                    });
                    if (result && !!result.result && result.text.length > 0) {
                        assumedTemp = parseFloat(result.text);
                    }
                    referencePressure = data.pressure * Math.pow(1 - (0.0065 * currentLocation.altitude) / (assumedTemp + 0.0065 * currentLocation.altitude + 273.15), -5.257);

                    if (listeningForBarometer) {
                        setTimeout(() => {
                            startBarometer();
                        }, 5000);
                    }
                }
                break;
        }
    }
    let wasListeningForBarometerBeforePause = false;
    const dontListenForBarometerWhilePaused = true;
    function onAppResume(args: ApplicationEventData) {
        if (wasListeningForBarometerBeforePause) {
            startBarometerAltitudeUpdate();
            wasListeningForBarometerBeforePause = false;
        }
    }
    function onAppPause(args: ApplicationEventData) {
        if (listeningForBarometer) {
            if (dontListenForBarometerWhilePaused) {
                wasListeningForBarometerBeforePause = true;
                stopBarometerAltitudeUpdate();
            }
        }
    }
    let loaded = false;
    const loadedListeners = [];
    async function loadView() {
        if (!loaded) {
            await new Promise((resolve) => {
                loadedListeners.push(resolve);
                loaded = true;
            });
        }
    }
    $: {
        if (firstCell) {
            loadedListeners.forEach((listener) => listener());
        }
    }
    $: speedFormatted = convertValueToUnit(currentLocation?.speed * 3.6, UNITS.SpeedKm);
    $: altitudeFormatted = convertValueToUnit(shownAltitude, UNITS.Meters);
</script>

<!-- one floating row, 44 high: speed and altitude, an icon before each value. The wrapper has the margins and takes the taps; it does not clip, or on Android it would cut the shadow of the surface -->
<gridlayout
    {...$$restProps}
    bind:this={gridLayout}
    id="locationInfo"
    clipToBounds={false}
    visibility={showLocationInfo && !hidden ? 'visible' : 'collapse'}
    on:tap={moveToUserLocation}
    on:swipe={switchLocationInfo}
>
    <Surface class="map-readout" horizontalAlignment="left" kind="floating" verticalAlignment="top">
        {#if loaded}
            <gridlayout columns="auto,auto,auto" height={44} horizontalAlignment="left" padding="0 14">
                <label bind:this={firstCell} class="map-readout-cell">
                    <span color={iconColor} fontFamily={$fonts.ph} fontSize={18} text="ph-speedometer " />
                    <span text={String(speedFormatted[0] || '-')} />
                    <span color={unitColor} fontSize={11} fontWeight="normal" text={` ${speedFormatted[1]}`} />
                </label>
                <label class="map-readout-cell" col={1} marginLeft={16}>
                    <span color={iconColor} fontFamily={$fonts.ph} fontSize={18} text={listeningForBarometer ? 'ph-gauge ' : 'ph-mountains '} />
                    <span text={String(altitudeFormatted[0] || '-')} />
                    <span color={unitColor} fontSize={11} fontWeight="normal" text={` ${altitudeFormatted[1]}`} />
                    <span color={unitColor} fontSize={9} fontWeight="normal" text={listeningForBarometer && airportRefName ? `  ${airportRefName}` : ''} />
                </label>
                {#if hasBarometer}
                    <stacklayout col={2} marginLeft={8} orientation="horizontal" verticalAlignment="middle">
                        <RoundButton accessibilityLabel={lc('barometer')} icon="ph-gauge" selected={listeningForBarometer} size="compact" onTap={switchBarometer} />
                        {#if listeningForBarometer}
                            <RoundButton accessibilityLabel={lc('airport')} icon="ph-flip-vertical" size="compact" onTap={getNearestAirportPressure} />
                        {/if}
                    </stacklayout>
                {/if}
            </gridlayout>
        {/if}
    </Surface>
</gridlayout>
