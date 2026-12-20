import { invokeIpc, isTauriRuntime } from './tauriIpc';

export interface EmailAttachmentInput {
  filename: string;
  contentType: string;
  bytes: number[];
}

export interface SmtpEmailRequest {
  host: string;
  port: number;
  username: string;
  password: string;
  from: string;
  to: string;
  subject: string;
  html?: string;
  text?: string;
  attachments?: EmailAttachmentInput[];
}

export interface SmtpEmailResult {
  success: boolean;
  message: string;
}

/**
 * Öffnet in Tauri den nativen Windows-Speicherdialog für PDF-Dateien,
 * schreibt die Bytes auf die Festplatte und öffnet sie optional direkt im PDF-Viewer.
 */
export async function savePdfWithNativeDialog(
  defaultFileName: string,
  pdfArrayBuffer: ArrayBuffer,
  openAfterSave = true
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { save } = await import('@tauri-apps/plugin-dialog');
  const chosenPath = await save({
    defaultPath: defaultFileName.endsWith('.pdf') ? defaultFileName : `${defaultFileName}.pdf`,
    filters: [{ name: 'PDF-Dokument', extensions: ['pdf'] }],
    title: 'Bericht als PDF speichern',
  });
  if (!chosenPath) return null;

  const bytes = Array.from(new Uint8Array(pdfArrayBuffer));
  return invokeIpc<string>('save_native_file_bytes', {
    filePath: chosenPath,
    bytes,
    openAfterSave,
  });
}

/**
 * Versendet eine E-Mail nativ über Rust (`lettre`) ohne laufenden Express-Server.
 */
export async function sendLocalSmtpEmail(request: SmtpEmailRequest): Promise<SmtpEmailResult> {
  if (!isTauriRuntime()) {
    throw new Error('Nativer SMTP-Versand ist nur in der Tauri Desktop-App verfügbar.');
  }
  return invokeIpc<SmtpEmailResult>('send_local_smtp_email', { request });
}

export interface NativeHttpRequest {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

export interface NativeHttpResponse {
  ok: boolean;
  status: number;
  body: string;
}

export async function executeNativeHttpRequest(
  request: NativeHttpRequest
): Promise<NativeHttpResponse> {
  return invokeIpc<NativeHttpResponse>('execute_native_http_request', { request });
}

export async function callGeminiNative(params: {
  apiKey: string;
  model?: string;
  prompt: string;
  systemInstruction?: string;
}): Promise<any> {
  return invokeIpc<any>('call_gemini_native', params);
}

export async function saveSecureSecret(key: string, value: string): Promise<void> {
  if (!isTauriRuntime()) return;
  return invokeIpc<void>('save_secure_secret', { key, value });
}

export async function loadSecureSecret(key: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invokeIpc<string | null>('load_secure_secret', { key });
}

export interface AppUpdateCheckResult {
  currentVersion: string;
  latestVersion?: string | null;
  updateAvailable: boolean;
  downloadUrl?: string | null;
  notes?: string | null;
}

export async function checkAppUpdate(manifestUrl: string): Promise<AppUpdateCheckResult> {
  return invokeIpc<AppUpdateCheckResult>('check_app_update', { manifestUrl });
}

export interface SidecarStatus {
  running: boolean;
  pid?: number | null;
  port: number;
  scriptPath?: string | null;
}

export async function getSidecarStatus(): Promise<SidecarStatus> {
  if (!isTauriRuntime()) return { running: false, port: 3000 };
  return invokeIpc<SidecarStatus>('get_sidecar_status');
}

export async function startExpressSidecar(): Promise<SidecarStatus> {
  return invokeIpc<SidecarStatus>('start_express_sidecar');
}

export async function stopExpressSidecar(): Promise<SidecarStatus> {
  return invokeIpc<SidecarStatus>('stop_express_sidecar');
}
