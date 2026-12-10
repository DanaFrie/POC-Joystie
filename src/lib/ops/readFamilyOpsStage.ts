import type { FamilyOpsStage } from '@/types/firestore';

/** Same stages as the Dori group mailing trigger (`DORI_GROUP_STAGES`). */
export function opsStageShowsDoriWhatsApp(stage: string | null | undefined): boolean {
  return stage === 'waiting_group' || stage === 'waiting_child';
}

/** Parent-readable `ops_tags/{parentId}.stage`. Missing or denied reads return null. */
export async function readFamilyOpsStage(parentId: string): Promise<FamilyOpsStage | null> {
  const { doc, getDoc } = await import('firebase/firestore');
  const { getFirestoreInstance } = await import('@/lib/firebase');
  const db = await getFirestoreInstance();
  const snap = await getDoc(doc(db, 'ops_tags', parentId));
  if (!snap.exists()) return null;
  const stage = snap.data()?.stage;
  if (typeof stage !== 'string') return null;
  return stage as FamilyOpsStage;
}
