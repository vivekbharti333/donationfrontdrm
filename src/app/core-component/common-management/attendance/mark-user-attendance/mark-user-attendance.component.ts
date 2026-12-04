import { Component, DestroyRef, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { AttendanceService } from '../attendance.service';

interface CameraFaceDetector {
  detect(video: HTMLVideoElement): Promise<{ boundingBox: DOMRectReadOnly }[]>;
}

@Component({
  selector: 'app-mark-user-attendance',
  standalone: true,
  templateUrl: './mark-user-attendance.component.html',
  styleUrl: './mark-user-attendance.component.scss',
})
export class MarkUserAttendanceComponent implements OnDestroy {
  @ViewChild('preview', { static: true }) private preview!: ElementRef<HTMLVideoElement>;

  cameraReady = false;
  opening = false;
  saving = false;
  photo = '';
  message = '';
  error = '';
  private stream?: MediaStream;
  private detectionTimer?: number;
  private destroyed = false;

  constructor(
    private readonly attendance: AttendanceService,
    private readonly destroyRef: DestroyRef,
  ) {}

  async startCamera(): Promise<void> {
    if (this.opening || this.stream || this.saving) return;
    this.opening = true;
    this.error = '';
    this.message = '';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
      });
      if (this.destroyed) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this.stream = stream;
      const video = this.preview.nativeElement;
      video.srcObject = stream;
      await video.play();
      if (this.destroyed) return;
      this.photo = '';
      this.cameraReady = true;
      const Detector = (window as Window & {
        FaceDetector?: new (options: { maxDetectedFaces: number; fastMode: boolean }) => CameraFaceDetector;
      }).FaceDetector;
      if (Detector) {
        try {
          void this.detectFace(new Detector({ maxDetectedFaces: 2, fastMode: true }), stream);
        } catch {
          this.message = 'Center your face and select Take photo.';
        }
      }
    } catch {
      if (!this.destroyed) {
        this.stopCamera();
        this.error = 'Could not open the camera. Allow camera access and use HTTPS or localhost.';
      }
    } finally {
      this.opening = false;
    }
  }

  private async detectFace(
    detector: CameraFaceDetector, stream: MediaStream, centeredSince?: number,
  ): Promise<void> {
    if (this.stream !== stream) return;
    const video = this.preview.nativeElement;
    try {
      const faces = await detector.detect(video);
      if (this.stream !== stream) return;
      const face = faces[0]?.boundingBox;
      const width = video.videoWidth;
      const height = video.videoHeight;
      const centered = faces.length === 1 && face && face.width >= width * 0.18
        && [face.x, face.right].every(x => [face.y, face.bottom].every(y =>
          ((x / width - 0.5) / 0.34) ** 2 + ((y / height - 0.5) / 0.45) ** 2 <= 1));
      const now = performance.now();
      const start = centered ? centeredSince ?? now : undefined;
      if (start !== undefined && now - start >= 700) {
        this.capturePhoto();
        return;
      }
      this.detectionTimer = window.setTimeout(() => void this.detectFace(detector, stream, start), 150);
    } catch {
      if (this.stream === stream) this.message = 'Center your face and select Take photo.';
    }
  }

  capturePhoto(): void {
    const video = this.preview.nativeElement;
    if (!this.cameraReady || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
        || !video.videoWidth || !video.videoHeight) return;

    const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) {
      this.error = 'Could not capture the photo.';
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    this.photo = canvas.toDataURL('image/jpeg', 0.9);
    this.message = '';
    this.error = '';
    this.stopCamera();
  }

  submit(): void {
    if (!this.photo || this.saving || this.opening) return;
    this.saving = true;
    this.error = '';
    this.message = '';
    this.attendance.markAttendance(this.photo).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { this.saving = false; }),
    ).subscribe({
      next: response => {
        const result = response.payload;
        if (response.responseCode !== 200 || result?.respCode !== 200 || result.status !== 'MATCH') {
          this.error = result?.respMesg || response.responseMessage || 'Attendance could not be marked.';
          if (result?.status === 'NOT_MATCH') this.photo = '';
          return;
        }
        this.photo = '';
        this.message = result.respMesg || 'Attendance marked successfully.';
      },
      error: () => {
        this.error = 'Could not confirm attendance. Check your attendance record before submitting again.';
      },
    });
  }

  stopCamera(): void {
    window.clearTimeout(this.detectionTimer);
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
    this.preview.nativeElement.srcObject = null;
    this.cameraReady = false;
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopCamera();
  }
}
