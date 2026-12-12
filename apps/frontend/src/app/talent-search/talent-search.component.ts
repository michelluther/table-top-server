import {
  Component,
  Input,
  OnInit,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Hero } from '../domain/hero';

@Component({
  selector: 'talent-search',
  templateUrl: './talent-search.component.html',
  styleUrls: ['./talent-search.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class TalentSearchComponent implements OnInit {
  @Input()
  hero: Hero;
  @Input()
  searchActive: boolean;
  talentSearchTerm = '';
  @Input()
  editMode: boolean;

  constructor() {}

  ngOnInit() {}
}
