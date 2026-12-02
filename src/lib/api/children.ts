// Children Management API
import { getFirestoreInstance } from '@/lib/firebase';
import type { FirestoreChild } from '@/types/firestore';
import { serverConfig } from '@/config/server.config';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('Children');

const CHILDREN_COLLECTION = 'children';

/**
 * Create a new child profile
 */
export async function createChild(
  childData: Omit<FirestoreChild, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  try {
    const { collection, doc, setDoc } = await import('firebase/firestore');
    const { matrixToChangeDayCheckRows, changeDayChecksToMatrix } = await import(
      '@/lib/onboarding/changeDayChecks'
    );
    const db = await getFirestoreInstance();
    const childrenRef = collection(db, CHILDREN_COLLECTION);
    const childRef = doc(childrenRef);
    const now = new Date().toISOString();

    // Guard: never write boolean[][] — Firestore rejects nested arrays.
    let changeDayChecks = childData.changeDayChecks;
    if (changeDayChecks?.length && Array.isArray(changeDayChecks[0])) {
      changeDayChecks = matrixToChangeDayCheckRows(
        changeDayChecksToMatrix(changeDayChecks as unknown as boolean[][])
      );
    }

    const child: FirestoreChild = {
      id: childRef.id,
      ...childData,
      ...(changeDayChecks ? { changeDayChecks } : {}),
      createdAt: now,
      updatedAt: now,
    };

    await setDoc(childRef, child);

    const { dataCache, cacheKeys, cacheTTL } = await import('@/utils/data-cache');
    dataCache.set(cacheKeys.child(child.id), child, cacheTTL.child);

    return childRef.id;
  } catch (error) {
    logger.error('Error creating child:', error);
    throw new Error('שגיאה ביצירת פרופיל ילד. נסה שוב.');
  }
}

/**
 * Get child by ID
 */
export async function getChild(childId: string, useCache: boolean = true): Promise<FirestoreChild | null> {
  // Check cache first
  if (useCache) {
    const { dataCache, cacheKeys, cacheTTL } = await import('@/utils/data-cache');
    const cached = dataCache.get<FirestoreChild>(cacheKeys.child(childId));
    if (cached) {
      logger.log(`Using cached child ${childId}`);
      return cached;
    }
  }

  try {
    const { doc, getDoc } = await import('firebase/firestore');
    const db = await getFirestoreInstance();
    const childRef = doc(db, CHILDREN_COLLECTION, childId);
    const childSnap = await getDoc(childRef);
    
    if (!childSnap.exists()) {
      return null;
    }
    
    const child = childSnap.data() as FirestoreChild;

    const { dataCache, cacheKeys, cacheTTL } = await import('@/utils/data-cache');
    dataCache.set(cacheKeys.child(childId), child, cacheTTL.child);

    return child;
  } catch (error) {
    logger.error('Error getting child:', error);
    throw new Error('שגיאה בטעינת נתוני הילד.');
  }
}

/**
 * Update child data
 */
