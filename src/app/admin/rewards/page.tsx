import type { Metadata } from "next";
import { AdminOrders } from "@/components/rewards/AdminOrders";
import "../../rewards/rewards.css";

export const metadata: Metadata = {
  title: "Reward orders",
  robots: { index: false, follow: false },
};

export default function AdminRewardsPage() {
  return (
    <div className="rw">
      <header className="page-head">
        <div>
          <h1>Reward orders</h1>
          <p>Send each item as a Steam trade offer, then mark it sent. Rejecting refunds the points.</p>
        </div>
      </header>
      <AdminOrders />
    </div>
  );
}
