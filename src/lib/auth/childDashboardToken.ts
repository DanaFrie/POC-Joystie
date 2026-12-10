import { decodeParentToken, isDraftChildId } from '@/utils/url-encoding';
import { getChild, getChildrenByParent } from '@/lib/api/children';
import { fetchChildLinkParent } from '@/lib/api/userAccess';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('ChildDashboardToken');

export type ChildDashboardTokenAccess = {
  isValid: boolean;
  error?: string;
  parentId?: string;
  childId?: string | null;
  /** Parent paid / unlocked — drives challenge UI on child dashboard. */
  challengeEnabled?: boolean;
  /** Parent אמא/אבא gender for child-facing copy. */
  parentGender?: 'male' | 'female';
};

/**
 * Validate `/wallet?token=` — no parent Auth session required.
 * Challenge is resolved live by parentId (1:1) — not embedded in the token.
 */
export async function validateChildDashboardToken(
  token: string
): Promise<ChildDashboardTokenAccess> {
  const decoded = decodeParentToken(token.trim());
  if (!decoded) {
    return {
      isValid: false,
      error: 'בקשו מההורה לשלוח את הלינק פעם נוספת',
    };
  }

  if (decoded.isExpired) {
    return {
      isValid: false,
      error: 'הקישור פג תוקף. בקשו מההורה לשלוח את הלינק פעם נוספת',
    };
  }

  const { parentId, childId } = decoded;
  const tokenChildId = isDraftChildId(childId) ? null : childId?.trim() || null;

  try {
    const parent = await fetchChildLinkParent(token.trim());
    const tokenChild = tokenChildId ? await getChild(tokenChildId, true) : null;

    const challengeEnabled =
      parent.challengeUnlocked ||
      parent.subscriptionStatus === 'trialing' ||
      parent.subscriptionStatus === 'active' ||
      parent.subscriptionStatus === 'past_due' ||
      parent.subscriptionStatus === 'promoted';

    // Prefer real Firestore child — ignore onboarding draft-* ids in old tokens.
    let resolvedChildId: string | null = null;
    if (tokenChild && tokenChild.parentId === parentId) {
      resolvedChildId = tokenChild.id;
    }

    if (!resolvedChildId) {
      const candidates = [
        isDraftChildId(parent.primaryChildId) ? null : parent.primaryChildId || null,
      ].filter((id): id is string => Boolean(id?.trim()) && id !== tokenChildId);

      for (const candidate of candidates) {
        const child = await getChild(candidate, true);
        if (child && child.parentId === parentId) {
          resolvedChildId = child.id;
          break;
        }
      }
    }

    if (!resolvedChildId) {
      try {
        const kids = await getChildrenByParent(parentId);
        const match = kids.find((c) => c.parentId === parentId);
        if (match?.id) resolvedChildId = match.id;
      } catch (listError) {
        logger.warn('getChildrenByParent fallback failed:', listError);
      }
    }

    const parentGender =
      parent.gender === 'female' || parent.gender === 'male'
        ? parent.gender
        : undefined;

    // Parent exists — allow wallet during onboarding even before a child doc is ready.
    if (!resolvedChildId) {
      logger.warn('Token parent ok but child not ready — allowing dashboard shell', {
        parentId,
      });
      return {
        isValid: true,
        parentId,
        childId: null,
        challengeEnabled,
        parentGender,
      };
    }

    return {
      isValid: true,
      parentId,
      childId: resolvedChildId,
      challengeEnabled,
      parentGender,
    };
  } catch (error) {
    logger.error('validateChildDashboardToken failed:', error);
    const message = error instanceof Error ? error.message : '';
    if (message.includes('קישור') || message.includes('הורה')) {
      return { isValid: false, error: message };
    }
    return { isValid: false, error: 'שגיאה באימות הקישור. נסו שוב.' };
  }
}
