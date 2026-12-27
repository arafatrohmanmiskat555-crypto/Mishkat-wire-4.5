const BD_MOBILE_REGEX = /^\+8801[3-9]\d{8}$/;

const BENGALI_DIGITS = '০১২৩৪৫৬৭৮৯';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const WRONG_PHONE_MSG =
  'Wrong Phone Number — সঠিক বাংলাদেশি মোবাইল নম্বর দিন (+880 13–19)।';
const INCOMPLETE_PHONE_MSG =
  'Invalid Phone Number — সম্পূর্ণ ১১ সংখ্যার নম্বর দিন (01XXXXXXXXX)।';
const FAKE_PHONE_MSG =
  'Wrong Phone Number — এটি একটি ভুয়া বা অবৈধ নম্বর। আপনার আসল বাংলাদেশি SIM নম্বর দিন।';

const KNOWN_FAKE_SUBSCRIBERS = new Set([
  '01234567',
  '12345678',
  '23456789',
  '98765432',
  '87654321',
  '76543210',
  '11223344',
  '22334455',
  '55667788',
  '44332211',
  '99887766',
  '00001111',
  '11110000',
  '12344321',
  '01020304',
  '10203040',
]);

export type BDPhoneErrorCode = 'empty' | 'incomplete' | 'wrong' | null;

export interface BDPhoneValidationResult {
  valid: boolean;
  normalized: string | null;
  errorCode: BDPhoneErrorCode;
  message: string;
  operator: string | null;
}

export function toAsciiDigits(raw: string): string {
  return raw
    .replace(/[০-৯]/g, (ch) => String(BENGALI_DIGITS.indexOf(ch)))
    .replace(/[٠-٩]/g, (ch) => String(ARABIC_DIGITS.indexOf(ch)));
}

function getOperatorFromLocal(local10: string): string | null {
  if (!/^1[3-9]\d{8}$/.test(local10)) return null;
  const prefix = local10.slice(0, 2);
  switch (prefix) {
    case '17':
    case '13':
      return 'Grameenphone';
    case '18':
      return 'Robi';
    case '16':
      return 'Airtel';
    case '19':
    case '14':
      return 'Banglalink';
    case '15':
      return 'Teletalk';
    default:
      return null;
  }
}

function isFakeBDSubscriber(subscriber8: string): boolean {
  if (!/^\d{8}$/.test(subscriber8)) return true;
  if (KNOWN_FAKE_SUBSCRIBERS.has(subscriber8)) return true;
  // All identical digits (e.g. 00000000, 11111111, 99999999)
  if (/^(\d)\1{7}$/.test(subscriber8)) return true;
  // 6 or more consecutive identical digits anywhere (e.g. 12000000, 00000012, 99999911)
  if (/(\d)\1{5,}/.test(subscriber8)) return true;
  // Repeating 2-digit or 4-digit cycle covering all 8 digits (e.g. 12121212, 12341234)
  if (/^(\d\d)\1{3}$/.test(subscriber8)) return true;
  if (/^(\d{4})\1$/.test(subscriber8)) return true;

  // Strictly ascending or descending consecutive digits across all 8 digits
  let ascending = true;
  let descending = true;
  for (let i = 1; i < subscriber8.length; i++) {
    const diff = Number(subscriber8[i]) - Number(subscriber8[i - 1]);
    if (diff !== 1) ascending = false;
    if (diff !== -1) descending = false;
  }
  if (ascending || descending) return true;

  return false;
}

