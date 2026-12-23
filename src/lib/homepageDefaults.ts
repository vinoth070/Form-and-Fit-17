import {
  ACCESSORIES_INSPIRATION,
  BRAND,
  COLLECTION_IMAGES,
  EDITORIAL_STORIES,
  FEATURED_COLLECTIONS,
} from '../data/brand';
import type {
  HomepageCmsItem,
  HomepageDraftRecord,
  HomepageSectionContent,
  HomepageSectionKey,
} from '../types/commerce';

export interface HomepageSectionDefinition {
  key: HomepageSectionKey;
  label: string;
  description: string;
  zone: 'chrome' | 'body';
  defaultSortOrder: number;
  supportsItems: boolean;
  itemsLabel?: string;
  supportsMedia?: boolean;
  mediaLabel?: string;
  supportsVideo?: boolean;
  defaultContent: HomepageSectionContent;
}

export const HOMEPAGE_BODY_KEYS: HomepageSectionKey[] = [
  'runway',
  'typographic_story',
  'featured_collections',
  'fashion_discovery',
  'collection_gallery',
  'new_arrivals',
  'editorial_showcase',
  'accessories',
  'about',
  'store_experience',
  'visit',
  'contact',
  'app_install',
];

function imgById(id: number): string {
  return COLLECTION_IMAGES.find((i) => i.id === id)?.src || '';
}

function defaultFeaturedItems(): HomepageCmsItem[] {
  return FEATURED_COLLECTIONS.map((card, idx) => ({
    id: card.id,
    title: card.title,
    subtitle: card.subtitle,
    category: card.category,
    imageUrl: imgById(card.imageId),
    linkUrl: '#discover',
    isPublished: true,
    sortOrder: idx + 1,
  }));
}

function defaultDiscoveryItems(): HomepageCmsItem[] {
  const trendingIds = new Set([13, 11, 15, 10]);
  return COLLECTION_IMAGES.map((img, idx) => ({
    id: `look-${img.id}`,
    title: img.label,
    label: img.label,
    description: img.fabricNote,
    category: img.categories.join(', '),
    tag: trendingIds.has(img.id) ? 'trending' : '',
    imageUrl: img.src,
    isPublished: true,
    sortOrder: idx + 1,
  }));
}

function defaultHelixItems(): HomepageCmsItem[] {
  return COLLECTION_IMAGES.slice(0, 10).map((img, idx) => ({
    id: `helix-${img.id}`,
    title: img.label,
    label: img.label,
    description: img.fabricNote,
    category: img.categories.join(', '),
    imageUrl: img.src,
    isPublished: true,
    sortOrder: idx + 1,
  }));
}

function defaultNewArrivalsItems(): HomepageCmsItem[] {
  return COLLECTION_IMAGES.slice(8, 18).map((img, idx) => ({
    id: `arrival-${img.id}`,
    title: img.label,
    label: img.label,
    description: img.fabricNote,
    imageUrl: img.src,
    isPublished: true,
    sortOrder: idx + 1,
  }));
}

function defaultEditorialItems(): HomepageCmsItem[] {
  const showcaseIds = [1, 3, 6, 9, 14, 17];
  const showcase: HomepageCmsItem[] = showcaseIds.map((id, idx) => {
    const img = COLLECTION_IMAGES.find((i) => i.id === id);
    return {
      id: `showcase-${id}`,
      title: img?.label || `Look ${id}`,
      label: img?.label || `Look ${id}`,
      description: img?.fabricNote || '',
      imageUrl: img?.src || '',
      tag: 'showcase',
      isPublished: true,
      sortOrder: idx + 1,
    };
  });

  const pairs: HomepageCmsItem[] = [
    {
      id: 'pair-weekend-ease',
      title: 'Weekend Ease',
      description: 'Crisp cotton tops anchored with relaxed sage and olive drawstring silhouettes.',
      imageUrl: imgById(1),
      tag: 'pair',
      isPublished: true,
      sortOrder: 10,
      extra: { secondImageUrl: imgById(2) },
    },
    {
      id: 'pair-tailored-contrast',
      title: 'Tailored Contrast',
      description: 'Structured button-downs elevated by bright ivory denim and pleated trousers.',
      imageUrl: imgById(16),
      tag: 'pair',
      isPublished: true,
      sortOrder: 11,
      extra: { secondImageUrl: imgById(17) },
    },
  ];

  const stories: HomepageCmsItem[] = EDITORIAL_STORIES.map((story, idx) => ({
    id: `story-${story.id}`,
    title: story.title,
    subtitle: story.chapter,
    category: story.tag,
    description: story.excerpt,
    imageUrl: imgById(story.imageId),
    tag: 'story',
    isPublished: true,
    sortOrder: 20 + idx,
  }));

  return [...showcase, ...pairs, ...stories];
}

