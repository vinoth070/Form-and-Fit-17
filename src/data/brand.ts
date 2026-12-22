export interface BrandInfo {
  name: string;
  descriptor: string;
  tagline: string;
  logoUrl: string;
  storeExteriorUrl: string;
  rating: string;
  reviewCount: number;
  address: string;
  secondaryLocation: string;
  phoneDisplay: string;
  phoneHref: string;
  whatsappUrl: string;
  whatsappGroupUrl: string;
  instagramUrl: string;
  mapsUrl: string;
  hoursLabel: string;
  hoursNote: string;
  services: string;
  inStorePayments: string;
}

export const BRAND: BrandInfo = {
  name: 'FORM & FIT',
  descriptor: "MEN'S WEAR",
  tagline: 'PERFECT STYLE FOR EVERY MAN',
  logoUrl: '/assets/aistudio/logo_53114909.jpeg',
  storeExteriorUrl: '/assets/aistudio/unnamed_f5b1c8a9.jpg',
  rating: '4.7',
  reviewCount: 18,
  address:
    '39CC+CV2, Dharapuram Main Road, L S G Nagar, K Chettipalayam, Tiruppur, Tamil Nadu – 641604, India',
  secondaryLocation: 'Located in AVM Studio & Video',
  phoneDisplay: '073588 02188',
  phoneHref: 'tel:+917358802188',
  whatsappUrl: 'https://wa.me/917358802188',
  whatsappGroupUrl: 'https://chat.whatsapp.com/FwOo0pi1M632VKgQOSlKTf?mode=gi_t',
  instagramUrl: 'https://www.instagram.com/form_and__fit?bqrl=c2ZocnNiOWx6dmgw',
  mapsUrl: 'https://maps.app.goo.gl/UVxwV2DiFdWT6BrF9',
  hoursLabel: '10:00 AM – 10:30 PM',
  hoursNote: 'Hours may differ on holidays.',
  services: "On-site services · Men's clothing",
  inStorePayments: 'In-store payments accepted: credit cards, debit cards, and NFC mobile payments.',
};

export interface RunwayPiece {
  pinNumber: 1 | 2 | 3;
  name: string;
  category: string;
  description: string;
  image: string;
  thumbWidth: number;
  thumbHeight: number;
  isNew?: boolean;
  pinLeft: string;
  pinTop: string;
  lookName: string;
  lookNumber: string;
}

export interface RunwayLook {
  index: number;
  number: string;
  name: string;
  editorialNote: string;
  model640: string;
  model1080: string;
  alt: string;
  piecesLabel: string;
  pieces: RunwayPiece[];
}

