export interface HeadPose {
  yaw: number;
  pitch: number;
  roll: number;
}

export function headPose(matrix: readonly number[]): HeadPose {
  // The affine last row is [0, 0, 0, 1]. Use the translation to identify packing.
  // MediaPipe's camera axes are image-right X, up Y and toward-camera Z.
  const rowMajor = matrix[12] === 0 && matrix[13] === 0 && matrix[14] === 0;
  const forwardX = matrix[rowMajor ? 2 : 8];
  const forwardY = matrix[rowMajor ? 6 : 9];
  const forwardZ = matrix[10];
  const radiansToDegrees = 180 / Math.PI;
  return {
    roll: Math.atan2(matrix[rowMajor ? 4 : 1], matrix[5]) * radiansToDegrees,
    yaw: Math.atan2(forwardX, forwardZ) * radiansToDegrees,
    pitch: Math.atan2(-forwardY, Math.hypot(forwardX, forwardZ)) * radiansToDegrees,
  };
}

export function matchesPose(pose: HeadPose, target: Pick<HeadPose, 'yaw' | 'pitch'>): boolean {
  return Math.abs(pose.roll) <= 12
    && Math.abs(pose.yaw - target.yaw) <= 10
    && Math.abs(pose.pitch - target.pitch) <= 10;
}

export function faceQuality({ data, width, height }: ImageData, diagnostics?: { sharpness?: number }): string {
  const gray = new Float32Array(width * height);
  let total = 0;
  let dark = 0;
  let bright = 0;
  for (let i = 0; i < gray.length; i++) {
    const offset = i * 4;
    const luminance = 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
    gray[i] = luminance;
    total += luminance;
    if (luminance < 35) dark++;
    if (luminance > 245) bright++;
  }
  const mean = total / gray.length;
  if (mean < 65 || dark > gray.length * 0.4) return 'Move into better light facing you.';
  if (mean > 220 || bright > gray.length * 0.35) return 'Move away from direct light.';

  let sum = 0;
  let squares = 0;
  const count = (width - 2) * (height - 2);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const edge = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - width] - gray[i + width];
      sum += edge;
      squares += edge * edge;
    }
  }
  const variance = squares / count - (sum / count) ** 2;
  if (diagnostics) diagnostics.sharpness = variance;
  return variance < 45 ? 'The image is blurry. Keep still and check the camera lens.' : '';
}
