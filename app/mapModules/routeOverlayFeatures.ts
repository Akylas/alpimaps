import { osmicon } from '~/helpers/formatter';
import type { IItem } from '~/models/Item';
import { formatter } from '~/mapModules/ItemFormatter';

/** what a selected route draws on the map apart from its line: the waypoints, the steps, the top of each ascent */
export function routeOverlayFeatures(item: IItem) {
    const features = [];
    if (item.route.waypoints?.length > 0) {
        // DEV_LOG && console.log('waypoints', JSON.stringify(item.route.waypoints));
        item.route.waypoints.forEach((p) => {
            if (p.properties.showOnMap) {
                features.push({
                    geometry: p.geometry,
                    type: 'Feature',
                    properties: {
                        ...p.properties,
                        class: 'waypoint',
                        icon: p.properties.style?.icon ?? osmicon(formatter.geItemIcon(p), true)
                    }
                });
            }
        });
    }
    if (item.route.steps?.length > 0) {
        features.push(
            ...item.route.steps.map((p) => ({
                geometry: p.geometry,
                type: 'Feature',
                properties: {
                    class: 'step',
                    distFromStart: p.distFromStart,
                    distToEnd: p.distToEnd,
                    level: p.level,
                    distFromStartStr: p.distFromStartStr,
                    distToEndStr: p.distToEndStr
                }
            }))
        );
    }
    if (item.profile?.ascents?.length > 0) {
        const positions = item.geometry?.['coordinates'];
        item.profile.ascents.forEach((a) => {
            const actualIndex = Math.max(0, Math.min(a.highestPointIndex, positions.length - 1));
            const position = positions[actualIndex];
            features.push({
                geometry: {
                    type: 'Point',
                    coordinates: position
                },
                type: 'Feature',
                properties: {
                    class: 'waypoint',
                    icon: '',
                    iconSize: 10,
                    iconDx: 0.5,
                    iconDy: -1
                }
            });
        });
    }
    return features;
}
