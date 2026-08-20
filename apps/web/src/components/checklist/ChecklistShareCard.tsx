import { forwardRef } from 'react';
import type { CSSProperties } from 'react';

// Shareable stadium-checklist card — "5/30 NFL STADIUMS" as one tall ADMIT ONE
// ticket, rendered offscreen at story size (1080x1920) and rasterised by
// renderShareCardBlob. Inline styles only: html-to-image serialises computed
// styles, so the card must be self-contained (same rule as BallotShareCard).

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const INK = '#141410';
const YEL = '#F7DF02';
const anton: CSSProperties = { fontFamily: "'Anton','Barlow',sans-serif", fontWeight: 400 };
const upper: CSSProperties = { textTransform: 'uppercase', letterSpacing: '2px', fontWeight: 800 };

export const ChecklistShareCard = forwardRef<
  HTMLDivElement,
  {
    leagueLabel: string; // 'NFL'
    noun: string; // 'stadiums' | 'ballparks' | 'arenas'
    done: number;
    total: number;
    visitedNames: string[];
    handle?: string | null;
  }
>(function ChecklistShareCard({ leagueLabel, noun, done, total, visitedNames, handle }, ref) {
  const now = new Date();
  const stamp = `${MON[now.getMonth()]} ${now.getFullYear()}`;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const shown = visitedNames.slice(0, 10);
  const more = visitedNames.length - shown.length;
  return (
    <div
      ref={ref}
      style={{
        width: 1080,
        height: 1920,
        background: INK,
        position: 'relative',
        overflow: 'hidden',
        fontFamily: "'Barlow',sans-serif",
        padding: '76px 68px',
        backgroundImage: 'radial-gradient(140% 90% at 50% -20%, #2a2a22, #141410 60%)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
      />
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 40 }}>
          <img
            className="sc-cap"
            src="/img/logo.png"
            alt=""
            width={68}
            height={68}
            style={{ borderRadius: 16, boxShadow: '6px 6px 0 #000', background: YEL }}
          />
          <span style={{ ...anton, color: '#fff', fontSize: 44, letterSpacing: 4 }}>SNAPBACK</span>
        </div>

        <div
          style={{
            background: '#fffdf4',
            border: '8px solid #000',
            borderRadius: 32,
            boxShadow: '20px 20px 0 rgba(0,0,0,.55)',
            overflow: 'hidden',
            flex: '0 0 auto',
            margin: 'auto 0',
          }}
        >
          <div
            style={{
              background: YEL,
              borderBottom: '8px solid ' + INK,
              padding: '32px 44px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ ...anton, fontSize: 48, letterSpacing: 3, textTransform: 'uppercase', color: INK }}>
              Stadium checklist
            </span>
            <span
              style={{
                ...anton,
                fontSize: 34,
                letterSpacing: 2,
                color: INK,
                background: '#fffdf4',
                border: '5px solid ' + INK,
                borderRadius: 14,
                padding: '6px 20px',
                boxShadow: '4px 4px 0 ' + INK,
              }}
            >
              {leagueLabel}
            </span>
          </div>
          <div style={{ position: 'relative', borderBottom: '6px dashed ' + INK }}>
            <span
              style={{
                position: 'absolute',
                top: -22,
                left: -26,
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: INK,
                border: '6px solid #000',
              }}
            />
            <span
              style={{
                position: 'absolute',
                top: -22,
                right: -26,
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: INK,
                border: '6px solid #000',
              }}
            />
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '24px 44px 0',
              ...upper,
              fontSize: 23,
              color: '#8a8a7c',
            }}
          >
            <span>{handle ? '@' + handle : 'My checklist'}</span>
            <span>{stamp}</span>
          </div>

          <div style={{ padding: '10px 44px 6px', textAlign: 'center' }}>
            <span style={{ ...anton, fontSize: 210, lineHeight: 1, color: INK, display: 'inline-block' }}>
              <span
                style={{ background: YEL, padding: '0 22px', boxShadow: '10px 10px 0 ' + INK, display: 'inline-block' }}
              >
                {done}
              </span>
              <span style={{ color: '#b9b9ac' }}>/{total}</span>
            </span>
            <span style={{ display: 'block', marginTop: 22, ...upper, fontSize: 30, letterSpacing: 4, color: INK }}>
              {leagueLabel} {noun} visited
            </span>
            <span
              style={{
                display: 'block',
                margin: '26px auto 0',
                width: '86%',
                height: 30,
                border: '5px solid ' + INK,
                borderRadius: 8,
                background: '#eceadf',
                boxShadow: '5px 5px 0 rgba(20,20,16,.25)',
                overflow: 'hidden',
              }}
            >
              <span
                style={{
                  display: 'block',
                  width: `${pct}%`,
                  height: '100%',
                  background: YEL,
                  borderRight: pct > 0 && pct < 100 ? '5px solid ' + INK : 'none',
                }}
              />
            </span>
            <span style={{ display: 'block', marginTop: 12, ...upper, fontSize: 22, color: '#8a8a7c' }}>
              {pct}% of the full set
            </span>
          </div>

          {shown.length ? (
            <div
              style={{
                padding: '22px 44px 30px',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '10px 18px',
                justifyContent: 'center',
              }}
            >
              {shown.map(n => (
                <span
                  key={n}
                  style={{
                    fontSize: 24,
                    fontWeight: 800,
                    color: INK,
                    background: '#f2f0e4',
                    border: '3px solid ' + INK,
                    borderRadius: 999,
                    padding: '8px 20px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span style={{ color: '#b6a900', marginRight: 8 }}>✓</span>
                  {n}
                </span>
              ))}
              {more > 0 ? (
                <span
                  style={{ fontSize: 24, fontWeight: 800, color: '#8a8a7c', padding: '8px 6px', whiteSpace: 'nowrap' }}
                >
                  +{more} more
                </span>
              ) : null}
            </div>
          ) : null}

          <div
            style={{
              borderTop: '6px dashed ' + INK,
              padding: '26px 44px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'repeating-linear-gradient(45deg, rgba(20,20,16,.04) 0 16px, transparent 16px 32px)',
            }}
          >
            <span style={{ ...upper, fontSize: 24, color: '#8a8a7c' }}>
              {total - done > 0 ? `${total - done} to go` : 'The full set'}
            </span>
            <span
              style={{
                ...anton,
                fontSize: 30,
                color: INK,
                background: YEL,
                border: '5px solid ' + INK,
                borderRadius: 14,
                padding: '10px 24px',
                boxShadow: '4px 4px 0 ' + INK,
                textTransform: 'uppercase',
                letterSpacing: 2,
              }}
            >
              Punch the ticket
            </span>
          </div>
        </div>

        <div
          style={{ marginTop: 'auto', textAlign: 'center', ...upper, fontSize: 26, letterSpacing: 3, color: '#cfcfc2' }}
        >
          Track yours at <span style={{ color: YEL }}>sbx.snapbacksports.com</span>
        </div>
      </div>
    </div>
  );
});
