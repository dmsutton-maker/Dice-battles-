import { pageMetadata } from '@/lib/metadata';
import { APP_STORE_LIVE, APP_STORE_URL, PLAY_STORE_LIVE, PLAY_STORE_URL } from '@/lib/appStore';
import Image from 'next/image';
import Link from 'next/link';
import { SitePage } from '@/components/site/SitePage';
import { colors, fonts } from '@/components/site/tokens';
import styles from '../../site.module.css';
import { faqList, getSiteContent, highlightList, labelList, sectionList, text } from '@/lib/content';

// Editable in the admin, with the copy below as the default.
export const generateMetadata = pageMetadata('dice_battles', {
  title: 'Dice Battles: Color Rush — a free family dice game for all ages',
  description:
    'A free family dice game for iPhone, iPad and Android. Two dice, six colors, six prisoners to set free. Roll both dice — match the colors and a prisoner runs free. First to free all six wins. Nothing to read and nothing to count, so a five-year-old and a grandparent can play the same game at the same table.',
  path: '/apps/dice-battles-color-rush',
});

export const dynamic = 'force-dynamic';

const HIGHLIGHT_TINTS = [colors.cyanTint, colors.cream, colors.orangeTint, colors.yellowTint];

/** Badge colours, cycled so any number of badges still reads as a set. */
const PILL_TINTS = [
  { bg: colors.cyanTint, ink: colors.cyanText },
  { bg: colors.cream, ink: colors.yellowDeepText },
  { bg: colors.orangeTint, ink: colors.orangeText },
];

const DEFAULT_HIGHLIGHTS = [
  {
    title: 'Colors, not numbers',
    body: 'Every dice face is a color, so there are no pips to squint at and no numbers to read. Anyone can play from the first roll.',
  },
  {
    title: 'Two players, one phone',
    body: 'Split screen, both halves live at once — put the phone on the table between you and nothing gets passed back and forth. No wifi, no second phone, nobody left out.',
  },
  {
    title: 'Four ways to play',
    body: 'Color Rush to learn on, Ultimate where a color you already freed sends that prisoner back, Skirmish with one shared jail, and Color War where you each race for your own color.',
  },
  {
    title: 'Nothing to sign up for',
    body: 'No accounts and no analytics. Download it and play — Friends is the one optional extra, and it borrows your Game Center name rather than asking you to invent one.',
  },
];

const DEFAULT_FAQS = [
  {
    q: 'Does the game have ads?',
    a: 'One full-screen ad after every third finished game, and nothing else — never during a game. They are always non-personalised and G-rated.',
  },
  {
    q: 'Do I need to create an account?',
    a: 'No sign-in, no account, nothing to lose. Open it and play. Friends is the one optional extra, and it uses your Game Center name rather than asking you to make one up.',
  },
  {
    q: 'Is any data collected about me or my family?',
    a: 'No analytics and no tracking. If you use Friends, your Game Center name, your trophies and your friend list are stored so friends can see them. Bug reports and the contact form send what you write. Our Privacy Policy spells all of it out.',
  },
  {
    q: 'Do I need to be able to read to play?',
    a: 'No. Every dice face is a color rather than a number or a pattern of pips, so nothing on the board needs reading — which suits pre-readers and anyone who would rather not squint.',
  },
  {
    q: 'Who is it for?',
    a: 'Anyone from about five upward. It was invented at a family kitchen table and it plays best that way — grandparents and grandchildren on the same board, nobody at a disadvantage.',
  },
];

