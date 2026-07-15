import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-upgrade-modal',
  imports: [RouterLink],
  templateUrl: './upgrade-modal.html',
  styleUrl: './upgrade-modal.scss',
})
export class UpgradeModalComponent {
  readonly open = input(false);
  readonly feature = input('this feature');
  readonly closed = output<void>();
}
