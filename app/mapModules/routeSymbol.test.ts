import { describe, expect, it } from 'vitest';
import { routeSymbol } from './routeSymbol';

// what the map draws for a route with no way color of its own (dev_assets/styles/massif/app-routes.mss)
const BICYCLE_BY_NETWORK = { 1: '#3920b6', 2: '#1f4cd6', 3: '#1193d4', 4: '#307de8' };

describe('routeSymbol', () => {
    it('keeps the osmc symbol of the route', () => {
        expect(routeSymbol({ symbol: 'yellow:white:yellow_bar', class: 'hiking', network: 4 })).toBe('yellow:white:yellow_bar');
        expect(routeSymbol({ symbol: 'red:white:red_lower:50:black', class: 'hiking', network: 2 })).toBe('red:white:red_lower:50:black');
    });

    it('fills what a short symbol leaves out, which the canvas cannot draw without', () => {
        expect(routeSymbol({ symbol: 'yellow', class: 'hiking' })).toBe('yellow:white:yellow_bar');
        expect(routeSymbol({ symbol: 'blue:white', class: 'hiking' })).toBe('blue:white:blue_bar');
    });

    it('takes the color the map draws when the route has no way color', () => {
        for (const symbol of [undefined, '', 17, '17', ':white:', 'white:white']) {
            expect(routeSymbol({ symbol: symbol as string, class: 'bicycle', network: 3 }), String(symbol)).toBe(`${BICYCLE_BY_NETWORK[3]}:white:${BICYCLE_BY_NETWORK[3]}_bar`);
        }
    });

    it('draws a bicycle route in the blue of its network', () => {
        for (const [network, color] of Object.entries(BICYCLE_BY_NETWORK)) {
            expect(routeSymbol({ class: 'bicycle', network: Number(network) })).toBe(`${color}:white:${color}_bar`);
        }
    });

    it('draws a hiking route of the other classes in one neutral, not the pink or red of a network', () => {
        const unmarked = routeSymbol({ class: 'hiking', network: 4 });
        expect(unmarked).toBe(routeSymbol({ class: 'foot', network: 2 }));
        expect(unmarked).not.toContain('red');
        expect(unmarked).not.toBe(routeSymbol({ class: 'bicycle' }));
    });

    it('is the old blue bar for what is not a route', () => {
        expect(routeSymbol({ color: 'green' })).toBe('blue:white:green_bar');
        expect(routeSymbol({})).toBe('blue:white:blue_bar');
    });
});
