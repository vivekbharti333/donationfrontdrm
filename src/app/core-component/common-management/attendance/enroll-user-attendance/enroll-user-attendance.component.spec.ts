import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EnrollUserAttendanceComponent } from './enroll-user-attendance.component';

describe('EnrollUserAttendanceComponent', () => {
  let component: EnrollUserAttendanceComponent;
  let fixture: ComponentFixture<EnrollUserAttendanceComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EnrollUserAttendanceComponent],
      providers: [provideHttpClient()]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(EnrollUserAttendanceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