function defaultAccessoryItems(): HomepageCmsItem[] {
  return ACCESSORIES_INSPIRATION.map((acc, idx) => ({
    id: acc.id,
    title: acc.title,
    category: acc.category,
    description: acc.note,
    imageUrl: acc.image,
    isPublished: true,
    sortOrder: idx + 1,
  }));
}

function defaultExperienceItems(): HomepageCmsItem[] {
  return [
    {
      id: 'pillar-styling',
      title: 'On-Site Styling',
      description: "Dedicated men's wear selection curated in person at our Tiruppur store.",
      tag: 'shield',
      isPublished: true,
      sortOrder: 1,
    },
    {
      id: 'pillar-rating',
      title: `${BRAND.rating} Google Rating`,
      description: `Rated ${BRAND.rating} across ${BRAND.reviewCount} Google reviews by store visitors.`,
      tag: 'star',
      isPublished: true,
      sortOrder: 2,
    },
    {
      id: 'pillar-hours',
      title: 'Daily Store Hours',
      description: `Open every day ${BRAND.hoursLabel}. ${BRAND.hoursNote}`,
      tag: 'clock',
      isPublished: true,
      sortOrder: 3,
    },
    {
      id: 'pillar-payments',
      title: 'In-Store Payments',
      description: 'Credit cards, debit cards, and NFC mobile payments accepted at the counter.',
      tag: 'card',
      isPublished: true,
      sortOrder: 4,
    },
  ];
}

function defaultFooterItems(): HomepageCmsItem[] {
  return [
    { id: 'foot-home', title: 'Home', linkUrl: '/', tag: 'explore', isPublished: true, sortOrder: 1 },
    { id: 'foot-shop', title: 'Shop All', linkUrl: '/collections', tag: 'explore', isPublished: true, sortOrder: 2 },
    { id: 'foot-track', title: 'Track Order', linkUrl: '/track-order', tag: 'explore', isPublished: true, sortOrder: 3 },
    { id: 'foot-account', title: 'My Account', linkUrl: '/account', tag: 'explore', isPublished: true, sortOrder: 4 },
    { id: 'foot-help', title: 'Help & Support', linkUrl: '/help', tag: 'explore', isPublished: true, sortOrder: 5 },
    { id: 'foot-contact', title: 'Contact', linkUrl: '/contact', tag: 'explore', isPublished: true, sortOrder: 6 },
    { id: 'foot-returns', title: 'Returns', linkUrl: '/returns', tag: 'explore', isPublished: true, sortOrder: 7 },
    { id: 'foot-privacy', title: 'Privacy Policy', linkUrl: '/privacy', tag: 'explore', isPublished: true, sortOrder: 8 },
    { id: 'foot-terms', title: 'Terms', linkUrl: '/terms', tag: 'explore', isPublished: true, sortOrder: 9 },
    { id: 'social-instagram', title: 'Instagram', linkUrl: BRAND.instagramUrl, tag: 'social', category: 'instagram', isPublished: true, sortOrder: 20 },
    { id: 'social-wa-group', title: 'WhatsApp Group', linkUrl: BRAND.whatsappGroupUrl, tag: 'social', category: 'users', isPublished: true, sortOrder: 21 },
    { id: 'social-whatsapp', title: `Direct WhatsApp (${BRAND.phoneDisplay})`, linkUrl: BRAND.whatsappUrl, tag: 'social', category: 'whatsapp', isPublished: true, sortOrder: 22 },
    { id: 'social-maps', title: 'Google Maps Directions', linkUrl: BRAND.mapsUrl, tag: 'social', category: 'map', isPublished: true, sortOrder: 23 },
  ];
}

