import { ElementRef } from '@angular/core';
import { ScrollSpyDirective } from './scroll-spy.directive';

describe('ScrollSpyDirective', () => {
  it('should create an instance', () => {
    const directive = new ScrollSpyDirective(new ElementRef(document.createElement('div')));
    expect(directive).toBeTruthy();
  });
});
