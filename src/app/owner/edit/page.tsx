import { getSession } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { redirect, notFound } from "next/navigation";
import OwnerBusinessForm from "@/components/owner/OwnerBusinessForm";
import JellyOwnerShell from "@/components/JellyOwnerShell";

export default async function OwnerEditPage() {
  const session = await getSession();
  const businessId = session?.businessId;

  if (!session) redirect("/owner/login");
  if (!businessId) redirect("/owner/create");

  const business = await prisma.business.findUnique({ where: { id: businessId } });
  if (!business) notFound();

  const initialData = {
    ...business,
    socialLinks: business.socialLinks ? JSON.parse(business.socialLinks as string) : [],
    services: business.services ? JSON.parse(business.services as string) : [],
    gallery: business.gallery ? JSON.parse(business.gallery as string) : [],
  };

  return (
    <JellyOwnerShell title={business.businessName} subtitle="Edit My Card" backHref="/owner/dashboard" backLabel="Back to Dashboard">
      <div style={{ marginBottom: "28px" }}>
        <h1 style={{ fontSize: "clamp(30px, 7vw, 40px)", margin: "0 0 6px", lineHeight: 1.05 }}>Edit My Card</h1>
        <p style={{ fontWeight: 600, opacity: 0.82, fontSize: "15px", margin: 0 }}>
          Update the details for <strong>{business.businessName}</strong>
        </p>
      </div>
      <OwnerBusinessForm initialData={initialData} />
    </JellyOwnerShell>
  );
}
