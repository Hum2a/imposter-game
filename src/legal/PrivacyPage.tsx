import { LegalLayout } from './LegalLayout'

export function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy">
      <p className="text-muted-foreground">Last updated: December 25, 2026</p>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">1. Who we are</h2>
        <p className="text-muted-foreground">
          This policy describes how the operator of <strong className="text-foreground">Imposter</strong>{' '}
          (the “Game”) handles information when you play in Discord, on the web, or in related
          clients.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">2. Information we process</h2>
        <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
          <li>
            <strong className="text-foreground">Discord.</strong> When you use the Game as a Discord
            Activity, Discord processes data according to Discord’s policies. We may receive a
            limited identifier, display name, and avatar for gameplay and optional token exchange
            through our backend.
          </li>
          <li>
            <strong className="text-foreground">Gameplay & sessions.</strong> To run rounds in real
            time, your client connects to a game server (e.g. Partykit). That may include your
            player id, display name, clues, votes, and related game state for the duration of the
            session.
          </li>
          <li>
            <strong className="text-foreground">Optional online profile.</strong> If you enable
            cloud features, we may use Supabase (or similar) to store an account identifier, display
            name, optional email (if you sign up with email), the rounds you finish, daily puzzle
            results, word lists and packs you save, friends, blocks and invites, and when you were
            last online so friends can see it.
          </li>
          <li>
            <strong className="text-foreground">Table totals.</strong> The game server adds one to a
            daily total when a table fills up, starts, gives clues, votes, finishes and plays again.
            With it goes only whether that was the website or Discord, a rough number of players and
            which built-in word pack.
          </li>
          <li>
            <strong className="text-foreground">Error reports.</strong> When something breaks we keep
            a technical message, where in our code it happened and which version, for 90 days. Names,
            words, room codes and addresses are taken out first. Browsers that ask not to be tracked
            send none.
          </li>
          <li>
            <strong className="text-foreground">Table logs.</strong> To find out why a table got
            stuck, our server notes when somebody sits down, leaves, writes a clue or votes, for up
            to a week. It calls people “p1” and “p2”, and never notes names, words, clues, votes or
            room codes.
          </li>
          <li>
            <strong className="text-foreground">Visit totals.</strong> On the website we add one to a
            daily total when a tab opens the site, sits down, starts a round, finishes one or plays
            again, along with how it arrived (for example an invite link or a QR code). We also
            count, here and in Discord, whether pages felt good, fair or poor in speed, and whether
            that was on a computer, a phone or a slower device. Nothing about you, the table or the
            words is sent, and no device is recognised. We do not count browsers that ask not to be
            tracked.
          </li>
          <li>
            <strong className="text-foreground">Shared replays.</strong> Anyone who played a round
            can share it as a link. The copy holds names, drawn faces, clues, votes and the words,
            and never account ids or photos. It deletes itself after a week. The person who shared
            it, or the host, can take it down until the next round starts.
          </li>
          <li>
            <strong className="text-foreground">Public tables.</strong> When a host lists a table,
            anyone can see the host’s name, how many are playing, the word pack and the language. If
            you report a table we keep the reason and a scrambled form of your network address for a
            day, so each person counts once. If you report a player there, their name and what they
            wrote that round go into our server logs, which delete themselves within days, and
            scrambled forms of both your addresses are kept for a week. Someone reported by several
            people at different tables is kept out of public tables for up to a week, and we
            remember a scrambled form of their address and browser for a month after that.
          </li>
          <li>
            <strong className="text-foreground">Your record.</strong> Finished rounds are kept in
            your browser so we can show your numbers and badges. With an online profile they are
            kept with your account too. Your record is private unless you turn on sharing. While
            sharing is on, anyone with the link can see your name, picture, numbers and badges. The
            link stops working when you turn it off.
          </li>
          <li>
            <strong className="text-foreground">Analytics.</strong> If enabled, we may use
            privacy-oriented analytics (e.g. Plausible) with aggregated event names. We avoid
            sending personal identifiers in those events where possible.
          </li>
          <li>
            <strong className="text-foreground">Technical data.</strong> Hosts and CDNs (e.g.
            Cloudflare) may process IP addresses, TLS metadata, and logs for security and delivery.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">3. Purposes & legal bases</h2>
        <p className="text-muted-foreground">
          We process data to provide the Game, maintain security, fix bugs, and understand aggregate
          usage. Where GDPR applies, we rely on contract (providing the service), legitimate
          interests (security and improvement), and consent where required (for example optional
          analytics or marketing cookies if ever added).
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">4. Sharing</h2>
        <p className="text-muted-foreground">
          We use service providers (such as Discord, Partykit, Supabase, Cloudflare, and optional
          analytics vendors) to run the Game. They process data on our behalf under their terms. We
          do not sell your personal information as traditionally defined in US “sale” laws for the
          core operation of this template; adjust this sentence if your practices change.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">5. Retention</h2>
        <p className="text-muted-foreground">
          What a table keeps on the game server is deleted a day after the last person leaves. What belongs to your account is kept until
          you delete the account. An online guest profile that nobody uses for a year is deleted by
          itself. Notes about which features were used and friend requests go after 90 days, when
          you were last online after 30 days, and invites after a day. Encrypted backups of the
          database are deleted after 30 days, so what you delete is gone from those by then too.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">6. Children</h2>
        <p className="text-muted-foreground">
          The Game is not directed at children under 13 (or the minimum age required in your
          region). Do not provide personal information if you are under that age.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">7. Your rights</h2>
        <p className="text-muted-foreground">
          Depending on where you live, you may have rights to access, correct, delete, or export
          certain data, or to object to some processing. You can do the main ones yourself: open your
          profile on the website and choose “Download my data” or “Delete my account”. Deleting is
          immediate and cannot be undone. In other players’ round history you then have no name and
          no id, except where one name was written together with others. For anything else, contact
          the operator. You may also lodge a complaint with a data protection authority.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">8. International transfers</h2>
        <p className="text-muted-foreground">
          Providers may process data in the United States, the EU, and other regions. We use
          providers that offer appropriate safeguards where required.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">9. Changes</h2>
        <p className="text-muted-foreground">
          We may update this policy. The “Last updated” date will change when we do.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">10. Template notice</h2>
        <p className="text-muted-foreground">
          This policy is a starter template. It is not legal advice. Adapt it with a professional
          for your jurisdiction, analytics stack, and data flows.
        </p>
      </section>

      <p className="border-t border-border/60 pt-6 text-muted-foreground">
        See also our{' '}
        <a href="/terms" className="text-primary underline-offset-4 hover:underline">
          Terms of Service
        </a>
        .
      </p>
    </LegalLayout>
  )
}
