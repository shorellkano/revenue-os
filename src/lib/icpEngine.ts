/**
 * OpsHelm OS — Rule-based ICP (Ideal Customer Profile) Engine
 * Analyses a product description and returns a structured ICP for Instagram/TikTok outreach.
 */

export interface ICPSuggestion {
  audience: string;
  audienceSize: string;
  bioSignals: string[];
  hashtags: string[];
  accountTypes: string[];
  contentThemes: string[];
  qualifyingQuestions: string[];
  avoid: string[];
  dailySearchTip: string;
}

// ── Keyword pattern groups ───────────────────────────────────────────────────

const PATTERNS: Array<{
  keywords: string[];
  icp: ICPSuggestion;
}> = [
  // Social Commerce / Shoppable stores
  {
    keywords: [
      "shoppable", "shop", "sell", "seller", "store", "product", "orders",
      "dm to order", "buy", "instagram shop", "tiktok shop", "commerce",
      "handmade", "local brand", "inventory",
    ],
    icp: {
      audience: "Small business owners and individual sellers who sell products through Instagram or TikTok DMs and posts — typically 500 to 50k followers, selling handmade goods, fashion, beauty, food, or local products.",
      audienceSize: "Estimated 2–5M accounts in English-speaking + Nigerian + Kenyan markets",
      bioSignals: [
        '"DM to order"',
        '"Link in bio"',
        '"Shop now"',
        '"Available for delivery"',
        '"WhatsApp to order"',
        '"Handmade"',
        '"100% original"',
        '"Free delivery"',
        '"Order via DM"',
        '"New arrivals"',
      ],
      hashtags: [
        "#instagramseller",
        "#smallbusinessowner",
        "#shopsmall",
        "#dmtoorder",
        "#handmadewithlove",
        "#onlinebusiness",
        "#tiktokshop",
        "#makemoney",
        "#businessowner",
        "#africanfashion",
        "#lagosbusiness",
        "#nigeriansmallbusiness",
      ],
      accountTypes: [
        "Accounts posting product flat-lays or unboxing videos",
        "Sellers with price lists in their captions",
        "Accounts with 'DM for price' in posts",
        "Food vendors posting daily menu updates",
        "Fashion accounts showing new arrivals",
        "Beauty sellers posting tutorials of their own products",
      ],
      contentThemes: [
        "Product showcases and new arrivals",
        "Customer testimonials and reviews",
        "Behind-the-scenes packaging and making",
        "Pricing announcements",
        "Flash sales and promos",
      ],
      qualifyingQuestions: [
        "Do they post products consistently (3+ times/week)?",
        "Do they have active comments asking 'how to order'?",
        "Do they have 500–100k followers (not too big, not too small)?",
        "Is their account clearly business-focused, not personal?",
      ],
      avoid: [
        "Pure lifestyle/personal accounts with no products",
        "Large brands (10k+ already have e-commerce solutions)",
        "Accounts with less than 3 months of activity",
        "Pure affiliate marketers (they don't own inventory)",
      ],
      dailySearchTip:
        'Search hashtag "#dmtoorder" → sort by Recent → open every account that has posted in the last 7 days → check bio for seller signals → Quick Add to OpsHelm.',
    },
  },

  // SaaS / Productivity tools
  {
    keywords: [
      "software", "saas", "tool", "platform", "app", "productivity",
      "automation", "workflow", "dashboard", "api", "integration", "b2b",
      "team", "startup", "management", "crm", "analytics", "data",
    ],
    icp: {
      audience: "Founders, operations managers, and team leads at early-stage startups or growing SMEs who manage teams or processes manually and are actively looking to scale.",
      audienceSize: "Estimated 500k–2M accounts of startup founders on LinkedIn/Instagram",
      bioSignals: [
        '"Founder"',
        '"Co-founder"',
        '"CEO"',
        '"Head of Operations"',
        '"Building"',
        '"Scaling"',
        '"#buildinpublic"',
        '"Startup"',
        '"Series A/B"',
        '"We help teams"',
      ],
      hashtags: [
        "#founder",
        "#startuplife",
        "#buildinpublic",
        "#entrepreneurship",
        "#startupfounder",
        "#productivityhacks",
        "#remotework",
        "#saasstartup",
        "#growthhacking",
        "#b2bsales",
      ],
      accountTypes: [
        "Founders posting about their building journey",
        "Operations leads sharing process tips",
        "Team managers posting about productivity challenges",
        "Startup accounts sharing milestones",
        "Entrepreneurs posting about scaling problems",
      ],
      contentThemes: [
        "Team and culture building",
        "Lessons from growing a business",
        "Product launches and milestones",
        "Hiring and operations",
        "Productivity and tools they use",
      ],
      qualifyingQuestions: [
        "Do they mention team or operations challenges?",
        "Are they in a growth phase (posting about hiring, scaling)?",
        "Do they talk about tools, processes, or inefficiencies?",
        "Do they have 5–200 employees (not solo, not enterprise)?",
      ],
      avoid: [
        "Solo lifestyle influencers not running a real business",
        "Enterprise companies (50k+ followers, corporate feel)",
        "Accounts that haven't posted in 30+ days",
        "People posting generic motivational quotes only",
      ],
      dailySearchTip:
        'Search "#buildinpublic" or "#startupfounder" on LinkedIn → filter last 7 days → look for people describing team/process pain points → Quick Add to OpsHelm.',
    },
  },

  // Creator / Content tools
  {
    keywords: [
      "creator", "content", "video", "youtube", "podcast", "newsletter",
      "audience", "followers", "growth", "monetize", "influencer", "media",
      "brand deal", "ugc",
    ],
    icp: {
      audience: "Mid-tier content creators (5k–500k followers) on Instagram or TikTok who are actively growing their audience and looking to monetise or scale their content output.",
      audienceSize: "Estimated 10M+ mid-tier creators globally, 500k+ in Africa/MENA",
      bioSignals: [
        '"Content creator"',
        '"UGC creator"',
        '"Business enquiries: [email]"',
        '"Collab/PR"',
        '"For sponsorships"',
        '"YouTube"',
        '"Podcast"',
        '"Media"',
        '"Storyteller"',
      ],
      hashtags: [
        "#contentcreator",
        "#ugccreator",
        "#creatorsofinstagram",
        "#tiktokcreator",
        "#influencer",
        "#contentcreation",
        "#creatoreconomy",
        "#brandambassador",
        "#digitalcreator",
      ],
      accountTypes: [
        "Creators posting consistently (daily or 3+ per week)",
        "Accounts with media kit or business inquiry link in bio",
        "Creators who review products or do brand collabs",
        "Educational creators in your product's niche",
        "Accounts with high engagement relative to follower count",
      ],
      contentThemes: [
        "Tutorials and how-to content",
        "Day-in-the-life vlogs",
        "Product reviews and unboxings",
        "Behind-the-scenes of creating content",
        "Collaboration announcements",
      ],
      qualifyingQuestions: [
        "Do they post consistently (3+ times/week)?",
        "Do they have a business email or media kit mention?",
        "Is their engagement rate above 3%?",
        "Are they in a niche that matches your product?",
      ],
      avoid: [
        "Mega-influencers (1M+ followers) — too expensive to convert",
        "Accounts with suspicious follower-to-engagement ratio",
        "Creators who have never done brand deals",
        "Accounts focused only on personal life, not content business",
      ],
      dailySearchTip:
        'Search "#ugccreator" or "#contentcreator" + your niche keyword (e.g. "#ugccreatorfashion") → filter by Recent → look for bio business signals → Quick Add.',
    },
  },

  // Fintech / Payments
  {
    keywords: [
      "payment", "money", "finance", "banking", "wallet", "transfer",
      "remittance", "fintech", "invoice", "payroll", "expense", "accounting",
    ],
    icp: {
      audience: "SME owners, freelancers, and remote workers who handle payments, invoicing, or payroll manually and are frustrated by international transfers, delays, or banking fees.",
      audienceSize: "Estimated 20M+ SME owners and freelancers in Africa and diaspora markets",
      bioSignals: [
        '"Freelancer"',
        '"Remote worker"',
        '"Digital nomad"',
        '"Business owner"',
        '"Consultant"',
        '"Available for hire"',
        '"International clients"',
        '"Invoice via [platform]"',
      ],
      hashtags: [
        "#freelancer",
        "#remotework",
        "#digitalnomad",
        "#africanfreelancer",
        "#nigerianfreelancer",
        "#businessowner",
        "#paymentproblems",
        "#onlineearning",
        "#workfromanywhere",
      ],
      accountTypes: [
        "Freelancers posting about their work and clients",
        "SME owners posting about business operations",
        "Remote workers sharing their lifestyle",
        "Tech professionals working internationally",
        "Consultants and coaches billing clients",
      ],
      contentThemes: [
        "Remote work setup and tools",
        "Freelancing tips and client stories",
        "Earning in foreign currency",
        "Business operations and challenges",
        "Financial independence and goals",
      ],
      qualifyingQuestions: [
        "Do they mention international clients or cross-border work?",
        "Do they post about payment challenges or tools?",
        "Are they clearly running a business or freelancing?",
        "Do they have 6+ months of consistent business-related content?",
      ],
      avoid: [
        "Pure finance influencers teaching investment (not your ICP)",
        "Crypto traders and speculators",
        "Corporate employees who don't control their own payments",
        "Accounts with no business context",
      ],
      dailySearchTip:
        'Search "#africanfreelancer" or "#nigerianfreelancer" on Instagram → look for people posting about getting paid or international clients → Quick Add.',
    },
  },

  // Health / Wellness
  {
    keywords: [
      "health", "wellness", "fitness", "nutrition", "diet", "gym", "workout",
      "supplement", "weight loss", "mental health", "therapy", "coach",
    ],
    icp: {
      audience: "Health-conscious individuals (25–45), fitness coaches, nutritionists, and wellness entrepreneurs who have an active online presence and are building a health-related business or following.",
      audienceSize: "Estimated 50M+ health & wellness accounts globally",
      bioSignals: [
        '"Fitness coach"',
        '"Certified nutritionist"',
        '"Health coach"',
        '"Transformation"',
        '"DM to start your journey"',
        '"Online coaching available"',
        '"Book a session"',
        '"Wellness"',
      ],
      hashtags: [
        "#fitnesscoach",
        "#healthcoach",
        "#nutritionist",
        "#weightlossjourney",
        "#gymlife",
        "#healthylifestyle",
        "#wellnesscoach",
        "#onlinecoaching",
        "#fitnessmotivation",
      ],
      accountTypes: [
        "Coaches actively recruiting clients via DM",
        "Accounts with transformation before/after posts",
        "Wellness professionals with booking links",
        "Fitness creators showing workout routines",
        "Nutrition accounts posting meal plans",
      ],
      contentThemes: [
        "Workout routines and tips",
        "Meal prep and nutrition",
        "Client transformations",
        "Mindset and motivation",
        "Product recommendations and supplements",
      ],
      qualifyingQuestions: [
        "Are they actively looking for clients (DM to start)?",
        "Do they post consistently about health topics?",
        "Do they have a booking link or service offering?",
        "Are they in a coaching/service business, not just a personal journey?",
      ],
      avoid: [
        "Pure personal fitness journey accounts (not business-focused)",
        "Large supplement brands (enterprise)",
        "Inactive accounts or very low engagement",
        "Medical professionals who can't endorse products",
      ],
      dailySearchTip:
        'Search "#onlinecoaching" or "#fitnesscoach" → filter by Recent → look for coaches with DM call-to-action → Quick Add to OpsHelm.',
    },
  },

  // Generic fallback
  {
    keywords: [],
    icp: {
      audience: "Business owners, entrepreneurs, or professionals in your target market who are actively posting about the problem your product solves.",
      audienceSize: "Varies by market — refine by adding more product details",
      bioSignals: [
        '"Business owner"',
        '"Entrepreneur"',
        '"Founder"',
        '"Available for work"',
        '"DM for enquiries"',
        '"Offering services"',
      ],
      hashtags: [
        "#smallbusiness",
        "#entrepreneur",
        "#businessowner",
        "#growthmindset",
        "#digitalmarketing",
        "#onlinebusiness",
      ],
      accountTypes: [
        "Accounts with a clear business purpose in their bio",
        "People posting consistently about work or business",
        "Professionals with a service or product offering",
      ],
      contentThemes: [
        "Business updates and wins",
        "Industry knowledge and tips",
        "Behind-the-scenes of their work",
        "Customer stories and results",
      ],
      qualifyingQuestions: [
        "Do they have a clear business or professional identity?",
        "Are they active (posting in the last 7 days)?",
        "Do they post content related to your product's problem space?",
        "Do they have real engagement (not just bot followers)?",
      ],
      avoid: [
        "Purely personal/lifestyle accounts",
        "Inactive accounts (no posts in 30+ days)",
        "Obvious spam or bot accounts",
        "Mega-influencers with no personal engagement",
      ],
      dailySearchTip:
        "Describe your product more specifically to get better hashtag and bio signal recommendations tailored to your exact ICP.",
    },
  },
];

