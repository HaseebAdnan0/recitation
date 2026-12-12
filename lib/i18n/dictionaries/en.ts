// English, the source of every message. A key added here must be added to the other languages.
// {name} marks a value. A message with a {count} can be an object of Intl plural forms.

export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Message = string | PluralForms;

const messages = {
  "meta.title": "AyahTV: Make Quran recitation videos",
  "meta.description":
    "Choose a surah and reciter, or upload your own recitation, and make a video with the Arabic text and translation of each ayah. Find short clips in long recitations.",

  "common.language": "Language",
  "common.signIn": "Sign in",
  "common.signOut": "Sign out",
  "common.cancel": "Cancel",
  "common.close": "Close",
  "common.done": "Done",
  "common.back": "Back",
  "common.next": "Next",
  "common.skip": "Skip",
  "common.tryAgain": "Try again",
  "common.share": "Share",
  "common.linkCopied": "Link copied",
  "common.copyLink": "Copy this link",
  "common.find": "Find a {label}",
  "common.nothingFound": "Nothing found",
  "common.failed": "Something went wrong. Try again.",

  "nav.library": "Library",
  "nav.studio": "Studio",
  "nav.clips": "Clips",
  "nav.community": "Community",
  "nav.reports": "Reports",
  "nav.plans": "Plans",

  "footer.madeBy": "Made by {maker}",
  "footer.site": "Site",
  "footer.pricing": "Pricing",
  "footer.about": "About",
  "footer.privacy": "Privacy policy",
  "footer.terms": "Terms of service",
  "footer.refunds": "Refund policy",

  "menu.account": "Account: {name}",
  "menu.accountAndTeam": "Account and team",
  "menu.plans": "Plans",

  "signIn.intro": "Enter your email to get a one-time sign-in link. No password needed.",
  "signIn.email": "Email",
  "signIn.send": "Send sign-in link",
  "signIn.sending": "Sending…",
  "signIn.sentTitle": "Check your inbox",
  "signIn.sent": "We sent a sign-in link to {email}. The link expires in {count} minutes.",
  "signIn.invalidEmail": "Enter a valid email address.",
  "signIn.failed": "Sending the sign-in link failed. Try again.",

  "error.label": "Error",
  "error.title": "The page failed to load",
  "error.body": "Select Try again. If the error repeats, reload the browser tab.",
  "error.id": "Error ID: {id}",
  "notFound.title": "Page not found",
  "notFound.body": "No page exists at this address. Check the link for typos.",
  "notFound.back": "Back to the library",

  "hero.title": "Make Quran recitation videos with {brand}",
  "hero.body":
    "{brand} is a free website. Choose a surah and reciter, or upload your own audio, and get a video with the Arabic and translation in time with the recitation.",
  "hero.makeVideo": "Make a video",
  "hero.makeClips": "Make short clips",
  "hero.howItWorks": "How it works",
  "hero.clipsNote": "Short clips: upload a long recitation and {brand} finds complete passages for reels and shorts.",

  "tour.open": "Open guided tour",
  "tour.name": "Guided tour",
  "tour.close": "Close tour",
  "tour.goToStep": "Go to step {step}",
  "tour.progress": "Step {step} of {total}",
  "homeTour.uploadTitle": "1. Upload your own audio",
  "homeTour.uploadBody": "Drop any recitation file and AyahTV automatically finds every surah, ayah, and repeat.",
  "homeTour.surahTitle": "2. Or choose a surah",
  "homeTour.surahBody":
    "Pick a surah, select the ayahs you want, and open the Studio to customize and export your video.",
  "homeTour.findTitle": "3. Find recordings",
  "homeTour.findBody":
    "Search, or choose a type, reciter and year. The numbers show how many recordings each choice has.",
  "homeTour.listenTitle": "4. Listen, or make a video",
  "homeTour.listenBody":
    "Press play to listen. Open in Studio finds the ayahs for you and loads the recording, ready to edit.",
  "homeTour.clipsTitle": "5. Make short clips fast",
  "homeTour.clipsBody":
    "Have a long recitation? Make short clips finds complete passages for reels and shorts, and keeps the full recording editable in Studio.",

  "library.title": "Library",
  "library.body":
    "Choose a surah to make a video from, or listen to clips, Salah, Taraweeh nights and complete Quran recordings.",
  "library.surahs": "Surahs",
  "library.fromSurah": "Make a video from a surah",
  "library.showFewer": "Show fewer",
  "library.showAll": "Show all {count}",

  "aboutSite.title": "What {brand} does",
  "aboutSite.body":
    "{brand} is a free website for making Quran recitation videos. Your browser builds each video on your own device. This page is public, and making videos needs only a free account.",
  "aboutSite.videoTitle": "Make a recitation video",
  "aboutSite.videoBody":
    "Pick a surah and a reciter, or upload your own audio. The Studio sets the Arabic text and a translation in time with the recitation, over a background you choose.",
  "aboutSite.clipsTitle": "Find short clips",
  "aboutSite.clipsBody":
    "Upload a long recitation, such as a night of Taraweeh. AyahTV recognizes the ayahs and suggests complete passages for reels and shorts.",
  "aboutSite.postTitle": "Post your video",
  "aboutSite.postBody":
    "Download the finished video, share from your phone, or post straight to your own YouTube channel or Instagram account.",
  "aboutSite.links": "Read the {privacy} and {terms}, or email {email}.",
  "aboutSite.privacy": "privacy policy",
  "aboutSite.terms": "terms",

  "pricing.title": "Pricing",
  "pricing.description": "What {brand} costs. {free}",
  "pricing.heading": "Pick your plan",
  "pricing.intro": "Start free. Upgrade when you need more.",
  "pricing.terms": "US dollars, plus tax where it applies. Renews monthly, cancel any time. {refunds}",
  "pricing.refunds": { one: "{count}-day refund policy", other: "{count}-day refund policy" },
  "pricing.cantPay": "Can't pay? Email {email}",
  "pricing.compare": "Compare plans",
  "pricing.questions": "Questions",
  "pricing.minutesQuestion": "What are the minutes for?",
  "pricing.minutesAnswer":
    "{brand} listens to a recording and finds the ayahs in it. Each minute of audio it listens to counts. Making, downloading and posting videos uses no minutes.",
  "pricing.carryQuestion": "Do unused minutes carry over?",
  "pricing.carryAnswer": "No. The count starts again on the 1st of every month.",
  "pricing.cancelQuestion": "Can I cancel?",
  "pricing.cancelAnswer":
    "Yes, at any time on your account page. You keep the plan until the end of the month you paid for.",
  "pricing.refundQuestion": "Can I get a refund?",
  "pricing.refundAnswer": {
    one: "Yes. Ask within {count} day of a payment and you get all of it back.",
    other: "Yes. Ask within {count} days of a payment and you get all of it back.",
  },
  "pricing.switchQuestion": "Can I switch plans?",
  "pricing.switchAnswer": "Yes. You are charged or credited the difference for the rest of the month.",
  "pricing.teamQuestion": "How does Team work?",
  "pricing.teamAnswer": {
    one: "Up to {count} person, you included, gets everything in Team and shares its minutes.",
    other: "Up to {count} people, you included, get everything in Team and share its minutes.",
  },

  "plans.free.name": "Free",
  "plans.pro.name": "Pro",
  "plans.team.name": "Team",
  "plans.free.tagline": "For making videos now and then",
  "plans.pro.tagline": "For posting every week",
  "plans.team.tagline": "For channels and teams",
  "plans.named": "{plan} plan",
  "plans.price": "{price} a month",
  "plans.forever": "forever",
  "plans.aMonth": "a month",
  "plans.freeForEveryone":
    "Making videos, downloading them, and posting to YouTube and Instagram are free on every plan.",
  "plans.makeVideos": "Make and download videos",
  "plans.post": "Post to YouTube and Instagram",
  "plans.minutes": {
    one: "Find ayahs in {count} minute of recordings a month",
    other: "Find ayahs in {count} minutes of recordings a month",
  },
  "plans.ownBranding": "Your own branding on videos",
  "plans.exports4k": "4K videos",
  "plans.bulkVideos": "Make many videos at once",
  "plans.teamSeats": { one: "{count} person on the plan", other: "{count} people sharing the plan" },
  "plans.reviewLinks": "Links for others to review a video",
  "plans.autopilot": "Autopilot: a month of videos planned for you",
  "plans.recommended": "Recommended",
  "plans.everythingIn": "Everything in {plan}, plus:",
  "plans.includes": "Includes:",
  "plans.yours": "Your plan",
  "plans.notOpenYet": "Not open yet",
  "plans.manage": "Manage your plan",
  "plans.inTeam": "Included in Team",
  "plans.switchTo": "Switch to {plan}",
  "plans.get": "Get {plan}",
  "plans.notOpen": "Paid plans are not open yet.",
  "plans.confirmSwitch":
    "Switch to {plan} for {price}? Paddle charges or credits the difference for the rest of this month now.",
  "plans.feature": "Feature",
  "plans.priceRow": "Price a month",
  "plans.minutesRow": "Minutes of recordings a month",
  "plans.peopleRow": "People",
  "plans.included": "Included",
  "plans.notIncluded": "Not included",

  "account.title": "Account",
  "account.signIn": "Sign in to see your plan and the minutes you have left.",
  "account.paused": "Your {plan} plan is paused.",
  "account.endsOn": "Canceled. {plan} ends on {day}.",
  "account.gift": "Given to you free by {brand}.",
  "account.unavailable": "Accounts are not set up on this server.",
  "account.seePlans": "See plans",
  "account.keep": "Keep {plan}",
  "account.manage": "Manage",
  "account.manageOrCancel": "Manage or cancel",
  "account.usage": "Finding ayahs in recordings this month",
  "account.usedMinutes": { one: "{used} of {count} minute", other: "{used} of {count} minutes" },
  "account.slowPayment": "Paddle is still working on this. Reload the page in a few minutes.",

  "team.title": "Team",
  "team.emailed": "We emailed an invitation to {email}.",
  "team.notEmailed":
    "{email} is invited, but no email was sent. Ask them to sign in with that address and open the Team page.",
  "team.confirmRemove": "Remove {email} from your team? Projects they shared with the team stop being shared.",
  "team.confirmLeave": "Leave this team? Projects you shared with it stop being shared.",
  "team.invitedYou": "{email} invited you to their team.",
  "team.answer": "Answer",
  "team.accept": "Accept",
  "team.decline": "Decline",
  "team.memberOf": "You are on {email}'s team",
  "team.theirPlanEnded": "Their Team plan has ended.",
  "team.leave": "Leave",
  "team.none":
    "You are not on a team. The Team plan has {seats} seats, shared projects, review links and {minutes} shared minutes a month for finding ayahs.",
  "team.reviewLinks": "Your review links",
  "team.yours": "Your team",
  "team.seats": { one: "{used} of {count} seat", other: "{used} of {count} seats" },
  "team.planEnded": "Your Team plan has ended, so the people below are back on their own plans.",
  "team.invited": "Invited",
  "team.remove": "Remove",
  "team.emailLabel": "Email of the person to add",
  "team.invite": "Invite",

  "studio.guides": "Guides",
  "studio.export": "Export video",
  "studio.preview": "Preview",
  "studio.pause": "Pause",
  "studio.previousScreen": "Previous screen",
  "studio.nextScreen": "Next screen",
  "studio.loading": "Loading recitation…",
} as const satisfies Record<string, Message>;

export type MessageKey = keyof typeof messages;
export type Dictionary = Record<MessageKey, Message>;

export const en: Dictionary = messages;
