/* Fictional demo data. Every company, person, phone (555-01xx) and address (.example) is invented. */

const CLIENT = { name: 'Orchid & Ember Events', sender: 'Maya Laurent', role: 'Partnerships', phone: '604-555-0100', city: 'Vancouver, BC', email: 'maya@orchidandember.example' };

const SEGMENTS = { tech: 'Tech companies', legal: 'Law & finance', property: 'Property developers', health: 'Health & biotech', nonprofit: 'Nonprofits', creative: 'Creative agencies' };

const REGIONS = {
  metro: { label: 'Metro Vancouver', cities: ['Vancouver', 'Burnaby', 'Richmond', 'Surrey', 'North Vancouver'] },
  valley: { label: 'Fraser Valley', cities: ['Langley', 'Abbotsford', 'Chilliwack'] },
  sea: { label: 'Sea to Sky', cities: ['Squamish', 'Whistler'] },
};

const STAGES = { new: 'New', qualified: 'Qualified', researched: 'Researched', ready: 'Outreach ready', contacted: 'Contacted', responded: 'Responded', meeting: 'Meeting', won: 'Won', lost: 'Lost' };

// Chance of closing, by stage. Used only for the weighted forecast.
const ODDS = { contacted: 0.1, responded: 0.3, meeting: 0.5 };

const TIERS = {
  hot: { label: 'Hot', min: 75, hint: 'Contact this week' },
  warm: { label: 'Warm', min: 55, hint: 'Start a sequence' },
  nurture: { label: 'Nurture', min: 35, hint: 'Check back next quarter' },
  low: { label: 'Low', min: 0, hint: 'Not worth the time yet' },
};

/* name, staff, events a year, budget per event, caterer (0 none, 1 ad hoc, 2 under contract),
   signal type, signal ("I saw that X is ..."), days ago, decision maker, their role */
