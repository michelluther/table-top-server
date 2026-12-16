import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Adventure, AdventureService } from './../domain/adventure.service';

import { Router } from '@angular/router';

@Component({
  selector: 'app-admin-overview',
  templateUrl: './admin-overview.component.html',
  styleUrls: ['./admin-overview.component.css'],
  providers: [AdventureService],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AdminOverviewComponent implements OnInit {
  private adventures: Array<Adventure>;

  constructor(
    public adventureService: AdventureService,
    private router: Router,
  ) {
    this.adventureService.getAdventures().then((adventures) => {
      this.adventures = adventures;
    });
  }

  ngOnInit() {}

  public showImages(): void {
    this.router.navigate(['master/images']);
  }

  public startFight(): void {
    this.router.navigate(['master/fight/start']);
  }
  public showHeroes(): void {
    this.router.navigate(['master/heroes']);
  }

  public startTimer(): void {
    this.router.navigate(['master/startTimer']);
  }

  public showQrCode(): void {
    this.router.navigate(['master/qr']);
  }
}
