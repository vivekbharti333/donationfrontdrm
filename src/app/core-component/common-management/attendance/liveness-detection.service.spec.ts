import { LivenessDetectionService } from './liveness-detection.service';

describe('LivenessDetectionService', () => {
  const neutral = { yaw: 0, pitch: 0, roll: 0, blinkLeft: 0, blinkRight: 0, smileLeft: 0, smileRight: 0 };

  it('expires when the subject remains still', () => {
    const attempt = new LivenessDetectionService(0, 1000, 1);
    for (let ms = 0; ms < 2000; ms += 50) expect(attempt.update(neutral, ms)).toBe('pending');
    expect(attempt.update(neutral, 2000)).toBe('expired');
  });

  it('requires movement and return to neutral for each randomized instruction', () => {
    const attempt = new LivenessDetectionService(0);
    const movements = new Map([
      ['Blink both eyes.', { ...neutral, blinkLeft: 1, blinkRight: 1 }],
      ['Smile.', { ...neutral, smileLeft: 1, smileRight: 1 }],
      ['Turn left.', { ...neutral, yaw: 23 }], ['Turn right.', { ...neutral, yaw: -23 }],
      ['Look up.', { ...neutral, pitch: -20 }], ['Look down.', { ...neutral, pitch: 20 }],
    ]);
    let ms = 0;
    for (let index = 0; index < 4; index++) {
      attempt.update(neutral, ms += 60);
      attempt.update(neutral, ms += 60);
      const action = movements.get(attempt.instruction)!;
      expect(action).toBeDefined();
      expect(attempt.update(action, ms += 60)).toBe('pending');
      expect(attempt.update(action, ms += 60)).toBe('pending');
      expect(attempt.update(neutral, ms += 60)).toBe('pending');
      expect(attempt.update(neutral, ms += 60)).toBe(index === 3 ? 'passed' : 'pending');
    }
  });
});