const SEED = {
  tech: [
    ['Quillbyte Software', 240, 6, 42000, 1, 'move', 'moving into a second floor downtown', 6, 'Priya Nandakumar', 'Head of People'],
    ['Tidewater Robotics', 130, 4, 28000, 0, 'fund', 'celebrating a new funding round', 11, 'Marcus Oyelaran', 'Chief of Staff'],
    ['Fernlight Analytics', 58, 3, 12000, 1, 'hire', 'hiring for twelve new roles', 19, 'Dana Whitlock', 'Office Manager'],
    ['Copperline Cloud', 95, 2, 15000, 2, 'launch', 'launching a new product this spring', 33, 'Elio Ferrante', 'Marketing Director'],
    ['Moss & Meridian Labs', 22, 1, 6000, 0, '', '', 0, 'Hana Sorensen', 'Co-founder'],
    ['Lanternfish Games', 160, 5, 35000, 0, 'launch', 'releasing its next title in March', 8, 'Theo Marchetti', 'Studio Director'],
    ['Pinwheel Payments', 88, 3, 18000, 1, 'hire', 'building out a new sales team', 21, 'Ingrid Falk', 'People Operations Lead'],
    ['Saltgrass Systems', 310, 6, 48000, 1, 'anniv', 'turning ten this year', 12, 'Ravi Chandrasekar', 'VP Operations'],
  ],
  legal: [
    ['Harrow & Finch LLP', 180, 7, 38000, 1, 'anniv', 'marking its 25th year in practice', 9, 'Celeste Harrow', 'Managing Partner'],
    ['Northgate Wealth Partners', 74, 5, 26000, 0, 'move', 'opening a new office in Burnaby', 13, 'Owen Tremblay', 'Client Experience Lead'],
    ['Bramwell Tax Group', 41, 2, 9000, 1, '', '', 0, 'Lucille Bramwell', 'Founder'],
    ['Stonebridge Advisory', 112, 4, 22000, 2, 'award', 'being named a top regional employer', 28, 'Femi Adeyemi', 'HR Director'],
    ['Alder Quay Notaries', 16, 1, 4000, 0, '', '', 0, 'Greta Lindqvist', 'Office Manager'],
    ['Kestrel Row Capital', 65, 6, 44000, 0, 'fund', 'closing its third fund', 7, 'Julian Vasko', 'Investor Relations'],
    ['Maplethorne Legal', 90, 3, 17000, 1, 'hire', 'welcoming eight new associates', 24, 'Simone Achterberg', 'Practice Manager'],
    ['Inlet & Oak Insurance', 140, 4, 21000, 1, 'move', 'relocating its head office', 16, 'Desmond Clarke', 'Operations Director'],
  ],
  property: [
    ['Cedarline Developments', 120, 8, 55000, 1, 'launch', 'opening a sales centre for a new tower', 4, 'Nadia Rousseau', 'VP Marketing'],
    ['Harbourstone Homes', 66, 5, 30000, 0, 'launch', 'releasing a new townhome community', 15, 'Colin Abernathy', 'Sales Director'],
    ['Westmere Property Co.', 48, 3, 14000, 1, 'award', 'winning a regional design award', 38, 'Yuki Tanabe', 'Marketing Manager'],
    ['Ironwood Commercial', 85, 4, 24000, 2, '', '', 0, 'Patrick Sloane', 'Leasing Director'],
    ['Glasshouse Living', 34, 4, 19000, 0, 'launch', 'previewing a rental building', 18, 'Amara Diallo', 'Brand Lead'],
    ['Skylark Residences', 72, 6, 46000, 0, 'launch', 'starting presales on two buildings', 5, 'Bianca Moretti', 'Marketing Director'],
    ['Foundry Lane Realty', 55, 5, 16000, 1, 'anniv', 'celebrating fifteen years', 27, 'Kwame Boateng', 'Managing Broker'],
    ['Beacon Terrace Group', 200, 5, 39000, 1, 'move', 'opening a new regional office', 10, 'Helena Strand', 'Director of Marketing'],
  ],
  health: [
    ['Verity Bioworks', 210, 5, 36000, 0, 'fund', 'expanding after a new investment', 10, 'Dr. Samira Haddad', 'Chief Operating Officer'],
    ['Willowbrook Clinics', 145, 3, 16000, 1, 'move', 'opening its fourth clinic', 14, 'Joanne Petrie', 'Regional Manager'],
    ['Lumen Diagnostics', 78, 3, 15000, 1, 'hire', 'growing its lab team', 31, 'Tomasz Wojcik', 'People Lead'],
    ['Saffron Physio Group', 36, 2, 7000, 0, 'anniv', 'marking ten years in business', 44, 'Leah Goldwyn', 'Owner'],
    ['Clearwater Dental Network', 98, 2, 13000, 2, '', '', 0, 'Victor Almeida', 'Operations Manager'],
    ['Aurelia Therapeutics', 175, 4, 33000, 0, 'launch', 'announcing a new research program', 9, 'Dr. Noor Rahimi', 'Head of Communications'],
    ['Brightwell Home Care', 260, 3, 18000, 1, 'award', 'being recognised for staff wellbeing', 20, 'Rosalind Achebe', 'HR Director'],
    ['Juniper Labs', 44, 2, 11000, 0, 'move', 'moving into a larger lab', 17, 'Mateo Ibarra', 'Lab Director'],
  ],
  nonprofit: [
    ['Riverlight Foundation', 52, 6, 40000, 1, 'campaign', 'planning its annual fundraising gala', 3, 'Adaeze Nwosu', 'Development Director'],
    ['Common Table Society', 28, 5, 14000, 0, 'campaign', 'launching a spring giving campaign', 12, 'Bridget Sommers', 'Executive Director'],
    ['Open Shore Arts Trust', 19, 7, 11000, 1, 'anniv', 'celebrating its 30th season', 22, 'Lorenzo Vidal', 'Programs Manager'],
    ['Second Nest Housing', 85, 3, 20000, 1, 'move', 'opening a new community space', 26, 'Farah Siddiqui', 'Events Coordinator'],
    ['Paper Lantern Literacy', 11, 2, 5000, 0, '', '', 0, 'Miriam Kovacs', 'Director'],
    ['Evergreen Youth Alliance', 60, 5, 27000, 0, 'campaign', 'raising funds for a new centre', 6, 'Tobias Grant', 'Fundraising Lead'],
    ['Tidepool Conservancy', 33, 4, 22000, 1, 'award', 'receiving a national conservation award', 19, 'Wren Callahan', 'Executive Director'],
    ['Hearthside Hospice Fund', 47, 4, 31000, 1, 'campaign', 'preparing its winter benefit dinner', 11, 'Agnes Moreau', 'Development Manager'],
  ],
  creative: [
    ['Studio Halcyon', 46, 5, 18000, 0, 'award', 'picking up two national design awards', 8, 'Zadie Okonkwo', 'Managing Director'],
    ['Paper Tiger Creative', 31, 4, 12000, 1, 'move', 'moving into a new studio', 15, 'Hugo Lindgren', 'Studio Manager'],
    ['Velour Film House', 54, 6, 25000, 1, 'launch', 'premiering a new documentary', 10, 'Anouk Deschamps', 'Producer'],
    ['Bold Heron Media', 24, 2, 8000, 0, '', '', 0, 'Callum Reyes', 'Founder'],
    ['Marigold PR', 38, 8, 21000, 2, 'hire', 'expanding its events desk', 29, 'Tessa Bright', 'Account Director'],
    ['Echo Park Interactive', 70, 4, 20000, 0, 'anniv', 'turning five this summer', 13, 'Dominic Yuen', 'Partner'],
    ['Wildflower Branding', 27, 3, 10000, 1, 'hire', 'doubling its design team', 25, 'Sasha Petrov', 'Creative Director'],
    ['Longshot Productions', 82, 6, 32000, 0, 'launch', 'wrapping a new series', 7, 'Imogen Hale', 'Head of Production'],
  ],
};
const STARTING_PER_SEGMENT = 5; // the other 3 in each list are what "Find new accounts" discovers

