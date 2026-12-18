import { describe, expect, it } from 'vitest';
import { infoCards, infoTiles } from './infoCards';

const label = (key: string) => key.toUpperCase();
const helpers = { elevation: (value: number) => `${value} m`, label };

describe('infoTiles', () => {
    it('says the elevation, the wheelchair access and the cuisines of a place, each under its word', () => {
        const tiles = infoTiles({ ele: '2136', wheelchair: 'limited', cuisine: 'savoyard,pizza' }, helpers);
        expect(tiles.map((tile) => [tile.id, tile.value, tile.label])).toEqual([
            ['ele', '2136 m', 'ELEVATION'],
            ['wheelchair', 'limited', 'WHEELCHAIR'],
            ['cuisine', 'savoyard', 'CUISINE'],
            ['cuisine', 'pizza', 'CUISINE']
        ]);
    });

    it('leaves out what the place does not say', () => {
        expect(infoTiles({ name: 'A hut' }, helpers)).toEqual([]);
    });
});

describe('infoCards', () => {
    it('groups phone, email and every website under one contact card, in that order', () => {
        const [card] = infoCards({ website: 'a.example; b.example', email: 'x@y.example', phone: '+33 4 50' }, label);
        expect(card.id).toBe('contact');
        expect(card.links.map((link) => [link.id, link.value])).toEqual([
            ['phone', '+33 4 50'],
            ['email', 'x@y.example'],
            ['website', 'a.example'],
            ['website', 'b.example']
        ]);
    });

    it('reads the contact: keys as the plain ones, which win', () => {
        const [card] = infoCards({ 'contact:phone': '1', phone: '2', 'contact:website': 'w.example' }, label);
        expect(card.links.map((link) => [link.id, link.value])).toEqual([
            ['phone', '2'],
            ['website', 'w.example']
        ]);
    });

    it('puts the encyclopedias and photos under links, and the operator and network under operator', () => {
        const cards = infoCards({ wikipedia: 'fr:Refuge', wikidata: 'Q1', mapillary: 'abc', operator: 'CAF', 'operator:wikidata': 'Q2', network: 'GR' }, label);
        expect(cards.map((card) => card.id)).toEqual(['links', 'operator']);
        expect(cards[0].links.map((link) => link.id)).toEqual(['wikipedia', 'wikidata', 'mapillary']);
        expect(cards[1].links.map((link) => [link.id, link.wikidata, link.secondaryIcon !== undefined])).toEqual([
            ['operator', 'Q2', true],
            ['network', undefined, false]
        ]);
    });

    it('has no card for a place with none of them', () => {
        expect(infoCards({ name: 'A hut' }, label)).toEqual([]);
    });
});
