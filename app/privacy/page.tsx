import type { Metadata } from "next";
import { ContactSection, LegalLink, LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { BRAND_NAME } from "@/lib/brand";

// The contact address comes from the server's environment.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: `What ${BRAND_NAME} collects, why, and how to delete your data.`,
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <LegalSection title="What AyahTV does">
        <p>
          AyahTV makes Quran recitation videos. Your browser builds each video on your own device, and AyahTV does not
          receive a copy unless you post the video to Instagram. AyahTV does not sell personal data, show ads, or use
          your data to train AI models.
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

      <LegalSection id="youtube" title="YouTube and Google data">
        <p>
          Upload to YouTube uses YouTube API Services. When you choose to upload, Google asks you to allow AyahTV to
          add videos to your channel. AyahTV uses the permission only to upload the video you chose, with the title,
          description and settings you entered.
        </p>
        <p>
          The video goes from your browser straight to YouTube. The access token stays in the open page, is never sent
          to or stored on our server, and disappears when you close or reload the page. AyahTV does not read your
          channel, videos or Google profile, and shares no Google data with anyone.
        </p>
        <p>
          AyahTV&apos;s use and transfer of information received from Google APIs adheres to the{" "}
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
          . Videos already uploaded stay on your channel until you delete them there.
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
            Website permissions in your Instagram settings.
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

      <LegalSection title="Changes">
        <p>Updates to this policy appear on this page with a new date.</p>
      </LegalSection>

      <ContactSection />
    </LegalPage>
  );
}
