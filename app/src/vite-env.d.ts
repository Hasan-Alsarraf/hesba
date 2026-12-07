/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** OAuth client ID for Google Drive sync (not a secret). Empty/unset disables Google sync. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /** Dropbox "App key" (not a secret). Empty/unset hides Dropbox. */
  readonly VITE_DROPBOX_CLIENT_ID?: string;
  /** Microsoft Entra "Application (client) ID" for OneDrive (not a secret). Empty/unset hides OneDrive. */
  readonly VITE_ONEDRIVE_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
