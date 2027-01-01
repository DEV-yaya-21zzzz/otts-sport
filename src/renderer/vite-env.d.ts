/// <reference types="vite/client" />
import type { GymApi } from '../shared/types';

declare global {
  interface Window {
    api: GymApi;
  }
}

export {};
