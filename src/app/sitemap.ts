import { MetadataRoute } from 'next';
import prisma from '@/lib/prisma';

export const revalidate = 3600; // Cache for 1 hour

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXTAUTH_URL || 'https://card.growxdigitech.com').replace(/\/$/, '');

  // 1. Fetch all active businesses
  const businesses = await prisma.business.findMany({
    // Demo cards (demo-*) stay out of the sitemap so Google does not
    // index the sales samples as if they were real businesses.
    where: { isActive: true, NOT: { slug: { startsWith: 'demo-' } } },
    select: {
      slug: true,
      updatedAt: true,
    },
  });

  // 2. Map businesses to sitemap entries
  const businessUrls = businesses.map((business) => ({
    url: `${baseUrl}/${business.slug.startsWith('/') ? business.slug.substring(1) : business.slug}`,
    lastModified: business.updatedAt,
    changeFrequency: 'monthly' as const,
    priority: 0.8,
  }));

  // 3. Add static pages (home, etc.)
  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 1,
    },
    {
      url: `${baseUrl}/for-photographers`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.9,
    },
    ...businessUrls,
  ];
}
