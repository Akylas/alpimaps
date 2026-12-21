let instances = 0;

/**
 * Object ids are global to the SDK: two live maps of one kind (a page pushed over itself, a second tap)
 * would collide on RESULT_DUPLICATE_ID with fixed ones, so each instance gets a suffix of its own.
 */
export function uniqueMapId(prefix: string) {
    return `${prefix}${++instances}`;
}
