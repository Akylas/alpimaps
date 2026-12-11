// No NativeScript import: the legend symbol of a waymarked route, kept pure.

export interface RouteSymbolProps {
    symbol?: string | number;
    class?: string;
    network?: number;
    color?: string;
}

// what the map draws for a route with no way color of its own: keep in step with app-routes.mss
const UNMARKED_BICYCLE = ['#3920b6', '#1f4cd6', '#1193d4', '#307de8'];
const UNMARKED_HIKING = '#606b76';

/**
 * The osmc symbol the legend draws: the route's own, completed (the canvas needs a background and a foreground), or the
 * color the map draws it in when it has no way color (none, white, or a table id in tiles built with --route_symbol_id).
 */
export function routeSymbol(props: RouteSymbolProps) {
    const isRoute = props.class === 'bicycle' || props.class === 'hiking' || props.class === 'foot';
    const symbol = typeof props.symbol === 'string' && !/^\d+$/.test(props.symbol) ? props.symbol : '';
    const [wayColor, background, ...others] = symbol.split(':');
    const unmarked = !wayColor || wayColor === 'white';
    if (!isRoute && unmarked) {
        return `blue:white:${props.color || 'blue'}_bar`;
    }
    const color = unmarked ? (props.class === 'bicycle' ? UNMARKED_BICYCLE[Math.min(Math.max(props.network ?? 4, 1), 4) - 1] : UNMARKED_HIKING) : wayColor;
    return [color, background || 'white', ...(others.length && !unmarked ? others : [`${color}_bar`])].join(':');
}
