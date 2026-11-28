import { Component } from "@angular/core";
import { BrandMark } from "../brand-mark/brand-mark";

@Component({
  imports: [BrandMark],
  selector: "app-auth-layout",
  styleUrl: "./auth-layout.scss",
  templateUrl: "./auth-layout.html",
})
export class AuthLayout {}