// ── Types for website scraping ───────────────────────────────────────────────

export interface ScrapedWebsiteData {
  title: string;
  description: string;
  keywords: string;
  ogTitle: string;
  headings: string[];
  paras: string[];
  fullText: string;
}

// ── Tone & personality extraction ────────────────────────────────────────────

const TONE_SIGNALS: Record<string, string[]> = {
  premium:    ["premium", "luxury", "exclusive", "high-end", "bespoke", "curated"],
  affordable: ["affordable", "free", "cheap", "low-cost", "budget", "save money"],
  fast:       ["fast", "quick", "instant", "3 minutes", "in seconds", "immediately", "no-wait"],
  simple:     ["simple", "easy", "no-code", "no website", "no setup", "just tap", "just click"],
  powerful:   ["powerful", "enterprise", "advanced", "professional", "scalable", "robust"],
  community:  ["community", "together", "culture", "family", "tribe", "movement"],
};

function detectTone(text: string): string[] {
  const lower = text.toLowerCase();
  return Object.entries(TONE_SIGNALS)
    .filter(([, words]) => words.some((w) => lower.includes(w)))
    .map(([tone]) => tone);
}

function extractBrandName(scraped: ScrapedWebsiteData): string {
  const title = scraped.ogTitle || scraped.title || "";
  // Title often has "Brand Name - tagline" or "Brand Name | tagline"
  return title.split(/[-|–—]/)[0].trim() || "this brand";
}

