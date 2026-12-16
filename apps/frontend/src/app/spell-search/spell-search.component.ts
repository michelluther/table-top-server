import {
  Component,
  Input,
  OnInit,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Hero } from '../domain/hero';

@Component({
  selector: 'spell-search',
  templateUrl: './spell-search.component.html',
  styleUrls: ['./spell-search.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SpellSearchComponent implements OnInit {
  @Input()
  hero: Hero;
  @Input()
  searchActive: boolean;
  spellSearchTerm = '';

  constructor() {}

  ngOnInit() {}
}
