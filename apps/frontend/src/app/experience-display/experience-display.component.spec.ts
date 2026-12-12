import { waitForAsync, ComponentFixture, TestBed } from '@angular/core/testing';

import { ExperienceDisplayComponent } from './experience-display.component';

describe('ExperienceDisplayComponent', () => {
  let component: ExperienceDisplayComponent;
  let fixture: ComponentFixture<ExperienceDisplayComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [ ExperienceDisplayComponent ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(ExperienceDisplayComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