export const HOMEPAGE_SECTION_DEFINITIONS: HomepageSectionDefinition[] = [
  {
    key: 'announcement_bar',
    label: 'Announcement Bar',
    description: 'Top announcement strip displayed above the header.',
    zone: 'chrome',
    defaultSortOrder: 0,
    supportsItems: false,
    defaultContent: {
      heading: '',
      ctaHref: '',
      extra: {
        fallbackFromSettings: 'true',
      },
    },
  },
  {
    key: 'header',
    label: 'Header, Logo & Brand Text',
    description: 'Logo image, wordmark, descriptor, and navigation links (edit menu links in Site CMS & Nav).',
    zone: 'chrome',
    defaultSortOrder: 1,
    supportsItems: false,
    supportsMedia: true,
    mediaLabel: 'Logo Image',
    defaultContent: {
      heading: BRAND.name,
      subtitle: BRAND.descriptor,
      mediaUrl: BRAND.logoUrl,
    },
  },
  {
    key: 'runway',
    label: '3D Runway Showcase',
    description: 'Heading, subtitle, GO TO SHOP button, optional background image/video, and visibility. Edit models in Runway CMS.',
    zone: 'body',
    defaultSortOrder: 1,
    supportsItems: false,
    supportsMedia: true,
    mediaLabel: 'Optional Background Image',
    supportsVideo: true,
    defaultContent: {
      heading: 'FORM & FIT — Try the Look.',
      subtitle: 'Discover the FORM & FIT collection.',
      ctaLabel: 'GO TO SHOP',
      ctaHref: '/collections',
      mediaUrl: '',
      videoUrl: '',
    },
  },
  {
    key: 'typographic_story',
    label: 'Brand Statement (Typographic Story)',
    description: 'Animated three-line display statement below the Runway.',
    zone: 'body',
    defaultSortOrder: 2,
    supportsItems: true,
    itemsLabel: 'Statement Lines',
    defaultContent: {
      eyebrow: 'Editorial Statement',
      items: [
        { id: 'line-1', title: 'STYLE IS AN EXPRESSION.', isPublished: true, sortOrder: 1, tag: 'normal' },
        { id: 'line-2', title: 'DEFINED BY FORM.', isPublished: true, sortOrder: 2, tag: 'accent' },
        { id: 'line-3', title: 'PERFECT STYLE FOR EVERY MAN.', isPublished: true, sortOrder: 3, tag: 'normal' },
      ],
    },
  },
  {
    key: 'featured_collections',
    label: 'Featured Collections',
    description: 'Curated edits four-card grid linking into style discovery.',
    zone: 'body',
    defaultSortOrder: 3,
    supportsItems: true,
    itemsLabel: 'Collection Cards',
    defaultContent: {
      eyebrow: 'Curated Edits',
      heading: 'Featured Collections',
      subtitle: 'Explore FORM & FIT by silhouette and finish — drawn straight from our in-store Tiruppur photography.',
      body: 'Select an edit to filter gallery',
      items: defaultFeaturedItems(),
    },
  },
  {
    key: 'fashion_discovery',
    label: 'Trending Styles & Style Discovery',
    description: 'Trending spotlight cards and filterable lookbook gallery (tag "trending" to highlight).',
    zone: 'body',
    defaultSortOrder: 4,
    supportsItems: true,
    itemsLabel: 'Looks & Trending Items',
    defaultContent: {
      eyebrow: 'In Focus',
      heading: 'Trending Styles',
      subtitle: 'Highlighted silhouettes from our uploaded Tiruppur photography. Showcase only — ask in store for current availability.',
      body: 'Switch categories to browse our verified store photographs. Select any look to open the zoomable full-screen viewer.',
      extra: {
        discoveryEyebrow: 'Fashion Discovery',
        discoveryHeading: 'Explore by Style',
      },
      items: defaultDiscoveryItems(),
    },
  },
  {
    key: 'collection_gallery',
    label: 'The Collection (3D Helix Gallery)',
    description: 'Header, CTAs, and curved scroll-driven helix gallery images.',
    zone: 'body',
    defaultSortOrder: 5,
    supportsItems: true,
    itemsLabel: 'Helix Archive Images',
    defaultContent: {
      eyebrow: 'In-Store Archive',
      heading: 'The Collection',
      subtitle: 'Curated menswear photographs from FORM & FIT in Tiruppur. Select any look to view it full screen.',
      ctaLabel: 'Browse by Category',
      ctaHref: '#discover',
      secondaryCtaLabel: 'Size & Fit Guide',
      extra: {
        helixEyebrow: 'Helix Sequence',
        helixSubtitle: 'Scroll or step through the curved archive ribbon.',
      },
      items: defaultHelixItems(),
    },
  },
  {
    key: 'new_arrivals',
    label: 'New Arrivals Edit',
    description: 'Horizontal draggable/swipeable showcase strip.',
    zone: 'body',
    defaultSortOrder: 6,
    supportsItems: true,
    itemsLabel: 'New Arrival Slides',
    defaultContent: {
      eyebrow: 'Horizontal Showcase',
      heading: 'New Arrivals Edit',
      subtitle: 'Drag or swipe horizontally through recent in-store photographs. Tap any piece to inspect it full screen.',
      items: defaultNewArrivalsItems(),
    },
  },
  {
    key: 'editorial_showcase',
    label: 'Editorial Showcase & Journal',
    description: 'Lookbook Strip (tag: showcase), Outfit Pairs (tag: pair), and Editorial Stories (tag: story).',
    zone: 'body',
    defaultSortOrder: 7,
    supportsItems: true,
    itemsLabel: 'Showcase, Pairs & Stories',
    defaultContent: {
      eyebrow: 'Lookbook Strip',
      heading: 'Latest Fashion Showcase',
      subtitle: 'Editorial selection from the FORM & FIT archive.',
      extra: {
        pairsEyebrow: 'Pairing Notes',
        pairsHeading: 'Outfit Inspiration',
        storiesEyebrow: 'The Journal',
        storiesHeading: 'Fashion Editorial Stories',
        storiesSubtitle: 'Three chapters drawn from FORM & FIT styling notes.',
      },
      items: defaultEditorialItems(),
    },
  },
  {
    key: 'accessories',
    label: 'Accessories — Complete Your Style',
    description: 'Accessory cards with lightbox inspection.',
    zone: 'body',
    defaultSortOrder: 8,
    supportsItems: true,
    itemsLabel: 'Accessory Cards',
    defaultContent: {
      eyebrow: 'Style Details',
      heading: 'COMPLETE YOUR STYLE',
      subtitle: 'Illustrative sample imagery only — not confirmed store inventory. Availability may vary in store.',
      body: 'Belts · Perfumes · Wallets · Caps · Sunglasses',
      items: defaultAccessoryItems(),
    },
  },
  {
    key: 'about',
    label: 'About & Brand Story',
    description: 'Emblem image, tagline heading, story text, services, and in-store payment summary.',
    zone: 'body',
    defaultSortOrder: 9,
    supportsItems: false,
    supportsMedia: true,
    mediaLabel: 'Brand Emblem Image',
    defaultContent: {
      eyebrow: `${BRAND.descriptor} · Tiruppur`,
      heading: BRAND.tagline,
      body: `${BRAND.name} is a dedicated men's clothing destination on Dharapuram Main Road in Tiruppur, bringing together sharp everyday essentials and occasion-ready silhouettes under one roof. This digital showcase is designed for browsing looks ahead of your in-store visit.`,
      mediaUrl: BRAND.logoUrl,
      extra: {
        servicesLabel: 'Store Services',
        services: BRAND.services,
        paymentsLabel: 'In-Store Payments',
        payments: BRAND.inStorePayments,
      },
    },
  },
  {
    key: 'store_experience',
    label: 'Store Experience Pillars',
    description: 'In-person hospitality section with customizable pillar cards.',
    zone: 'body',
    defaultSortOrder: 10,
    supportsItems: true,
    itemsLabel: 'Hospitality Pillars',
    defaultContent: {
      eyebrow: 'In-Person Hospitality',
      heading: 'Store Experience',
      subtitle: `Browse our showcase online, then step inside ${BRAND.name} on Dharapuram Main Road to explore fit, fabric, and pairing guidance directly.`,
      ctaLabel: 'View Location',
      ctaHref: BRAND.mapsUrl,
      items: defaultExperienceItems(),
    },
  },
  {
    key: 'visit',
    label: 'Visit Store & Hours',
    description: 'Store exterior photo, rating, full address, phone, Maps URL, and opening hours.',
    zone: 'body',
    defaultSortOrder: 11,
    supportsItems: false,
    supportsMedia: true,
    mediaLabel: 'Store Exterior Photo',
    defaultContent: {
      eyebrow: 'Store Location',
      heading: `Visit ${BRAND.name}`,
      mediaUrl: BRAND.storeExteriorUrl,
      ctaLabel: 'Get Directions',
      ctaHref: BRAND.mapsUrl,
      extra: {
        rating: BRAND.rating,
        reviewCount: String(BRAND.reviewCount),
        address: BRAND.address,
        secondaryLocation: BRAND.secondaryLocation,
        phoneDisplay: BRAND.phoneDisplay,
        phoneHref: BRAND.phoneHref,
        hoursLabel: BRAND.hoursLabel,
        hoursNote: BRAND.hoursNote,
      },
    },
  },
  {
    key: 'contact',
    label: 'Contact & WhatsApp Section',
    description: 'Contact heading, phone, address, hours, WhatsApp group, Direct WhatsApp, Instagram, and Maps CTA.',
    zone: 'body',
    defaultSortOrder: 12,
    supportsItems: false,
    defaultContent: {
      eyebrow: 'Get in Touch',
      heading: `Connect with ${BRAND.name}`,
      subtitle: 'Reach the Tiruppur store directly by phone or WhatsApp, join our community group for fresh in-store arrivals, or follow us on Instagram.',
      extra: {
        storeName: `${BRAND.name} — ${BRAND.descriptor}`,
        phoneDisplay: BRAND.phoneDisplay,
        phoneHref: BRAND.phoneHref,
        address: `${BRAND.address} (${BRAND.secondaryLocation})`,
        hoursLabel: BRAND.hoursLabel,
        hoursNote: BRAND.hoursNote,
        whatsappGroupUrl: BRAND.whatsappGroupUrl,
        whatsappGroupLabel: 'JOIN OUR WHATSAPP COMMUNITY',
        whatsappUrl: BRAND.whatsappUrl,
        instagramUrl: BRAND.instagramUrl,
        instagramHandle: '@form_and__fit',
        mapsUrl: BRAND.mapsUrl,
      },
    },
  },
  {
    key: 'app_install',
    label: 'Web App Install Section',
    description: 'PWA install card icon, eyebrow, heading, subtitle, and button label.',
    zone: 'body',
    defaultSortOrder: 13,
    supportsItems: false,
    supportsMedia: true,
    mediaLabel: 'App Icon Image',
    defaultContent: {
      eyebrow: `${BRAND.name} Web App`,
      heading: 'TAKE FORM & FIT WITH YOU',
      subtitle: 'Discover our latest styles and access FORM & FIT directly from your home screen.',
      ctaLabel: 'INSTALL APP',
      mediaUrl: BRAND.logoUrl,
    },
  },
  {
    key: 'footer',
    label: 'Footer & Social Links',
    description: 'Footer logo, brand text, address summary, explore links (tag: explore), and social links (tag: social).',
    zone: 'chrome',
    defaultSortOrder: 99,
    supportsItems: true,
    itemsLabel: 'Explore & Social Links',
    supportsMedia: true,
    mediaLabel: 'Footer Logo',
    defaultContent: {
      heading: `${BRAND.name} — ${BRAND.descriptor}`,
      subtitle: BRAND.tagline,
      body: `${BRAND.address} (${BRAND.secondaryLocation}). Open daily ${BRAND.hoursLabel}. ${BRAND.hoursNote}`,
      mediaUrl: BRAND.logoUrl,
      extra: {
        copyrightBrand: `${BRAND.name} — ${BRAND.descriptor}`,
        rightNote: "In-Store Men's Wear Showcase",
      },
      items: defaultFooterItems(),
    },
  },
];

export function getHomepageDefinition(key: HomepageSectionKey): HomepageSectionDefinition {
  const found = HOMEPAGE_SECTION_DEFINITIONS.find((d) => d.key === key);
  if (found) return found;
  return HOMEPAGE_SECTION_DEFINITIONS[0];
}

export function createInitialDraftRecord(
  def: HomepageSectionDefinition
): Omit<HomepageDraftRecord, 'updatedAt' | 'publishedAt'> {
  return {
    key: def.key,
    label: def.label,
    description: def.description,
    zone: def.zone,
    sortOrder: def.defaultSortOrder,
    isEnabled: true,
    status: 'published',
    hasUnpublishedChanges: false,
    draft: structuredClone(def.defaultContent),
  };
}
