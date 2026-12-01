import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Animal } from '../../models/animal.model';

@Component({
  selector: 'app-animal-viewer',
  templateUrl: './animal-viewer.component.html',
})
export class AnimalViewerComponent {
  @Input() isLoading?: boolean;
  @Input() animal?: Animal;
  @Output() changeAnimalEmitter = new EventEmitter();

  changeAnimal() {
    this.changeAnimalEmitter.emit();
  }
}
