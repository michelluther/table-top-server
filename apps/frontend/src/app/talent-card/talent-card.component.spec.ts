import { waitForAsync, ComponentFixture, TestBed } from '@angular/core/testing';

import { TalentCard } from './talent-card.component';

describe('TalentCard', () => {
  let component: TalentCard;
  let fixture: ComponentFixture<TalentCard>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [ TalentCard ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(TalentCard);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