/* Starting stage for each of the 30 opening accounts, in SEED order. */
const OPENING_STAGES = [
  'meeting', 'contacted', 'ready', 'qualified', 'new',
  'won', 'responded', 'researched', 'qualified', 'new',
  'meeting', 'ready', 'contacted', 'lost', 'new',
  'responded', 'ready', 'researched', 'qualified', 'new',
  'won', 'contacted', 'ready', 'researched', 'new',
  'contacted', 'ready', 'ready', 'new', 'researched',
];

/* rate() returns [fit %, evidence, confidence]. High = we saw it, medium = likely from their profile, low = a guess. */
const PACKAGES = [
  { name: 'Office opening party', pitch: 'A tour, a toast and food for staff and clients in the new space.', rate: l => l.sigType === 'move' ? [92, ['New space announced'], 'high'] : [10, []] },
  { name: 'Product launch night', pitch: 'Venue, food and staging for a launch, run to a set schedule.', rate: l => l.sigType === 'launch' && l.seg !== 'property' ? [90, ['Launch coming up'], 'high'] : l.seg === 'tech' ? [42, ['Tech companies launch often'], 'low'] : [12, []] },
  { name: 'Sales centre preview', pitch: 'Hosted previews that keep buyers in the room longer.', rate: l => l.seg !== 'property' ? [0, []] : l.sigType === 'launch' ? [95, ['New project on the market', 'Sells through in-person previews'], 'high'] : [60, ['Sells through in-person previews'], 'medium'] },
  { name: 'Fundraising gala', pitch: 'A full donor evening, from the menu to the pledge moment.', rate: l => l.seg !== 'nonprofit' ? [0, []] : l.sigType === 'campaign' ? [96, ['Active fundraising campaign', 'Relies on donor events'], 'high'] : [68, ['Relies on donor events'], 'medium'] },
  { name: 'Milestone celebration', pitch: 'A celebration built around the anniversary, award or funding news.', rate: l => ({ anniv: [91, ['Anniversary this year'], 'high'], award: [86, ['Recent award'], 'high'], fund: [84, ['New funding'], 'high'] }[l.sigType] || [15, []]) },
  { name: 'Client appreciation evening', pitch: 'A small, well-run evening for the clients who matter most.', rate: l => l.seg === 'legal' ? [74, ['Relationship-led business'], 'medium'] : [32, ['Useful for keeping key clients'], 'low'] },
  { name: 'Staff holiday party', pitch: 'One price per person, with venue, food and bar included.', rate: l => l.emp >= 50 ? [Math.min(82, 48 + Math.round(l.emp / 8)), [l.emp + ' staff'], 'medium'] : [28, ['Small team of ' + l.emp], 'low'] },
  { name: 'Welcome social for new hires', pitch: 'A relaxed first gathering for a growing team.', rate: l => l.sigType === 'hire' ? [83, ['Hiring now'], 'high'] : [18, []] },
  { name: 'Catered all-hands series', pitch: 'Regular team lunches on one simple monthly plan.', rate: l => l.events >= 5 ? [70, ['About ' + l.events + ' events a year'], 'medium'] : [22, []] },
  { name: 'Event page with online RSVP', pitch: 'A page for each event that collects RSVPs and dietary needs.', rate: l => { const e = []; if (l.audited && l.siteStatus !== 'live' && l.siteStatus !== 'unknown') e.push('No working website'); if (l.leak?.scanned && !l.signals.booking) e.push('No online booking found'); if (l.leak?.scanned && !l.signals.form) e.push('No contact form found'); return e.length ? [Math.min(78, 30 + e.length * 20), e, 'medium'] : [14, []]; } },
  { name: 'Guest reply desk', pitch: 'We answer guest questions before and after hours, so your team does not have to.', rate: l => { const e = []; if (l.leak?.scanned && !l.signals.chat) e.push('No live chat found'); if (l.leak?.scanned && !l.signals.after) e.push('No after-hours cover'); if (l.leak && Object.values(l.leak.channels).some(c => c >= 70)) e.push('Slow or no reply when tested'); return e.length ? [20 + e.length * 18, e, 'medium'] : [12, []]; } },
  { name: 'Photo and video coverage', callOnly: true, pitch: 'Event photos and a short film, ready to post the next day.', rate: l => { const e = []; if (l.audited && l.siteStatus === 'live' && !l.siteChecks.photos) e.push('No event photos on their site'); if (l.enriched && !Object.values(l.socials).some(Boolean)) e.push('No social profiles found'); return e.length ? [36 + e.length * 12, e, 'medium'] : [16, []]; } },
];