export const RUNWAY_LOOKS: RunwayLook[] = [
  {
    index: 0,
    number: '01',
    name: 'The City Edit',
    editorialNote: 'A charcoal knit and easy denim.',
    model640: 'https://reel-ref-try-the-look.vercel.app/assets/model-1-640.webp',
    model1080: 'https://reel-ref-try-the-look.vercel.app/assets/original-look-1.webp',
    alt: 'The City Edit',
    piecesLabel: '3 pieces',
    pieces: [
      {
        pinNumber: 1,
        name: 'Low-Top Neutral Trainer',
        category: 'Footwear',
        description:
          'Clean tonal low-profile silhouette that anchors relaxed denim with balanced structure.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-tatum-5-orbit-copy.webp',
        thumbWidth: 400,
        thumbHeight: 400,
        pinLeft: '47%',
        pinTop: '27%',
        lookName: 'The City Edit',
        lookNumber: '01',
      },
      {
        pinNumber: 2,
        name: 'Essential Jersey Tee',
        category: 'Topwear',
        description:
          'Soft mid-weight base layer designed to sit smoothly beneath structured knitwear.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-tshirt.webp',
        thumbWidth: 400,
        thumbHeight: 563,
        pinLeft: '48%',
        pinTop: '58%',
        lookName: 'The City Edit',
        lookNumber: '01',
      },
      {
        pinNumber: 3,
        name: 'Relaxed Crew Sweatshirt',
        category: 'Layering',
        description:
          'Easy-drape crew neck finished with ribbed cuffs for effortless day-to-evening wear.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-sweatshirt.webp',
        thumbWidth: 400,
        thumbHeight: 581,
        pinLeft: '45%',
        pinTop: '96%',
        lookName: 'The City Edit',
        lookNumber: '01',
      },
    ],
  },
  {
    index: 1,
    number: '02',
    name: 'Gallery Opening',
    editorialNote: 'A clean white tee and relaxed denim.',
    model640: 'https://reel-ref-try-the-look.vercel.app/assets/model-5-640.webp',
    model1080: 'https://reel-ref-try-the-look.vercel.app/assets/original-look-5.webp',
    alt: 'Gallery Opening',
    piecesLabel: '3 pieces',
    pieces: [
      {
        pinNumber: 1,
        name: 'Court Contrast Sneaker',
        category: 'Footwear',
        description:
          'Crisp monochrome styling paired with subtle tonal detailing for gallery-ready contrast.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-tatum-5-orbit.webp',
        thumbWidth: 400,
        thumbHeight: 400,
        pinLeft: '50%',
        pinTop: '28%',
        lookName: 'Gallery Opening',
        lookNumber: '02',
      },
      {
        pinNumber: 2,
        name: 'Heavyweight Charcoal Hoodie',
        category: 'Layering',
        description:
          'Structured drop-shoulder outerwear layer crafted for relaxed volume over straight cuts.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-hoodie-black.webp',
        thumbWidth: 400,
        thumbHeight: 536,
        isNew: true,
        pinLeft: '48%',
        pinTop: '58%',
        lookName: 'Gallery Opening',
        lookNumber: '02',
      },
      {
        pinNumber: 3,
        name: 'Essential Jersey Tee',
        category: 'Topwear',
        description:
          'Clean everyday neckline proportioned for crisp solo styling or layered compositions.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-tshirt.webp',
        thumbWidth: 400,
        thumbHeight: 563,
        pinLeft: '45%',
        pinTop: '88%',
        lookName: 'Gallery Opening',
        lookNumber: '02',
      },
    ],
  },
  {
    index: 2,
    number: '03',
    name: 'Gallery Opening',
    editorialNote: 'Olive knitwear. A grounded palette.',
    model640: 'https://reel-ref-try-the-look.vercel.app/assets/model-4-640.webp',
    model1080: 'https://reel-ref-try-the-look.vercel.app/assets/original-look-4.webp',
    alt: 'Gallery Opening',
    piecesLabel: '3 pieces',
    pieces: [
      {
        pinNumber: 1,
        name: 'Deep Forest Sweatshirt',
        category: 'Layering',
        description:
          'Rich earth-toned knit piece that brings depth and warmth to wide-leg tailored trousers.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-sweatshirt-plus.webp',
        thumbWidth: 400,
        thumbHeight: 610,
        pinLeft: '50%',
        pinTop: '28%',
        lookName: 'Gallery Opening',
        lookNumber: '03',
      },
      {
        pinNumber: 2,
        name: 'Court Contrast Sneaker',
        category: 'Footwear',
        description:
          'Grounded architectural sole profile suited for pairing with relaxed earth-tone outfits.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-tatum-5-orbit.webp',
        thumbWidth: 400,
        thumbHeight: 400,
        isNew: true,
        pinLeft: '48%',
        pinTop: '58%',
        lookName: 'Gallery Opening',
        lookNumber: '03',
      },
      {
        pinNumber: 3,
        name: 'Essential Jersey Tee',
        category: 'Topwear',
        description:
          'Versatile inner layer cut with comfortable drape through the chest and hem.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-tshirt.webp',
        thumbWidth: 400,
        thumbHeight: 563,
        pinLeft: '45%',
        pinTop: '88%',
        lookName: 'Gallery Opening',
        lookNumber: '03',
      },
    ],
  },
  {
    index: 3,
    number: '04',
    name: 'Studio Day',
    editorialNote: 'Black, white and laid-back denim.',
    model640: 'https://reel-ref-try-the-look.vercel.app/assets/model-6-640.webp',
    model1080: 'https://reel-ref-try-the-look.vercel.app/assets/original-look-6.webp',
    alt: 'Studio Day',
    piecesLabel: '3 pieces',
    pieces: [
      {
        pinNumber: 1,
        name: 'Heavyweight Charcoal Hoodie',
        category: 'Layering',
        description:
          'Soft brushed interior and sculpted hood geometry for sharp monochrome layering.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-hoodie-black.webp',
        thumbWidth: 400,
        thumbHeight: 536,
        pinLeft: '50%',
        pinTop: '28%',
        lookName: 'Studio Day',
        lookNumber: '04',
      },
      {
        pinNumber: 2,
        name: 'Low-Top Neutral Trainer',
        category: 'Footwear',
        description:
          'Understated cream and charcoal tones that transition smoothly from studio to street.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-tatum-5-orbit-copy.webp',
        thumbWidth: 400,
        thumbHeight: 400,
        pinLeft: '48%',
        pinTop: '58%',
        lookName: 'Studio Day',
        lookNumber: '04',
      },
      {
        pinNumber: 3,
        name: 'Essential Jersey Tee',
        category: 'Topwear',
        description:
          'Minimal core jersey foundation that anchors black-and-denim silhouettes cleanly.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-tshirt.webp',
        thumbWidth: 400,
        thumbHeight: 563,
        pinLeft: '45%',
        pinTop: '88%',
        lookName: 'Studio Day',
        lookNumber: '04',
      },
    ],
  },
  {
    index: 4,
    number: '05',
    name: 'Studio Day',
    editorialNote: 'Burgundy layers. A tailored perspective.',
    model640: 'https://reel-ref-try-the-look.vercel.app/assets/model-3-640.webp',
    model1080: 'https://reel-ref-try-the-look.vercel.app/assets/original-look-3.webp',
    alt: 'Studio Day',
    piecesLabel: '3 pieces',
    pieces: [
      {
        pinNumber: 1,
        name: 'Relaxed Crew Sweatshirt',
        category: 'Layering',
        description:
          'Warm neutral crew profile built for effortless texture contrast over crisp tees.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-sweatshirt.webp',
        thumbWidth: 400,
        thumbHeight: 581,
        pinLeft: '50%',
        pinTop: '28%',
        lookName: 'Studio Day',
        lookNumber: '05',
      },
      {
        pinNumber: 2,
        name: 'Court Contrast Sneaker',
        category: 'Footwear',
        description:
          'Balanced classic profile that keeps rich burgundy and slate outfits feeling light.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-tatum-5-orbit.webp',
        thumbWidth: 400,
        thumbHeight: 400,
        pinLeft: '48%',
        pinTop: '58%',
        lookName: 'Studio Day',
        lookNumber: '05',
      },
      {
        pinNumber: 3,
        name: 'Essential Jersey Tee',
        category: 'Topwear',
        description:
          'Breathable base layer tailored for clean collar framing beneath knit crews.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-tshirt.webp',
        thumbWidth: 400,
        thumbHeight: 563,
        pinLeft: '45%',
        pinTop: '88%',
        lookName: 'Studio Day',
        lookNumber: '05',
      },
    ],
  },
  {
    index: 5,
    number: '06',
    name: 'Studio Day',
    editorialNote: 'A grey crew and your favourite denim.',
    model640: 'https://reel-ref-try-the-look.vercel.app/assets/model-2-640.webp',
    model1080: 'https://reel-ref-try-the-look.vercel.app/assets/original-look-2.webp',
    alt: 'Studio Day',
    piecesLabel: '3 pieces',
    pieces: [
      {
        pinNumber: 1,
        name: 'Heather Fleece Hoodie',
        category: 'Layering',
        description:
          'Refined athletic heather weight paired naturally with washed pale denim.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-hoodie.webp',
        thumbWidth: 400,
        thumbHeight: 555,
        pinLeft: '50%',
        pinTop: '28%',
        lookName: 'Studio Day',
        lookNumber: '06',
      },
      {
        pinNumber: 2,
        name: 'Obsidian Leather Low',
        category: 'Footwear',
        description:
          'Sleek dark upper with crisp white sole edge to frame wide-leg casual tailoring.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-air-jordan-12-retro-copy.webp',
        thumbWidth: 400,
        thumbHeight: 400,
        pinLeft: '48%',
        pinTop: '58%',
        lookName: 'Studio Day',
        lookNumber: '06',
      },
      {
        pinNumber: 3,
        name: 'Essential Jersey Tee',
        category: 'Topwear',
        description:
          'Timeless silhouette built as the quiet anchor of any smart-casual rotation.',
        image: 'https://reel-ref-try-the-look.vercel.app/assets/source-tshirt.webp',
        thumbWidth: 400,
        thumbHeight: 563,
        pinLeft: '45%',
        pinTop: '88%',
        lookName: 'Studio Day',
        lookNumber: '06',
      },
    ],
  },
];

