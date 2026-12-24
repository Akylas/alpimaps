/**
 * Keeps the answer of the latest request only: `start` begins a request and gives the check to make once its answer
 * is there; a newer `start`, or `cancel` (the view is gone), makes it false.
 */
export function latestRequest() {
    let latest = 0;
    return {
        start() {
            const id = ++latest;
            return () => id === latest;
        },
        cancel() {
            latest++;
        }
    };
}
