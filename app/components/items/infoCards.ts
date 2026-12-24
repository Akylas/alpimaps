// What the info page of a place says about it, read from its OSM tags: the tiles under the map and one card per kind of detail.
export interface InfoTile {
    id: string;
    icon: string;
    value: string;
    label?: string;
}
export interface InfoLink {
    id: 'phone' | 'email' | 'website' | 'wikipedia' | 'wikidata' | 'mapillary' | 'operator' | 'network';
    title: string;
    value: string;
    icon: string;
    /** the glyph of the button at the end of its row */
    secondaryIcon?: string;
    wikidata?: string;
}
export interface InfoCard {
    id: 'contact' | 'links' | 'operator';
    icon: string;
    title: string;
    links: InfoLink[];
}

type Properties = Record<string, unknown>;

/** The tag as text, none when the place does not say it. */
function text(properties: Properties, key: string): string | undefined {
    const value = properties[key];
    return value === undefined || value === null || value === '' ? undefined : String(value);
}

export function infoTiles(properties: Properties, { elevation, label }: { elevation: (value: number) => string; label: (key: string) => string }): InfoTile[] {
    const tiles: InfoTile[] = [];
    const ele = text(properties, 'ele');
    if (ele) {
        tiles.push({ id: 'ele', icon: 'ph-mountains', value: elevation(Number(ele)), label: label('elevation') });
    }
    const population = text(properties, 'population');
    if (population) {
        tiles.push({ id: 'population', icon: 'ph-users-three', value: population, label: label('population') });
    }
    const wheelchair = text(properties, 'wheelchair');
    if (wheelchair) {
        tiles.push({ id: 'wheelchair', icon: 'ph-wheelchair', value: wheelchair, label: label('wheelchair') });
    }
    const currency = text(properties, 'currency') ?? text(properties, 'currency:XLT');
    if (currency) {
        tiles.push({ id: 'currency', icon: 'ph-currency-eur', value: currency.toLowerCase() });
    }
    text(properties, 'cuisine')
        ?.split(',')
        .forEach((value) => tiles.push({ id: 'cuisine', icon: 'ph-fork-knife', value: value.trim().toLowerCase(), label: label('cuisine') }));
    return tiles;
}

// `contact:*` is the same tag as the plain one: the plain one wins
function tag(properties: Properties, key: string) {
    return text(properties, key) ?? text(properties, `contact:${key}`);
}

export function infoCards(properties: Properties, label: (key: string) => string): InfoCard[] {
    const contact: InfoLink[] = [];
    const phone = tag(properties, 'phone');
    if (phone) {
        contact.push({ id: 'phone', title: label('phone'), value: phone, icon: 'ph-phone', secondaryIcon: 'ph-chat-text' });
    }
    const email = tag(properties, 'email');
    if (email) {
        contact.push({ id: 'email', title: label('email'), value: email, icon: 'ph-envelope-simple' });
    }
    (tag(properties, 'website') ?? '')
        .split(';')
        .map((website) => website.trim())
        .filter((website) => website.length)
        .forEach((website) => contact.push({ id: 'website', title: label('website'), value: website, icon: 'ph-globe-hemisphere-west' }));

    const links: InfoLink[] = [];
    (
        [
            ['wikipedia', 'ph-book-open-text'],
            ['wikidata', 'ph-barcode'],
            ['mapillary', 'ph-camera']
        ] as const
    ).forEach(([id, icon]) => {
        const value = text(properties, id);
        if (value) {
            links.push({ id, title: label(id), value, icon });
        }
    });

    const operator: InfoLink[] = [];
    (['operator', 'network'] as const).forEach((id) => {
        const value = text(properties, id);
        if (value) {
            const wikidata = text(properties, `${id}:wikidata`);
            operator.push({ id, title: label(id), value, icon: id === 'operator' ? 'ph-buildings' : 'ph-train', wikidata, secondaryIcon: wikidata ? 'ph-barcode' : undefined });
        }
    });

    const cards: InfoCard[] = [
        { id: 'contact', icon: 'ph-address-book', title: label('contact'), links: contact },
        { id: 'links', icon: 'ph-link', title: label('links'), links },
        { id: 'operator', icon: 'ph-buildings', title: label('operator'), links: operator }
    ];
    return cards.filter((card) => card.links.length);
}
