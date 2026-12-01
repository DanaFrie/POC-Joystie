import { TempChildDealRedeemFunnel } from '@/components/temp/TempChildDealRedeemFunnel';

/** `/temp/child/deal-redeem` — UX review. Zero path: `?zero=1`. `?play=1` opens the snake game. */
export default function TempChildDealRedeemPage({
  searchParams,
}: {
  searchParams?: { zero?: string; play?: string };
}) {
  return <TempChildDealRedeemFunnel startAtGame={searchParams?.play === '1'} />;
}
