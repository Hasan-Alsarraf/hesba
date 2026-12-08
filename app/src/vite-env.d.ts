/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** OAuth client ID for Google Drive sync (not a secret). Empty/unset disables Google sync. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /** Dropbox "App key" (not a secret). Empty/unset hides Dropbox. */
  readonly VITE_DROPBOX_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** "1.0": major.minor of package.json (vite.config.ts). */
declare const __APP_VERSION__: string;
/** When this version was built (ms since epoch). */
declare const __BUILD_TIME__: number;
