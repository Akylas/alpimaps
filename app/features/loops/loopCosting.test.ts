import { describe, expect, it } from 'vitest';
import { loopCostingOverrides } from '~/features/loops/loopCosting';

const base = { gainTarget: 0, length: 40 };

describe('loopCostingOverrides', () => {
    it('keeps a road bike on tarmac', () => {
        expect(loopCostingOverrides({ ...base, profile: 'bicycle', activity: 'road' })).toMatchObject({ exclude_unpaved: true, unpaved_preference: 0 });
    });

    it('sends a gravel or a mountain bike to the compacted ground, dirt and gravel', () => {
        expect(loopCostingOverrides({ ...base, profile: 'bicycle', activity: 'gravel' }).unpaved_preference).toBeGreaterThan(0.5);
        expect(loopCostingOverrides({ ...base, profile: 'bicycle', activity: 'mountain' }).unpaved_preference).toBeGreaterThan(0.5);
        expect(loopCostingOverrides({ ...base, profile: 'bicycle', activity: 'gravel' }).exclude_unpaved).toBeUndefined();
    });

    it('sends a hiker to the trails, more than a runner who also takes the roads', () => {
        const hike = loopCostingOverrides({ ...base, profile: 'pedestrian', activity: 'mountainairing' }).unpaved_preference;
        const run = loopCostingOverrides({ ...base, profile: 'pedestrian', activity: 'running' }).unpaved_preference;
        expect(hike).toBeGreaterThan(run);
        expect(run).toBeGreaterThan(0);
    });

    it('sends a trail runner to the trails as a hiker goes, and further than a road runner', () => {
        const trail = loopCostingOverrides({ ...base, profile: 'pedestrian', activity: 'trail' }).unpaved_preference;
        expect(trail).toBeGreaterThan(loopCostingOverrides({ ...base, profile: 'pedestrian', activity: 'running' }).unpaved_preference);
        expect(trail).toBeGreaterThan(0.5);
    });

    it('leaves the hills of the profile alone when no climb is asked', () => {
        expect(loopCostingOverrides({ ...base, profile: 'bicycle', activity: 'road' }).use_hills).toBeUndefined();
    });

    it('likes the hills more as the climb asked per kilometer grows, a road bike never all the way', () => {
        const gentle = loopCostingOverrides({ profile: 'bicycle', activity: 'road', length: 40, gainTarget: 200 }).use_hills;
        const steep = loopCostingOverrides({ profile: 'bicycle', activity: 'road', length: 40, gainTarget: 2000 }).use_hills;
        expect(steep).toBeGreaterThan(gentle);
        // at 1 a 50% path costs the same as a gentle track
        expect(steep).toBeLessThan(1);
        expect(loopCostingOverrides({ profile: 'pedestrian', activity: 'mountainairing', length: 10, gainTarget: 2000 }).use_hills).toBe(1);
    });
});
