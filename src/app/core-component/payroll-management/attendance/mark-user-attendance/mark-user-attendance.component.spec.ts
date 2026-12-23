import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MarkUserAttendanceComponent } from './mark-user-attendance.component';

describe('MarkUserAttendanceComponent', () => {
  let component: MarkUserAttendanceComponent;
  let fixture: ComponentFixture<MarkUserAttendanceComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MarkUserAttendanceComponent],
      providers: [provideHttpClient()]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(MarkUserAttendanceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
