import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AutomatedReportHistoryComponent } from './automated-report-history.component';

describe('AutomatedReportHistoryComponent', () => {
  let component: AutomatedReportHistoryComponent;
  let fixture: ComponentFixture<AutomatedReportHistoryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AutomatedReportHistoryComponent]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(AutomatedReportHistoryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