export type DiscoveryCategory =
  | 'ALL LOOKS'
  | 'FORMAL WEAR'
  | 'CASUAL WEAR'
  | 'PARTY WEAR'
  | 'SHIRTS'
  | 'TROUSERS'
  | 'JEANS'
  | 'ETHNIC / TRADITIONAL WEAR'
  | 'TRENDING STYLES'
  | 'NEW ARRIVALS';

export const DISCOVERY_CATEGORIES: DiscoveryCategory[] = [
  'ALL LOOKS',
  'FORMAL WEAR',
  'CASUAL WEAR',
  'PARTY WEAR',
  'SHIRTS',
  'TROUSERS',
  'JEANS',
  'ETHNIC / TRADITIONAL WEAR',
  'TRENDING STYLES',
  'NEW ARRIVALS',
];

export interface CollectionImage {
  id: number;
  src: string;
  alt: string;
  label: string;
  categories: Exclude<DiscoveryCategory, 'ALL LOOKS'>[];
  fabricNote: string;
  aspect: 'portrait' | 'square' | 'tall';
}

export const COLLECTION_IMAGES: CollectionImage[] = [
  {
    id: 1,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.33_PM_cafaee01.jpeg',
    alt: 'White button-down shirt paired with olive drawstring trousers',
    label: 'Ivory Shirt & Olive Trousers',
    categories: ['CASUAL WEAR', 'SHIRTS', 'TROUSERS'],
    fabricNote: 'Crisp white weave balanced with earth-tone drawstring trousers.',
    aspect: 'portrait',
  },
  {
    id: 2,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.34_PM_0c099377.jpeg',
    alt: 'Black button-down shirt paired with sage green drawstring trousers',
    label: 'Obsidian Shirt & Sage Trousers',
    categories: ['CASUAL WEAR', 'SHIRTS', 'TROUSERS'],
    fabricNote: 'Relaxed black collar styled over muted sage utility pants.',
    aspect: 'square',
  },
  {
    id: 3,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.35_PM_436343d1.jpeg',
    alt: 'Espresso brown long-sleeve shirt paired with cream denim',
    label: 'Espresso Shirt & Cream Denim',
    categories: ['CASUAL WEAR', 'SHIRTS', 'JEANS'],
    fabricNote: 'Deep chocolate tone paired with warm off-white denim.',
    aspect: 'portrait',
  },
  {
    id: 4,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.35_PM__1__2e707c63.jpeg',
    alt: 'Deep navy long-sleeve shirt paired with cream denim',
    label: 'Midnight Navy & Cream Denim',
    categories: ['CASUAL WEAR', 'SHIRTS', 'JEANS'],
    fabricNote: 'Dark structured button-down contrasted with clean ivory denim.',
    aspect: 'tall',
  },
  {
    id: 5,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.36_PM_2225b1f3.jpeg',
    alt: 'Pleated tailored trousers in brown, cream, and dark charcoal',
    label: 'Pleated Trousers Trio',
    categories: ['FORMAL WEAR', 'TROUSERS'],
    fabricNote: 'Front-pleated tailored silhouettes across warm earth and ivory neutrals.',
    aspect: 'square',
  },
  {
    id: 6,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.37_PM_0fbcb83e.jpeg',
    alt: 'Maroon floral-embroidered shirt paired with beige drawstring trousers',
    label: 'Wine Embroidered Set',
    categories: ['PARTY WEAR', 'SHIRTS', 'TROUSERS'],
    fabricNote: 'Delicate botanical chest embroidery on rich maroon with sand trousers.',
    aspect: 'portrait',
  },
  {
    id: 7,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.38_PM_35d82df6.jpeg',
    alt: 'Striped script graphic shirt paired with mid-wash blue denim',
    label: 'Striped Edit & Blue Denim',
    categories: ['CASUAL WEAR', 'SHIRTS', 'JEANS'],
    fabricNote: 'Vertical pinstriped statement shirt over classic washed denim.',
    aspect: 'portrait',
  },
  {
    id: 8,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.38_PM__1__3d37e99f.jpeg',
    alt: 'Light blue windowpane check shirt paired with ivory denim',
    label: 'Sky Check & Ivory Denim',
    categories: ['CASUAL WEAR', 'SHIRTS', 'JEANS'],
    fabricNote: 'Soft woven blue-and-cream check paired with bright off-white bottoms.',
    aspect: 'tall',
  },
  {
    id: 9,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.39_PM_6450f960.jpeg',
    alt: 'Ivory and navy botanical scenic printed long-sleeve shirt',
    label: 'Indigo Scenic Print Shirt',
    categories: ['PARTY WEAR', 'SHIRTS', 'NEW ARRIVALS'],
    fabricNote: 'All-over indigo illustration finished with a geometric border hem.',
    aspect: 'square',
  },
  {
    id: 10,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.40_PM_d3f931b9.jpeg',
    alt: 'Half-zip collared sweatshirts in red, black, and white',
    label: 'Motorsport Half-Zip Trio',
    categories: ['CASUAL WEAR', 'TRENDING STYLES', 'NEW ARRIVALS'],
    fabricNote: 'Structured zip-collar pullovers shown in crimson, black, and ivory.',
    aspect: 'portrait',
  },
  {
    id: 11,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.41_PM_6321af82.jpeg',
    alt: 'Black paisley border shirt paired with white tailored trousers and black boots',
    label: 'Noir Paisley Evening Edit',
    categories: ['FORMAL WEAR', 'PARTY WEAR', 'SHIRTS', 'TROUSERS', 'TRENDING STYLES', 'NEW ARRIVALS'],
    fabricNote: 'Botanical border detail balanced with crisp white side-adjuster trousers.',
    aspect: 'square',
  },
  {
    id: 12,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.41_PM__1__36323060.jpeg',
    alt: 'Dark brown button-down shirt paired with white and gold-border veshti',
    label: 'Festive Brown & Gold Veshti',
    categories: ['SHIRTS', 'ETHNIC / TRADITIONAL WEAR', 'NEW ARRIVALS'],
    fabricNote: 'Rich espresso shirt styled with a traditional gold-bordered white veshti.',
    aspect: 'portrait',
  },
  {
    id: 13,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.42_PM_cf73ee87.jpeg',
    alt: 'Black shirt with gold ginkgo leaf print, beige tailored trousers, and loafers',
    label: 'Gold Ginkgo Evening Look',
    categories: ['FORMAL WEAR', 'PARTY WEAR', 'SHIRTS', 'TROUSERS', 'TRENDING STYLES', 'NEW ARRIVALS'],
    fabricNote: 'Metallic gold motif over matte black paired with sand tailored trousers.',
    aspect: 'tall',
  },
  {
    id: 14,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.43_PM_add45656.jpeg',
    alt: 'Black corduroy textured shirt paired with white drawstring trousers',
    label: 'Corduroy Noir & White',
    categories: ['CASUAL WEAR', 'SHIRTS', 'TROUSERS', 'NEW ARRIVALS'],
    fabricNote: 'Fine-ribbed dark texture contrasting softly with pure white trousers.',
    aspect: 'portrait',
  },
  {
    id: 15,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.44_PM_82ee75e7.jpeg',
    alt: 'Earth-tone abstract marble printed shirt with white pleated trousers and black boots',
    label: 'Marble Earth & Ivory Set',
    categories: ['FORMAL WEAR', 'PARTY WEAR', 'SHIRTS', 'TROUSERS', 'TRENDING STYLES', 'NEW ARRIVALS'],
    fabricNote: 'Fluid bronze-and-onyx pattern grounded by crisp wide pleated trousers.',
    aspect: 'square',
  },
  {
    id: 16,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.44_PM__1__5cae2024.jpeg',
    alt: 'Royal blue button-down shirt paired with ivory denim',
    label: 'Cobalt Shirt & Ivory Denim',
    categories: ['CASUAL WEAR', 'SHIRTS', 'JEANS', 'NEW ARRIVALS'],
    fabricNote: 'Sharp royal-blue oxford paired with clean off-white five-pocket denim.',
    aspect: 'portrait',
  },
  {
    id: 17,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.45_PM_bd8c47c7.jpeg',
    alt: 'Deep burgundy button-down shirt paired with off-white drawstring trousers',
    label: 'Burgundy & Chalk Trousers',
    categories: ['CASUAL WEAR', 'SHIRTS', 'TROUSERS', 'NEW ARRIVALS'],
    fabricNote: 'Saturated oxblood collar paired effortlessly with light linen-weave pants.',
    aspect: 'square',
  },
  {
    id: 18,
    src: '/assets/aistudio/WhatsApp_Image_2026-12-22_at_12.45.46_PM_b27b18dc.jpeg',
    alt: 'Classic black button-down shirt paired with white drawstring trousers',
    label: 'Monochrome Black & White',
    categories: ['CASUAL WEAR', 'SHIRTS', 'TROUSERS', 'NEW ARRIVALS'],
    fabricNote: 'Timeless black-and-white contrast tailored for sharp everyday poise.',
    aspect: 'portrait',
  },
];