export function validateBDPhone(raw: string): BDPhoneValidationResult {
  const input = String(raw ?? '').trim();
  if (!input) {
    return { valid: false, normalized: null, errorCode: 'empty', message: '', operator: null };
  }

  const ascii = toAsciiDigits(input);
  // Allow only digits, spaces, hyphens, parentheses, dots, and optional leading '+'
  if (!/^[+\d\s\-().]+$/.test(ascii)) {
    return { valid: false, normalized: null, errorCode: 'wrong', message: WRONG_PHONE_MSG, operator: null };
  }

  const cleaned = ascii.replace(/[\s\-().]/g, '');
  if (!cleaned) {
    return { valid: false, normalized: null, errorCode: 'empty', message: '', operator: null };
  }

  // Disallow '+' anywhere except the very first character
  if (cleaned.lastIndexOf('+') > 0) {
    return { valid: false, normalized: null, errorCode: 'wrong', message: WRONG_PHONE_MSG, operator: null };
  }

  let local = '';

  if (cleaned.startsWith('+')) {
    if (cleaned === '+' || cleaned === '+8' || cleaned === '+88') {
      return { valid: false, normalized: null, errorCode: 'incomplete', message: INCOMPLETE_PHONE_MSG, operator: null };
    }
    if (!cleaned.startsWith('+880')) {
      return { valid: false, normalized: null, errorCode: 'wrong', message: WRONG_PHONE_MSG, operator: null };
    }
    local = cleaned.slice(4);
  } else if (cleaned.startsWith('00')) {
    if (cleaned === '00' || cleaned === '008' || cleaned === '0088') {
      return { valid: false, normalized: null, errorCode: 'incomplete', message: INCOMPLETE_PHONE_MSG, operator: null };
    }
    if (!cleaned.startsWith('00880')) {
      return { valid: false, normalized: null, errorCode: 'wrong', message: WRONG_PHONE_MSG, operator: null };
    }
    local = cleaned.slice(5);
  } else if (cleaned.startsWith('880')) {
    local = cleaned.slice(3);
  } else if (cleaned === '8' || cleaned === '88') {
    return { valid: false, normalized: null, errorCode: 'incomplete', message: INCOMPLETE_PHONE_MSG, operator: null };
  } else if (cleaned.startsWith('0')) {
    local = cleaned.slice(1);
  } else if (cleaned.startsWith('1')) {
    local = cleaned;
  } else {
    return { valid: false, normalized: null, errorCode: 'wrong', message: WRONG_PHONE_MSG, operator: null };
  }

  // If user accidentally typed +880017... (extra 0 after country code) strip single leading 0 only if it makes 10 digits
  if (local.length === 11 && local.startsWith('01')) {
    local = local.slice(1);
  }

  if (local.length === 0) {
    return { valid: false, normalized: null, errorCode: 'incomplete', message: INCOMPLETE_PHONE_MSG, operator: null };
  }

  if (local[0] !== '1') {
    return { valid: false, normalized: null, errorCode: 'wrong', message: WRONG_PHONE_MSG, operator: null };
  }

  if (local.length >= 2 && !/[3-9]/.test(local[1])) {
    return { valid: false, normalized: null, errorCode: 'wrong', message: WRONG_PHONE_MSG, operator: null };
  }

  if (local.length < 10) {
    return { valid: false, normalized: null, errorCode: 'incomplete', message: INCOMPLETE_PHONE_MSG, operator: null };
  }

  if (local.length > 10) {
    return {
      valid: false,
      normalized: null,
      errorCode: 'wrong',
      message: 'Wrong Phone Number — ১১ সংখ্যার বেশি নম্বর দেওয়া যাবে না (01XXXXXXXXX)।',
      operator: null,
    };
  }

  const normalized = `+880${local}`;
  if (!BD_MOBILE_REGEX.test(normalized)) {
    return { valid: false, normalized: null, errorCode: 'wrong', message: WRONG_PHONE_MSG, operator: null };
  }

  const subscriber = local.slice(2);
  if (isFakeBDSubscriber(subscriber)) {
    return { valid: false, normalized: null, errorCode: 'wrong', message: FAKE_PHONE_MSG, operator: null };
  }

  return {
    valid: true,
    normalized,
    errorCode: null,
    message: '',
    operator: getOperatorFromLocal(local),
  };
}

export function normalizeBDPhone(raw: string): string | null {
  return validateBDPhone(raw).normalized;
}

export function formatBDPhoneDisplay(phone: string): string {
  const normalized = normalizeBDPhone(phone);
  if (normalized && BD_MOBILE_REGEX.test(normalized)) {
    // +8801712345678 -> +880 1712-345678
    const local = normalized.slice(4); // 1712345678
    return `+880 ${local.slice(0, 4)}-${local.slice(4)}`;
  }
  return phone;
}

export function getBDOperatorName(phone: string): string {
  const normalized = normalizeBDPhone(phone);
  if (!normalized || !BD_MOBILE_REGEX.test(normalized)) return 'Bangladesh Mobile';
  // normalized is +8801XXXXXXXXX -> index 4..6 is the 2-digit operator prefix (13..19)
  return getOperatorFromLocal(normalized.slice(4)) || 'Bangladesh Mobile';
}

export function formatTimeShort(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatRelativeLastSeen(ts: number | null): string {
  if (!ts || !Number.isFinite(ts) || ts <= 0) return '';
  const d = new Date(ts);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;

  if (ts >= todayStart) {
    return `last seen today at ${formatTimeShort(ts)}`;
  }
  if (ts >= yesterdayStart) {
    return `last seen yesterday at ${formatTimeShort(ts)}`;
  }
  if (d.getFullYear() !== now.getFullYear()) {
    return `last seen ${d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} at ${formatTimeShort(ts)}`;
  }
  return `last seen ${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} at ${formatTimeShort(ts)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '00:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
