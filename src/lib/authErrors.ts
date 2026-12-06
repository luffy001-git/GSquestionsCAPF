export interface ClassifiedAuthError {
  code: string;
  shouldDisplay: boolean;
  message: string | null;
}

function extractAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const rawCode = (err as { code?: unknown }).code;
    if (typeof rawCode === 'string' && rawCode.trim()) {
      return rawCode.trim();
    }
  }
  if (err instanceof Error) {
    const match = err.message.match(/\((auth\/[a-z0-9-]+)\)/i);
    if (match) return match[1].toLowerCase();
  }
  return 'auth/unknown';
}

export function classifyFirebaseAuthError(
  err: unknown,
  options: { elapsedMs?: number; hostname?: string } = {}
): ClassifiedAuthError {
  const code = extractAuthErrorCode(err);
  const elapsedMs = options.elapsedMs ?? 0;
  const hostname = options.hostname?.trim() || 'this domain';

  if (code === 'auth/cancelled-popup-request') {
    return { code, shouldDisplay: false, message: null };
  }

  if (code === 'auth/popup-closed-by-user') {
    // If the popup closed almost immediately, it was usually dismissed by a browser restriction,
    // popup blocker, or cross-origin policy rather than the user clicking Close manually.
    if (elapsedMs > 0 && elapsedMs < 1500) {
      return {
        code,
        shouldDisplay: true,
        message:
          'The Google sign-in window closed immediately. Please allow pop-ups and third-party sign-in for this site, then try again.',
      };
    }
    return { code, shouldDisplay: false, message: null };
  }

  if (code === 'auth/popup-blocked') {
    return {
      code,
      shouldDisplay: true,
      message:
        'Your browser blocked the Google sign-in pop-up. Please allow pop-ups for this site and click Sign in again.',
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      shouldDisplay: true,
      message: `Google sign-in is not authorized for "${hostname}". Open the app from its authorized URL or add "${hostname}" under Firebase Console → Authentication → Settings → Authorized domains.`,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      shouldDisplay: true,
      message:
        'Network error while connecting to Google sign-in. Check your connection or disable strict tracking/ad blockers for this site.',
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      shouldDisplay: true,
      message:
        'Google Sign-In is not enabled in the Firebase project configuration. Enable Google provider in Firebase Authentication.',
    };
  }

  if (code === 'auth/internal-error' || code === 'auth/web-storage-unsupported') {
    return {
      code,
      shouldDisplay: true,
      message:
        'Google sign-in could not complete in this browser context. Please allow cookies/storage for this site or open the app in a standard browser tab.',
    };
  }

  return {
    code,
    shouldDisplay: true,
    message: `Google sign-in could not be completed (${code}). You can continue studying locally.`,
  };
}
