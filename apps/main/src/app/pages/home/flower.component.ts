import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';

/** Common flower colors as HSL; the three petals are this color and two lighter shades. */
export const PETAL_COLORS = [
  { h: 0, s: 85, l: 60 }, // red
  { h: 345, s: 100, l: 82 }, // pink
  { h: 275, s: 55, l: 62 }, // purple
  { h: 265, s: 70, l: 80 }, // lilac
  { h: 48, s: 100, l: 62 }, // yellow
  { h: 25, s: 100, l: 64 }, // orange
  { h: 40, s: 35, l: 92 }, // white
];

/** Spring that tilts the plant on pointer/touch movement: stiffness pulls back to upright, damping calms it. */
const GUST_PER_PX = 0.006;
const STIFFNESS = 0.006;
const DAMPING = 0.95;
/** Caps the tilt speed (deg/frame) so fast drags stay a slow sway. */
const MAX_SPEED_DEG = 0.16;
const MAX_TILT_DEG = 8;

/**
 * Flower that grows out of the dirt on creation, colored by `colorIndex` (into PETAL_COLORS).
 * Sways in a CSS breeze. The local flower is pushed by this visitor's pointer moves and touch drags
 * (and reports them via `gusted`); the partner's flower only moves through `push()`.
 */
@Component({
  selector: 'app-flower',
  host: {
    '[style.--petal-h]': 'color().h',
    '[style.--petal-s]': "color().s + '%'",
    '[style.--petal-l]': "color().l + '%'",
    '[style.--sway-delay]': "swayDelay + 's'",
    '[class.waiting]': 'waiting()',
  },
  styleUrl: './flower.component.scss',
  template: `
    <svg #svg viewBox="0 0 55 157" fill="none" aria-hidden="true">
      <g class="plant">
      <path d="M9.79984 59.8749C12.3237 65.0815 13.5079 70.624 14.3025 73.9997C12.8016 71.0681 9.32309 64.3522 7.41609 60.9409C5.5091 57.5296 1.67745 49.57 0 46.0166C2.56032 49.3035 6.90595 53.905 9.79984 59.8749Z" fill="black" />
      <path d="M22.6809 65.1022C19.6042 68.5935 15.8621 71.189 13.6058 72.8245C15.3133 70.7992 19.2125 66.1293 21.1495 63.6528C23.0866 61.1762 27.7983 55.8587 29.9121 53.5095C28.2704 56.4352 26.2086 61.099 22.6809 65.1022Z" fill="black" />
      <g>
        <path class="p1" d="M26.1355 6.11069C27.3251 3.51449 30.8871 3.26156 32.3616 5.70727C33.388 7.40975 34.4823 9.28803 35.405 11.0148C36.0523 12.2263 36.724 13.2273 37.3675 14.0472C38.9332 16.0423 39.5128 19.2098 37.9533 21.2099L35.7231 24.0702C34.7691 25.2938 32.7993 24.9902 32.6068 23.4506C32.3618 21.4904 31.7806 19.5419 30.0873 18.5245C29.0917 17.9263 27.7764 17.2331 26.0984 16.5291C24.5558 15.8819 23.1778 14.9185 22.0253 13.9205C19.9133 12.0916 20.9791 8.95633 23.6519 8.14328L23.8937 8.06972C24.8869 7.76762 25.703 7.05442 26.1355 6.11069Z" />
        <path class="p2" d="M36.0286 15.677C37.8679 19.2035 34.6812 23.45 33.8521 25.6265L34.7849 25.9374C35.614 24.59 37.2101 21.6467 41.9361 18.1643C47.8436 13.8114 51.3186 11.6844 48.4924 8.0841C46.9445 6.11234 44.4093 4.00077 39.1647 3.42034C29.554 2.3567 33.8521 11.5041 36.0286 15.677Z" />
        <path class="p3" d="M41.3125 18.4758C38.3277 20.7145 35.9232 22.7254 33.2285 23.4509L33.8504 25.0055C33.7467 24.6946 36.3999 24.2593 47.8419 25.0055C51.573 25.2489 55.5173 24.2257 54.3713 21.5851C54.3713 21.5851 52.1948 20.9632 52.1948 18.1649C52.1948 16.2643 53.4385 15.9884 52.5058 13.501C48.4638 8.21532 42.8671 17.3098 41.3125 18.4758Z" />
      </g>
      <path d="M33.5361 17.6042C34.9531 19.2034 37.2403 22.7356 35.0576 24.074C35.5843 24.2589 37.0721 24.6103 38.8115 24.5359C40.5511 24.4615 42.0131 24.1919 42.5264 24.0662C41.0241 24.8994 37.4848 26.4237 34.584 26.3494L34.6709 26.4158C17.756 48.4029 12.4385 76.8666 12.5039 101.812C12.5366 114.274 13.913 125.826 15.8389 135.2C17.7707 144.603 20.2384 151.729 22.4072 155.394L21.5469 155.904L20.6865 156.413C18.3471 152.46 15.8257 145.073 13.8799 135.602C11.9281 126.102 10.537 114.418 10.5039 101.818C10.438 76.6869 15.7764 47.7808 32.9893 25.324C32.6784 24.8707 32.3851 24.2825 32.2354 23.573C31.9245 22.0993 31.8338 21.0309 31.833 21.0212C31.833 21.0212 31.2956 19.0695 29.5244 18.3982C30.6769 18.6602 33.1209 19.5516 33.6816 21.0212C34.1816 20.5849 34.8528 19.2905 33.5361 17.6042Z" fill="black" />
      </g>
    </svg>
  `,
})
export class FlowerComponent {
  readonly colorIndex = input.required<number>();
  readonly color = computed(() => PETAL_COLORS[this.colorIndex() % PETAL_COLORS.length]);
  /** Random phase so flowers don't sway in sync. */
  readonly swayDelay = -Math.random() * 6;
  /** Created in a hidden tab (e.g. partner joined while away): hold the grow until the tab is seen. */
  readonly waiting = signal(document.hidden);
  /** This visitor's own flower: listens to the page's pointer/touch movement. */
  readonly local = input(false);
  readonly gusted = output<number>();

