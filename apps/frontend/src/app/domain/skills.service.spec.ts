import { TestBed, inject } from '@angular/core/testing';

import { SkillService } from './skills.service';

describe('SkillService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SkillService]
    });
  });

  it('should ...', inject([SkillService], (service: SkillService) => {
    expect(service).toBeTruthy();
  }));
});