export interface EditorialStory {
  id: string;
  chapter: string;
  title: string;
  excerpt: string;
  imageId: number;
  tag: string;
}

export const EDITORIAL_STORIES: EditorialStory[] = [
  {
    id: 'evening-contrast',
    chapter: 'Story 01',
    title: 'After-Hours Gold & Obsidian',
    excerpt:
      'Matte black shirts illuminated with delicate gold leaf and paisley border work prove restraint still commands the room when paired with light tailored trousers.',
    imageId: 13,
    tag: 'Evening Edit',
  },
  {
    id: 'festive-heritage',
    chapter: 'Story 02',
    title: 'Rooted in Tiruppur Tradition',
    excerpt:
      'Deep espresso weaves bring a contemporary silhouette to the classic gold-bordered white veshti — balanced for family celebrations and festive mornings.',
    imageId: 12,
    tag: 'Festive Dressing',
  },
  {
    id: 'monochrome-precision',
    chapter: 'Story 03',
    title: 'Sharp Light, Grounded Neutrals',
    excerpt:
      'From crisp ivory denim to front-pleated sand and chocolate trousers, light bottoms anchor bold button-downs into effortless warm-weather pairings.',
    imageId: 5,
    tag: 'Tailoring Study',
  },
];

export interface FeaturedCollectionCard {
  id: string;
  title: string;
  subtitle: string;
  imageId: number;
  category: Exclude<DiscoveryCategory, 'ALL LOOKS'>;
}

