/** What the form of an item changed, by field: the properties that no longer say what the item did. */
export function trackChange(changes: Record<string, unknown>, id: string, value: string, original: string): Record<string, unknown> {
    return value === original ? omit(changes, id) : { ...changes, [id]: value };
}

function omit(changes: Record<string, unknown>, id: string) {
    const { [id]: _removed, ...rest } = changes;
    return rest;
}
