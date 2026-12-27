/**
 * Real device biometric / screen-lock authentication helper for Chat Lock.
 *
 * - Inside the MISKAT WIRE Android APK: invokes native BiometricPrompt
 *   (Fingerprint / Face Unlock / Device PIN, Pattern, or Password) with
 *   KeyguardManager fallback on older Android versions.
 * - On supported web browsers: uses WebAuthn platform user verification.
 * - Strictly fail-closed: if authentication is cancelled, fails, or is
 *   unavailable on the device, returns { ok: false } and NEVER bypasses lock.
 */

export type DeviceAuthMethod = 'native-biometric' | 'webauthn' | 'unavailable' | 'cancelled';

export interface DeviceAuthResult {
  ok: boolean;
  reason: string;
  method: DeviceAuthMethod;
}

const BIOMETRIC_TIMEOUT_MS = 90_000;

let authCounter = 0;
let pendingNativeAuth: {
  callbackId: string;
  resolve: (res: DeviceAuthResult) => void;
  timer: number;
} | null = null;

function ensureNativeCallbackHook() {
  if (typeof window === 'undefined') return;
  if (!window.__mwBiometricResult) {
    window.__mwBiometricResult = (callbackId: string, ok: boolean, reason: string) => {
      if (!pendingNativeAuth || pendingNativeAuth.callbackId !== callbackId) return;
      const current = pendingNativeAuth;
      pendingNativeAuth = null;
      window.clearTimeout(current.timer);
      const cleanReason = typeof reason === 'string' && reason.trim() ? reason.trim() : '';
      if (ok) {
        current.resolve({
          ok: true,
          reason: 'Verified with phone security.',
          method: 'native-biometric',
        });
      } else {
        const lower = cleanReason.toLowerCase();
        const isUnavailable =
          lower.includes('no screen lock') ||
          lower.includes('not enrolled') ||
          lower.includes('no biometric') ||
          lower.includes('unavailable') ||
          lower.includes('no hardware');
        current.resolve({
          ok: false,
          reason:
            cleanReason ||
            (isUnavailable
              ? 'ফোনে কোনো Screen Lock বা Fingerprint/Face Unlock সেট করা নেই। ফোনের Settings > Security থেকে লক চালু করুন।'
              : 'যাচাই বাতিল বা ব্যর্থ হয়েছে।'),
          method: isUnavailable ? 'unavailable' : 'cancelled',
        });
      }
    };
  }
}

async function tryWebAuthnPlatformAuth(title: string): Promise<DeviceAuthResult> {
  if (
    typeof window === 'undefined' ||
    typeof window.PublicKeyCredential === 'undefined' ||
    !navigator.credentials ||
    typeof navigator.credentials.create !== 'function'
  ) {
    return {
      ok: false,
      reason:
        'এই ডিভাইস বা ব্রাউজারে ফোনের Biometric / Screen Lock যাচাই সাপোর্ট করে না। অনুগ্রহ করে MISKAT WIRE Android APK ব্যবহার করুন।',
      method: 'unavailable',
    };
  }

  try {
    const available = await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      return {
        ok: false,
        reason:
          'ডিভাইসে Fingerprint, Face Unlock বা Screen Lock যাচাই চালু নেই। Settings > Security থেকে সেট করুন অথবা MISKAT WIRE APK ব্যবহার করুন।',
        method: 'unavailable',
      };
    }

    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);
    const userId = new Uint8Array(16);
    window.crypto.getRandomValues(userId);

    const credential = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'MISKAT WIRE' },
        user: {
          id: userId,
          name: 'chat-lock-verifier',
          displayName: title || 'MISKAT WIRE Chat Lock',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'discouraged',
        },
        timeout: 60_000,
        attestation: 'none',
      },
    });

    if (credential) {
      return {
        ok: true,
        reason: 'Verified with device security.',
        method: 'webauthn',
      };
    }
    return {
      ok: false,
      reason: 'ডিভাইস যাচাই সম্পন্ন হয়নি।',
      method: 'cancelled',
    };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return {
        ok: false,
        reason: 'যাচাই বাতিল করা হয়েছে। আবার চেষ্টা করুন।',
        method: 'cancelled',
      };
    }
    return {
      ok: false,
      reason:
        'ডিভাইসের Biometric বা Screen Lock যাচাই করা যায়নি। Settings থেকে Screen Lock চালু আছে কিনা দেখুন।',
      method: 'unavailable',
    };
  }
}

export async function authenticateWithPhoneSecurity(options: {
  title: string;
  subtitle: string;
}): Promise<DeviceAuthResult> {
  const title = (options.title || 'MISKAT WIRE').slice(0, 80);
  const subtitle = (options.subtitle || 'Verify using Fingerprint, Face Unlock, or Screen Lock').slice(0, 140);

  if (typeof window !== 'undefined' && typeof window.MiskatNative?.authenticateDevice === 'function') {
    ensureNativeCallbackHook();

    if (pendingNativeAuth) {
      const prev = pendingNativeAuth;
      pendingNativeAuth = null;
      window.clearTimeout(prev.timer);
      prev.resolve({
        ok: false,
        reason: 'আগের যাচাই অনুরোধটি বাতিল হয়েছে।',
        method: 'cancelled',
      });
    }

    authCounter += 1;
    const callbackId = `mwauth_${Date.now()}_${authCounter}`;

    return new Promise<DeviceAuthResult>((resolve) => {
      const timer = window.setTimeout(() => {
        if (pendingNativeAuth?.callbackId === callbackId) {
          pendingNativeAuth = null;
          resolve({
            ok: false,
            reason: 'যাচাইয়ের সময় শেষ হয়েছে। আবার চেষ্টা করুন।',
            method: 'cancelled',
          });
        }
      }, BIOMETRIC_TIMEOUT_MS);

      pendingNativeAuth = { callbackId, resolve, timer };

      try {
        window.MiskatNative!.authenticateDevice!(title, subtitle, callbackId);
      } catch {
        if (pendingNativeAuth?.callbackId === callbackId) {
          pendingNativeAuth = null;
        }
        window.clearTimeout(timer);
        resolve({
          ok: false,
          reason: 'ফোনের Security Prompt চালু করা যায়নি। আবার চেষ্টা করুন।',
          method: 'unavailable',
        });
      }
    });
  }

  return tryWebAuthnPlatformAuth(title);
}