export const FEATURED_COLLECTIONS: FeaturedCollectionCard[] = [
  {
    id: 'evening-prints',
    title: 'Party & Evening',
    subtitle: 'Botanical, paisley, and metallic accents',
    imageId: 11,
    category: 'PARTY WEAR',
  },
  {
    id: 'classic-solids',
    title: 'Casual Essentials',
    subtitle: 'Sharp button-downs in monochrome and earth tones',
    imageId: 18,
    category: 'CASUAL WEAR',
  },
  {
    id: 'tailored-bottoms',
    title: 'Tailored Trousers',
    subtitle: 'Structured warm-neutral foundations',
    imageId: 5,
    category: 'TROUSERS',
  },
  {
    id: 'festive-casual',
    title: 'Ethnic & Festive',
    subtitle: 'Traditional gold-bordered veshti pairing',
    imageId: 12,
    category: 'ETHNIC / TRADITIONAL WEAR',
  },
];

export interface AccessoryItem {
  id: string;
  category: string;
  title: string;
  note: string;
  image: string;
}

export const ACCESSORIES_INSPIRATION: AccessoryItem[] = [
  {
    id: 'belts',
    category: 'Leather Finishing',
    title: 'Belts',
    note: 'Full-grain textures paired with brushed champagne hardware.',
    image: '/src/assets/images/accessory_leather_belt_1797924026688.jpg',
  },
  {
    id: 'wallets',
    category: 'Everyday Carry',
    title: 'Wallets',
    note: 'Refined slim silhouettes crafted for clean pocket lines.',
    image: '/src/assets/images/accessory_leather_wallet_1797924026923.jpg',
  },
  {
    id: 'caps',
    category: 'Headwear',
    title: 'Caps',
    note: 'Structured tonal cotton profiles for relaxed weekend looks.',
    image: '/src/assets/images/accessory_minimal_cap_1797924027237.jpg',
  },
  {
    id: 'sunglasses',
    category: 'Eyewear',
    title: 'Sunglasses',
    note: 'Dark acetate frames with understated metallic hinges.',
    image: '/src/assets/images/accessory_sunglasses_1797924026893.jpg',
  },
  {
    id: 'fragrance',
    category: 'Signature Scent',
    title: 'Perfumes',
    note: 'Deep woody and warm amber notes for evening presence.',
    image: '/src/assets/images/accessory_perfume_bottle_1797924027450.jpg',
  },
];

export const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
