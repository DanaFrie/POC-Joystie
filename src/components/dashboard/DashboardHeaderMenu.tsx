'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  DORI_WHATSAPP_CONSULT_MESSAGE,
  DORI_WHATSAPP_PHONE,
} from '@/constants/whatsapp';
import { openWhatsAppWithMessage } from '@/lib/share/whatsapp';
import { clearSession } from '@/utils/session';
import { signOutUser } from '@/utils/auth';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('DashboardHeaderMenu');

const NOTIFICATION_BELL_SRC = '/dashboard/icons/notification.svg';
const MENU_ICON_SRC = '/landing/nav/menu.svg';
const WHATSAPP_ICON_SRC = '/deals/wa-hero.webp';

type DashboardHeaderMenuProps = {
  /** Parent: Help + Logout dropdown on the hamburger. Child: generic purple avatar. */
  variant?: 'parent' | 'child';
  /** Child only. Set inside the Android app, where the avatar opens a sign-out menu. */
  onSignOut?: () => void;
};

const MENU_PANEL_CLASS =
  'absolute top-10 z-50 min-w-[160px] overflow-hidden rounded-[18px] border border-white/20 bg-v03-green-900/95 shadow-v03-display backdrop-blur-md';
const MENU_ITEM_CLASS =
  'block w-full px-4 py-3 text-right font-simpler text-[15px] font-bold transition hover:bg-white/10';

function NotificationBellIcon() {
  return (
    <span className="relative size-6 shrink-0 overflow-hidden" aria-hidden>
      <Image
        src={NOTIFICATION_BELL_SRC}
        alt=""
        width={24}
        height={24}
        className="size-6 object-contain"
        unoptimized
      />
    </span>
  );
}

/** Header consult button. Sends the Dori consult line. */
export function DashboardHeaderWhatsAppButton() {
  return (
    <button
      type="button"
      aria-label="וואטסאפ"
      onClick={() =>
        openWhatsAppWithMessage(DORI_WHATSAPP_CONSULT_MESSAGE, DORI_WHATSAPP_PHONE)
      }
      className="relative flex size-8 shrink-0 items-center justify-center before:absolute before:-inset-1.5 before:content-['']"
    >
      <Image
        src={WHATSAPP_ICON_SRC}
        alt=""
        width={32}
        height={32}
        className="size-8 object-contain"
      />
    </button>
  );
}

function HamburgerIcon() {
  return (
    <Image
      src={MENU_ICON_SRC}
      alt=""
      width={24}
      height={24}
      className="size-6"
      unoptimized
    />
  );
}

/** Landing user glyph in the Figma 32px Blue-900 disc. Not a menu. */
export function DashboardHeaderProfileMark({ className = '' }: { className?: string }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center ${className}`}
      style={{
        width: 32,
        height: 32,
        gap: 13.333,
        borderRadius: 57.333,
        background: '#05161A',
      }}
      aria-hidden
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="17.5"
        height="17.5"
        viewBox="0 0 17.5 17.5"
        fill="none"
        className="size-[17.5px] shrink-0"
      >
        <path
          d="M8.74943 8.02083C10.3603 8.02083 11.6661 6.715 11.6661 5.10417C11.6661 3.49334 10.3603 2.1875 8.74943 2.1875C7.1386 2.1875 5.83276 3.49334 5.83276 5.10417C5.83276 6.715 7.1386 8.02083 8.74943 8.02083Z"
          fill="white"
        />
        <path
          d="M8.75057 10.2082C5.10474 10.2082 2.91724 12.0311 2.91724 13.854C2.91724 14.6595 3.57015 15.3124 4.37557 15.3124H13.1256C13.931 15.3124 14.5839 14.6595 14.5839 13.854C14.5839 12.0311 12.3964 10.2082 8.75057 10.2082Z"
          fill="white"
        />
      </svg>
    </span>
  );
}

function MenuBackdrop({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      className="fixed inset-0 z-40"
      aria-label="סגור תפריט"
      onClick={onClose}
    />
  );
}

export function DashboardHeaderMenu({
  variant = 'parent',
  onSignOut,
}: DashboardHeaderMenuProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  if (variant === 'child') {
    // TODO: Bell looks tappable and does nothing. Outside the Android app the avatar does too.
    if (!onSignOut) {
      return (
        <div className="flex items-center gap-4">
          <NotificationBellIcon />
          <DashboardHeaderProfileMark />
        </div>
      );
    }
    return (
      <div className="flex items-center gap-4">
        <NotificationBellIcon />
        <div className="relative z-30">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex shrink-0 items-center justify-center"
            aria-label={open ? 'סגור תפריט' : 'פתח תפריט'}
            aria-expanded={open}
            aria-haspopup="menu"
          >
            <DashboardHeaderProfileMark />
          </button>
          {open ? (
            <>
              <MenuBackdrop onClose={() => setOpen(false)} />
              <div role="menu" className={`${MENU_PANEL_CLASS} right-0`}>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onSignOut();
                  }}
                  className={`${MENU_ITEM_CLASS} text-red-200`}
                >
                  התנתקות
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    try {
      await signOutUser();
    } catch (error) {
      logger.error('Error signing out:', error);
    }
    clearSession();
    router.push('/login');
    setOpen(false);
  };

  return (
    <div className="relative z-30">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex size-6 shrink-0 items-center justify-center"
        aria-label={open ? 'סגור תפריט' : 'פתח תפריט'}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <HamburgerIcon />
      </button>

      {open ? (
        <>
          <MenuBackdrop onClose={() => setOpen(false)} />
          <div role="menu" className={`${MENU_PANEL_CLASS} start-0`}>
              <Link
                href="/consultant?from=dashboard"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="block px-4 py-3 text-right font-simpler text-[15px] font-bold text-white transition hover:bg-white/10"
              >
                ייעוץ
              </Link>
              <Link
                href="/dashboard/subscription/manage"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="block px-4 py-3 text-right font-simpler text-[15px] font-bold text-white transition hover:bg-white/10"
              >
                ניהול מנוי
              </Link>
              <Link
                href="/help"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="block px-4 py-3 text-right font-simpler text-[15px] font-bold text-white transition hover:bg-white/10"
              >
                עזרה
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="block w-full px-4 py-3 text-right font-simpler text-[15px] font-bold text-red-200 transition hover:bg-white/10"
              >
                התנתק
              </button>
            </div>
          </>
        ) : null}
    </div>
  );
}
