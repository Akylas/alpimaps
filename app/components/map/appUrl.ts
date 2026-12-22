import { ApplicationSettings } from '@nativescript/core';
import type { MassifMap } from '@nativescript-community/ui-massifmaps/api';
import type { IItem } from '~/models/Item';
import { type MapPos, toPosition } from '~/utils/geo';
import { parseUrlQueryParameters } from '~/utils/http';

const GEO_TEXT_REGEXP = /([+-]?([0-9]*[.])?[0-9])+\,([+-]?([0-9]*[.])?[0-9]+)(?:\(.*\))/;

export interface AppUrlDeps {
    // the map, the panels and the items module do not exist yet when a link arrives early
    getMap(): MassifMap;
    getDirectionsPanel(): { addStartPoint(pos: MapPos): unknown; addStopPoint(pos: MapPos): unknown };
    getSearchView(): { searchForQuery(query: string): unknown };
    getItemModule(): { importGPXFile(link: string): unknown; importGeoJSONFile(link: string): unknown };
    selectItem(options: { item: Partial<IItem>; isFeatureInteresting?: boolean }): unknown;
    showLoading(): unknown;
}

/** What to do with a link the app was opened with: a geo: position, a Google Maps route, a GPX/GeoJSON file or a search. */
export function createAppUrlHandler({ getDirectionsPanel, getItemModule, getMap, getSearchView, selectItem, showLoading }: AppUrlDeps) {
    return async (link: string) => {
        DEV_LOG && console.log('Got the following appURL', link);
        // a trip shared from SNCF Connect: offer to follow its trains
        if (__ANDROID__ && link.includes('sncf-connect.com')) {
            const legs = (await import('~/features/trains/sharedTrip')).parseSncfTripShare(link);
            if (legs) {
                (await import('~/features/trains/sharedTripOffer')).offerSharedTrip(legs);
                return;
            }
        }
        const loaded = !!getMap();
        const isGeoUrl = link.startsWith('geo:');
        let locationMatch = isGeoUrl ? null : link.match(GEO_TEXT_REGEXP);
        let query: string;
        if (isGeoUrl || locationMatch) {
            let pos: MapPos;
            let posName: string;
            let searchQuery: string;
            if (isGeoUrl) {
                const latlong = link.split(':')[1].split(',').map(parseFloat) as [number, number];
                if (latlong[0] !== 0 || latlong[1] !== 0) {
                    pos = { lat: latlong[0], lon: latlong[1] };
                }
                const params = parseUrlQueryParameters(link);
                if (params.hasOwnProperty('z')) {
                    const zoom = parseFloat(params.z);
                    if (loaded) {
                        getMap().camera().zoom(zoom);
                    } else {
                        ApplicationSettings.setNumber('mapZoom', zoom);
                    }
                }
                if (params.q) {
                    locationMatch = params.q.match(GEO_TEXT_REGEXP);
                    if (!locationMatch && !pos) {
                        query = params.q;
                    }
                }
            }
            if (locationMatch) {
                pos = { lat: parseFloat(locationMatch[2]), lon: parseFloat(locationMatch[1]) };
                if (locationMatch[3]) {
                    posName = decodeURIComponent(locationMatch[3]).replace(/\+/g, ' ');
                }
            }
            if (pos) {
                const item = {
                    properties: {
                        name: posName
                    },
                    geometry: {
                        coordinates: [pos.lon, pos.lat]
                    } as any
                };
                if (loaded) {
                    ApplicationSettings.remove('selectPosOnLoad');
                    getMap().camera().position(toPosition(pos));
                    selectItem({
                        item,
                        isFeatureInteresting: true
                    });
                    // geo:lat,lon?pf=1 opens the panorama directly: debug aid to reproduce the exact
                    // same viewpoint with one adb command, &ph=<degrees> aims it
                    if (isGeoUrl && parseUrlQueryParameters(link).pf) {
                        const { enterPeakFinder } = await import('~/mapModules/features/peakFinder');
                        const heading = parseFloat(parseUrlQueryParameters(link).ph);
                        await enterPeakFinder(item as any, isNaN(heading) ? undefined : heading);
                    }
                } else {
                    // happens before map ready
                    ApplicationSettings.setString('mapFocusPos', JSON.stringify(pos));
                    ApplicationSettings.setString('selectPosOnLoad', JSON.stringify(item));
                }
            }
            if (searchQuery) {
                query = decodeURIComponent(searchQuery).replace(/\+/g, ' ');
            }
        } else if (/(http(s?):\/\/)?((maps\.google\..*?\/)|((www\.)?google\..*?\/maps\/)|(goo.gl\/maps\/)).*/.test(link)) {
            const params = parseUrlQueryParameters(link);
            Object.keys(params).forEach((k) => {
                const value = params[k];
                if (k === 'saddr') {
                    if (value) {
                        if (/[\d.-]+,[\d.-]+/.test(value)) {
                            const pos = value.split(',').map(parseFloat);
                            getMap().camera().position([pos[1], pos[0]]);
                            getDirectionsPanel().addStartPoint({
                                lat: pos[0],
                                lon: pos[1]
                            });
                        }
                    }
                } else if (k === 'daddr') {
                    if (value) {
                        if (/[\d.-]+,[\d.-]+/.test(value)) {
                            const pos = value.split(',').map(parseFloat);
                            getMap().camera().position([pos[1], pos[0]]);
                            getDirectionsPanel().addStopPoint({
                                lat: pos[0],
                                lon: pos[1]
                            });
                        }
                    }
                }
            });
        } else if (link.endsWith('.gpx')) {
            showLoading();
            await getItemModule().importGPXFile(link);
        } else if (link.endsWith('.geojson')) {
            showLoading();
            await getItemModule().importGeoJSONFile(link);
        } else {
            query = decodeURIComponent(link).replace(/\+/g, ' ');
        }
        if (query) {
            if (loaded) {
                ApplicationSettings.remove('searchOnLoad');
                getSearchView().searchForQuery(query);
            } else {
                ApplicationSettings.setString('searchOnLoad', query);
            }
            getSearchView().searchForQuery(query);
        }
    };
}
