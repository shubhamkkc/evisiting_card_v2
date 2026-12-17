import { getSession } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Edit3, ExternalLink, Phone, Mail, Globe, MapPin, CheckCircle, XCircle } from "lucide-react";
import JellyOwnerShell from "@/components/JellyOwnerShell";

export default async function OwnerDashboardPage() {
  const session = await getSession();
  const businessId = session?.businessId;

  if (!session) redirect("/owner/login");
  if (!businessId) redirect("/owner/create");

  const business = await prisma.business.findUnique({ where: { id: businessId } });
  if (!business) redirect("/owner/login");

  return (
    <JellyOwnerShell title={business.businessName} subtitle="Owner Dashboard">
        {/* Welcome */}
        <div style={{ marginBottom: "28px" }}>
          <h1 style={{ fontSize: "clamp(30px, 7vw, 40px)", margin: "0 0 6px", lineHeight: 1.05 }}>
            Welcome back!
          </h1>
          <p style={{ fontWeight: 600, opacity: 0.82, fontSize: "15px", margin: 0 }}>
            Manage your digital business card from here.
          </p>
          <p style={{ margin: "10px 0 0", fontSize: "13px", fontWeight: 600 }}>
            Plan: <strong>{business.plan === "paid" ? "Paid — ₹499/year" : "Free"}</strong>
            {business.plan !== "paid" && (
              <> · <a href="/#pricing" style={{ color: "#a63e00", fontWeight: 800 }}>Upgrade to Paid — ₹499/year</a> for all themes (7+), 10 services, 30 photos, cover photo &amp; review widget.</>
            )}
          </p>
        </div>

        {/* Status Banner */}
        <div className="jelly-owner-card" style={{
          background: business.isActive
            ? "linear-gradient(135deg, rgba(220,252,231,.92), rgba(240,253,244,.92))"
            : "linear-gradient(135deg, rgba(254,226,226,.92), rgba(255,245,245,.92))",
          padding: "16px 20px",
          display: "flex",
          alignItems: "center",
          gap: "10px",
          marginBottom: "24px",
        }}>
          {business.isActive
            ? <CheckCircle style={{ color: "#16a34a", width: "22px", height: "22px", flexShrink: 0 }} />
            : <XCircle style={{ color: "#dc2626", width: "22px", height: "22px", flexShrink: 0 }} />}
          <div>
            <div style={{ fontWeight: 800, fontSize: "14px", color: business.isActive ? "#15803d" : "#dc2626" }}>
              {business.isActive ? "Your card is live and visible to the public" : "Your card is currently deactivated"}
            </div>
            <div style={{ fontSize: "12px", fontWeight: 700, color: business.isActive ? "#166534" : "#b91c1c", marginTop: "2px" }}>
              {business.isActive ? `Accessible at /${business.slug}` : "Contact your administrator to reactivate"}
            </div>
          </div>
        </div>

        {/* Card Preview + Actions */}
        <div className="jelly-owner-card" style={{ overflow: "hidden", marginBottom: "24px" }}>
          {/* Cover */}
          <div style={{
            height: "120px",
            background: business.coverPhoto
              ? `url(${business.coverPhoto}) center/cover`
              : `linear-gradient(135deg, ${business.themeColor}55, ${business.themeColor}99)`,
            position: "relative",
          }}>
            {business.logo && (
              <img
                src={business.logo}
                alt="logo"
                style={{ position: "absolute", bottom: "-30px", left: "24px", width: "60px", height: "60px", borderRadius: "18px", border: "3px solid white", objectFit: "contain", background: "white" }}
              />
            )}
          </div>
          <div style={{ padding: "44px 24px 24px" }}>
            <h2 className="jelly-owner-display" style={{ fontSize: "24px", margin: "0 0 2px" }}>{business.businessName}</h2>
            {business.ownerName && <p style={{ fontWeight: 600, opacity: 0.8, fontSize: "14px", margin: "0 0 16px" }}>{business.ownerName}{business.designation ? ` · ${business.designation}` : ""}</p>}

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {business.phone && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, fontSize: "13px" }}>
                  <Phone style={{ width: "14px", height: "14px", opacity: 0.6 }} /> {business.phone}
                </div>
              )}
              {business.email && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, fontSize: "13px" }}>
                  <Mail style={{ width: "14px", height: "14px", opacity: 0.6 }} /> {business.email}
                </div>
              )}
              {business.website && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, fontSize: "13px" }}>
                  <Globe style={{ width: "14px", height: "14px", opacity: 0.6 }} /> {business.website}
                </div>
              )}
              {business.address && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, fontSize: "13px" }}>
                  <MapPin style={{ width: "14px", height: "14px", opacity: 0.6 }} /> {business.address}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <Link href="/owner/edit" className="jelly-pill jelly-owner-display" style={{
            display: "flex", alignItems: "center", gap: "8px",
            padding: "15px 26px", background: "#2a1503", color: "white",
            textDecoration: "none", fontSize: "16px", flex: 1, justifyContent: "center",
          }}>
            <Edit3 style={{ width: "16px", height: "16px" }} />
            Edit My Card
          </Link>
          {business.isActive && (
            <a href={`/${business.slug}`} target="_blank" rel="noopener noreferrer" className="jelly-pill jelly-owner-display" style={{
              display: "flex", alignItems: "center", gap: "8px",
              padding: "15px 26px", background: "rgba(255,255,255,.85)", color: "#3b1d08",
              textDecoration: "none", fontSize: "16px", flex: 1, justifyContent: "center",
            }}>
              <ExternalLink style={{ width: "16px", height: "16px" }} />
              View Live Card
            </a>
          )}
        </div>
    </JellyOwnerShell>
  );
}
