type Movement = 'blink' | 'smile' | 'left' | 'right' | 'up' | 'down';
type Phase = 'neutral' | 'action' | 'return';

export interface MovementFrame {
  yaw: number;
  pitch: number;
  roll: number;
  blinkLeft: number;
  blinkRight: number;
  smileLeft: number;
  smileRight: number;
}

// Create one instance per camera attempt. Supply null for any invalid or missing face.
export class LivenessDetectionService {
  private readonly steps: Movement[];
  private step = 0;
  private phase: Phase = 'neutral';
  private frames = 0;
  private last = -Infinity;
  private retries = 0;
  private deadline: number;
  private readonly expires: number;

  constructor(start: number, private readonly stepMs = 8000, private readonly maxRetries = 2,
    private readonly maxFrameGapMs = 350, movementCount: 1 | 4 = 4) {
    const random = crypto.getRandomValues(new Uint32Array(5));
    this.steps = ['blink', 'smile', random[0] % 2 ? 'left' : 'right', random[1] % 2 ? 'up' : 'down'];
    for (let i = 3; i > 0; i--) {
      const j = random[i + 1] % (i + 1);
      [this.steps[i], this.steps[j]] = [this.steps[j], this.steps[i]];
    }
    this.steps.length = movementCount;
    this.deadline = start + stepMs;
    this.expires = start + stepMs * (this.steps.length + maxRetries);
  }

  get enrollmentInstruction(): string {
    if (this.step === this.steps.length) return '';
    const action = { blink: 'Close both eyes for half a second.', smile: 'Smile and hold it.',
      left: 'Turn your head left.', right: 'Turn your head right.',
      up: 'Lift your chin.', down: 'Lower your chin.' }[this.steps[this.step]];
    const prompt = this.phase === 'action' ? action : this.phase === 'return'
      ? 'Movement detected. Face forward and relax.' : this.instruction;
    return this.steps.length === 1 ? prompt : `Movement ${this.step + 1} of ${this.steps.length}: ${prompt}`;
  }

  interruptMovement(now: number, singleFaceVisible: boolean): void {
    this.frames = 0;
    // A short quality dip must never count as evidence or erase a confirmed phase.
    if (!singleFaceVisible || now - this.last > 300) this.phase = 'neutral';
  }

  enrollmentHint(frame: MovementFrame): string {
    const action = this.phase === 'action' ? this.steps[this.step] : undefined;
    if (action !== 'left' && action !== 'right' && Math.abs(frame.yaw) >= (action === 'up' || action === 'down' ? 12 : 10))
      return 'Center your nose between the sides of the oval.';
    if (action !== 'up' && action !== 'down' && Math.abs(frame.pitch) >= (action === 'left' || action === 'right' ? 12 : 10))
      return frame.pitch > 0 ? 'Raise your chin a little.' : 'Lower your chin a little.';
    if (!action && Math.max(frame.blinkLeft, frame.blinkRight) >= 0.25) return 'Open both eyes.';
    if (!action && Math.max(frame.smileLeft, frame.smileRight) >= 0.25) return 'Relax your smile.';
    return 'Face detected. Lighting and sharpness look good.';
  }

  get instruction(): string {
    if (this.step === this.steps.length) return 'Challenges complete.';
    if (this.phase !== 'action') return 'Look straight with eyes open and relax your mouth.';
    return { blink: 'Blink both eyes.', smile: 'Smile.', left: 'Turn left.', right: 'Turn right.',
      up: 'Look up.', down: 'Look down.' }[this.steps[this.step]];
  }

  update(frame: MovementFrame | null, now: number): 'pending' | 'expired' | 'passed' {
    if (now >= this.expires || this.retries > this.maxRetries) return 'expired';
    if (now <= this.last) return 'pending';
    if (now >= this.deadline) {
      this.retries++;
      this.deadline = now + this.stepMs;
      this.phase = 'neutral';
      this.frames = 0;
      if (this.retries > this.maxRetries) return 'expired';
    }
    if (now - this.last > this.maxFrameGapMs || !frame || Math.abs(frame.roll) > 12) {
      this.frames = 0;
      this.phase = 'neutral';
      this.step = 0;
    }
    this.last = now;
    if (!frame || Math.abs(frame.roll) > 12) return 'pending';
    if (this.step === this.steps.length) return 'passed';
    const straight = Math.abs(frame.yaw) < 10 && Math.abs(frame.pitch) < 10;
    const neutral = straight && Math.max(frame.blinkLeft, frame.blinkRight,
      frame.smileLeft, frame.smileRight) < 0.25;
    const action = {
      blink: straight && Math.min(frame.blinkLeft, frame.blinkRight) > 0.5,
      smile: straight && Math.min(frame.smileLeft, frame.smileRight) > 0.5,
      left: frame.yaw > 16 && Math.abs(frame.pitch) < 12,
      right: frame.yaw < -16 && Math.abs(frame.pitch) < 12,
      up: frame.pitch < -14 && Math.abs(frame.yaw) < 12,
      down: frame.pitch > 14 && Math.abs(frame.yaw) < 12,
    }[this.steps[this.step]];
    this.frames = (this.phase === 'action' ? action : neutral) ? this.frames + 1 : 0;
    if (this.frames < 2) return 'pending';
    this.frames = 0;
    if (this.phase === 'return') {
      this.step++;
      this.deadline = now + this.stepMs;
      this.phase = 'neutral';
    } else {
      this.phase = this.phase === 'neutral' ? 'action' : 'return';
    }
    return this.step === this.steps.length ? 'passed' : 'pending';
  }
}
