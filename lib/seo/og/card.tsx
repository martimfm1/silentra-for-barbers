import { ImageResponse } from 'next/og';
import {
  interRegular,
  interRegularExt,
  interSemiBold,
  interSemiBoldExt,
} from './fonts';
import { logoDataUrl } from './logo';

export const OG_SIZE = { width: 1200, height: 630 } as const;

/** Facts on the light panel. `marked` puts the emerald marker on one row. */
export type OgRow = { label: string; value?: string; marked?: boolean };

export type OgCard = {
  headline: string;
  /** What the panel is about. Required when the rows are only an example. */
  panelTitle?: string;
  rows: readonly OgRow[];
  /** Small line next to the logo. Defaults to the brand name. */
  signature?: string;
};

const CANVAS = '#101010';
const PANEL = '#F5F5F5';
const MAX_ROWS = 5;

const decode = (value: string) => {
  const buffer = Buffer.from(value, 'base64');
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
};

/**
 * Keeps only what the embedded fonts can draw. Anything else would make the
 * renderer look for fonts or emoji on a third-party server.
 */
export function printable(text: string): string {
  return text
    .normalize('NFC')
    .replace(
      /[^\u0020-\u007E\u00A0-\u017F\u2013\u2014\u2018\u2019\u201C\u201D\u2026\u20AC]/g,
      ' ',
    )
    .replace(/[ \t\n]+/g, ' ')
    .trim();
}

export function clip(text: string, max: number): string {
  const clean = printable(text);
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return (
    (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, '') +
    '…'
  );
}

function headlineSize(text: string): number {
  const longestWord = Math.max(...text.split(' ').map((word) => word.length));
  if (longestWord > 15) return 54;
  if (text.length <= 34) return 84;
  if (text.length <= 52) return 72;
  if (text.length <= 78) return 60;
  return 50;
}

/** One share image: a large statement and a light panel with real facts. */
export function renderOgCard(card: OgCard): ImageResponse {
  const headline = clip(card.headline, 110);
  const rows = card.rows.slice(0, MAX_ROWS);
  const rowHeight = rows.length <= 3 ? 112 : rows.length === 4 ? 100 : 84;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        backgroundColor: CANVAS,
        color: PANEL,
        fontFamily: 'Inter',
      }}
    >
      <div
        style={{
          width: 660,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 40px 60px 64px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <img src={logoDataUrl} width={56} height={56} alt="" />
          <div
            style={{
              display: 'flex',
              marginLeft: 18,
              fontSize: 26,
              fontWeight: 600,
              letterSpacing: '-0.02em',
            }}
          >
            {clip(card.signature ?? 'Silentra for Barbers', 34)}
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: headlineSize(headline),
            fontWeight: 600,
            lineHeight: 1.03,
            letterSpacing: '-0.05em',
          }}
        >
          {headline}
        </div>
      </div>

      <div
        style={{
          width: 540,
          height: 630,
          display: 'flex',
          paddingTop: 56,
        }}
      >
        <div
          style={{
            width: 580,
            height: 620,
            display: 'flex',
            flexDirection: 'column',
            flexShrink: 0,
            backgroundColor: PANEL,
            color: CANVAS,
            borderTopLeftRadius: 36,
            padding: '36px 88px 0 44px',
          }}
        >
          {card.panelTitle ? (
            <div
              style={{
                display: 'flex',
                height: 52,
                fontSize: 24,
                color: '#575757',
                letterSpacing: '-0.01em',
              }}
            >
              {clip(card.panelTitle, 38)}
            </div>
          ) : null}
          {rows.map((row, index) => (
            <div
              key={index}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                height: rowHeight,
                borderTop:
                  index === 0 && !card.panelTitle
                    ? '0px solid #D4D4D4'
                    : '2px solid #D4D4D4',
                fontSize: 30,
                fontWeight: 600,
                letterSpacing: '-0.03em',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                {row.marked ? (
                  <div
                    style={{
                      display: 'flex',
                      width: 14,
                      height: 14,
                      borderRadius: 14,
                      marginRight: 16,
                      backgroundColor: '#10B981',
                    }}
                  />
                ) : null}
                <div style={{ display: 'flex', flex: 1, lineHeight: 1.15 }}>
                  {clip(row.label, row.value ? 34 : 52)}
                </div>
              </div>
              {row.value ? (
                <div
                  style={{
                    display: 'flex',
                    marginLeft: 20,
                    flexShrink: 0,
                    color: '#575757',
                    fontWeight: 400,
                  }}
                >
                  {clip(row.value, 18)}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>,
    {
      ...OG_SIZE,
      fonts: [
        { name: 'Inter', data: decode(interRegular), weight: 400 },
        { name: 'Inter', data: decode(interSemiBold), weight: 600 },
        { name: 'InterExt', data: decode(interRegularExt), weight: 400 },
        { name: 'InterExt', data: decode(interSemiBoldExt), weight: 600 },
      ],
      headers: {
        'Cache-Control':
          'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800',
      },
    },
  );
}
