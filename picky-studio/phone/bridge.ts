/** What the Android side offers. Calls are synchronous; paths are relative to the app's private folder. */
export interface Bridge {
  fsWrite(path: string, base64: string, offset: number): boolean; fsRename(from: string, to: string): boolean; fsDelete(path: string): void; fsSize(path: string): number
  saveBegin(name: string, type: string): boolean; saveChunk(base64: string): boolean; saveEnd(ok: boolean): boolean
  share(path: string, type: string, text: string, platform: string): boolean
  alarms(json: string): void; canNotify(): boolean; askNotify(): void; night(): boolean; look(dark: boolean, lang: string): void
}
export const bridge = (globalThis as any).PickyAndroid as Bridge
export const CHUNK = 1024 * 1024 - 1
/** Chunk is a multiple of three, so pieces of base64 stay independent. */
export function b64(u: Uint8Array) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