function extractUSP(scraped: ScrapedWebsiteData): string {
  // Best USP candidates: meta description > first h1 > og:title
  if (scraped.description && scraped.description.length > 20) return scraped.description;
  if (scraped.headings.length > 0) return scraped.headings[0];
  return scraped.ogTitle || scraped.title || "";
}

// ── Core scoring function (shared between text + website) ────────────────────

function scoreAndMatch(lower: string): ICPSuggestion {
  const scored = PATTERNS.slice(0, -1).map((p) => ({
    icp: p.icp,
    score: p.keywords.filter((kw) => lower.includes(kw)).length,
  }));
  const best = scored.reduce((a, b) => (b.score > a.score ? b : a), scored[0]);
  return best.score >= 1 ? best.icp : PATTERNS[PATTERNS.length - 1].icp;
}

// ── Main functions ────────────────────────────────────────────────────────────

export function generateICP(productDescription: string): ICPSuggestion {
  return scoreAndMatch(productDescription.toLowerCase());
}

export function generateICPFromWebsite(scraped: ScrapedWebsiteData): ICPSuggestion {
  const lower = scraped.fullText.toLowerCase();
  const base   = scoreAndMatch(lower);
  const tones  = detectTone(scraped.fullText);
  const brand  = extractBrandName(scraped);
  const usp    = extractUSP(scraped);

  // Build a brand-aware audience line
  const toneDesc = tones.length
    ? `The brand positions itself as ${tones.join(" and ")}.`
    : "";

  const audience = usp
    ? `${base.audience} — specifically people who would respond to: "${usp.slice(0, 120)}${usp.length > 120 ? "…" : ""}". ${toneDesc}`
    : base.audience;

  // Personalise the daily search tip with the brand name
  const dailySearchTip = base.dailySearchTip.replace(
    /OpsHelm/g,
    brand !== "this brand" ? brand : "OpsHelm"
  );

  // Extract any niche keyword phrases from headings to add as extra hashtags
  const headingWords = scraped.headings
    .flatMap((h) => h.toLowerCase().split(/\s+/))
    .filter((w) => w.length > 5 && !/^(your|their|with|from|that|this|have|will|when|what|into|about|our|the|and|for|are|not|can|how|you|more|all|any|been|also|has|its|was|who|each|them|they|some|than)$/.test(w));

  const uniqueHeadingWords = [...new Set(headingWords)].slice(0, 3);
  const extraHashtags = uniqueHeadingWords.map((w) => `#${w.replace(/[^a-z0-9]/g, "")}`).filter((h) => h.length > 2);

  const hashtags = [...new Set([...extraHashtags, ...base.hashtags])].slice(0, 12);

  return {
    ...base,
    audience,
    hashtags,
    dailySearchTip,
  };
}

export function icpToIcpDefinitionText(icp: ICPSuggestion): string {
  return [
    `Target audience: ${icp.audience}`,
    ``,
    `Bio signals to look for: ${icp.bioSignals.slice(0, 5).join(", ")}`,
    ``,
    `Key hashtags to search: ${icp.hashtags.slice(0, 6).join(", ")}`,
    ``,
    `Qualifying check: ${icp.qualifyingQuestions[0]}`,
  ].join("\n");
}
