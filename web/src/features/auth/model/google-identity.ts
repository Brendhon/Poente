export interface GoogleCredentialResponse {
  credential?: string;
}

export interface GoogleIdConfiguration {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
  ux_mode?: 'popup' | 'redirect';
  auto_select?: boolean;
  nonce?: string;
}

export interface GoogleButtonConfiguration {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  logo_alignment?: 'left' | 'center';
  width?: number;
  locale?: string;
}

export interface GoogleAccountsId {
  initialize: (config: GoogleIdConfiguration) => void;
  renderButton: (parent: HTMLElement, options: GoogleButtonConfiguration) => void;
  disableAutoSelect: () => void;
}

interface GoogleNamespace {
  accounts?: {
    id?: GoogleAccountsId;
  };
}

export const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let pendingLoad: Promise<GoogleAccountsId> | null = null;

export function getGoogleAccountsId(): GoogleAccountsId | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const google = (window as Window & { google?: GoogleNamespace }).google;
  return google?.accounts?.id ?? null;
}

export function loadGoogleIdentityScript(): Promise<GoogleAccountsId> {
  const existing = getGoogleAccountsId();
  if (existing) {
    return Promise.resolve(existing);
  }

  if (pendingLoad) {
    return pendingLoad;
  }

  pendingLoad = new Promise<GoogleAccountsId>((resolve, reject) => {
    if (typeof document === 'undefined') {
      pendingLoad = null;
      reject(new Error('Google Identity Services requires a browser document.'));
      return;
    }

    const attachScript = (script: HTMLScriptElement) => {
      const resolveWhenReady = () => {
        pendingLoad = null;
        const api = getGoogleAccountsId();
        if (api) {
          resolve(api);
        } else {
          // Remove stale tag so subsequent retries actually re-fetch the script.
          script.remove();
          reject(new Error('Google Identity Services script loaded without accounts.id API.'));
        }
      };

      const fail = () => {
        pendingLoad = null;
        script.remove();
        reject(new Error('Failed to load Google Identity Services script.'));
      };

      script.addEventListener('load', resolveWhenReady, { once: true });
      script.addEventListener('error', fail, { once: true });
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`,
    );

    if (existingScript) {
      attachScript(existingScript);
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    attachScript(script);
    document.head.appendChild(script);
  });

  return pendingLoad;
}
