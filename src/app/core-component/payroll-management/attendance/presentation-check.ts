interface Tensor {
  data: Float32Array;
  dims: readonly number[];
  dispose(): void;
}

interface Session {
  inputNames: readonly string[];
  outputNames: readonly string[];
  run(inputs: Record<string, Tensor>): Promise<Record<string, Tensor>>;
  release(): Promise<void>;
}

interface Runtime {
  Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => Tensor;
  InferenceSession: { create(bytes: ArrayBuffer, options: object): Promise<Session> };
  env: { wasm: { numThreads: number; wasmPaths: string } };
}

// yakhyo/face-anti-spoofing MiniFASNetV2.onnx, paired with its onnx_inference.py.
export class PresentationCheck {
  private readonly crop = document.createElement('canvas');
  private running?: Promise<Record<string, Tensor>>;

  private constructor(private readonly runtime: Runtime, private readonly session: Session) {
    this.crop.width = this.crop.height = 80;
  }

  static async open(): Promise<PresentationCheck> {
    const directory = new URL('assets/attendance/', document.baseURI);
    const moduleUrl = new URL('ort/ort.wasm.min.mjs', directory).href;
    const runtime: Runtime = await import(/* webpackIgnore: true */ moduleUrl);
    runtime.env.wasm.numThreads = 1;
    runtime.env.wasm.wasmPaths = new URL('ort/', directory).href;
    const response = await fetch(new URL('MiniFASNetV2.onnx', directory));
    if (!response.ok) throw new Error('Missing presentation model');
    const bytes = await response.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
    if (hash !== 'b32929adc2d9c34b9486f8c4c7bc97c1b69bc0ea9befefc380e4faae4e463907') {
      throw new Error('Unexpected presentation model');
    }
    const session = await runtime.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
    return new PresentationCheck(runtime, session);
  }

  async accepts(frame: HTMLCanvasElement, points: readonly { x: number; y: number }[]): Promise<boolean> {
    const xs = points.map(p => p.x * frame.width);
    const ys = points.map(p => p.y * frame.height);
    const left = Math.min(...xs), right = Math.max(...xs);
    const top = Math.min(...ys), bottom = Math.max(...ys);
    const scale = Math.min(2.7, (frame.width - 1) / (right - left), (frame.height - 1) / (bottom - top));
    const width = (right - left) * scale, height = (bottom - top) * scale;
    const x = Math.max(0, Math.min(frame.width - width, (left + right - width) / 2));
    const y = Math.max(0, Math.min(frame.height - height, (top + bottom - height) / 2));
    const ctx = this.crop.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(frame, x, y, width, height, 0, 0, 80, 80);
    const rgba = ctx.getImageData(0, 0, 80, 80).data;
    const plane = 80 * 80;
    const bgr = new Float32Array(3 * plane);
    for (let i = 0; i < plane; i++) {
      bgr[i] = rgba[i * 4 + 2];
      bgr[i + plane] = rgba[i * 4 + 1];
      bgr[i + 2 * plane] = rgba[i * 4];
    }
    const tensor = new this.runtime.Tensor('float32', bgr, [1, 3, 80, 80]);
    let outputs: Record<string, Tensor> | undefined;
    try {
      this.running = this.session.run({ [this.session.inputNames[0]]: tensor });
      outputs = await this.running;
      const scores = outputs[this.session.outputNames[0]].data;
      if (scores.length !== 3 || !scores.every(Number.isFinite)) return false;
      const max = Math.max(...scores);
      const exp = Array.from(scores, score => Math.exp(score - max));
      return exp[1] / (exp[0] + exp[1] + exp[2]) >= 0.95;
    } finally {
      this.running = undefined;
      tensor.dispose();
      Object.values(outputs ?? {}).forEach(output => output.dispose());
    }
  }

  async close(): Promise<void> {
    await this.running?.catch(() => undefined);
    await this.session.release();
  }
}