/* Digital scorecard: what the account already has. Every missing point is an add-on the client can offer. */
const READINESS = {
  site: [20, 'Website quality', 'Weak or missing site. Offer an event page.'],
  booking: [15, 'Online booking', 'No online booking. Offer RSVP and ticketing.'],
  chat: [15, 'Instant replies', 'No live chat. Offer a guest reply desk.'],
  speed: [15, 'Reply speed', 'Slow or no reply. Offer to manage guest questions.'],
  reputation: [10, 'Reputation', 'Few or weak reviews. Offer guest feedback after events.'],
  form: [10, 'Contact form', 'No form. Offer an event enquiry form.'],
  after: [5, 'After-hours cover', 'Nobody answers after closing. Offer evening guest support.'],
  social: [5, 'Social presence', 'Little or no social activity. Offer event photos.'],
  email: [5, 'Published email', 'No email published. Offer a shared event inbox.'],
};
const GAPS = {
  severe: { label: 'Severe gap', min: 0, max: 39, hint: 'Many add-ons to offer' },
  moderate: { label: 'Moderate gap', min: 40, max: 59, hint: 'A few clear add-ons' },
  minor: { label: 'Minor gap', min: 60, max: 79, hint: 'Mostly covered' },
  sorted: { label: 'Sorted', min: 80, max: 100, hint: 'Little to add' },
};
const LEAKS = { form: [15, 'Contact form'], chat: [35, 'Live chat'], booking: [30, 'Online booking'], after: [20, 'After-hours cover'] };
const CHANNELS = { form: 'Web form', phone: 'Phone call', social: 'Social message' };
const SOCIALS = { linkedin: 'LinkedIn', instagram: 'Instagram', facebook: 'Facebook' };
const SITE_STATUS = { live: 'Active', none: 'No website', platform: 'Booking page only', dead: 'Dead link', parked: 'Parked domain', blank: 'Empty page', unknown: 'Could not be read' };

const SITE_GROUPS = { seo: 'Search', design: 'Design and mobile', conversion: 'Booking and enquiries', local: 'Local presence', events: 'Event signs' };
const SITE_CHECKS = {
  title: ['Page title', 'seo'], meta: ['Search description', 'seo'], h1: ['Main heading', 'seo'], og: ['Social preview', 'seo'], schema: ['Structured data', 'seo'],
  https: ['Secure connection', 'design'], mobile: ['Works on phones', 'design'], favicon: ['Browser icon', 'design'], modern: ['Modern platform', 'design'],
  booking: ['Online booking', 'conversion'], form: ['Contact form', 'conversion'],
  phone: ['Phone number shown', 'local'], social: ['Social links', 'local'],
  events: ['Events or news page', 'events'], team: ['Team page with names', 'events'], photos: ['Photos from past events', 'events'],
};
