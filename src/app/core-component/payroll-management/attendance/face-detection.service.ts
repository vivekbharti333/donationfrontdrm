import { Injectable } from '@angular/core';

export interface FaceLandmarkerResult {
  faceLandmarks: { x: number; y: number }[][];
  faceBlendshapes: { categories: { categoryName: string; score: number }[] }[];
  facialTransformationMatrixes: { data: number[] }[];
}

export interface FaceLandmarker {
  detectForVideo(frame: HTMLCanvasElement, timestamp: number): FaceLandmarkerResult;
  close(): void;
}

interface VisionRuntime {
  FilesetResolver: { forVisionTasks(directory: string): Promise<unknown> };
  FaceLandmarker: { createFromOptions(files: unknown, options: object): Promise<FaceLandmarker> };
}

@Injectable({ providedIn: 'root' })
export class FaceDetectionService {
  private runtime?: ReturnType<typeof this.loadRuntime>;

  private async loadRuntime() {
    const url = new URL('assets/attendance/vision_bundle.mjs', document.baseURI).href;
    const { FaceLandmarker, FilesetResolver }: VisionRuntime = await import(/* webpackIgnore: true */ url);
    const directory = new URL('assets/attendance/wasm', document.baseURI).href;
    const files = await FilesetResolver.forVisionTasks(directory);
    return { FaceLandmarker, files };
  }

  async open() {
    this.runtime ??= this.loadRuntime().catch(error => {
      this.runtime = undefined;
      throw error;
    });
    const { FaceLandmarker, files } = await this.runtime;
    return FaceLandmarker.createFromOptions(files, {
      baseOptions: {
        modelAssetPath: new URL('assets/attendance/face_landmarker.task', document.baseURI).href,
        delegate: 'CPU',
      },
      runningMode: 'VIDEO',
      numFaces: 2,
      outputFacialTransformationMatrixes: true,
      outputFaceBlendshapes: true,
    });
  }
}
