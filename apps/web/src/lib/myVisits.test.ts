import { describe, expect, it } from 'vitest';
import { mergeVisits, type MyVisit } from './myVisits';

const v = (venueId: string, ts: number): MyVisit => ({ venueId, ts });

describe('mergeVisits', () => {
  it('unions two lists by venueId', () => {
    const merged = mergeVisits([v('1', 10)], [v('2', 20)]);
    expect(merged.map(m => m.venueId).sort()).toEqual(['1', '2']);
  });

  it('keeps the newer mark on conflict (either side)', () => {
    expect(mergeVisits([v('1', 10)], [v('1', 20)])[0].ts).toBe(20);
    expect(mergeVisits([v('1', 30)], [v('1', 20)])[0].ts).toBe(30);
  });

  it('ties go to the later list (server settles)', () => {
    const merged = mergeVisits([v('1', 10)], [v('1', 10)]);
    expect(merged).toHaveLength(1);
    expect(merged[0].ts).toBe(10);
  });

  it('handles empty sides', () => {
    expect(mergeVisits([], [])).toEqual([]);
    expect(mergeVisits([v('1', 1)], [])).toEqual([v('1', 1)]);
    expect(mergeVisits([], [v('1', 1)])).toEqual([v('1', 1)]);
  });
});
