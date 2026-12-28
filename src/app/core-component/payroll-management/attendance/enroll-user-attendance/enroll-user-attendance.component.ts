import { Component, DestroyRef, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { FaceLandmarker, FaceLandmarkerResult } from '../face-detection.service';
import { CookieService } from 'ngx-cookie-service';
import { finalize, Subscription, timeout } from 'rxjs';
import { UserManagementService } from '../../../user-management/user-management.service';
import { Constant } from 'src/app/core/constant/constants';
import { LivenessDetectionService } from '../liveness-detection.service';
import { FaceDetectionService } from '../face-detection.service';
import { AttendanceService } from '../attendance.service';
import { faceQuality, headPose, matchesPose } from './enrollment-frame';

interface EnrollmentUser {
  loginId: string;
  firstName?: string;
  lastName?: string;
  superadminId?: string;
}

@Component({
  selector: 'app-enroll-user-attendance',
  standalone: true,
  templateUrl: './enroll-user-attendance.component.html',
  styleUrl: './enroll-user-attendance.component.scss',
})
export class EnrollUserAttendanceComponent implements OnInit, OnDestroy {
  @ViewChild('preview', { static: true }) private preview!: ElementRef<HTMLVideoElement>;

  readonly poseLabels = ['Front', 'Left', 'Right', 'Up', 'Down'];
  readonly angles = ['Look straight ahead', 'Turn slightly left', 'Turn slightly right',
    'Tilt your chin slightly up', 'Tilt your chin slightly down'];
  readonly currentUser: EnrollmentUser;
  readonly canSelectUser: boolean;
  loginId: string;
  users: EnrollmentUser[] = [];
  userListState: 'loading' | 'ready' | 'failed' = 'ready';
  private statusRequest?: Subscription;
  photos: string[] = [];
  cameraReady = false;
  guideState: 'align' | 'movement' | 'hold' = 'align';
  opening = false;
  saving = false;
  message = '';
  enrolled = false;
  statusCheck: 'loading' | 'failed' | 'ready' = 'loading';
  error = '';
  feedback = '';

  challengeInstruction = '';
  showDiagnostics = false;
  diagnostics = '';
  private lastDiagnosticAt = -Infinity;
  private movementsComplete = false;
  private lastSingleFaceAt?: number;
  private pendingFeedback = '';
  private feedbackSince = 0;
  private challenge?: LivenessDetectionService;
  private stream?: MediaStream;
  private detector?: FaceLandmarker;
  private animationFrame?: number;
  private validSince?: number;
  private lastFrameAt?: number;
  private lastVideoTime?: number;
  private readonly frame = document.createElement('canvas');
  private readonly quality = document.createElement('canvas');
  // The front-camera preview is mirrored in CSS. Detection and capture use raw pixels.
  private readonly targets = [
    { yaw: 0, pitch: 0 },
    { yaw: 24, pitch: 0 },
    { yaw: -24, pitch: 0 },
    { yaw: 0, pitch: -21 },
    { yaw: 0, pitch: 21 },
  ];
  private destroyed = false;

  constructor(
    cookies: CookieService,
    private readonly attendance: AttendanceService,
    private readonly userManagement: UserManagementService,
    private readonly destroyRef: DestroyRef,
    private readonly zone: NgZone,
    private readonly detection: FaceDetectionService,
  ) {
    this.loginId = cookies.get('loginId').trim();
    this.currentUser = {
      loginId: this.loginId,
      firstName: cookies.get('firstName'),
      lastName: cookies.get('lastName'),
      superadminId: cookies.get('superadminId'),
    };
    this.users = [this.currentUser];
    this.canSelectUser = cookies.get('roleType') === Constant.superAdmin;
    this.quality.width = 96;
    this.quality.height = 96;
  }

  ngOnInit(): void {
    if (!this.loginId) return;
    if (this.canSelectUser) this.loadUsers();
    this.checkEnrollment();
  }

  loadUsers(): void {
    this.userListState = 'loading';
    this.userManagement.getUserBySuperadminId().pipe(
      timeout(15000),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: response => {
        if (Number(response?.responseCode) === 204) {
          this.userListState = 'ready';
          return;
        }
        if (Number(response?.responseCode) !== 200 || !Array.isArray(response.listPayload)) {
          this.userListState = 'failed';
          return;
        }
        const users = new Map([[this.currentUser.loginId, this.currentUser]]);
        for (const user of response.listPayload as EnrollmentUser[]) {
          if (!user?.loginId || (user.superadminId && user.superadminId !== this.currentUser.superadminId)) continue;
          const { loginId, firstName, lastName } = user;
          users.set(loginId, { loginId, firstName, lastName });
        }
        this.users = [...users.values()];
        this.userListState = 'ready';
      },
      error: () => { this.userListState = 'failed'; },
    });
  }

  selectUser(loginId: string): void {
    if (!this.canSelectUser || this.saving || this.opening || this.cameraReady ||
        loginId === this.loginId || !this.users.some(user => user.loginId === loginId)) return;
    this.loginId = loginId;
    this.photos = [];
    this.message = '';
    this.error = '';
    this.enrolled = false;
    this.checkEnrollment();
  }

  checkEnrollment(): void {
    this.statusCheck = 'loading';
    this.statusRequest?.unsubscribe();
    this.statusRequest = this.attendance.getEnrollmentStatus(this.loginId).pipe(
      timeout(15000),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: response => {
        const result = response?.payload;
        if (response?.responseCode !== 200) {
          this.statusCheck = 'failed';
          return;
        }
        if (typeof result === 'boolean') {
          this.enrolled = result;
        } else if (result?.respCode === 200 && (result.status === 'ENROLLED' || result.status === 'NOT_ENROLLED')) {
          this.enrolled = result.status === 'ENROLLED';
        } else {
          this.statusCheck = 'failed';
          return;
        }
        this.statusCheck = 'ready';
      },
      error: () => { this.statusCheck = 'failed'; },
    });
  }

  async startCamera(): Promise<void> {
    if (this.opening || this.stream || this.saving || !this.loginId || this.photos.length >= this.angles.length) return;
    this.error = '';
    this.message = '';
    this.enrolled = false;
    this.opening = true;
    let failure = 'Could not open the camera. Allow camera access and use HTTPS or localhost.';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      if (this.destroyed) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this.stream = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended', this.cameraEnded);
      const video = this.preview.nativeElement;
      video.srcObject = stream;
      await video.play();
      if (this.destroyed || this.stream !== stream) return;

      failure = 'Could not load face detection. Check your connection and try again.';
      const detector = await this.detection.open();
      if (this.destroyed || this.stream !== stream) {
        detector.close();
        return;
      }

      this.challengeInstruction = 'Center your face in the oval to begin.';
      this.detector = detector;
      this.cameraReady = true;
      this.feedback = '';
      this.zone.runOutsideAngular(() => this.analyzeFrame(performance.now()));
    } catch {
      if (!this.destroyed && (this.stream || !this.error)) {
        this.stopCamera();
        this.error = failure;
      }
    } finally {
      this.opening = false;
    }
  }

  private readonly cameraEnded = (): void => {
    this.stopCamera();
    this.error = 'The camera disconnected. Start it again to continue.';
  };

  private readonly analyzeFrame = (now: number): void => {
    const video = this.preview.nativeElement;
    if (!this.detector) return;
    try {
      if (document.hidden || (this.lastFrameAt !== undefined && now - this.lastFrameAt > 450)) {
        this.validSince = undefined;
      }
      if (!document.hidden && video.readyState >= 2 && video.videoWidth
          && video.currentTime !== this.lastVideoTime
          && (this.lastFrameAt === undefined || now - this.lastFrameAt >= 80)) {
        const lostTracking = this.lastFrameAt !== undefined && now - this.lastFrameAt > 1000;
        this.lastFrameAt = now;
        this.lastVideoTime = video.currentTime;
        const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
        const width = Math.round(video.videoWidth * scale);
        const height = Math.round(video.videoHeight * scale);
        if (this.frame.width !== width || this.frame.height !== height) {
          this.frame.width = width;
          this.frame.height = height;
          this.validSince = undefined;
        }
        const context = this.frame.getContext('2d');
        if (!context) throw new Error('Camera frame unavailable');
        context.drawImage(video, 0, 0, width, height);
        const started = performance.now();
        const result = this.detector.detectForVideo(this.frame, now);
        const elapsed = performance.now() - started;
        const metrics = this.showDiagnostics ? {} as { sharpness?: number } : undefined;
        let problem = this.validateFrame(result, metrics);
        const matrix = result.facialTransformationMatrixes[0]?.data;
        const pose = matrix && headPose(matrix);
        const categories = result.faceBlendshapes[0]?.categories ?? [];
        const score = (name: string) => categories.find(item => item.categoryName === name)?.score ?? NaN;
        const frame = pose && { ...pose,
          blinkLeft: score('eyeBlinkLeft'), blinkRight: score('eyeBlinkRight'),
          smileLeft: score('mouthSmileLeft'), smileRight: score('mouthSmileRight') };
        if (!problem && (!frame || !Object.values(frame).every(Number.isFinite))) {
          problem = 'Cannot read facial features. Keep your eyes and mouth visible.';
        }
        if (!problem && pose && Math.abs(pose.roll) > 12) problem = 'Keep your head upright.';
        // A lost or ambiguous subject must complete a new movement check.
        const faces = result.faceLandmarks.length;
        if (faces === 1) this.lastSingleFaceAt = now;
        const faceLost = faces === 0 && now - (this.lastSingleFaceAt ?? now) > 600;
        if (faces > 1 || faceLost || lostTracking) {
          this.challenge = undefined;
          this.movementsComplete = false;
        }
        if (!this.movementsComplete && !this.challenge && !problem && matrix) {
          this.challenge = new LivenessDetectionService(now, 20000, 2, 1000, 1);
        }
        let hint = '';
        if (!this.movementsComplete && this.challenge) {
          if (problem || !frame) this.challenge.interruptMovement(now, faces === 1 && !!frame);
          const status = frame && !problem ? this.challenge.update(frame, now) : 'pending';
          if (status === 'expired') {
            this.zone.run(() => {
              this.stopCamera();

              this.error = 'The movement check expired. Start the camera again to continue.';
            });
            return;
          }
          this.movementsComplete = status === 'passed';
          if (!problem && frame && !this.movementsComplete) hint = this.challenge.enrollmentHint(frame);
          const instruction = this.movementsComplete ? '' : this.challenge.enrollmentInstruction;
          if (this.challengeInstruction !== instruction) this.zone.run(() => { this.challengeInstruction = instruction; });
        } else if (!this.movementsComplete && this.challengeInstruction !== 'Center your face in the oval to begin.') {
          this.zone.run(() => { this.challengeInstruction = 'Center your face in the oval to begin.'; });
        }
        if (metrics && now - this.lastDiagnosticAt >= 300) {
          this.lastDiagnosticAt = now;
          const values = frame && faces === 1
            ? `Yaw ${frame.yaw.toFixed(1)}° · Pitch ${frame.pitch.toFixed(1)}° · Smile ${Math.min(frame.smileLeft, frame.smileRight).toFixed(2)} · Blink ${Math.min(frame.blinkLeft, frame.blinkRight).toFixed(2)} · Sharpness ${metrics.sharpness?.toFixed(0) ?? '–'}`
            : `Faces detected ${faces}`;
          this.zone.run(() => {
            this.diagnostics = `${values} · Detection ${elapsed.toFixed(0)} ms · Movement check ${this.movementsComplete ? 'passed' : 'pending'}`;
          });
        }
        const target = this.targets[this.photos.length];
        if (this.movementsComplete && !problem && pose && !matchesPose(pose, target)) {
          problem = Math.abs(pose.yaw - target.yaw) > 10
            ? (pose.yaw < target.yaw ? 'Turn a little to your left.' : 'Turn a little to your right.')
            : (pose.pitch < target.pitch ? 'Lower your chin a little.' : 'Lift your chin a little.');
        }
        const state = problem ? 'align' : this.movementsComplete ? 'hold' : 'movement';
        if (this.guideState !== state) this.zone.run(() => { this.guideState = state; });
        if (problem || !this.movementsComplete) {
          this.validSince = undefined;
          this.setFeedback(problem || hint);
        } else {
          this.validSince ??= now;
          if (now - this.validSince >= 500) {
            const photo = this.frame.toDataURL('image/jpeg', 0.9);
            if (!photo.startsWith('data:image/jpeg;')) throw new Error('JPEG capture failed');
            this.zone.run(() => {
              this.photos.push(photo);
              this.guideState = 'align';
              this.validSince = undefined;
              this.feedback = 'Photo captured. Follow the next instruction.';
              if (this.photos.length === this.angles.length) {
                this.stopCamera();
                this.message = 'All photos captured. Save your enrollment to finish.';
              }
            });
          } else {
            this.setFeedback('Hold still. Capturing automatically…');
          }
        }
      }
    } catch {
      this.zone.run(() => {
        this.stopCamera();
        this.error = 'Face detection stopped. Start the camera again to continue.';
      });
    }
    if (this.detector) this.animationFrame = requestAnimationFrame(this.analyzeFrame);
  };

  private setFeedback(feedback: string): void {
    const now = performance.now();
    if (feedback !== this.pendingFeedback) {
      this.pendingFeedback = feedback;
      this.feedbackSince = now;
    }
    if (feedback !== this.feedback && now - this.feedbackSince >= 150) {
      this.zone.run(() => { this.feedback = feedback; });
    }
  }

  private validateFrame(result: FaceLandmarkerResult, metrics?: { sharpness?: number }): string {
    const faces = result.faceLandmarks;
    if (faces.length === 0) return 'Position your face inside the oval.';
    if (faces.length > 1) return 'Only one person can be in the camera frame.';

    let left = 1;
    let top = 1;
    let right = 0;
    let bottom = 0;
    let insideGuide = true;
    for (const { x, y } of faces[0]) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
      insideGuide &&= ((x - 0.5) / 0.34) ** 2 + ((y - 0.5) / 0.45) ** 2 <= 1;
    }
    if ((right - left) * this.frame.width < 90) return 'Move closer to the camera.';
    if (right - left < 0.18) return 'Move closer to the camera.';
    if (right - left > 0.62) return 'Move a little farther from the camera.';
    if (!insideGuide) return 'Keep your face inside the oval.';

    const context = this.quality.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Image quality check unavailable');
    context.drawImage(this.frame, left * this.frame.width, top * this.frame.height,
      (right - left) * this.frame.width, (bottom - top) * this.frame.height,
      0, 0, this.quality.width, this.quality.height);
    const qualityProblem = faceQuality(context.getImageData(0, 0, this.quality.width, this.quality.height), metrics);
    if (qualityProblem) return qualityProblem;

    return '';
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
        this.enrolled = true;
      },
      error: () => { this.error = 'Could not submit enrollment. Please try again.'; },
    });
  }

  stopCamera(): void {
    if (this.animationFrame !== undefined) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = undefined;
    this.challenge = undefined;
    this.showDiagnostics = false;
    this.diagnostics = '';
    this.lastDiagnosticAt = -Infinity;
    this.movementsComplete = false;
    this.pendingFeedback = '';
    this.challengeInstruction = '';
    const detector = this.detector;
    this.detector = undefined;
    this.stream?.getVideoTracks().forEach(track => track.removeEventListener('ended', this.cameraEnded));
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
    if (this.preview) this.preview.nativeElement.srcObject = null;
    this.cameraReady = false;
    this.guideState = 'align';
    this.validSince = undefined;
    this.lastFrameAt = undefined;
    this.lastVideoTime = undefined;
    this.lastSingleFaceAt = undefined;
    this.feedback = '';
    this.frame.width = 0;
    this.frame.height = 0;
    detector?.close();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopCamera();
  }
}
