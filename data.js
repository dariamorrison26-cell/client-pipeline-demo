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

const PACKAGES = [
  { name: 'Office opening party', rate: l => l.sigType === 'move' ? [92, 'New space announced'] : [10] },
  { name: 'Product launch night', rate: l => l.sigType === 'launch' && l.seg !== 'property' ? [90, 'Launch coming up'] : l.seg === 'tech' ? [42, 'Tech companies launch often'] : [12] },
  { name: 'Sales centre preview', rate: l => l.seg === 'property' ? [l.sigType === 'launch' ? 95 : 60, l.sigType === 'launch' ? 'New project on the market' : 'Sells through in-person previews'] : [0] },
  { name: 'Fundraising gala', rate: l => l.seg === 'nonprofit' ? [l.sigType === 'campaign' ? 96 : 68, l.sigType === 'campaign' ? 'Active fundraising campaign' : 'Relies on donor events'] : [0] },
  { name: 'Milestone celebration', rate: l => l.sigType === 'anniv' ? [91, 'Anniversary this year'] : l.sigType === 'award' ? [86, 'Recent award'] : l.sigType === 'fund' ? [84, 'New funding'] : [15] },
  { name: 'Client appreciation evening', rate: l => l.seg === 'legal' ? [74, 'Relationship-led business'] : [32, 'Useful for keeping key clients'] },
  { name: 'Staff holiday party', rate: l => l.emp >= 50 ? [Math.min(82, 48 + Math.round(l.emp / 8)), l.emp + ' staff'] : [28, 'Small team of ' + l.emp] },
  { name: 'Welcome social for new hires', rate: l => l.sigType === 'hire' ? [83, 'Hiring now'] : [18] },
  { name: 'Catered all-hands series', rate: l => l.events >= 5 ? [70, 'About ' + l.events + ' events a year'] : [22] },
];

const SITE_CHECKS = { events: 'Events or news page', careers: 'Careers page', team: 'Team page with names', photos: 'Photos from past events', form: 'Contact form', social: 'Active social links', mobile: 'Works on phones', email: 'Published email' };
