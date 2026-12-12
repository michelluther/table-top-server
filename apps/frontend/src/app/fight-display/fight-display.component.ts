import {
  Component,
  OnInit,
  Input,
  ChangeDetectionStrategy,
} from '@angular/core';

@Component({
  selector: 'app-fight-display',
  templateUrl: './fight-display.component.html',
  styleUrls: ['./fight-display.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class FightDisplayComponent implements OnInit {
  @Input()
  heroes: any[] = [];
  constructor() {}

  ngOnInit() {}
}
