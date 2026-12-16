import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { UrlService } from 'app/url.service';
import { ToastService } from 'app/toast/toast.service';
import { Subject } from 'rxjs';
import { RemoteControlReceiverService } from './remote-control-receiver.service';

// import { Lightbox } from 'ngx-lightbox';
@Component({
  selector: 'remote-control-receiver',
  templateUrl: './remote-control-receiver.component.html',
  styleUrls: ['./remote-control-receiver.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class RemoteControlReceiverComponent implements OnInit {
  private wsUrl = `${UrlService.getBaseURLWS()}/remoteControl`;
  public remoteControlSubject: Subject<MessageEvent>;
  private connectionInterval: number;
  private currentlyConnected = false;

  constructor(
    private websocketService: RemoteControlReceiverService,
    private toastr: ToastService,
  ) {}
  ngOnInit(): void {}

  public handleIncommingMessage(message): void {
    const messageData = JSON.parse(message.data);
  }
}
