import type { Metadata } from "next";
import { PageTransition } from "@/components/Transitions";
import { RewardsView } from "@/components/rewards/RewardsView";
import { REWARDS, DAILY } from "@/lib/rewardsCatalog";
import { pageMetadata } from "@/lib/site";
import "./rewards.css";

export const metadata: Metadata = pageMetadata({
  title: "Daily Rewards",
  description:
    "Sign in with Steam, collect DOTAINFO points every day you visit, and trade them for real Dota 2 items sent straight to your Steam inventory.",
  path: "/rewards",
});

export default function RewardsPage() {
  return (
    <PageTransition>
      <div className="rw">
        <header className="page-head">
          <div>
            <h1>Daily Rewards</h1>
            <p>Sign in with Steam every day to earn points, then trade them for real Dota 2 items.</p>
          </div>
        </header>
        <RewardsView rewards={REWARDS} daily={DAILY} />
      </div>
    </PageTransition>
  );
}
