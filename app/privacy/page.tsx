import type { Metadata } from "next";
import { ContactSection, LegalLink, LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: `What ${BRAND_NAME} collects, why, and how to delete your data.`,
};

export default function PrivacyPage() {
  return (
    <LegalPage title={`${BRAND_NAME} privacy policy`}>
      <LegalSection title="Summary">
        <p>
          This policy explains what data AyahTV collects, how AyahTV uses, stores, shares and deletes your data, and how
          AyahTV handles data from Google and YouTube. The policy applies to the website ayahtv.com.
        </p>
      </LegalSection>

      <LegalSection title="What AyahTV does">
        <p>
          AyahTV makes Quran recitation videos. Your browser builds each video on your own device, and AyahTV does not
          receive a copy unless you post the video to Instagram. AyahTV does not sell personal data, show ads, or use
          your data to train AI models.
        </p>
      </LegalSection>

      <LegalSection id="youtube" title="YouTube and Google user data">
        <p>
          Upload to YouTube is optional and uses YouTube API Services. This section covers all Google user data AyahTV
          handles.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <span className="text-fg">Data accessed:</span> when you choose to upload, Google asks you to grant one
            permission, youtube.upload, which Google describes as &quot;Manage your YouTube videos&quot;. Google then
            gives your browser a temporary access token. After the upload, YouTube returns the ID of the new video.
            AyahTV does not read your Google profile, email, contacts, channel details, or other videos.
          </li>
          <li>
            <span className="text-fg">How the data is used:</span> only to upload the video you chose, with the title,
            description, audience and visibility settings you entered, and to show you a link to the result.
          </li>
          <li>
            <span className="text-fg">Storage and protection:</span> the access token stays in the memory of the open
            page and travels over an encrypted connection straight to Google. The token and video never reach the AyahTV
            server, and AyahTV stores no Google user data.
          </li>
          <li>
            <span className="text-fg">Sharing:</span> AyahTV does not sell, rent or share Google user data with anyone.
            The video and details go only to YouTube, at your request.
          </li>
          <li>
            <span className="text-fg">Retention and deletion:</span> the token disappears when you close or reload the
            page, and Google expires the token after about an hour. With nothing stored, AyahTV has no Google data to
            delete. Videos already uploaded stay on your channel until you delete them there.
          </li>
          <li>
            <span className="text-fg">AI:</span> AyahTV does not use Google user data to develop, improve or train AI
            models, and no person at AyahTV reads the data.
          </li>
        </ul>
        <p>
          AyahTV&apos;s use and transfer to any other app of information received from Google APIs will adhere to the{" "}
          <LegalLink href="https://developers.google.com/terms/api-services-user-data-policy">
            Google API Services User Data Policy
          </LegalLink>
          , including the Limited Use requirements. Google handles your data under the{" "}
          <LegalLink href="https://policies.google.com/privacy">Google Privacy Policy</LegalLink>.
        </p>
        <p>
          To remove AyahTV&apos;s access, open your{" "}
          <LegalLink href="https://security.google.com/settings/security/permissions">
            Google security settings
          </LegalLink>
          .
        </p>
      </LegalSection>

      <LegalSection title="What AyahTV collects">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <span className="text-fg">Email address:</span> when you sign in. AyahTV emails you a sign-in link and keeps
            a cookie on your device for 30 days.
          </li>
          <li>
            <span className="text-fg">Recitations you publish:</span> the audio, title, reciter name, ayah times,
            upvotes and reports. Published recitations are public. Anonymous ones hide your name from visitors, and
            site admins still see the account.
          </li>
          <li>
            <span className="text-fg">Audio you ask AyahTV to time:</span> the recording goes to our server and on to a
            transcription service, OpenRouter or AssemblyAI, which handle audio under their own policies.
          </li>
          <li>
            <span className="text-fg">Settings:</span> your Studio choices stay in your browser.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="How AyahTV uses this information">
        <p>
          AyahTV uses your email address to sign you in, published recitations to run the Community page, and uploaded
          audio to find which ayahs are recited and when. Nothing is used for advertising or profiling. Admins look at
          accounts and recitations only to run the site, handle reports and stop abuse.
        </p>
      </LegalSection>

      <LegalSection id="instagram" title="Instagram data">
        <p>
          When you connect Instagram, AyahTV receives your account ID, username and an access token. These sit in an
          encrypted cookie on your device for up to 60 days and are used only to post the reels you choose. AyahTV
          keeps no copy in a database.
        </p>
        <p>
          Posting a reel places your video in temporary storage at a hard-to-guess web address, where Instagram
          collects the file. AyahTV deletes the file once Instagram publishes or rejects the reel. Uploads left
          unfinished for a day are deleted the next time someone posts a reel.
        </p>
      </LegalSection>

      <LegalSection id="delete" title="Delete your data">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <span className="text-fg">Instagram:</span> choose Post to Instagram on a finished video, then Disconnect,
            or clear the cookies for this site. Both delete your Instagram data at once. Also remove AyahTV under
            Integrations, Connected apps in your Meta business settings.
          </li>
          <li>
            <span className="text-fg">YouTube:</span> AyahTV stores no YouTube data. Remove access in your Google
            security settings.
          </li>
          <li>
            <span className="text-fg">Account and recitations:</span> delete your own recitations on the Community
            page. To delete your account, contact us.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Other services">
        <p>
          Hostinger hosts the site and database, and Cloudflare stores published audio. Your browser also loads fonts
          from Google, recitations from Quran audio providers and the Internet Archive, and backgrounds from Pexels.
          These services see your IP address when your browser contacts them.
        </p>
      </LegalSection>

      <LegalSection title="How long AyahTV keeps data">
        <p>
          Account details stay until you ask to delete the account, and published recitations stay until you delete
          them. Audio sent for timing is used for the request and is not published.
        </p>
      </LegalSection>

      <LegalSection title="Security and children">
        <p>
          Connections to AyahTV are encrypted, and access to the database is limited to the people who run the site.
          AyahTV is not aimed at children under 13 and does not knowingly collect their data.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>Updates to this policy appear on this page with a new date.</p>
      </LegalSection>

      <ContactSection />
    </LegalPage>
  );
}
