import { Component, DestroyRef, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CookieService } from 'ngx-cookie-service';
import { finalize } from 'rxjs';
import { AttendanceService } from '../attendance.service';

interface CameraFaceDetector {
  detect(video: HTMLVideoElement): Promise<{ boundingBox: DOMRectReadOnly }[]>;
}

@Component({
  selector: 'app-enroll-user-attendance',
  standalone: true,
  templateUrl: './enroll-user-attendance.component.html',
  styleUrl: './enroll-user-attendance.component.scss',
})
export class EnrollUserAttendanceComponent implements OnDestroy {
  @ViewChild('preview', { static: true }) private preview!: ElementRef<HTMLVideoElement>;

  readonly angles = ['Look straight ahead', 'Turn slightly left', 'Turn slightly right',
    'Tilt your chin slightly up', 'Tilt your chin slightly down'];
  readonly loginId: string;
  photos: string[] = [];
  cameraReady = false;
  opening = false;
  saving = false;
  message = '';
  error = '';
  waitingForFace = false;

  private stream?: MediaStream;
  private detector?: CameraFaceDetector;
  private captureTimer?: number;
  private destroyed = false;

  constructor(
    cookies: CookieService,
    private readonly attendance: AttendanceService,
    private readonly destroyRef: DestroyRef,
  ) {
    this.loginId = cookies.get('loginId').trim();
  }

  async startCamera(): Promise<void> {
    if (this.opening || this.stream || this.saving) return;
    this.error = '';
    this.message = '';
    this.opening = true;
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
      this.cameraReady = true;
      const Detector = (window as Window & {
        FaceDetector?: new (options: { maxDetectedFaces: number; fastMode: boolean }) => CameraFaceDetector;
      }).FaceDetector;
      if (Detector) {
        try {
          this.detector = new Detector({ maxDetectedFaces: 2, fastMode: true });
        } catch {
          this.detector = undefined;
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

  takePhoto(): void {
    if (!this.cameraReady || this.waitingForFace || this.photos.length >= this.angles.length) return;
    this.error = '';
    if (!this.detector) {
      this.captureFrame();
      return;
    }
    this.waitingForFace = true;
    void this.waitForCenteredFace(this.detector, performance.now());
  }

  private async waitForCenteredFace(
    detector: CameraFaceDetector, startedAt: number, centeredSince?: number,
  ): Promise<void> {
    if (!this.waitingForFace || this.destroyed || this.detector !== detector) return;
    if (performance.now() - startedAt > 12000) {
      this.waitingForFace = false;
      this.error = 'Center one face inside the oval, then try again.';
      return;
    }
    const video = this.preview.nativeElement;
    try {
      const faces = await detector.detect(video);
      if (!this.waitingForFace || this.destroyed || this.detector !== detector) return;
      const face = faces[0]?.boundingBox;
      const width = video.videoWidth;
      const height = video.videoHeight;
      const insideGuide = faces.length === 1 && face && face.width >= width * 0.18
        && [face.x, face.right].every(x => [face.y, face.bottom].every(y =>
          ((x / width - 0.5) / 0.34) ** 2 + ((y / height - 0.5) / 0.45) ** 2 <= 1));
      const now = performance.now();
      const steadySince = insideGuide ? centeredSince ?? now : undefined;
      if (steadySince !== undefined && now - steadySince >= 700) {
        this.waitingForFace = false;
        this.captureFrame();
        return;
      }
      this.captureTimer = window.setTimeout(
        () => void this.waitForCenteredFace(detector, startedAt, steadySince), 150,
      );
    } catch {
      if (!this.waitingForFace || this.destroyed || this.detector !== detector) return;
      this.waitingForFace = false;
      this.detector = undefined;
      this.message = 'Automatic capture is unavailable. Center your face and select Take photo.';
    }
  }

  private captureFrame(): void {
    const video = this.preview.nativeElement;
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) {
      this.error = 'The camera is still starting. Try again in a moment.';
      return;
    }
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
    this.photos.push(canvas.toDataURL('image/jpeg', 0.9));
    this.message = '';
    if (this.photos.length === this.angles.length) this.stopCamera();
  }

  retakePhotos(): void {
    this.photos = [];
    void this.startCamera();
  }

  submit(): void {
    if (this.saving || !this.loginId || this.photos.length !== this.angles.length) return;
    this.saving = true;
    this.error = '';
    this.message = '';
    this.attendance.enroll(this.loginId, this.photos).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { this.saving = false; }),
    ).subscribe({
      next: response => {
        if (response.responseCode !== 200 || response.payload?.respCode !== 200) {
          this.error = response.payload?.respMesg || response.responseMessage || 'Enrollment failed.';
          return;
        }
        this.photos = [];
        this.message = response.payload.respMesg || 'Face enrollment saved.';
      },
      error: () => { this.error = 'Could not submit enrollment. Please try again.'; },
    });
  }

  stopCamera(): void {
    this.waitingForFace = false;
    window.clearTimeout(this.captureTimer);
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
    this.preview.nativeElement.srcObject = null;
    this.cameraReady = false;
    this.detector = undefined;
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopCamera();
  }
}
