// What the Add a layer page lists: the sources a layer can be made of, searched by name or category. Logic only, tested next to it.
import type { Provider } from '~/data/tilesources';

export interface SourceChoice {
    id: string;
    title: string;
    subtitle: string;
    image?: string;
    imageHeaders?: { [key: string]: string };
    /** already a layer of the stack: dimmed and marked, a tap does nothing */
    added?: boolean;
    /** the source in use (the imagery pickers) */
    current?: boolean;
    provider: Provider;
}

/** The categories of a provider (`europe,topo`) as the line under its name. */
export function categorySubtitle(category: string | undefined): string {
    return (category ?? '')
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .join(' · ');
}

export function filterChoices(choices: SourceChoice[], query: string): SourceChoice[] {
    const needle = query.trim().toLowerCase();
    if (!needle) {
        return choices;
    }
    return choices.filter((choice) => `${choice.title} ${choice.subtitle}`.toLowerCase().includes(needle));
}
