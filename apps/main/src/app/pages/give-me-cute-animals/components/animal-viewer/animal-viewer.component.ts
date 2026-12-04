import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { Animal } from '../../models/animal.model';

interface Heart {
  id: number;
  x: number;
  y: number;
}

/** Pointer distance (px) rubbed over the pet per heart spawned. */
const PET_DISTANCE_PER_HEART = 90;
const MAX_HEARTS = 8;
/** Movement (px) after pressing before it counts as petting instead of a click. */
const DRAG_THRESHOLD = 6;
/** Max fur noise offset (px); the filter region extends 50% past the photo, so this stays covered. */
const MAX_FUR_DRAG = 24;

@Component({
  selector: 'app-animal-viewer',
  templateUrl: './animal-viewer.component.html',
  styles: `
    .heart {
      animation: heart-float 900ms ease-out forwards;
    }
    @keyframes heart-float {
      from { opacity: 1; transform: translate(-50%, -50%) scale(0.6); }
      to { opacity: 0; transform: translate(-50%, -250%) scale(1.2); }
    }
  `,
})
export class AnimalViewerComponent {
  @Input() isLoading?: boolean;
  @Input() animal?: Animal;
  @Output() changeAnimalEmitter = new EventEmitter();

  /** Pointer position inside the pet (px) while petting (press + drag), else null. */
  readonly hand = signal<{ x: number; y: number } | null>(null);
  /** Fur noise offset: drags along with the hand so the fur looks stroked. */
  readonly fur = signal({ x: 0, y: 0 });
  readonly hearts = signal<Heart[]>([]);

  private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private pressedAt: { x: number; y: number } | null = null;
  private last = { x: 0, y: 0 };
  /** Set by a drag so the click that ends it doesn't change the animal. */
  private dragged = false;
  private rubbed = 0;
  private nextHeartId = 0;

  changeAnimal() {
    this.changeAnimalEmitter.emit();
  }

  click() {
    if (this.dragged) {
      this.dragged = false;
      return;
    }
    this.changeAnimal();
  }

  press(event: PointerEvent) {
    this.pressedAt = this.last = { x: event.offsetX, y: event.offsetY };
    this.dragged = false;
  }

  pet(event: PointerEvent) {
    if (!this.pressedAt || this.reducedMotion) return;
    const x = event.offsetX;
    const y = event.offsetY;
    if (!this.dragged && Math.hypot(x - this.pressedAt.x, y - this.pressedAt.y) < DRAG_THRESHOLD) return;
    this.dragged = true;

    const dx = x - this.last.x;
    const dy = y - this.last.y;
    this.last = { x, y };
    this.hand.set({ x, y });
    // decays and is clamped: the noise must stay inside the filter region or its edge shows as a hard seam
    const drag = (f: number, d: number) => Math.max(-MAX_FUR_DRAG, Math.min(MAX_FUR_DRAG, f * 0.85 + d * 0.4));
    this.fur.update((f) => ({ x: drag(f.x, dx), y: drag(f.y, dy) }));

    this.rubbed += Math.hypot(dx, dy);
    if (this.rubbed >= PET_DISTANCE_PER_HEART && this.hearts().length < MAX_HEARTS) {
      this.rubbed = 0;
      this.hearts.update((h) => [...h, { id: this.nextHeartId++, x, y }]);
    }
  }

  stopPetting() {
    this.pressedAt = null;
    this.hand.set(null);
    this.rubbed = 0;
  }

  removeHeart(id: number) {
    this.hearts.update((h) => h.filter((heart) => heart.id !== id));
  }
}
