import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-platform-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './platform-page.component.html',
  styleUrl: './platform-page.component.css'
})
export class PlatformPageComponent {}
