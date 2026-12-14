import { Component, DestroyRef, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { FaceLandmarker, FaceLandmarkerResult } from '../face-detection.service';
import { PresentationCheck } from '../presentation-check';
import { LivenessDetectionService } from '../liveness-detection.service';
import { finalize, timeout } from 'rxjs';
import { CookieService } from 'ngx-cookie-service';
import { Constant } from 'src/app/core/constant/constants';
import { UserManagementService } from '../../../user-management/user-management.service';
import { FaceDetectionService } from '../face-detection.service';
import { AttendanceService } from '../attendance.service';
import { faceQuality, headPose, matchesPose } from '../enroll-user-attendance/enrollment-frame';

@Component({
  selector: 'app-mark-user-attendance',
  standalone: true,
  templateUrl: './mark-user-attendance.component.html',
  styleUrl: './mark-user-attendance.component.scss',
})
export class MarkUserAttendanceComponent implements OnInit, OnDestroy {
  @ViewChild('preview', { static: true }) private preview!: ElementRef<HTMLVideoElement>;

  readonly currentLoginId: string;
  readonly canSelectUser: boolean;
  readonly users = new Map<string, string>();
  loginId: string;
  userListState: 'loading' | 'ready' | 'error' = 'ready';
  photo = '';
  instruction = '';
  private challenge?: LivenessDetectionService;
  private presentation?: PresentationCheck;
  private pendingFeedback = '';
  private feedbackSince = 0;
  cameraReady = false;
  guideState: 'align' | 'movement' | 'hold' | 'checking' = 'align';
  opening = false;
  saving = false;
  message = '';
  punch: 'in' | 'out' | 'complete' | null = null;
  error = '';
  feedback = '';

  private stream?: MediaStream;
  private detector?: FaceLandmarker;
  private animationFrame?: number;
  private validSince?: number;
  private lastFrameAt?: number;
  private lastVideoTime?: number;
  private readonly frame = document.createElement('canvas');
  private readonly quality = document.createElement('canvas');

  private destroyed = false;

  constructor(

    private readonly attendance: AttendanceService,
    private readonly destroyRef: DestroyRef,
    private readonly zone: NgZone,
    private readonly detection: FaceDetectionService,
    private readonly cookies: CookieService,
    private readonly userManagement: UserManagementService,
  ) {
    this.currentLoginId = cookies.get('loginId').trim();
    this.loginId = this.currentLoginId;
    this.canSelectUser = cookies.get('roleType') === Constant.superAdmin;
    this.addUser(this.loginId, cookies.get('firstName'), cookies.get('lastName'));
    this.quality.width = 96;
    this.quality.height = 96;
  }

  ngOnInit(): void {
    if (this.canSelectUser) this.loadUsers();
  }

  private addUser(loginId: string, firstName?: string, lastName?: string): void {
    const name = [firstName, lastName].filter(Boolean).join(' ').trim();
    this.users.set(loginId, name ? name + ' (' + loginId + ')' : loginId);
  }

  loadUsers(): void {
    if (!this.canSelectUser) return;
    this.userListState = 'loading';
    const organization = this.cookies.get('superadminId');
    this.userManagement.getUserDetailsList().pipe(
      timeout(15000),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: response => {
        const code = Number(response?.responseCode);
        if (code === 200 && Array.isArray(response.listPayload)) {
          for (const user of response.listPayload) {
            if (!user?.loginId || (user.superadminId && user.superadminId !== organization)) continue;
            this.addUser(user.loginId, user.firstName, user.lastName);
          }
        } else if (code !== 204) {
          this.userListState = 'error';
          return;
        }
        this.userListState = 'ready';
      },
      error: () => { this.userListState = 'error'; },
    });
  }

  selectUser(loginId: string): void {
    if (!this.canSelectUser || this.opening || this.cameraReady || this.saving ||
        !this.users.has(loginId) || loginId === this.loginId) return;
    this.loginId = loginId;
    this.photo = '';
    this.message = '';
    this.error = '';
    this.punch = null;
  }

  async startCamera(): Promise<void> {
    if (this.opening || this.stream || this.saving) return;
    this.error = '';
    this.message = '';
    this.punch = null;
    this.photo = '';
    this.opening = true;
    let failure = 'Allow camera access in your browser settings, then try again.';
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
      this.detector = detector;
      failure = 'The live face check couldn’t load. Check your connection and try again.';
      const presentation = await PresentationCheck.open();
      if (this.destroyed || this.stream !== stream) {
        await presentation.close();
        return;
      }
      this.presentation = presentation;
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

  private readonly analyzeFrame = async (now: number): Promise<void> => {
    const video = this.preview.nativeElement;
    const presentation = this.presentation;
    if (!this.detector || !presentation) return;
    try {
      if (document.hidden || (this.lastFrameAt !== undefined && now - this.lastFrameAt > 450)) {
        this.validSince = undefined;
        this.challenge = undefined;
      }
      if (!document.hidden && video.readyState >= 2 && video.videoWidth
          && video.currentTime !== this.lastVideoTime
          && (this.lastFrameAt === undefined || now - this.lastFrameAt >= 80)) {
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
        const result = this.detector.detectForVideo(this.frame, now);
        let problem = this.validateFrame(result);
        const matrix = result.facialTransformationMatrixes[0]?.data;
        const categories = result.faceBlendshapes[0]?.categories;
        const score = (name: string) => categories?.find(item => item.categoryName === name)?.score ?? NaN;
        const frame = !problem && matrix && categories ? {
          ...headPose(matrix),
          blinkLeft: score('eyeBlinkLeft'), blinkRight: score('eyeBlinkRight'),
          smileLeft: score('mouthSmileLeft'), smileRight: score('mouthSmileRight'),
        } : null;
        if (frame && !this.challenge) this.challenge = new LivenessDetectionService(now, 20000, 2, 450, 1);
        const status = this.challenge?.update(frame, now);
        if (status === 'expired') {
          this.zone.run(() => {
            this.stopCamera();
            this.error = 'Movement check timed out. Start the camera to try again.';
          });
          return;
        }
        if (frame && Math.abs(frame.roll) > 12) problem = 'Keep your head upright.';
        if (status === 'passed' && frame && !matchesPose(frame, {yaw: 0, pitch: 0})) {
          problem = 'Look straight at the camera.';
        }
        const state = problem || !frame ? 'align' : status === 'passed' ? 'hold' : 'movement';
        const instruction = status === 'passed' ? 'Look straight and hold still for your photo.'
          : this.challenge?.enrollmentInstruction ?? 'Center your face inside the oval.';
        if (instruction !== this.instruction || state !== this.guideState) this.zone.run(() => {
          this.instruction = instruction;
          this.guideState = state;
          this.feedback = '';
        });
        if (status !== 'passed') {
          this.validSince = undefined;
          this.setFeedback(problem);
          this.animationFrame = requestAnimationFrame(this.analyzeFrame);
          return;
        }
        if (problem || !frame) {
          this.validSince = undefined;
          this.setFeedback(problem);
        } else {
          this.validSince ??= now;
          if (now - this.validSince >= 500 && !document.hidden) {
            this.zone.run(() => {
              this.guideState = 'checking';
              this.instruction = 'Verifying a live face…';
              this.feedback = '';
            });
            const live = await presentation.accepts(this.frame, result.faceLandmarks[0]);
            if (this.presentation !== presentation) return;
            if (!live) {
              this.zone.run(() => {
                this.stopCamera();
                this.error = 'We couldn’t verify a live face. Try again in even lighting and follow the movement prompt.';
              });
              return;
            }
            const photo = this.frame.toDataURL('image/jpeg', 0.9);
            if (!photo.startsWith('data:image/jpeg;')) throw new Error('JPEG capture failed');
            this.zone.run(() => {
              this.photo = photo;
              this.stopCamera();
              this.message = 'Photo captured. Select Mark attendance to submit.';
            });
          } else {
            this.setFeedback('Hold still. Capturing automatically…');
          }
        }
      }
    } catch {
      if (this.presentation !== presentation) return;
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

  private validateFrame(result: FaceLandmarkerResult): string {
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
    const qualityProblem = faceQuality(context.getImageData(0, 0, this.quality.width, this.quality.height));
    if (qualityProblem) return qualityProblem;

    return '';
  }

  submit(): void {
    if (!this.photo || this.saving || this.opening) return;
    this.saving = true;
    this.error = '';
    this.message = '';
    this.attendance.markAttendance(this.photo, this.loginId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { this.saving = false; }),
    ).subscribe({
      next: response => {
        const result = response.payload;
        if (response.responseCode !== 200 || result?.respCode !== 200 || result.status !== 'MATCH') {
          if (result?.status === 'NOT_MATCH') {
            this.photo = '';
            this.error = 'Your photo didn’t match your enrolled face. Face the camera in even lighting and try again.';
          } else {
            const reason = result?.respMesg || response.responseMessage;
            this.error = !reason || reason === 'SUCCESS' || reason === 'Attendance verification failed'
              ? 'We couldn’t confirm your attendance. Check your attendance record before trying again.'
              : reason;
          }
          return;
        }
        this.photo = '';
        if (result.respMesg === 'Punch-in marked successfully') {
          this.punch = 'in';
        } else if (result.respMesg === 'Punch-out marked successfully') {
          this.punch = 'out';
        } else if (result.respMesg === 'Punch-out is already marked for today') {
          this.punch = 'complete';
        } else {
          this.message = result.respMesg || 'Attendance marked successfully.';
        }
      },
      error: () => {
        this.error = 'Could not confirm attendance. Check your attendance record before submitting again.';
      },
    });
  }

  stopCamera(): void {
    if (this.animationFrame !== undefined) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = undefined;
    void this.presentation?.close();
    this.presentation = undefined;
    this.challenge = undefined;
    this.instruction = '';
    this.pendingFeedback = '';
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