export async function updateChild(
  childId: string,
  updates: Partial<Omit<FirestoreChild, 'id' | 'createdAt'>>,
  parentId?: string // Optional parentId for creating document if it doesn't exist
): Promise<void> {
  try {
    const { doc, updateDoc, getDoc, setDoc } = await import('firebase/firestore');
    const db = await getFirestoreInstance();
    const childRef = doc(db, CHILDREN_COLLECTION, childId);
    
    // Log current state before update
    logger.log('===== Starting update =====');
    logger.log('Child ID:', childId);
    logger.log('Updates to apply:', JSON.stringify(updates, null, 2));
    logger.log('Parent ID (if provided):', parentId);
    
    // Get current document to log its state
    let documentExists = false;
    let currentData: any = null;
    try {
      const currentDoc = await getDoc(childRef);
      if (currentDoc.exists()) {
        documentExists = true;
        currentData = currentDoc.data();
        logger.log('Current document exists');
        logger.log('Current document data:', JSON.stringify(currentData, null, 2));
        logger.log('Current document keys:', Object.keys(currentData));
        logger.log('Has nickname?', currentData.nickname ? `Yes: "${currentData.nickname}"` : 'No');
        logger.log('parentId:', currentData.parentId);
      } else {
        logger.warn('Document does not exist! Will attempt to create it.');
      }
    } catch (readError: any) {
      logger.error('Error reading current document:', readError);
      logger.error('Read error code:', readError.code);
      logger.error('Read error message:', readError.message);
    }
    
    // Check authentication state
    const { getAuth, signOut } = await import('firebase/auth');
    const auth = getAuth();
    const currentUser = auth.currentUser;
    logger.log('Auth state:', currentUser ? `Authenticated as ${currentUser.uid}` : 'Not authenticated');
    
    // If a different user is signed in and we're doing unauthenticated update, sign them out
    // This prevents conflicts where a different user's auth interferes with the unauthenticated update
    if (currentUser && parentId && currentUser.uid !== parentId) {
      logger.log('Different user signed in. Signing out to prevent conflict...');
      try {
        await signOut(auth);
        logger.log('Signed out successfully');
      } catch (signOutError) {
        logger.warn('Error signing out (non-critical):', signOutError);
      }
    }
    
    // If document doesn't exist and we have parentId, try to create it
    if (!documentExists && parentId) {
      logger.log('Document does not exist, attempting to create with minimal data...');
      const now = new Date().toISOString();
      const createPayload: Record<string, unknown> = {
        id: childId,
        parentId: parentId,
        name: '',
        age: '',
        gender: 'boy' as const,
        createdAt: now,
        updatedAt: now,
        ...updates,
      };
      logger.log('Create payload:', JSON.stringify(createPayload, null, 2));
      try {
        await setDoc(childRef, createPayload);
        logger.log('Document created successfully!');
        return;
      } catch (createError: any) {
        logger.error('Error creating document:', createError);
        logger.error('Create error code:', createError.code);
        logger.error('Create error message:', createError.message);
        // Fall through to try update anyway
      }
    }
    
    // Prepare update payload
    const updatePayload = {
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    logger.log('Update payload:', JSON.stringify(updatePayload, null, 2));
    logger.log('Update payload keys:', Object.keys(updatePayload));
    
    // Attempt update
    logger.log('Attempting update...');
    await updateDoc(childRef, updatePayload);
    logger.log('Update successful!');
    logger.log('===== Update complete =====');

    const { dataCache, cacheKeys } = await import('@/utils/data-cache');
    dataCache.invalidate(cacheKeys.child(childId));
    if (parentId) {
      dataCache.invalidate(cacheKeys.dashboard(parentId));
      dataCache.invalidate(cacheKeys.user(parentId));
    }
  } catch (error: any) {
    logger.error('===== Update failed =====');
    logger.error('Error updating child:', error);
    logger.error('Error code:', error.code);
    logger.error('Error message:', error.message);
    logger.error('Error name:', error.name);
    if (error.serverResponse) {
      logger.error('Server response:', error.serverResponse);
    }
    if (error.stack) {
      logger.error('Stack trace:', error.stack);
    }
    logger.error('Full error object:', JSON.stringify(error, Object.getOwnPropertyNames(error), 2));
    throw new Error('שגיאה בעדכון נתוני הילד.');
  }
}

/**
 * Ensure a child document exists for onboarding users (kidsAges only, no children doc yet).
 * Prefers user.primaryChildId, else first existing child, else creates from kidsAges[0].
 */
export async function ensureChildForParent(parentId: string): Promise<FirestoreChild> {
  const [existing, user] = await Promise.all([
    getChildrenByParent(parentId),
    import('./users').then(({ getUser }) => getUser(parentId, true)),
  ]);

  if (user?.primaryChildId) {
    const primary = existing.find((c) => c.id === user.primaryChildId);
    if (primary) return primary;
    const byId = await getChild(user.primaryChildId, true);
    if (byId) return byId;
  }

  if (existing.length > 0) {
    return existing[0];
  }

  const kid = user?.kidsAges?.[0];
  const onboarding = user?.onboarding === true;
  const deviceType = kid?.deviceType;

  const childId = await createChild({
    parentId,
    name: kid?.name?.trim() || 'ילד/ה',
    age: kid?.age || '',
    gender: kid?.gender === 'girl' ? 'girl' : 'boy',
    ...(onboarding === false && deviceType ? { deviceType } : {}),
    ...(onboarding === true && deviceType ? { deviceType } : {}),
  });

  const child = await getChild(childId, true);
  if (!child) {
    throw new Error('שגיאה ביצירת פרופיל ילד.');
  }

  try {
    await import('./users').then(({ updateUser }) =>
      updateUser(parentId, { primaryChildId: childId })
    );
  } catch {
    // non-critical
  }

  logger.log(`Created child ${childId} for parent ${parentId}`);
  return child;
}

/**
 * Get all children for a parent
 */
export async function getChildrenByParent(parentId: string): Promise<FirestoreChild[]> {
  try {
    const { collection, query, where, getDocs } = await import('firebase/firestore');
    const db = await getFirestoreInstance();
    const childrenRef = collection(db, CHILDREN_COLLECTION);
    const q = query(childrenRef, where('parentId', '==', parentId));
    const querySnapshot = await getDocs(q);
    
    return querySnapshot.docs.map(doc => doc.data() as FirestoreChild);
  } catch (error) {
    logger.error('Error getting children by parent:', error);
    throw new Error('שגיאה בטעינת הילדים.');
  }
}

/**
 * Get all occupied nicknames (children with nicknames)
 * Note: Firestore doesn't support != null queries, so we fetch all and filter
 */
export async function getOccupiedNicknames(): Promise<string[]> {
  try {
    const { collection, getDocs, limit, query } = await import('firebase/firestore');
    const db = await getFirestoreInstance();
    const childrenRef = collection(db, CHILDREN_COLLECTION);
    
    // Get all children (with limit to avoid performance issues)
    // In production, consider adding an index on nickname field
    const q = query(childrenRef, limit(serverConfig.firestore.maxQueryLimit));
    const querySnapshot = await getDocs(q);
    
    const nicknames = querySnapshot.docs
      .map(doc => {
        const child = doc.data() as FirestoreChild;
        return child.nickname;
      })
      .filter((nickname): nickname is string => !!nickname);
    
    return nicknames;
  } catch (error) {
    logger.error('Error getting occupied nicknames:', error);
    // Return empty array on error to allow generation to continue
    return [];
  }
}

