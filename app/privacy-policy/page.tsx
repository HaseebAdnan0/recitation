import type { Metadata } from "next";
import { connection } from "next/server";
import { ContactSection, LEGAL_LINK_CLASS, LegalLink, LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { BRAND_NAME, CONTACT_EMAIL, MAKER_NAME, META_APP_MANAGER } from "@/lib/brand";
import { APPROVAL_DAYS } from "@/lib/approval/types";
import { canSaveAccounts } from "@/lib/publish/accounts-server";
import { YOUTUBE_APPROVED } from "@/lib/publish/reviews";
import { canSaveYouTube } from "@/lib/publish/youtube-server";
import { REVIEW_DAYS } from "@/lib/review/types";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: `How ${BRAND_NAME} collects, uses, stores, shares and deletes personal information, including Google user data.`,
};

export default async function PrivacyPage() {
  // What is stored depends on the server's settings, so read them now and not at build time.
  await connection();
  const savesYouTube = canSaveYouTube();
  const savesInstagram = canSaveAccounts();
  const youtubeData = [
    ...(YOUTUBE_APPROVED ? ["the ID and link of each video you upload, for your own Videos page"] : []),
    ...(savesYouTube
      ? ["your channel's name, ID and picture address with an encrypted token, until you disconnect"]
      : []),
  ];

  return (
    <LegalPage title={`${BRAND_NAME} privacy policy`}>
      <LegalSection title="Introduction">
        <p>
          AyahTV is run by {MAKER_NAME}. {META_APP_MANAGER} manages its Meta app for Instagram posting.
        </p>
        <p>
          This privacy policy describes how AyahTV (&quot;AyahTV&quot;, &quot;we&quot;, &quot;us&quot; or
          &quot;our&quot;) collects, uses, stores, shares and deletes personal information when you visit ayahtv.com,
          make or download a video, create an account, buy a plan, publish a recitation, upload a video to YouTube, post
          a reel to Instagram, or contact us (together, the &quot;Services&quot;). In this policy, &quot;you&quot; and
          &quot;your&quot; mean anyone who uses the Services.
        </p>
        <p>
          AyahTV is a website for making Quran recitation videos with the Arabic text and a translation of each ayah.
          Making videos is free, and paid plans add more. Your browser builds each video on your own device. We do not receive a copy unless you post the video to
          Instagram or make a review link for it.
        </p>
        <p>
          Please read this policy with care. If you do not agree with the practices described here, please do not use
          the Services.
        </p>
      </LegalSection>

      <LegalSection title="Summary">
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">Free account:</span> browsing and listening need no account. Making videos needs a
            free one, which takes only your email address.
          </li>
          <li>
            <span className="text-fg">No selling:</span> we do not sell or rent personal information, and we do not show
            ads.
          </li>
          <li>
            <span className="text-fg">Payments:</span> Paddle sells our paid plans and takes the payment. We never see
            or store your full card number.
          </li>
          <li>
            <span className="text-fg">No AI training:</span> we do not use your data, including data from Google, to
            train AI models.
          </li>
          <li>
            <span className="text-fg">Google data:</span> we use YouTube access only to upload the video you choose, add
            its subtitles unless you turn them off, and add it to a playlist if you pick one. We store{" "}
            {youtubeData.length > 0 ? `${youtubeData.join(", and ")}.` : "no Google user data."}
          </li>
          <li>
            <span className="text-fg">Your control:</span> you decide what to upload or publish, and you have the right
            to ask for deletion at any time.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="youtube" title="Google user data AyahTV accesses">
        <p>
          Connecting Google is optional. Upload to YouTube uses YouTube API Services. When you{" "}
          {savesYouTube ? "connect a YouTube channel" : "press Upload to YouTube"}, Google asks you to grant AyahTV
          these permissions:
        </p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">https://www.googleapis.com/auth/youtube.upload</span>, which Google describes as
            &quot;Manage your YouTube videos&quot;, to upload the video and set its thumbnail.
          </li>
          <li>
            {!savesYouTube && "Only if you leave subtitles on or choose a playlist: "}
            <span className="text-fg">https://www.googleapis.com/auth/youtube.force-ssl</span>, which Google describes
            as &quot;See, edit, and permanently delete your YouTube videos, ratings, comments and captions&quot;. AyahTV
            uses it only to {savesYouTube && "read the name, ID and picture of the channel you connect, "}add subtitle tracks to the new video, list your playlist names, create a playlist you name,
            and add the new video to the playlist you pick. It never changes or deletes anything else.
          </li>
        </ul>
        <p>With these permissions AyahTV accesses only:</p>
        <ul className="list-disc space-y-2 ps-5">
          {savesYouTube ? (
            <>
              <li>a refresh token, which keeps the channel connected, and temporary access tokens made from it,</li>
              <li>the name, ID and picture of the channel you connect,</li>
            </>
          ) : (
            <li>a temporary access token Google gives to your browser,</li>
          )}
          <li>the ID of the new video, which YouTube returns after the upload, and</li>
          <li>the names and IDs of your playlists, if you open the playlist list.</li>
        </ul>
        <p>
          AyahTV does not access your Google password, profile, email, contacts, comments, ratings, or other videos.
        </p>
      </LegalSection>

      <LegalSection title="How AyahTV uses Google user data">
        <p>
          AyahTV uses Google user data for one feature: uploading the recitation video you made to your own YouTube
          channel, with the title, description, tags, thumbnail, audience, visibility, playlist and subtitles you
          chose, and showing you a link to the result.{" "}
          {YOUTUBE_APPROVED &&
            "That link is also listed on your own Videos page, and on your public channel page if you pick the video there. "}
          {savesYouTube && "The channel's name and picture show you which channels are connected. "}AyahTV does not use Google user data for advertising of any kind, credit or lending decisions, or any
          other purpose.
        </p>
        <p>
          AyahTV does not use Google user data, including any data from Google Workspace APIs, to develop, improve or
          train AI or machine learning models, and no person at AyahTV reads the data.
        </p>
      </LegalSection>

      <LegalSection title="How AyahTV shares Google user data">
        <p>
          AyahTV does not sell, rent, share, transfer or disclose Google user data to anyone, including data brokers,
          information resellers, advertisers and AI services. Your browser sends the video and its details straight to
          YouTube, at your request.
          {youtubeData.length > 0 && ` Hostinger, which hosts our database, stores ${youtubeData.join(", and ")}.`}
          {YOUTUBE_APPROVED && " If you publish a channel page, the videos you pick for it are public."}
        </p>
      </LegalSection>

      <LegalSection title="How AyahTV stores and protects Google user data">
        {YOUTUBE_APPROVED && (
          <p>
            When an upload finishes, AyahTV stores the new video&apos;s ID and link in its database, under your account,
            so your Videos page can list it.
          </p>
        )}
        {savesYouTube ? (
          <p>
            For each channel you connect, AyahTV stores in its database the channel&apos;s name, ID and picture address,
            the permissions you granted, and the refresh token. The token is encrypted with AES-256-GCM under a key kept
            outside the database, and is never sent to a browser. When you upload, the AyahTV server asks Google for an
            access token that lasts about an hour and gives it only to your signed-in browser, which keeps it in the
            memory of the open page. Every connection to Google is encrypted with HTTPS.
          </p>
        ) : (
          <p>
            AyahTV stores no {YOUTUBE_APPROVED && "other "}Google user data on its servers or in a database. The access token stays in the memory of the open page and never
            reaches the AyahTV server. Every connection to Google is encrypted with HTTPS, and AyahTV asks for the broader
            playlist and subtitle permission only when you use those features.
          </p>
        )}
      </LegalSection>

      <LegalSection title="Retention and deletion of Google user data">
        {savesYouTube && (
          <p>
            AyahTV keeps a connected channel until you disconnect it or your AyahTV account is deleted. Disconnect, in
            your profile menu, tells Google to end AyahTV&apos;s access and deletes the channel&apos;s details and token
            from the database at once. Deleting your AyahTV account deletes them too.
          </p>
        )}
        <p>
          AyahTV keeps the access token only while the page is open. Closing or reloading the page deletes the token,
          and Google expires every access token after about an hour. The{" "}
          {YOUTUBE_APPROVED
            ? "playlist names disappear at the same time. AyahTV keeps the video ID and link until you delete the video from your Videos page or your account is deleted."
            : "video ID and playlist names disappear at the same time."}{" "}
          Videos you uploaded stay on your channel until you delete
          them in YouTube.
        </p>
        <p>
          To remove AyahTV&apos;s access at any time, open your{" "}
          <LegalLink href="https://security.google.com/settings/security/permissions">
            Google security settings
          </LegalLink>
          . To request deletion or ask about your data, email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className={LEGAL_LINK_CLASS}>
            {CONTACT_EMAIL}
          </a>
          . AyahTV replies within 30 days.
        </p>
      </LegalSection>

      <LegalSection title="Google API Services Limited Use">
        <p>
          AyahTV&apos;s use and transfer to any other app of information received from Google APIs will adhere to the{" "}
          <LegalLink href="https://developers.google.com/terms/api-services-user-data-policy">
            Google API Services User Data Policy
          </LegalLink>
          , including the Limited Use requirements. Google handles your data under the{" "}
          <LegalLink href="https://policies.google.com/privacy">Google Privacy Policy</LegalLink>, and YouTube under the{" "}
          <LegalLink href="https://www.youtube.com/t/terms">YouTube Terms of Service</LegalLink>.
        </p>
      </LegalSection>

      <LegalSection title="Information we collect">
        <p>
          Personal information means information about an identified or identifiable person. The information we collect
          depends on how you use the Services.
        </p>
        <p>Information you give us directly:</p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">Account information:</span> your email address when you sign in. We use emailed
            sign-in links, so we never ask for or store a password.
          </li>
          <li>
            <span className="text-fg">Recitations you publish:</span> the audio file, title, reciter name, surah and
            ayah range, ayah times, and your choice to appear by account label or anonymously. Published recitations are
            public. A public one shows a label with your account number instead of your email. Anonymous ones hide the
            label from visitors, and site admins still see the account.
          </li>
          <li>
            <span className="text-fg">Audio you ask us to time:</span> the recording you submit for automatic ayah
            detection.
          </li>
          <li>
            <span className="text-fg">Lectures you caption:</span> the audio of the talk, its transcript and, when you
            ask for one, its translation.
          </li>
          <li>
            <span className="text-fg">Text you ask AI to write:</span> when you press Write with AI, the surah and ayah
            numbers, their translation and the reciter&apos;s name.
          </li>
          <li>
            <span className="text-fg">Saved projects and likes:</span> the Studio projects saved to your account, meaning
            your ayah times, style choices and any logo of your own, and the recordings and reciters you like. Audio and video files you add to
            a project stay in your browser. We also count the minutes of audio you have ayahs found in each month and, on the Free plan, the length of each video you export.
          </li>
          <li>
            <span className="text-fg">Planned and posted videos:</span> for each video you plan, its title, surah and
            ayahs, reciter, platforms, time, status and Studio project. For each video you post through AyahTV or add
            yourself, its platform, link, ID on that platform, title, surah and ayahs, reciter, length and time, and
            for Instagram its view and like counts.
          </li>
          <li>
            <span className="text-fg">Teams:</span> if you run or join a team, who is in it, the email addresses of the
            people invited, and which projects are shared with it.
          </li>
          <li>
            <span className="text-fg">Review links:</span> if you make one, the video and its title. Viewers need no
            account, and we store the name, comments and approval they enter.
          </li>
          <li>
            <span className="text-fg">Channel pages:</span> if you make one, its handle, name, logo, bio and links, and which
            of your posted videos show on it.
          </li>
          <li>
            <span className="text-fg">Approval links:</span> if you make one, its name, the month it covers and the review videos you
            add to it. Clients need no account, and we store the name, decisions and comments they enter.
          </li>
          <li>
            <span className="text-fg">Community activity:</span> your upvotes, and any reports you send about a
            recitation, including the reason and details you write.
          </li>
          <li>
            <span className="text-fg">Messages:</span> your email address and whatever you write when you contact us.
          </li>
          <li>
            <span className="text-fg">Paid plans:</span> if you buy a plan, we give Paddle your email address and account
            number, and store your plan, its end date, and your Paddle customer and subscription IDs. If we give you a
            plan for free, we store which one.
          </li>
        </ul>
        <p>Information collected automatically:</p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">Technical information:</span> when your browser requests a page, our hosting
            provider receives your IP address, browser type, the page requested, and the date and time. Every website
            needs this information to answer requests and block abuse.
          </li>
          <li>
            <span className="text-fg">Account records:</span> the dates when your account and sign-in sessions were
            created and when they expire.
          </li>
          <li>
            <span className="text-fg">Device storage:</span> which guided tours you have finished, kept in your browser
            and not sent to us.
          </li>
        </ul>
        <p>Information from other services, only when you connect them:</p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">Google and YouTube:</span>{" "}
            {savesYouTube
              ? "your channel's name, ID and picture, tokens for uploading to it,"
              : "a temporary access token"}{" "}
            and the ID {YOUTUBE_APPROVED && "and link "}of the video you uploaded. See &quot;Google user data AyahTV accesses&quot; above.
          </li>
          <li>
            <span className="text-fg">Instagram:</span> your account ID, username and an access token, the ID and link of each reel you
            post, and, if you allow it, view, like and reach counts. See &quot;Instagram data&quot; below.
          </li>
        </ul>
        <p>
          You enter payment details, such as your card and billing address, only in Paddle&apos;s checkout, and they go
          straight to Paddle. We do not ask for government identifiers, precise location, contacts, or biometric
          identifiers. We do not collect Google passwords or Instagram passwords: you enter those only on the Google or
          Meta sign-in page.
        </p>
      </LegalSection>

      <LegalSection title="How we use information">
        <p>We use personal information for these purposes:</p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">To provide the Services:</span> to sign you in, find which ayahs are recited and
            when, store and play published recitations, count upvotes and likes, save your
            Studio projects, and show the videos you planned and posted and how they do.
          </li>
          <li>
            <span className="text-fg">To run paid plans:</span> to start your purchase, give you what your plan
            includes, and open your billing page at Paddle.
          </li>
          <li>
            <span className="text-fg">To post videos at your request:</span> to upload a video to your YouTube channel
            or post a reel to your Instagram account after you press the button.
          </li>
          <li>
            <span className="text-fg">To communicate with you:</span> to send sign-in links and team invitations, and
            answer your messages. We
            do not send marketing email.
          </li>
          <li>
            <span className="text-fg">To keep the Services safe:</span> to handle reports, remove content in breach of
            our terms, and prevent abuse, fraud and security problems.
          </li>
          <li>
            <span className="text-fg">To fix problems:</span> to find and repair faults in the Services.
          </li>
          <li>
            <span className="text-fg">To meet legal duties:</span> to comply with the law, respond to lawful requests,
            and protect the rights and safety of people who use the Services.
          </li>
        </ul>
        <p>
          We do not use personal information for advertising, profiling, credit decisions, or automated decisions with
          legal effects.
        </p>
      </LegalSection>

      <LegalSection id="instagram" title="Instagram data">
        <p>
          When you connect Instagram, AyahTV receives your account ID, username and an access token, used only to post
          the reels you choose and, if you allow it, read their numbers.{" "}
          {savesInstagram
            ? "They are stored in our database, with the token encrypted with AES-256-GCM under a key kept outside the database, until you disconnect or your AyahTV account is deleted. The token stops working after about 60 days, and then you connect again. An account connected before we stored them moves there from an encrypted cookie the next time you visit signed in."
            : "These sit in an encrypted cookie on your device for up to 60 days. AyahTV keeps no copy of them in a database."}
        </p>
        <p>
          When you post a reel, AyahTV stores its ID and link in its database with the details of the video. If you
          allow AyahTV to read your numbers, opening What works on the Videos page reads the views and likes of those
          reels, which are stored with them, and the views and reach of your whole account, which are shown to you and
          not stored.
        </p>
        <p>
          Posting a reel places your video in temporary storage at a hard-to-guess web address, where Instagram collects
          the file. AyahTV deletes the file once Instagram publishes or rejects the reel. Uploads left unfinished for a
          day are deleted the next time someone posts a reel.
        </p>
      </LegalSection>

      <LegalSection title="Legal bases for using information">
        <p>
          If you live in the European Economic Area, the United Kingdom, or another place with similar laws, we rely on
          these legal bases:
        </p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">Contract:</span> to provide the features you ask for, such as signing in,
            publishing a recitation or using a paid plan.
          </li>
          <li>
            <span className="text-fg">Consent:</span> to connect your YouTube or Instagram account. You are free to
            withdraw consent at any time.
          </li>
          <li>
            <span className="text-fg">Legitimate interests:</span> to keep the Services secure, prevent abuse, and fix
            problems, where your rights do not override those interests.
          </li>
          <li>
            <span className="text-fg">Legal obligation:</span> to comply with the law.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Cookies and browser storage">
        <p>
          We use only the cookies and storage needed for features to work. We use no advertising cookies, analytics
          cookies or tracking pixels.
        </p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">Sign-in cookie:</span> keeps you signed in for 30 days.
          </li>
          <li>
            <span className="text-fg">Instagram cookie:</span> an encrypted cookie with your Instagram connection, kept
            for up to 60 days{savesInstagram && " and removed once the connection is saved to your account"}.
          </li>
          <li>
            <span className="text-fg">Short-lived security cookies:</span> protect the {savesYouTube && "YouTube or "}Instagram
            connection while you approve access.
          </li>
          <li>
            <span className="text-fg">Browser storage:</span> remembers which guided tours you have finished, and keeps the audio and
            video files you add to your Studio projects.
          </li>
          <li>
            <span className="text-fg">Paddle:</span> its checkout loads only when you buy a plan or open a payment link,
            and may set its own cookies to take the payment and stop fraud.
          </li>
        </ul>
        <p>
          Your browser settings let you block or delete cookies. If you block them, signing in, making videos and
          connecting Instagram will not work. Browsing and listening still will.
        </p>
      </LegalSection>

      <LegalSection title="How we share information">
        <p>We do not sell, rent or trade personal information. We share information only in these situations:</p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">With service providers:</span> companies who process information so the Services
            work, listed under &quot;Service providers&quot; below.
          </li>
          <li>
            <span className="text-fg">At your request:</span> with YouTube or Instagram, when you choose to post a video
            there.
          </li>
          <li>
            <span className="text-fg">With Paddle:</span> when you buy a plan, as described under &quot;Payments&quot;
            below.
          </li>
          <li>
            <span className="text-fg">With your team:</span> the owner sees the email addresses of everyone invited, and
            you see the owner&apos;s. Teammates can open and edit the projects you share, and see your email address on
            them. Minutes of finding ayahs count towards one total for the whole team.
          </li>
          <li>
            <span className="text-fg">With people who have your review link:</span> anyone with the link can watch the
            video, and see every name, comment and approval on it.
          </li>
          <li>
            <span className="text-fg">With people who have your approval link:</span> anyone with the link can see that month&apos;s planned
            videos, with their titles, passages, reciters, dates, platforms and any review video you add, and every
            name, decision and comment on them.
          </li>
          <li>
            <span className="text-fg">With the public:</span> recitations you choose to publish in the Library,
            along with your account label unless you publish anonymously.
          </li>
          <li>
            <span className="text-fg">On your channel page:</span> if you publish one, anyone can see its handle, name, logo, bio, links and
            the posted videos you pick. It never shows your email address. You can hide the page at any time.
          </li>
          <li>
            <span className="text-fg">For legal reasons:</span> when the law requires disclosure, or to protect the
            rights, property or safety of AyahTV, our users, or others.
          </li>
          <li>
            <span className="text-fg">In a transfer of the site:</span> if AyahTV moves to a new owner, information
            moves under the promises in this policy. Google user data is never transferred this way without your
            explicit consent.
          </li>
        </ul>
        <p>
          These situations do not widen how we use or share Google user data. The stricter Google sections above always apply to Google data.
        </p>
      </LegalSection>

      <LegalSection id="payments" title="Payments">
        <p>
          Paddle is the merchant of record for our paid plans. This means you buy from Paddle, and Paddle takes the
          payment, handles tax, sends invoices and handles refunds. Paddle collects your email address, billing address,
          payment details and IP address, and uses them under the{" "}
          <LegalLink href="https://www.paddle.com/legal/privacy">Paddle privacy policy</LegalLink>.
        </p>
        <p>
          Paddle tells us which plan you bought, when it changes or ends, and your Paddle customer and subscription IDs.
          We can also look up your purchases and billing address in Paddle, to help you with a payment.
        </p>
      </LegalSection>

      <LegalSection title="Service providers">
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">Hostinger:</span> hosts the website and database
            {savesYouTube && ", including connected YouTube channels with their encrypted tokens"}, and sends sign-in and team invitation
            emails.
          </li>
          <li>
            <span className="text-fg">Cloudflare:</span> stores published audio and the videos behind review links, and holds
            Instagram videos while they wait to be posted.
          </li>
          <li>
            <span className="text-fg">OpenRouter and AssemblyAI:</span> transcribe the audio you submit for automatic
            ayah detection, under their own policies. OpenRouter also passes the surah, translation and reciter&apos;s name
            to an AI model when you press Write with AI.
          </li>
          <li>
            <span className="text-fg">Lecture captions:</span> the audio of a talk you caption is transcribed the same way,
            by OpenRouter, or AssemblyAI when OpenRouter fails. When you ask for a translation, the transcript goes
            through OpenRouter to an AI model to be translated. Each handles it under its own policy.
          </li>
          <li>
            <span className="text-fg">
              Google Fonts, Quran audio providers, the Internet Archive, Pexels and unpkg:
            </span>{" "}
            supply fonts, recitations, backgrounds and video software straight to your browser. They see your IP address
            when your browser contacts them.
          </li>
          <li>
            <span className="text-fg">YouTube:</span> supplies the video pictures on channel pages straight to your browser, and sees your IP
            address when it does.
          </li>
        </ul>
        <p>
          {youtubeData.length > 0
            ? `Hostinger stores ${youtubeData.join(", and ")}, as part of our database. No other provider receives Google user data from us.`
            : "None of these providers receives Google user data from us."}{" "}
          Each one handles information under its own privacy
          policy.
        </p>
      </LegalSection>

      <LegalSection title="Third-party websites">
        <p>
          The Services link to websites and platforms run by others, including YouTube, Google, Instagram and Facebook.
          We do not control them and are not responsible for their content or privacy practices. Please read their
          policies. Information you post publicly on those platforms is visible to others there.
        </p>
      </LegalSection>

      <LegalSection title="How long we keep information">
        <p>We keep personal information only as long as needed for the purposes in this policy:</p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">Account details:</span> until you ask us to delete the account.
          </li>
          <li>
            <span className="text-fg">Published recitations:</span> until you or an admin removes them.
          </li>
          <li>
            <span className="text-fg">Planned and posted videos:</span> with their links and Instagram counts, until you
            delete them on the Videos page or your account is deleted.
          </li>
          <li>
            <span className="text-fg">Paid plan records:</span> your plan and Paddle IDs, until your account is deleted.
            Paddle keeps its own payment records under its policy.
          </li>
          <li>
            <span className="text-fg">Team records:</span> membership until you leave, are removed or delete your account;
            invited email addresses until the invitation is cancelled or the team owner&apos;s account is deleted.
          </li>
          <li>
            <span className="text-fg">Review links:</span> a link stops working {REVIEW_DAYS} days after you make it, or
            when you delete it. We then delete its video, viewer names and comments.
          </li>
          <li>
            <span className="text-fg">Approval links:</span> a link stops working {APPROVAL_DAYS} days after you make it, or when you delete
            it. We then delete its client names, decisions and comments.
          </li>
          <li>
            <span className="text-fg">Channel pages:</span> until your account is deleted. Hiding the page, or moving to a plan without one,
            takes it offline but keeps what you entered.
          </li>
          <li>
            <span className="text-fg">Audio sent for timing:</span> used for the request and not published. When you
            open a Library recording, we keep the ayah and word times found in it, with nothing about you, so it is only
            transcribed once.
          </li>
          <li>
            <span className="text-fg">Lectures you caption:</span> the audio is used only to make your captions. We keep
            neither it, its transcript nor its translation once the request ends; the captions stay in your browser, and
            we keep only the minutes counted towards your plan.
          </li>
          <li>
            {savesYouTube && (
              <>
                <span className="text-fg">Connected YouTube channels:</span> until you disconnect or your account is
                deleted.{" "}
              </>
            )}
            <span className="text-fg">Google access token:</span> in the memory of the open page only, until you close
            or reload the page or the token expires after about an hour.
          </li>
          <li>
            <span className="text-fg">Instagram connection:</span>{" "}
            {savesInstagram
              ? "until you disconnect or your account is deleted."
              : "up to 60 days in your own browser, or until you disconnect."}
          </li>
          <li>
            <span className="text-fg">Instagram videos:</span> deleted from temporary storage once Instagram publishes
            or rejects the reel.
          </li>
          <li>
            <span className="text-fg">Messages:</span> as long as needed to answer you and keep a record of the request.
          </li>
        </ul>
        <p>We keep information longer only when the law requires, or to resolve a dispute or enforce our terms.</p>
      </LegalSection>

      <LegalSection id="delete" title="Delete your data">
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">Instagram:</span>{" "}
            {savesInstagram
              ? "choose Disconnect next to the account in your profile menu."
              : "choose Post to Instagram on a finished video, then Disconnect, or clear the cookies for this site."}{" "}
            This deletes the connection at once. Delete the links and counts of your reels on the Videos page. Also remove
            AyahTV under Integrations, Connected apps in your Meta business settings.
          </li>
          <li>
            <span className="text-fg">YouTube:</span>{" "}
            {YOUTUBE_APPROVED
              ? "delete a video on the Videos page to delete its ID and link from AyahTV. "
              : !savesYouTube && "AyahTV stores no data from your YouTube account. "}
            {savesYouTube &&
              "Choose Disconnect next to the channel in your profile menu to end our access at Google and delete the stored channel and token at once. "}
            You can also remove access in your Google security settings.
          </li>
          <li>
            <span className="text-fg">Account and recitations:</span> delete your own recitations in the Library.
            To delete your account, contact us. Cancel any paid plan on your account page first.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Your rights and choices">
        <p>Depending on where you live, you have some or all of these rights:</p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <span className="text-fg">Access:</span> ask what personal information we hold about you, and get a copy.
          </li>
          <li>
            <span className="text-fg">Correction:</span> ask us to fix wrong information.
          </li>
          <li>
            <span className="text-fg">Deletion:</span> ask us to delete your personal information.
          </li>
          <li>
            <span className="text-fg">Portability:</span> ask for your information in a format you are able to move
            elsewhere.
          </li>
          <li>
            <span className="text-fg">Objection and restriction:</span> ask us to stop or limit some uses of your
            information.
          </li>
          <li>
            <span className="text-fg">Withdrawing consent:</span> disconnect YouTube or Instagram whenever you want.
            Earlier uses stay lawful.
          </li>
          <li>
            <span className="text-fg">Complaints:</span> complain to the data protection authority where you live.
          </li>
        </ul>
        <p>
          To use any of these rights, email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className={LEGAL_LINK_CLASS}>
            {CONTACT_EMAIL}
          </a>
          . We reply within 30 days, and first check the request comes from the account holder. We will not treat you
          differently for using your rights.
        </p>
      </LegalSection>

      <LegalSection title="Notice for United States residents">
        <p>
          Some states, including California, give residents specific privacy rights. In the past 12 months we have
          collected identifiers (such as email and IP addresses), audio you upload, plans you buy, and activity
          on the Services, for the purposes described above. We do not sell personal information, and we do not share personal information
          for cross-context behavioral advertising. With no such sale or sharing, there is nothing to opt out of.
          Residents, or an agent they authorize, are welcome to send requests to the email address below.
        </p>
      </LegalSection>

      <LegalSection title="Security">
        <p>
          Connections to AyahTV are encrypted with HTTPS. Sign-in links and sessions are stored only as one-way hashes,
          {savesInstagram
            ? "tokens for connected social accounts are stored encrypted"
            : "the Instagram connection is stored in an encrypted cookie"}
          , and access to the database is limited to the people
          who run the site. No method of sending or storing information is perfectly secure, so we are unable to
          guarantee absolute security. If a breach affects your information, we will tell you where the law requires.
        </p>
      </LegalSection>

      <LegalSection title="International transfers">
        <p>
          Our service providers operate in several countries, so your information is sometimes stored and processed
          outside the country where you live, under different data protection laws. Where the law requires, we rely on
          recognized safeguards such as standard contractual clauses.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>
          The Services are not aimed at children under 13, and we do not knowingly collect their personal information.
          If you believe a child has given us personal information, email us and we will delete the information.
        </p>
      </LegalSection>

      <LegalSection title="Changes to this policy">
        <p>
          We update this policy when the Services or the law change. Updates appear on this page with a new date. If we
          change how we use Google user data, we will tell you and ask for your consent before using the data in a new
          way.
        </p>
      </LegalSection>

      <ContactSection />
    </LegalPage>
  );
}
