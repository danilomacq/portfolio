import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

/** Wraps every project page with a slim header whose logo links back home. */
@Component({
  selector: 'app-project-layout',
  imports: [RouterLink, RouterOutlet],
  templateUrl: './project-layout.component.html',
})
export class ProjectLayoutComponent {}
