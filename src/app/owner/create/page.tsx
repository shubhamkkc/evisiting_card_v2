import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import OwnerCreateForm from "@/components/owner/OwnerCreateForm";
import JellyOwnerShell from "@/components/JellyOwnerShell";

export default async function OwnerCreatePage() {
  const session = await getSession();

  if (!session) redirect("/owner/login");
  if (session.role === "admin") redirect("/admin/dashboard");
  if (session.businessId) redirect("/owner/dashboard");

  return (
    <JellyOwnerShell title="GrowX Digital Card" subtitle="Create Your Card">
      <div className="jelly-owner-card" style={{ maxWidth: "520px", margin: "24px auto 0", padding: "40px 32px" }}>
        <div style={{ textAlign: "center", marginBottom: "28px" }}>
          <h1 style={{ fontSize: "clamp(28px, 7vw, 36px)", margin: "0 0 8px", lineHeight: 1.05 }}>
            Create your card
          </h1>
          <p style={{ fontWeight: 600, opacity: 0.82, fontSize: "14px", margin: 0 }}>
            Your email is verified. Tell us about your business — your card goes live right away.
          </p>
        </div>
        <OwnerCreateForm />
      </div>
    </JellyOwnerShell>
  );
}
