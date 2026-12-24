import { describe, expect, it } from 'vitest';
import { placeActions, placeDetails } from './placeCardContent';

const formatElevation = (ele) => `${ele} m`;

describe('placeDetails', () => {
    it('says nothing for a place without details', () => {
        expect(placeDetails({ name: 'Chez Marcel' }, formatElevation)).toEqual([]);
    });
    it('lists the amenities that are there, in the order of the card', () => {
        expect(placeDetails({ shower: 'yes', wheelchair: 'yes', toilets: 'no' }, formatElevation)).toEqual([{ icon: 'ph-wheelchair' }, { icon: 'ph-shower' }]);
    });
    it('gives the elevation of a natural place only', () => {
        expect(placeDetails({ class: 'natural', ele: 2100 }, formatElevation)).toEqual([{ icon: 'ph-triangle', text: '2100 m' }]);
        expect(placeDetails({ class: 'shop', ele: 2100 }, formatElevation)).toEqual([]);
    });
    it('puts the cuisine and the currency after the amenities', () => {
        expect(placeDetails({ cuisine: 'pizza', wheelchair: 'yes', currency: 'EUR' }, formatElevation)).toEqual([
            { icon: 'ph-wheelchair' },
            { icon: 'ph-fork-knife', text: 'pizza' },
            { icon: 'ph-currency-eur', text: 'eur' }
        ]);
    });
});

describe('placeActions', () => {
    it('opens the information first, whatever the place has', () => {
        expect(placeActions({}).map((action) => action.id)).toEqual(['info']);
    });
    it('offers the phone as a call and a message', () => {
        expect(placeActions({ phone: '+33 4 76' })).toEqual([
            { id: 'info', icon: 'ph-info', titleKey: 'information' },
            { id: 'phone', icon: 'ph-phone', titleKey: 'phone', value: '+33 4 76' },
            { id: 'sms', icon: 'ph-chat-text', titleKey: 'sms', value: '+33 4 76' }
        ]);
    });
    it('reads the contact: variant of a key', () => {
        expect(placeActions({ 'contact:email': 'a@b.fr', 'contact:website': 'https://b.fr' }).map((action) => action.id)).toEqual(['info', 'website', 'email']);
    });
    it('puts the most useful first whatever the order of the keys: the card only has room for a few', () => {
        expect(placeActions({ mapillary: 'abc', email: 'a@b.fr', phone: '1', website: 'https://b.fr' }).map((action) => action.id)).toEqual(['info', 'website', 'phone', 'sms', 'email', 'mapillary']);
    });
    it('makes one website action per address', () => {
        const websites = placeActions({ website: 'https://a.fr;https://b.fr' }).filter((action) => action.id === 'website');
        expect(websites.map((action) => action.value)).toEqual(['https://a.fr', 'https://b.fr']);
    });
    it('links the wikis and the street photos', () => {
        expect(placeActions({ wikipedia: 'fr:Grenoble', wikidata: 'Q1289', mapillary: 'abc' }).map((action) => action.id)).toEqual(['info', 'wikipedia', 'wikidata', 'mapillary']);
    });
});
