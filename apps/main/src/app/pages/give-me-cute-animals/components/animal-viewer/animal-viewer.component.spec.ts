import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AnimalViewerComponent } from './animal-viewer.component';

describe('AnimalViewerComponent', () => {
  let component: AnimalViewerComponent;
  let fixture: ComponentFixture<AnimalViewerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnimalViewerComponent]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(AnimalViewerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
