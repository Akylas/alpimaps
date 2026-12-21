export interface PassShare {
    /** the `pass.json` texts found */
    passes: string[];
    /** the share said it is a pass (the type, or the name of the file), not just a file of the generic type that was looked into */
    explicit: boolean;
}

/** What the native side read of an intent (`TicketImport.consume`); `undefined` when the intent is not for passes. */
export function parseShare(json: string | null | undefined): PassShare | undefined {
    if (json === null || json === undefined) {
        return undefined;
    }
    try {
        const { explicit, passes } = JSON.parse(json);
        return { passes: Array.isArray(passes) ? passes : [], explicit: !!explicit };
    } catch {
        return { passes: [], explicit: false };
    }
}

/**
 * `import`: there are passes to show. `empty`: a file that said it is a pass holds none, the user is told. `stray`: any file of a generic type
 * (an app shares everything as bytes) with no pass in it: the app does not open for it, it goes back to where it came from.
 */
export type ShareOutcome = 'import' | 'empty' | 'stray';

export function shareOutcome({ explicit, passes }: PassShare): ShareOutcome {
    return passes.length ? 'import' : explicit ? 'empty' : 'stray';
}
