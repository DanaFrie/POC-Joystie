import { getAuthInstance } from '@/lib/firebase';
import { PARENT_DASHBOARD_STATE_PREVIEWS } from '@/lib/dashboard/parentDashboardPreview';
import { getCurrentUserId } from '@/utils/auth';

/** The only account that may open the review routes. */
export const ADMIN_PREVIEW_EMAIL = 'admin@joystie.com';

const RETURN_KEY = 'joystie_admin_preview_next';

const ALLOWED = new Set([
  '/onboarding?preview=1',
  '/onboarding/child?preview=1',
  '/game/child?preview=1',
  '/game?preview=1',
  '/dashboard?preview=deal-setup',
  '/dashboard?preview=deal-close',
  '/dashboard?preview=deal-close&skipGame=1',
  ...PARENT_DASHBOARD_STATE_PREVIEWS.map((kind) => `/dashboard?preview=${kind}`),
  '/child/deal-redeem?preview=1',
  '/child/deal-redeem?preview=1&skipGame=1',
  '/child/deal-redeem?preview=1&zero=1',
  '/child/deal-redeem?preview=1&zero=1&skipGame=1',
  '/deal-redeem?preview=1',
  '/deal-redeem?preview=1&skipGame=1',
  '/deal-redeem?preview=1&cash=1',
  '/deal-redeem?preview=1&skipGame=1&cash=1',
  '/ops',
]);

export function isAdminEmail(email?: string | null): boolean {
  return email?.trim().toLowerCase() === ADMIN_PREVIEW_EMAIL;
}

/** Known review URLs only. Anything else is dropped so login cannot become an open redirect. */
export function normalizeAdminPreviewPath(path: string): string | null {
  let url: URL;
  try {
    url = new URL(path, 'http://local');
  } catch {
    return null;
  }
  const preview = url.searchParams.get('preview');
  const zero = url.searchParams.get('zero');
  const skip = url.searchParams.get('skipGame') === '1' ? '&skipGame=1' : '';
  const pathname = url.pathname;
  if (pathname === '/onboarding' && preview === '1') return '/onboarding?preview=1';
  if (pathname === '/onboarding/child' && preview === '1') return '/onboarding/child?preview=1';
  if (pathname === '/game/child' && preview === '1') return '/game/child?preview=1';
  if (pathname === '/game' && preview === '1') return '/game?preview=1';
  if (pathname === '/dashboard' && preview === 'deal-setup') return '/dashboard?preview=deal-setup';
  if (
    pathname === '/dashboard' &&
    (PARENT_DASHBOARD_STATE_PREVIEWS as readonly string[]).includes(preview ?? '')
  ) {
    return `/dashboard?preview=${preview}`;
  }
  if (pathname === '/dashboard' && preview === 'deal-close') {
    return `/dashboard?preview=deal-close${skip}`;
  }
  if (pathname === '/dashboard' && preview === 'child-close') {
    return `/child/deal-redeem?preview=1${skip}`;
  }
  if (pathname === '/dashboard' && preview === 'child-close-zero') {
    return `/child/deal-redeem?preview=1&zero=1${skip}`;
  }
  if (pathname === '/child/deal-redeem' && preview === '1') {
    return zero === '1'
      ? `/child/deal-redeem?preview=1&zero=1${skip}`
      : `/child/deal-redeem?preview=1${skip}`;
  }
  if (pathname === '/deal-redeem' && preview === '1') {
    const cash = url.searchParams.get('cash') === '1' ? '&cash=1' : '';
    return `/deal-redeem?preview=1${skip}${cash}`;
  }
  if (pathname === '/ops') return '/ops';
  return null;
}

export function rememberAdminPreviewReturn(path: string): void {
  const normalized = normalizeAdminPreviewPath(path);
  if (!normalized || typeof window === 'undefined') return;
  sessionStorage.setItem(RETURN_KEY, normalized);
}

export function clearAdminPreviewReturn(): void {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(RETURN_KEY);
}

export function peekAdminPreviewReturn(): string | null {
  if (typeof window === 'undefined') return null;
  const value = sessionStorage.getItem(RETURN_KEY);
  return value && ALLOWED.has(value) ? value : null;
}

export function consumeAdminPreviewReturn(): string | null {
  if (typeof window === 'undefined') return null;
  const value = peekAdminPreviewReturn();
  sessionStorage.removeItem(RETURN_KEY);
  return value;
}

export function adminLoginPath(): string {
  return `/login?email=${encodeURIComponent(ADMIN_PREVIEW_EMAIL)}`;
}

/** True when the signed-in auth email is the admin. Otherwise the login page is shown. */
export async function ensureAdminPreview(
  router: { replace: (path: string) => void },
  returnPath: string
): Promise<boolean> {
  const uid = await getCurrentUserId();
  const auth = await getAuthInstance();
  const email = auth.currentUser?.email;
  if (uid && isAdminEmail(email)) return true;
  rememberAdminPreviewReturn(returnPath);
  router.replace(adminLoginPath());
  return false;
}
