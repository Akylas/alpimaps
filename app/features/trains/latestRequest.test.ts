import { describe, expect, it } from 'vitest';
import { latestRequest } from '~/features/trains/latestRequest';

describe('latestRequest', () => {
    it('only the latest request is current: an older one that answers late is dropped', () => {
        const requests = latestRequest();
        const first = requests.start();
        expect(first()).toBe(true);
        const second = requests.start();
        expect(first()).toBe(false);
        expect(second()).toBe(true);
    });

    it('cancel drops the request in flight', () => {
        const requests = latestRequest();
        const request = requests.start();
        requests.cancel();
        expect(request()).toBe(false);
    });

    it('a request started after a cancel is current', () => {
        const requests = latestRequest();
        requests.cancel();
        expect(requests.start()()).toBe(true);
    });
});
