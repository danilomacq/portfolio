import { pairingFor, parseBurst, parseGusts, parsePuffs } from './pulse.service';

describe('pairingFor', () => {
  const waiting = [
    { id: 'c', since: 3 },
    { id: 'a', since: 1 },
    { id: 'd', since: 4 },
    { id: 'b', since: 2 },
    { id: 'e', since: 5 },
  ];

  it('pairs the queue in order, the earlier one inviting', () => {
    expect(pairingFor('a', waiting)).toEqual({ partner: 'b', invite: true });
    expect(pairingFor('b', waiting)).toEqual({ partner: 'a', invite: false });
    expect(pairingFor('c', waiting)).toEqual({ partner: 'd', invite: true });
    expect(pairingFor('d', waiting)).toEqual({ partner: 'c', invite: false });
  });

  it('leaves the odd one out waiting, and ignores visitors not in the lobby', () => {
    expect(pairingFor('e', waiting)).toBeNull();
    expect(pairingFor('z', waiting)).toBeNull();
  });

  it('breaks queue-position ties by id so every client agrees', () => {
    const tie = [{ id: 'y', since: 1 }, { id: 'x', since: 1 }];
    expect(pairingFor('x', tie)).toEqual({ partner: 'y', invite: true });
    expect(pairingFor('y', tie)).toEqual({ partner: 'x', invite: false });
  });
});

describe('parseBurst', () => {
  it('rejects non-arrays, caps grains and clamps offsets', () => {
    expect(parseBurst('x')).toEqual([]);
    expect(parseBurst(Array.from({ length: 20 }, () => ({ dx: 1, dy: 1 })))).toHaveLength(8);
    expect(parseBurst([{ dx: 999, dy: 'a' }, null])).toEqual([{ dx: 60, dy: 0 }, { dx: 0, dy: 0 }]);
  });
});

describe('parsePuffs', () => {
  it('rejects non-arrays, caps count and clamps pushes', () => {
    expect(parsePuffs({})).toEqual([]);
    expect(parsePuffs(Array(20).fill(1))).toHaveLength(8);
    expect(parsePuffs([99, -99, 'x', 5])).toEqual([20, -20, 0, 5]);
  });
});

describe('parseGusts', () => {
  it('rejects non-arrays, caps slices and clamps each', () => {
    expect(parseGusts(5)).toEqual([]);
    expect(parseGusts(Array(20).fill(1))).toHaveLength(8);
    expect(parseGusts([999, -999, 'x', 12])).toEqual([500, -500, 0, 12]);
  });
});
