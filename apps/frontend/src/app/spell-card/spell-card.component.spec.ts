import { waitForAsync, ComponentFixture, TestBed } from '@angular/core/testing';

import { SpellCard } from './spell-card.component';

describe('SpellCard', () => {
  let component: SpellCard;
  let fixture: ComponentFixture<SpellCard>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [ SpellCard ]
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(SpellCard);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
