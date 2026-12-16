import {
  Component,
  Input,
  OnInit,
  Output,
  EventEmitter,
  ViewChild,
  ChangeDetectionStrategy,
} from '@angular/core';

@Component({
  selector: 'confirmation-sheet',
  templateUrl: './confirmation-sheet.component.html',
  styleUrls: ['./confirmation-sheet.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ConfirmationSheetComponent implements OnInit {
  @Input()
  public confirmationText: string;
  @Input()
  public showExternalTemplate = false;
  @Output()
  confirm = new EventEmitter();
  @Output()
  cancel = new EventEmitter();

  constructor() {}

  ngOnInit() {}

  public raiseConfirm(): void {
    this.confirm.emit();
  }

  public raiseCancel(): void {
    this.cancel.emit();
  }
}
