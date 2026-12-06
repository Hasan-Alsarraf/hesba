/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** OAuth client ID for Google Drive sync (not a secret). Empty/unset disables Google sync. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
