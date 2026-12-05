import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GardenComponent } from './garden.component';
import { PulseService } from './pulse.service';

interface Project {
  name: string;
  path: string;
  /** Banner basename in public/banners: `<banner>-800.webp` and `<banner>-1600.webp`, 8:3, title baked in. */
  banner: string;
}

interface SocialLink {
  label: string;
  href: string;
  icon: 'twitter' | 'instagram';
}

@Component({
  selector: 'app-home',
  imports: [RouterLink, GardenComponent],
  templateUrl: './home.component.html',
  providers: [PulseService],
})
export class HomeComponent implements OnInit {
  readonly pulse = inject(PulseService);

  readonly contactEmail = 'danilomacq@gmail.com';

  readonly projects: Project[] = [
    {
      name: 'give me cute animals',
      path: '/give-me-cute-animals',
      banner: 'gmca-banner',
    },
  ];

  readonly socialLinks: SocialLink[] = [
    { label: 'Instagram', href: 'https://instagram.com/danilomacq', icon: 'instagram' },
    { label: 'Twitter', href: 'https://twitter.com/danilomacq', icon: 'twitter' },
  ];

  ngOnInit() {
    this.pulse.start();
  }
}
