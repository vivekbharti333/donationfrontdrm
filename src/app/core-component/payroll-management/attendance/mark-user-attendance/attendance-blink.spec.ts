import { AttendanceBlink } from './attendance-blink';

describe('AttendanceBlink', () => {
  const check = (frames: number[][]) => {
    const blink = new AttendanceBlink();
    return frames.map(([left, right, time], i) => blink.update(left, right, time ?? i * 50));
  };
  const open = [0.1, 0.1], shut = [0.8, 0.8];
  it('captures once after both eyes reopen', () => {
    expect(check([open, open, shut, open, open, open])).toEqual([false, false, false, false, true, false]);
  });
  it('ignores winks, missing scores, prolonged closure and initially closed eyes', () => {
    for (const frames of [[shut, open, open], [open, open, [0.9, 0], open, open],
      [open, open, shut, [NaN, 0], open, open], [open, open, shut, [0, 0, 1300], [0, 0, 1350]]]) {
      expect(check(frames).some(Boolean)).toBeFalse();
    }
  });
});
