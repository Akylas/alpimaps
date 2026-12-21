import { describe, expect, it } from 'vitest';
import { parseShare, shareOutcome } from '~/features/trains/tickets/passShare';

describe('parseShare', () => {
    it('reads what the native side says of a share', () => {
        expect(parseShare('{"passes":["{}"],"explicit":false}')).toEqual({ passes: ['{}'], explicit: false });
        expect(parseShare('{"passes":[],"explicit":true}')).toEqual({ passes: [], explicit: true });
    });

    it('is not a share when the native side says it is none', () => {
        expect(parseShare(null)).toBeUndefined();
        expect(parseShare(undefined)).toBeUndefined();
    });

    it('takes garbage for a share with nothing in it that did not say it is a pass', () => {
        expect(parseShare('nope')).toEqual({ passes: [], explicit: false });
    });
});

describe('shareOutcome', () => {
    it('imports the passes it found, whatever the type said', () => {
        expect(shareOutcome({ passes: ['{}'], explicit: false })).toBe('import');
        expect(shareOutcome({ passes: ['{}'], explicit: true })).toBe('import');
    });

    it('tells the user when a file that says it is a pass holds none', () => {
        expect(shareOutcome({ passes: [], explicit: true })).toBe('empty');
    });

    it('lets go of a file that is only some bytes with no pass in it: the app does not open for it', () => {
        expect(shareOutcome({ passes: [], explicit: false })).toBe('stray');
    });
});
