// Require open eyes before and after a blink. A brief blink may span only one camera frame.
export class AttendanceBlink {
  private openFrames = 0;
  private closedAt?: number;
  private reopened = 0;

  get instruction(): string {
    if (this.closedAt !== undefined) return 'Open both eyes for your photo.';
    return this.openFrames >= 2 ? 'Blink once with both eyes.' : 'Look straight with both eyes open.';
  }

  reset(): void {
    this.openFrames = this.reopened = 0;
    this.closedAt = undefined;
  }

  update(left: number, right: number, now: number): boolean {
    if (!Number.isFinite(left) || !Number.isFinite(right)) {
      this.reset();
      return false;
    }
    if (this.closedAt !== undefined && now - this.closedAt > 1000) this.reset();
    const open = Math.max(left, right) < 0.25;
    if (this.openFrames < 2) {
      this.openFrames = open ? this.openFrames + 1 : 0;
      return false;
    }
    if (this.closedAt === undefined) {
      if (Math.min(left, right) > 0.5) this.closedAt = now;
      return false;
    }
    this.reopened = open ? this.reopened + 1 : 0;
    if (this.reopened < 2) return false;
    this.reset();
    return true;
  }
}
