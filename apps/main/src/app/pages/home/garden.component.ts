import { Component, DestroyRef, ElementRef, NgZone, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FlowerComponent, PETAL_COLORS } from './flower.component';
import { GUST_SLICE_MS, PollenBurst, PulseService } from './pulse.service';

/** Matches the petal fall + stem retract in flower.component.scss. */
const FLOWER_LEAVE_MS = 2100;

/** Flower placement in % of the dirt (left/width of its width, bottom of its height). Partner is mirrored. */
const OWN = { left: 29.9, bottom: 88, width: 15.7, mirrored: false };
const PARTNER = { left: 59.8, bottom: 85, width: 13.5, mirrored: true };

/** Flower svg: 55x157, flower head centered near (38, 15); dirt svg: 280x41. */
const FLOWER_RATIO = 157 / 55;
const DIRT_RATIO = 41 / 280;
const HEAD = { x: 38 / 55, y: 15 / 157 };

/** Press: 2-3 grains at once so every tap answers; holding keeps releasing one grain per HOLD_EVERY_MS. */
const MIN_GRAINS_PER_PRESS = 2;
const MAX_GRAINS_PER_PRESS = 3;
const HOLD_EVERY_MS = 160;
/** Grains floating at once per flower; a collected grain frees its place. */
const MAX_GRAINS_PER_FLOWER = 10;
/** Bee cruise speed (px/s), how fast it steers toward that (1/s), and the radius where it slows down to land. */
const BEE_SPEED = 150;
const BEE_STEER = 5;
const BEE_SLOW_RADIUS = 25;
const BEE_REACH_PX = 2.5;
/** Wind from plant gusts: px/s of drift per px of movement, max drift speed (px/s), decay per second, max drift (px). */
const WIND_PER_PX = 0.08;
const MAX_WIND_SPEED = 10;
const WIND_DECAY = 0.8;
const MAX_WIND_PX = 25;
/** Where collected grains stick on the bee (px, bee box 20x17, facing right): under the body, by the legs. */
const STUCK_SPOTS = [
  { x: 9, y: 16 },
  { x: 13, y: 15.5 },
  { x: 6, y: 14.5 },
  { x: 11, y: 17 },
  { x: 15, y: 13.5 },
  { x: 7.5, y: 17 },
];

interface Grain {
  id: number;
  /** Rest position, px from the dirt's top-left. */
  x: number;
  y: number;
  /** Burst origin (flower head), relative to the rest position. */
  fromX: number;
  fromY: number;
  /** How much the wind moves this grain (lighter grains drift more). */
  weight: number;
  /** Vertical share of the drift (-0.6..0.6): grains rise or sink as they blow. */
  lift: number;
  /** Which flower released it, for the per-flower cap. */
  partner: boolean;
}

/**
 * Dirt mound with this visitor's flower and, while paired, the partner's.
 * Clicking the own flower releases pollen (also shown to the partner); a bee flies in, collects every grain, then leaves.
 */
