import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

interface Project {
  name: string;
  path: string;
  /** Tailwind classes for the banner background. */
  bannerClass: string;
  /** Tailwind classes for the banner title. */
  titleClass: string;
  /** Show paw prints scattered around the banner. */
  paws?: boolean;
}

interface SocialLink {
  label: string;
  href: string;
  icon: 'twitter' | 'instagram';
}

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.component.html',
})
export class HomeComponent {
  readonly contactEmail = 'danilomacq@gmail.com';

  readonly projects: Project[] = [
    {
      name: 'give me cute animals',
      path: '/give-me-cute-animals',
      bannerClass: 'bg-gradient-to-br from-pink-100 via-amber-50 to-sky-100',
      titleClass: 'font-cute font-bold text-pink-600',
      paws: true,
    },
  ];

  /** Paw print positions (Tailwind classes) for banners with `paws`. */
  readonly pawPositions = [
    'top-3 left-4 -rotate-12',
    'top-3 right-5 rotate-12',
    'bottom-3 left-8 rotate-6',
    'bottom-4 right-4 -rotate-6',
  ];

  readonly socialLinks: SocialLink[] = [
    { label: 'Twitter', href: 'https://twitter.com/danilomacq', icon: 'twitter' },
    { label: 'Instagram', href: 'https://instagram.com/danilomacq', icon: 'instagram' },
  ];
}
