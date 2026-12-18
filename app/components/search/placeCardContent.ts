import type { Point } from 'geojson';
import type { IItem } from '~/models/Item';

/** A result of the search: the item and what the search adds to it to list it. */
export type ResultItem = IItem<Point> & { title?: string; subtitle?: string; distance?: number; icon?: string; style?: { color?: string; icon?: string } };

export interface PlaceDetail {
    icon: string;
    text?: string;
}

export interface PlaceAction {
    id: 'info' | 'phone' | 'sms' | 'email' | 'website' | 'wikipedia' | 'wikidata' | 'mapillary';
    icon: string;
    /** the key of the string that names it (its tooltip) */
    titleKey: string;
    /** what it opens: a number, an address, a page */
    value?: string;
}

const AMENITY_ICONS = {
    wheelchair: 'ph-wheelchair',
    toilets: 'ph-toilet',
    tents: 'ph-tent',
    shower: 'ph-shower',
    power_supply: 'ph-lightning',
    static_caravans: 'ph-van'
};

/** What the card says of a place next to its opening hours: amenities as glyphs, then the elevation, the currency and the cuisine. */
export function placeDetails(properties: Record<string, any>, formatElevation: (elevation: number) => string): PlaceDetail[] {
    const details: PlaceDetail[] = Object.keys(AMENITY_ICONS)
        .filter((key) => properties[key] === 'yes')
        .map((key) => ({ icon: AMENITY_ICONS[key] }));
    Object.keys(properties).forEach((key) => {
        switch (key) {
            case 'ele':
                if (properties.class === 'natural') {
                    details.push({ icon: 'ph-triangle', text: formatElevation(properties.ele) });
                }
                break;
            case 'currency':
            case 'currency:XLT':
                details.push({ icon: 'ph-currency-eur', text: String(properties[key]).toLowerCase() });
                break;
            case 'cuisine':
                details.push({ icon: 'ph-fork-knife', text: properties[key] });
                break;
        }
    });
    return details;
}

/** The buttons that fit after Save: the card has room for three, the information page has the rest. */
export const PLACE_CARD_ACTIONS = 3;

const ACTION_ORDER: PlaceAction['id'][] = ['info', 'website', 'phone', 'sms', 'email', 'wikipedia', 'wikidata', 'mapillary'];

/** The buttons of the card after Save: the information, then what the place offers to reach it, the most useful first. */
export function placeActions(properties: Record<string, any>): PlaceAction[] {
    const actions: PlaceAction[] = [{ id: 'info', icon: 'ph-info', titleKey: 'information' }];
    Object.keys(properties).forEach((key) => {
        const value = properties[key];
        switch (key) {
            case 'phone':
            case 'contact:phone':
                actions.push({ id: 'phone', icon: 'ph-phone', titleKey: 'phone', value }, { id: 'sms', icon: 'ph-chat-text', titleKey: 'sms', value });
                break;
            case 'email':
            case 'contact:email':
                actions.push({ id: 'email', icon: 'ph-envelope', titleKey: 'email', value });
                break;
            case 'website':
            case 'contact:website':
                String(value)
                    .split(';')
                    .forEach((website) => actions.push({ id: 'website', icon: 'ph-globe-hemisphere-west', titleKey: 'website', value: website }));
                break;
            case 'wikipedia':
                actions.push({ id: 'wikipedia', icon: 'ph-book-open-text', titleKey: 'wikipedia', value });
                break;
            case 'wikidata':
                actions.push({ id: 'wikidata', icon: 'ph-barcode', titleKey: 'wikidata', value });
                break;
            case 'mapillary':
                actions.push({ id: 'mapillary', icon: 'ph-camera', titleKey: 'mapillary', value });
                break;
        }
    });
    return actions.sort((first, second) => ACTION_ORDER.indexOf(first.id) - ACTION_ORDER.indexOf(second.id));
}
