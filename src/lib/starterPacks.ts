export interface StarterPack {
  id: string;
  name: string;
  description: string;
  platform: "instagram" | "tiktok" | "linkedin" | "email" | "whatsapp";
  icp: string;
  hashtags: string;
  day1_template: string;
  day3_template: string;
  day7_template: string;
  daily_limit_suggestion: number;
}

export const STARTER_PACKS: StarterPack[] = [
  {
    id: "instagram-social-seller",
    name: "Instagram Social Seller Acquisition",
    description: "Target small businesses selling on Instagram via DMs. Perfect for tools like Storvo that help sellers manage orders and payments.",
    platform: "instagram",
    icp: "Instagram accounts actively posting product photos and using DMs to take orders. Follower range 500 to 50k. Posts frequently with product content. Uses captions like 'DM to order', 'Pay via transfer', or 'Available in Lagos'. Active sellers, not just content creators.",
    hashtags: "#instagramseller #shopfromme #smallbusinessowner #dmtoorder #nigerianfashion #instagrambusiness #selloninstagram #madeinnaija #buyfromme #onlinebusiness",
    day1_template: `Hi {{sender_name}} here from {{brand_name}} 👋

I noticed you're running a busy shop right here on Instagram — the products look great!

I wanted to reach out because {{offer}}.

A lot of sellers like you are using it to manage orders faster and never miss a DM.

Worth a quick look? Here's the link: {{url}}

No pressure at all, just thought it might help!`,
    day3_template: `Hey, it's {{sender_name}} again from {{brand_name}}!

Just following up on my message from a few days ago. I know things get busy when you're running a shop.

{{offer}} — and it takes less than 5 minutes to set up.

Here's the link if you want to try it: {{url}}

Happy to answer any questions!`,
    day7_template: `Hi! Last message from me — I promise 😊

If you ever want to make managing your Instagram shop a bit easier, {{brand_name}} is here.

{{offer}}

Link: {{url}}

All the best with the business!
— {{sender_name}}`,
    daily_limit_suggestion: 50,
  },
  {
    id: "linkedin-professional",
    name: "LinkedIn Professional Outreach",
    description: "Reach managers, directors, and HR decision-makers at mid-size companies. Ideal for B2B tools like ZebraLink.",
    platform: "linkedin",
    icp: "Professionals with job titles including Manager, Director, Head of, or HR at companies with 10 or more employees. Must have a complete LinkedIn profile with a profile photo. Based in Nigeria or other target markets. Active on LinkedIn in the past 30 days. Decision-makers or budget holders for business tools.",
    hashtags: "Operations Manager Lagos, HR Director Abuja, Business Development Nigeria, Corporate Procurement, Chief Operating Officer Nigeria",
    day1_template: `Hi {{sender_name}} from {{brand_name}}.

I came across your profile and thought you might find this useful for your team.

{{offer}}

We've been helping operations and HR teams save significant time on [relevant task]. Happy to share more details if you'd like.

Would it be worth a quick 10-minute chat?

Best,
{{sender_name}}
{{brand_name}} — {{url}}`,
    day3_template: `Hi again,

Just following up on my previous message in case it got buried.

{{offer}} — specifically designed for teams like yours.

If you're open to it, I'd love to show you how it works. Takes less than 10 minutes.

Best regards,
{{sender_name}}
{{url}}`,
    day7_template: `Hi,

One final follow-up from me at {{brand_name}}.

If the timing isn't right now, no worries at all. I'll leave you with this:

{{offer}}

You can explore it at your own pace here: {{url}}

Feel free to reach out whenever the time is right.

Best,
{{sender_name}}`,
    daily_limit_suggestion: 30,
  },
  {
    id: "cold-email-b2b",
    name: "Cold Email B2B",
    description: "Formal email outreach to corporate decision makers. Short, value-first, direct.",
    platform: "email",
    icp: "Corporate email addresses at companies with 20 or more employees. Industry-specific decision makers — CEOs, COOs, Procurement Managers, Finance Directors. Company has an active website. Based in target market. Not a freelancer or one-person operation.",
    hashtags: "B2B, corporate, decision-maker, procurement, enterprise, SME, operations",
    day1_template: `Subject: Quick question for {{brand_name}}

Hi there,

I'll keep this short.

{{offer}}

We work with teams across [industry] who were struggling with [problem] — and we helped them [result].

Would it make sense to connect for a 15-minute call this week?

Best regards,
{{sender_name}}
{{brand_name}}
{{url}}`,
    day3_template: `Subject: Re: Quick question for {{brand_name}}

Hi,

Just bumping this up in case my first email got lost.

{{offer}}

I genuinely think this could save your team time and money. Happy to walk you through it with no obligation.

Let me know if you'd like to connect?

{{sender_name}}
{{url}}`,
    day7_template: `Subject: Last email from me — {{brand_name}}

Hi,

This will be my last email so I don't clog up your inbox.

If the timing isn't right, I completely understand. But if you ever want to explore how {{brand_name}} can help — {{offer}} — we're here.

You can learn more at: {{url}}

All the best,
{{sender_name}}`,
    daily_limit_suggestion: 200,
  },
  {
    id: "student-youth",
    name: "Student and Youth Acquisition",
    description: "Reach NYSC members, university students, and young professionals. Great for consumer apps like Savvi.",
    platform: "whatsapp",
    icp: "University students, fresh graduates, and NYSC corps members aged 18 to 28. Active on WhatsApp and Instagram. May have .edu email addresses. Interested in financial tools, productivity apps, or career development. Connected to campus communities or NYSC batch groups.",
    hashtags: "NYSC, university students, campus, fresh graduate, corper, youth, student union, undergraduate",
    day1_template: `Hi! 👋

I'm {{sender_name}} from {{brand_name}}.

{{offer}}

A lot of students and corps members are using it to [benefit]. It's completely free to start and takes 2 minutes to set up.

Check it out here: {{url}}

Let me know if you have any questions!`,
    day3_template: `Hey! Just checking back in 😊

In case you missed my last message — {{brand_name}} is designed for people like you.

{{offer}}

Takes literally 2 minutes to get started and it's free. Many of your fellow corps members are already on it.

{{url}}

Would love to have you try it!`,
    day7_template: `Hi! Last message from me, I promise 🙏

If you ever want to try {{brand_name}} — {{offer}} — here's the link:

{{url}}

All the best with [NYSC/uni]!
— {{sender_name}}`,
    daily_limit_suggestion: 100,
  },
  {
    id: "whatsapp-warm",
    name: "WhatsApp Warm Outreach",
    description: "Personal, conversational outreach to warm audiences — existing contacts, event attendees, or people who have engaged with your content.",
    platform: "whatsapp",
    icp: "People who already know your brand or have engaged with your content. Event attendees, past customers, referrals, people who liked or commented on your posts, or people in your personal network. Warm leads — they already trust you or have heard of you.",
    hashtags: "warm outreach, referral, existing audience, community, event attendees",
    day1_template: `Hi {{sender_name}} here! 👋

Hope you're doing well. I'm reaching out because {{offer}}.

Given what you've been up to, I thought this might be really useful for you.

It's quick to set up and I'd love for you to be one of our first users: {{url}}

Let me know what you think!`,
    day3_template: `Hey! Just wanted to follow up on my last message.

Did you get a chance to check out {{brand_name}}? {{offer}}

If you have any questions or want me to walk you through it personally, just say the word.

{{url}}`,
    day7_template: `Hi! One last nudge from me 😊

{{brand_name}} — {{offer}}

Link: {{url}}

No pressure at all. Just wanted to make sure you had the info. Hope to see you on the inside!
— {{sender_name}}`,
    daily_limit_suggestion: 80,
  },
  {
    id: "tiktok-creator",
    name: "TikTok Creator Outreach",
    description: "Reach TikTok content creators and sellers with 1k-100k followers who are monetising their content or running a shop.",
    platform: "tiktok",
    icp: "TikTok accounts with 1,000 to 100,000 followers who post product content, sell via TikTok Shop, or run a small business. Uses hashtags like #tiktokmademebuyit or #tiktokshop. Posts at least 3 times per week. Nigeria-based or targeting Nigerian market. Not a pure entertainment creator.",
    hashtags: "#tiktokmademebuyit #tiktokshop #smallbusiness #nigeriantiktok #tiktoknaija #shopnow #productreview #nigeriansmallbusiness",
    day1_template: `Hey! {{sender_name}} from {{brand_name}} here 👋

Your content is amazing — the product videos really stand out!

I wanted to reach out because {{offer}}.

A lot of TikTok sellers are using it to manage more orders without the chaos. Might be worth checking out:

{{url}}

Keep up the great content! 🔥`,
    day3_template: `Hey again! Just following up from my message earlier this week.

{{offer}} — and it's built specifically for creators who sell.

Lots of TikTok shop sellers are already using {{brand_name}} to handle the order side of things smoothly.

Would love for you to give it a try: {{url}}`,
    day7_template: `Hi! Last message from {{brand_name}} — promise 😊

If you ever want to make the selling side of your TikTok easier, here's the link:

{{url}}

{{offer}}

Keep crushing it!
— {{sender_name}}`,
    daily_limit_suggestion: 30,
  },
];

export const PLATFORM_EMOJI: Record<string, string> = {
  instagram: "📸",
  tiktok: "🎵",
  linkedin: "💼",
  email: "✉️",
  whatsapp: "💬",
};

export const PLATFORM_LABEL: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  email: "Email",
  whatsapp: "WhatsApp",
};

export function applyTokens(
  template: string,
  tokens: { brand_name: string; offer: string; url: string; sender_name: string }
): string {
  return template
    .replace(/\{\{brand_name\}\}/g, tokens.brand_name || "{{brand_name}}")
    .replace(/\{\{offer\}\}/g, tokens.offer || "{{offer}}")
    .replace(/\{\{url\}\}/g, tokens.url || "{{url}}")
    .replace(/\{\{sender_name\}\}/g, tokens.sender_name || "{{sender_name}}");
}