@Component({
  selector: 'app-garden',
  imports: [FlowerComponent],
  styleUrl: './garden.component.scss',
  template: `
    <!-- pointer-events off so the garden never blocks the page; only the own flower is clickable -->
    <div class="pointer-events-none overflow-x-clip select-none" aria-hidden="true">
      <div #dirt class="relative mx-auto w-72">
        <app-flower
          #ownFlower
          [local]="true"
          [colorIndex]="pulse.color"
          (gusted)="onOwnGust($event)"
          (pointerdown)="startPollen($event)"
          (contextmenu)="$event.preventDefault()"
          class="own pointer-events-auto absolute cursor-pointer"
          [style.left.%]="own.left"
          [style.bottom.%]="own.bottom"
          [style.width.%]="own.width"
        />
        @if (partnerFlower(); as state) {
          <app-flower
            #partner
            [colorIndex]="pulse.partnerColor()"
            [class.leaving]="state === 'leaving'"
            class="partner absolute"
            [style.left.%]="partnerPos.left"
            [style.bottom.%]="partnerPos.bottom"
            [style.width.%]="partnerPos.width"
          />
        }
        <img src="dirt.svg" alt="" width="280" height="41" class="block w-full" />

        @for (grain of grains(); track grain.id) {
          <span
            class="grain"
            [style.left.px]="grain.x"
            [style.top.px]="grain.y"
            [style.--from-x.px]="grain.fromX"
            [style.--from-y.px]="grain.fromY"
            [style.--weight]="grain.weight"
            [style.--lift]="grain.lift"
          >
            <svg viewBox="0 0 4 4"><circle cx="2" cy="2" r="2" /></svg>
          </span>
        }
        @if (beeOut()) {
          <div #bee class="bee">
            <div #beeBody class="bee-body">
              <svg viewBox="0 0 31 26" fill="none">
                <circle cx="10" cy="16" r="10" fill="black" />
                <path d="M25 16C25 21.5228 20.5228 26 15 26C9.47715 26 5 21.5228 5 16C5 10.4771 9.47715 5.99998 15 5.99998C20.5228 5.99998 25 10.4771 25 16Z" fill="#FFFC97" />
                <path d="M30 16C30 21.5228 25.5228 26 20 26C14.4772 26 10 21.5228 10 16C10 10.4771 14.4772 5.99998 20 5.99998C25.5228 5.99998 30 10.4771 30 16Z" fill="black" />
                <circle cx="20.5" cy="15.5" r="1.5" fill="#D9D9D9" />
                <circle cx="29.5" cy="15.5" r="1.5" fill="#D9D9D9" />
                <path d="M27 18C27 19.1046 26.1046 20 25 20C23.8954 20 23 19.1046 23 18" stroke="white" />
                <circle class="wing wing-back" cx="15" cy="5" r="5" fill="white" />
                <circle class="wing" cx="12" cy="5" r="5" fill="#D9D9D9" />
              </svg>
              @for (spot of stuckSpots(); track $index) {
                <span class="grain stuck" [style.left.px]="spot.x" [style.top.px]="spot.y">
                  <svg viewBox="0 0 4 4"><circle cx="2" cy="2" r="2" /></svg>
                </span>
              }
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class GardenComponent {
  readonly pulse = inject(PulseService);
  readonly own = OWN;
  readonly partnerPos = PARTNER;

  /** Partner flower state: kept rendered while 'leaving' so its petals can fall. */
  readonly partnerFlower = signal<'in' | 'leaving' | null>(null);
  readonly grains = signal<Grain[]>([]);
  readonly beeOut = signal(false);
  /** Grains the bee carries, stuck to its belly (spots reused past the 6th). */
  readonly carried = signal(0);
  readonly stuckSpots = computed(() => STUCK_SPOTS.slice(0, Math.min(this.carried(), STUCK_SPOTS.length)));

  private readonly dirt = viewChild.required<ElementRef<HTMLElement>>('dirt');
  private readonly ownFlower = viewChild.required<FlowerComponent>('ownFlower');
  private readonly partner = viewChild<FlowerComponent>('partner');
  private readonly bee = viewChild<ElementRef<HTMLElement>>('bee');
  private readonly beeBody = viewChild<ElementRef<HTMLElement>>('beeBody');
  private readonly zone = inject(NgZone);
  private leaveTimer?: ReturnType<typeof setTimeout>;
  private holdTimer?: ReturnType<typeof setInterval>;
  private nextId = 0;
  private beePos = { x: 0, y: 0 };
  private beeVel = { x: 0, y: 0 };
  /** Grain the bee is flying to: picked at random among all, so neither visitor's pollen is always taken first. */
  private beeTargetId?: number;
  private facing = -1;
  private beeFrame = 0;
  private beeTime = 0;
  private wind = 0;
  private windVel = 0;
  private windFrame = 0;
  private windTime = 0;

  constructor() {
    this.pulse.color = Math.floor(Math.random() * PETAL_COLORS.length);
    // replay the partner's movement at the pace it happened, slice by slice
    this.pulse.partnerGusts.pipe(takeUntilDestroyed()).subscribe((slices) =>
      slices.forEach((px, i) =>
        setTimeout(() => {
          this.partner()?.push(px);
          this.blow(px);
        }, i * GUST_SLICE_MS),
      ),
    );
    this.pulse.partnerPollen.pipe(takeUntilDestroyed()).subscribe(({ grains, puffs }) => {
      if (this.partnerFlower() !== 'in') return;
      // replay the partner's puffs at their holding rhythm, with their pushes
      puffs.forEach((px, i) => setTimeout(() => this.partner()?.puff(px), i * HOLD_EVERY_MS));
      // partner's own flower is our mirrored one: mirror the spread too
      this.addGrains(PARTNER, grains.map((g) => ({ dx: -g.dx, dy: g.dy })));
    });
    effect(() => {
      clearTimeout(this.leaveTimer);
      if (this.pulse.paired()) {
        this.partnerFlower.set('in');
      } else if (this.partnerFlower()) {
        this.partnerFlower.set('leaving');
        this.leaveTimer = setTimeout(() => this.partnerFlower.set(null), FLOWER_LEAVE_MS);
      }
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.leaveTimer);
      cancelAnimationFrame(this.beeFrame);
      cancelAnimationFrame(this.windFrame);
      this.stopPollen();
    });
  }

  startPollen(e: PointerEvent) {
    if (e.button !== 0) return;
    this.stopPollen();
    this.release(MIN_GRAINS_PER_PRESS + Math.floor(Math.random() * (MAX_GRAINS_PER_PRESS - MIN_GRAINS_PER_PRESS + 1)));
    this.holdTimer = setInterval(() => this.release(1), HOLD_EVERY_MS);
    // released anywhere: the pointer may slide off the small flower while holding
    document.addEventListener('pointerup', this.stopPollen);
    document.addEventListener('pointercancel', this.stopPollen);
  }

  private readonly stopPollen = () => {
    clearInterval(this.holdTimer);
    document.removeEventListener('pointerup', this.stopPollen);
    document.removeEventListener('pointercancel', this.stopPollen);
  };

  private release(count: number) {
    const push = (Math.random() - 0.5) * 30;
    this.ownFlower().puff(push);
    const burst: PollenBurst = Array.from({ length: count }, () => ({
      dx: (Math.random() - 0.5) * 70,
      dy: -30 + Math.random() * 45,
    }));
    const added = this.addGrains(OWN, burst);
    // sent even when the flower is full: the partner still sees the puff
    this.pulse.sendPollen(burst.slice(0, added), push);
  }

  /** Adds grains up to the flower's cap; returns how many fit. */
  private addGrains(flower: typeof OWN, burst: PollenBurst) {
    const head = this.headOf(flower);
    const room = MAX_GRAINS_PER_FLOWER - this.grains().filter((g) => g.partner === flower.mirrored).length;
    const added = burst.slice(0, Math.max(0, room)).map((g) => {
      const weight = 0.6 + Math.random() * 0.8;
      // base x cancels the current drift, so the grain still starts at the flower head
      const lift = (Math.random() - 0.5) * 1.2;
      return { id: this.nextId++, x: head.x + g.dx - this.wind * weight, y: head.y + g.dy - this.wind * lift, lift, fromX: -g.dx, fromY: -g.dy, weight, partner: flower.mirrored };
    });
    if (!added.length) return 0;
    this.grains.update((list) => [...list, ...added]);
    if (!this.beeOut()) this.callBee();
    return added.length;
  }

  onOwnGust(px: number) {
    this.pulse.sendGust(px);
    this.blow(px);
  }

  /** A plant gust also blows the floating pollen sideways, like wind. */
  private blow(px: number) {
    if (!this.grains().length) return;
    this.windVel = Math.max(-MAX_WIND_SPEED, Math.min(MAX_WIND_SPEED, this.windVel + px * WIND_PER_PX));
    if (this.windFrame) return;
    this.windTime = performance.now();
    this.zone.runOutsideAngular(() => (this.windFrame = requestAnimationFrame(this.stepWind)));
  }

  private readonly stepWind = (now: number) => {
    const dt = Math.min(0.05, (now - this.windTime) / 1000);
    this.windTime = now;
    this.wind = Math.max(-MAX_WIND_PX, Math.min(MAX_WIND_PX, this.wind + this.windVel * dt));
    this.windVel *= Math.exp(-WIND_DECAY * dt);
    this.dirt().nativeElement.style.setProperty('--wind', `${this.wind}px`);
    this.windFrame = Math.abs(this.windVel) > 0.05 ? requestAnimationFrame(this.stepWind) : 0;
  };

  /** Where a grain is now, wind drift included. */
  private grainPos(g: Grain) {
    return { x: g.x + this.wind * g.weight, y: g.y + this.wind * g.lift };
  }

  /** Flower head position, px from the dirt's top-left. */
  private headOf(flower: typeof OWN) {
    const w = this.dirt().nativeElement.offsetWidth;
    const flowerW = (w * flower.width) / 100;
    const flowerH = flowerW * FLOWER_RATIO;
    const top = w * DIRT_RATIO * (1 - flower.bottom / 100) - flowerH;
    return {
      x: (w * flower.left) / 100 + flowerW * (flower.mirrored ? 1 - HEAD.x : HEAD.x),
      y: top + flowerH * HEAD.y,
    };
  }

  /** Off-screen point at the viewport's right edge, level with the flowers. */
  private exitPoint() {
    const w = this.dirt().nativeElement.offsetWidth;
    return { x: w / 2 + innerWidth / 2 + 40, y: -w * 0.45 };
  }

  private callBee() {
    this.beePos = this.exitPoint();
    this.beeVel = { x: -BEE_SPEED, y: 0 };
    this.facing = -1;
    this.carried.set(0);
    this.beeOut.set(true);
    this.beeTime = performance.now();
    // per-frame style writes need no change detection; grain removal is a signal, which schedules its own
    this.zone.runOutsideAngular(() => (this.beeFrame = requestAnimationFrame(this.flyBee)));
  }

  private readonly flyBee = (now: number) => {
    const dt = Math.min(0.05, (now - this.beeTime) / 1000);
    this.beeTime = now;
    const grains = this.grains();
    let next = grains.find((g) => g.id === this.beeTargetId);
    if (!next && grains.length) {
      next = grains[Math.floor(Math.random() * grains.length)];
      this.beeTargetId = next.id;
    }
    const target = next ? this.grainPos(next) : this.exitPoint();

    const dx = target.x - this.beePos.x;
    const dy = target.y - this.beePos.y;
    const d = Math.hypot(dx, dy);

    if (d <= BEE_REACH_PX) {
      if (!grains.length) {
        this.beeOut.set(false);
        this.beeFrame = 0;
        return;
      }
      this.grains.update((list) => list.filter((g) => g.id !== next!.id));
      this.carried.update((n) => n + 1);
    } else {
      // steer: ease the velocity toward the target, slowing down to land on a grain (not when leaving)
      const speed = BEE_SPEED * (grains.length ? Math.min(1, d / BEE_SLOW_RADIUS) : 1);
      const k = Math.min(1, BEE_STEER * dt);
      this.beeVel.x += ((dx / d) * speed - this.beeVel.x) * k;
      this.beeVel.y += ((dy / d) * speed - this.beeVel.y) * k;
      // never overshoot the grain in one frame
      const move = Math.hypot(this.beeVel.x, this.beeVel.y) * dt;
      const scale = move > d ? d / move : 1;
      this.beePos.x += this.beeVel.x * dt * scale;
      this.beePos.y += this.beeVel.y * dt * scale;
    }

    // turn around only on clear horizontal movement, so hovering doesn't flicker
    if (Math.abs(this.beeVel.x) > 8) this.facing = Math.sign(this.beeVel.x);
    const el = this.bee()?.nativeElement;
    const body = this.beeBody()?.nativeElement;
    if (el && body) {
      const bob = Math.sin(now / 180) * 1.5;
      const tilt = Math.max(-15, Math.min(15, this.beeVel.y * 0.2)) * this.facing;
      el.style.transform = `translate(${this.beePos.x}px, ${this.beePos.y + bob}px)`;
      // svg faces right: flip when flying left
      body.style.transform = `scaleX(${this.facing}) rotate(${tilt}deg)`;
    }
    this.beeFrame = requestAnimationFrame(this.flyBee);
  };
}