export default async function DiceBattlesAppPage() {
  const content = await getSiteContent();
  const description = text(
    content,
    'dice_battles.description',
    'Two dice, six colors, six prisoners to set free. Roll both dice — match the colors and a prisoner runs free. First to free all six wins. Nothing to read and nothing to count, so a five-year-old and a grandparent can play the same game at the same table.',
  );
  const ctaSubhead = text(
    content,
    'dice_battles.cta_subhead',
    'We read every message ourselves — usually pretty quickly.',
  );
  const highlights = highlightList(content, 'dice_battles.highlights', DEFAULT_HIGHLIGHTS);
  const faqs = faqList(content, 'dice_battles.faq', DEFAULT_FAQS);
  const extraSections = sectionList(content, 'dice_battles.extra_sections', []);
  const pills = labelList(content, 'dice_battles.pills', [
    'No accounts',
    'No tracking',
    'Ages 4+',
  ]);
  const ctaTitle = text(content, 'dice_battles.cta_title', 'Report a problem, or just say hi');

  return (
    <SitePage active="Games">
      <main>
        <section
          className="psg-wrap"
          style={{ padding: '20px 56px 8px', maxWidth: 1200, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}
        >
          {/* The padding is tap area on an 18px line (Apple asks for 44); it draws nothing. */}
          <Link href="/games" className={styles.link} style={{ font: `700 13px ${fonts.body}`, color: colors.yellowDeepText, padding: '13px 0' }}>
            &larr; All games
          </Link>
        </section>

        <section
          className="psg-wrap"
          style={{ padding: '20px 56px 0', maxWidth: 1200, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}
        >
          <div className="psg-row-wrap" style={{ display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap' }}>
            <Image
              src="/images/dice-battles-icon.png"
              alt="Dice Battles: Color Rush icon"
              width={128}
              height={128}
              style={{ borderRadius: 26, objectFit: 'cover', flexShrink: 0, boxShadow: '0 12px 30px rgba(0,0,0,0.14)' }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minWidth: 220 }}>
              <h1 style={{ font: `800 34px/1.15 ${fonts.heading}`, margin: 0, color: colors.ink }}>
                Dice Battles: Color Rush
                {/* ™, not ®: claimed, not yet registered. */}
                <sup style={{ fontSize: '0.45em', marginLeft: 2 }}>™</sup>
              </h1>
              <p
                style={{
                  font: `600 16px/1.6 ${fonts.body}`,
                  color: colors.secondary,
                  margin: 0,
                  maxWidth: 480,
                  textWrap: 'pretty',
                }}
              >
                {description}
              </p>
              {pills.length > 0 && (
                <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
                  {pills.map((label, i) => {
                    const tint = PILL_TINTS[i % PILL_TINTS.length];
                    return (
                      <span
                        key={label}
                        style={{
                          padding: '8px 16px',
                          background: tint.bg,
                          color: tint.ink,
                          font: `700 12.5px ${fonts.body}`,
                          borderRadius: 999,
                        }}
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              )}
              {APP_STORE_LIVE && (
                <a
                  href={APP_STORE_URL}
                  className={styles.link}
                  style={{ alignSelf: 'flex-start', marginTop: 12 }}
                  aria-label="Download on the App Store"
                >
                  {/* Apple's own badge artwork, as its guidelines ask. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/badges/app-store-badge.svg" alt="Download on the App Store" style={{ height: 56, display: 'block' }} />
                </a>
              )}
              {PLAY_STORE_LIVE && (
                <a
                  href={PLAY_STORE_URL}
                  className={styles.link}
                  style={{ alignSelf: 'flex-start', marginTop: 4, marginLeft: -10 }}
                  aria-label="Get it on Google Play"
                >
                  {/* Google's badge ships with built-in clear space, so it is
                      drawn taller and nudged left to LOOK the same size as
                      Apple's. Do not edit the artwork itself - Google's
                      guidelines forbid modifying the badge. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/badges/google-play-badge.png" alt="Get it on Google Play" style={{ height: 82, display: 'block' }} />
                </a>
              )}
            </div>
          </div>
        </section>

        {/*
          The trailer (David, 13 Oct 2026: "make a video to showcase the
          game on the website ... with big action sequences"). Rendered
          from the game itself by tools/trailer.

          SELF-HOSTED on purpose. A YouTube or Vimeo embed would load a
          third party's scripts and cookies on every visit, and this site
          loads nothing from anybody else — which is the only reason it
          needs no cookie banner. tests/website.test.ts keeps it that way.

          muted + playsInline is what lets an iPhone or iPad play it in
          the page by itself; without both, iOS Safari refuses to
          autoplay and shows a frozen first frame.
        */}
        <section
          className="psg-wrap"
          style={{ padding: '32px 56px 0', maxWidth: 1200, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}
        >
          <video
            src="/videos/dice-battles-trailer.mp4"
            poster="/videos/dice-battles-trailer.jpg"
            autoPlay
            muted
            loop
            playsInline
            controls
            preload="metadata"
            aria-label="Dice Battles: Color Rush trailer — dice raining onto the castle, Fire dice blazing across Volcano Rim, Ice dice freezing a pond, and a storm of dice at sunset"
            style={{
              display: 'block',
              width: '100%',
              maxWidth: 960,
              aspectRatio: '16 / 9',
              borderRadius: 20,
              background: '#1d1a2e',
              boxShadow: '0 12px 30px rgba(0,0,0,0.14)',
            }}
          />
        </section>

        <section
          className="psg-wrap"
          style={{ padding: '36px 56px 0', maxWidth: 1200, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}
        >
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            <Image
              src="/images/game-screenshot-1.png"
              alt="Dice Battles: two color dice landing on a sky-castle board — match them and a prisoner goes free"
              width={260}
              height={565}
              style={{ borderRadius: 20, boxShadow: '0 12px 30px rgba(0,0,0,0.14)', objectFit: 'cover' }}
            />
            <Image
              src="/images/game-screenshot-2.png"
              alt="Dice Battles two-player split screen: one phone flat on the table, a board facing each player"
              width={260}
              height={565}
              style={{ borderRadius: 20, boxShadow: '0 12px 30px rgba(0,0,0,0.14)', objectFit: 'cover' }}
            />
          </div>
        </section>

        <section
          className="psg-wrap"
          style={{ padding: '56px 56px 0', maxWidth: 1200, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}
        >
          <h2 style={{ font: `800 12px ${fonts.body}`, letterSpacing: '0.05em', textTransform: 'uppercase', color: colors.orangeText, margin: 0 }}>
            Highlights
          </h2>
          <div className="psg-grid-2" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20, marginTop: 20 }}>
            {highlights.map((h, i) => (
              <div key={h.title} style={{ padding: 26, borderRadius: 18, background: HIGHLIGHT_TINTS[i % HIGHLIGHT_TINTS.length], display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ font: `800 17px ${fonts.heading}`, color: colors.ink }}>{h.title}</span>
                <span style={{ font: `600 14px/1.55 ${fonts.body}`, color: colors.body }}>{h.body}</span>
              </div>
            ))}
          </div>
        </section>

        <section
          className="psg-wrap"
          style={{ padding: '56px 56px 0', maxWidth: 1200, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}
        >
          <h2 style={{ font: `800 12px ${fonts.body}`, letterSpacing: '0.05em', textTransform: 'uppercase', color: colors.orangeText, margin: 0 }}>
            FAQ
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 20, maxWidth: 720 }}>
            {faqs.map((item) => (
              <details key={item.q} className={styles.details} style={{ padding: '18px 22px', borderRadius: 14, background: colors.offWhite }}>
                <summary style={{ font: `700 15px ${fonts.body}`, color: colors.ink, cursor: 'pointer' }}>{item.q}</summary>
                <p style={{ font: `600 14px/1.6 ${fonts.body}`, color: colors.secondary, margin: '10px 0 0' }}>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {extraSections.map((s) => (
          <section
            key={s.heading}
            className="psg-wrap"
            style={{ padding: '56px 56px 0', maxWidth: 1200, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}
          >
            <div style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 style={{ font: `800 20px ${fonts.heading}`, color: colors.ink, margin: 0 }}>{s.heading}</h2>
              <p style={{ font: `600 15px/1.6 ${fonts.body}`, color: colors.body, margin: 0 }}>{s.body}</p>
            </div>
          </section>
        ))}

        <section
          className="psg-wrap"
          style={{ padding: '56px 56px 90px', maxWidth: 1200, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}
        >
          <div
            className="psg-row-wrap"
            style={{
              borderRadius: 20,
              background: colors.ink,
              padding: '40px 44px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 24,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ font: `800 18px ${fonts.heading}`, color: '#fff' }}>{ctaTitle}</span>
              <span style={{ font: `600 14px/1.5 ${fonts.body}`, color: 'rgba(255,255,255,0.7)' }}>
                {ctaSubhead}
              </span>
            </div>
            <a
              href="mailto:support@papershipstudio.com"
              className={styles.pillButton}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '13px 24px',
                background: '#fff',
                color: colors.ink,
                font: `800 14px ${fonts.body}`,
                borderRadius: 999,
                flexShrink: 0,
                textDecoration: 'none',
              }}
            >
              support@papershipstudio.com
            </a>
          </div>
        </section>
      </main>
    </SitePage>
  );
}
