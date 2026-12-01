import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { FaviconService } from '../../core/favicon.service';
import { Animal } from './models/animal.model';
import { AnimalService } from './services/animal.service';
import { GtmService } from './services/gtm.service';
import { AnimalViewerComponent } from './components/animal-viewer/animal-viewer.component';
import { HeaderComponent } from './components/header/header.component';

const INITIAL_RETRY_DELAY_MS = 300;
const MAX_RETRY_DELAY_MS = 5000;

@Component({
  selector: 'app-give-me-cute-animals',
  templateUrl: './give-me-cute-animals.component.html',
  imports: [HeaderComponent, AnimalViewerComponent],
})
export class GiveMeCuteAnimalsComponent implements OnInit {
  private animalService = inject(AnimalService);
  private gtmService = inject(GtmService);
  private faviconService = inject(FaviconService);
  private destroyRef = inject(DestroyRef);

  private readonly animalFetchers: (() => Observable<Animal>)[] = [
    () => this.animalService.getRandomCat(),
    () => this.animalService.getRandomDog(),
    () => this.animalService.getRandomFox(),
  ];

  /** Incremented on every request so a newer click cancels an older retry loop. */
  private requestId = 0;
  private destroyed = false;

  animal?: Animal;
  isLoading = true;

  ngOnInit(): void {
    this.gtmService.load();
    const restoreFavicon = this.faviconService.set('give-me-cute-animals-favicon.ico');
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      restoreFavicon();
    });
    this.changeAnimal();
  }

  /** Keeps trying random animals until one image actually loads. */
  async changeAnimal(): Promise<void> {
    const requestId = ++this.requestId;
    const isStale = () => this.destroyed || requestId !== this.requestId;

    this.isLoading = true;
    let delay = INITIAL_RETRY_DELAY_MS;
    let lastFailed = -1;

    while (!isStale()) {
      const index = this.pickFetcher(lastFailed);
      const animal = await firstValueFrom(this.animalFetchers[index]());

      if (animal.url && (await this.preloadImage(animal.url))) {
        if (!isStale()) {
          this.animal = animal;
          this.isLoading = false;
        }
        return;
      }

      lastFailed = index;
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(delay * 2, MAX_RETRY_DELAY_MS);
    }
  }

  /** Random fetcher index, avoiding the one that just failed. */
  private pickFetcher(exclude: number): number {
    const choices = this.animalFetchers
      .map((_, index) => index)
      .filter((index) => index !== exclude);
    return choices[Math.floor(Math.random() * choices.length)];
  }

  /** Resolves true once the image loads, false if it fails. */
  private preloadImage(url: string): Promise<boolean> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
  }
}