  private readonly svg = viewChild.required<ElementRef<SVGElement>>('svg');
  private tilt = 0;
  private speed = 0;
  private frame = 0;
  private lastTouch?: { x: number; y: number };
  private readonly zone = inject(NgZone);
  private readonly motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    const destroyRef = inject(DestroyRef);
    const onVisible = () => {
      if (!document.hidden) this.waiting.set(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', onVisible));
    afterNextRender(() => {
      if (!this.motion || !this.local()) return;
      const opts = { passive: true };
      // outside Angular: per-frame style writes need no change detection
      this.zone.runOutsideAngular(() => {
        document.addEventListener('pointermove', this.onPointerMove, opts);
        document.addEventListener('touchstart', this.onTouchStart, opts);
        document.addEventListener('touchmove', this.onTouchMove, opts);
      });
      destroyRef.onDestroy(() => {
        document.removeEventListener('pointermove', this.onPointerMove);
        document.removeEventListener('touchstart', this.onTouchStart);
        document.removeEventListener('touchmove', this.onTouchMove);
      });
    });
    destroyRef.onDestroy(() => cancelAnimationFrame(this.frame));
  }

  private readonly onPointerMove = (e: PointerEvent) => {
    // touch is handled by touchmove: pointermove stops once the browser takes the drag for scrolling
    if (e.pointerType !== 'touch') this.gust(e.movementX);
  };

  private readonly onTouchStart = (e: TouchEvent) => {
    this.lastTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  private readonly onTouchMove = (e: TouchEvent) => {
    const t = e.touches[0];
    if (this.lastTouch) {
      // vertical scroll drags count too, so a plain scroll still stirs the plants
      const dx = t.clientX - this.lastTouch.x;
      const dy = t.clientY - this.lastTouch.y;
      this.gust(dx + dy * 0.5);
    }
    this.lastTouch = { x: t.clientX, y: t.clientY };
  };

  private gust(px: number) {
    this.push(px);
    this.gusted.emit(px);
  }

  /** Quick squash-and-wiggle when the flower releases pollen; `px` is the sideways push (shared with the partner). */
  puff(px: number) {
    if (!this.motion) return;
    // `scale` composes with the gust transform and the breeze rotate already on the svg
    this.svg().nativeElement.animate([{ scale: '1' }, { scale: '1.05 0.95' }, { scale: '0.98 1.03' }, { scale: '1' }], {
      duration: 260,
      easing: 'ease-out',
    });
    this.push(px);
  }

  /** Pushes the plant sideways by a movement of `px` (clamped, so any input stays a gentle sway). */
  push(px: number) {
    if (!this.motion) return;
    this.speed = Math.max(-MAX_SPEED_DEG, Math.min(MAX_SPEED_DEG, this.speed + px * GUST_PER_PX));
    if (!this.frame) this.frame = this.zone.runOutsideAngular(() => requestAnimationFrame(this.step));
  }

  private readonly step = () => {
    this.speed = (this.speed - this.tilt * STIFFNESS) * DAMPING;
    this.tilt = Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, this.tilt + this.speed));
    const settled = Math.abs(this.tilt) < 0.01 && Math.abs(this.speed) < 0.01;
    if (settled) this.tilt = this.speed = 0;
    this.svg().nativeElement.style.transform = `rotate(${this.tilt}deg)`;
    this.frame = settled ? 0 : requestAnimationFrame(this.step);
  };
}
