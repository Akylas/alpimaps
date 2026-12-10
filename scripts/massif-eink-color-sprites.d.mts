export const SPRITES: [string, string, string][];
export function decodePng(buffer: Buffer): { width: number; height: number; pixels: Buffer };
export function recolorPng(buffer: Buffer, hex: string): Buffer;
