import type { IItem } from '~/models/Item';
import { routeFeatureChanges, routeFeatures } from '~/routeFeatures/registry';
import { navigationItem } from '~/stores/navigationStore';
import { clearTimeout, setTimeout } from '~/utils/utils';
import { getMapContext } from './MapModule';

const mapContext = getMapContext();

/** ms of calm after a route feature's change before the selected route is drawn again */
export const ROUTE_FEATURE_REFRESH_DELAY = 120;

/** calls `redraw` when something that changes what is drawn with the selected route does. Returns what stops it. */
export function watchSelectedRouteRedraw(redraw: (selected: IItem) => void) {
    // a feature switched on or off changes what is drawn with the selected route
    let first = true;
    const unsubscribeRouteFeatures = routeFeatures.subscribe(() => {
        const selected = mapContext.getSelectedItem();
        if (!first && selected?.route) {
            redraw(selected);
        }
        first = false;
    });
    // and so does a change one of them announces: another lens, a section focused
    let firstChange = true;
    let pendingRefresh: ReturnType<typeof setTimeout>;
    const unsubscribeChanges = routeFeatureChanges.subscribe(() => {
        if (firstChange) {
            firstChange = false;
            return;
        }
        // a slider dragged announces a change at each step: the route is drawn once the changes stop
        clearTimeout(pendingRefresh);
        pendingRefresh = setTimeout(() => {
            const selected = mapContext.getSelectedItem();
            if (selected?.route) {
                redraw(selected);
            }
        }, ROUTE_FEATURE_REFRESH_DELAY);
    });
    // following a route moves what is drawn with it to the navigation layer, and back
    let firstNavigation = true;
    const unsubscribeNavigation = navigationItem.subscribe(() => {
        // with nothing selected too: the route focus the navigation set goes when it stops
        if (!firstNavigation) {
            redraw(mapContext.getSelectedItem());
        }
        firstNavigation = false;
    });
    return () => {
        unsubscribeRouteFeatures();
        clearTimeout(pendingRefresh);
        unsubscribeChanges();
        unsubscribeNavigation();
    };
}
