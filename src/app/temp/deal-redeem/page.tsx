import { TempDealRedeemFunnel } from '@/components/temp/TempDealRedeemFunnel';

/** `/temp/deal-redeem` — parent close-deal. `?cash=1` skips the savings screen. `?play=1` opens the snake game. */
export default function TempDealRedeemPage({
  searchParams,
}: {
  searchParams?: { cash?: string; play?: string };
}) {
  return <TempDealRedeemFunnel startAtGame={searchParams?.play === '1'} />;
}
