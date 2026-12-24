// Loops of a given length from a place, offline only: the item action that opens the panel. The panel and its pager are mounted by the map.
import { formatter } from '~/mapModules/ItemFormatter';
import { lc } from '~/helpers/locale';
import { getMapContext } from '~/mapModules/MapModule';
import { registerMapFeature } from '~/mapModules/mapFeatures';
import { packageService } from '~/services/PackageService';

/** Before the actions of a route (`directions` is 30), after the ones of the item itself */
const LOOP_ACTION_ORDER = 35;

registerMapFeature({
    id: 'loops',
    // the official Valhalla has no `round_trip`: it takes the offline routing data of the area, and an SDK that has the action
    itemActions: (item) => {
        if (item.geometry?.type !== 'Point' || item.route || !packageService.offlineRoutingSearchService()) {
            return [];
        }
        const [lon, lat] = item.geometry.coordinates;
        return [
            {
                id: 'loop',
                text: 'ph-repeat',
                tooltip: lc('loop_from_here'),
                order: LOOP_ACTION_ORDER,
                onTap: () => getMapContext().mapModules.loopPanel.open({ start: { lat, lon }, name: formatter.getItemTitle(item) })
            }
        ];
    }
});
