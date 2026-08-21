import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { NotchButton } from '@/components/ui/NotchButton';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { useExperiences, useVenues, useVenueStats } from '@/api/queries';
import { matchExperienceForTeam, matchExperienceForVenue } from '@/lib/experienceMatch';
import { PILLARS, avgPillars, type PillarKey } from '@/lib/pillars';
import { LEAGUE_LABEL, type Game } from '@/api/types';
import { PillarRow } from './PillarRow';
import { STEP_TEXT } from './webParity';

// The gameday rating panel — score a specific game on the four pillars, with
// live benchmarks (what fans here averaged, what Snapback's experts gave the
// venue). Ported from the web's RatePanel.tsx; emits the pillar scores via
// onSave, the caller owns persistence.

const teamShort = (g: Game, side: 'home' | 'away') => g[side].location || g[side].displayName;

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
};

export function RatePanel({
  game,
  onBack,
  onSave,
  initial,
  backLabel = '← Pick another game',
  saveLabel = 'Add to my rankings',
}: {
  game: Game;
  onBack: () => void;
  onSave: (s: Record<PillarKey, number>) => void;
  initial?: Record<PillarKey, number>;
  backLabel?: string;
  saveLabel?: string;
}) {
  const [s, setS] = useState<Record<PillarKey, number>>(initial ?? { fans: 7, food: 7, unique: 7, stadium: 7 });
  const total = avgPillars(s);

  // Benchmarks: what other fans averaged at this venue, and what Snapback's
  // experts scored the matching experience. Both are honest gaps — no data,
  // no number.
  const fan = useVenueStats(game.venue.id, game.venue.name);
  const experiences = useExperiences();
  const venues = useVenues();

  const exp = useMemo(() => {
    const exps = experiences.data;
    if (!exps?.length) return null;
    // The games API doesn't carry venue ids, so resolve the D1 venue by name
    // (teams share buildings across leagues — hoops vs football), falling back
    // to home tenant, then reuse the shared matcher (overrides + auto-match).
    const vn = (game.venue.name || '').toLowerCase();
    const hn = game.home.displayName.toLowerCase();
    const ven =
      (vn ? venues.data?.find(v => v.name.toLowerCase() === vn) : undefined) ??
      venues.data?.find(v => (v.teams || []).some(t => (t.displayName || '').toLowerCase() === hn));
    return (ven && matchExperienceForVenue(ven, exps)) || matchExperienceForTeam(game.home.displayName, exps);
  }, [experiences.data, venues.data, game.venue.name, game.home.displayName]);

  const fanStats = fan.data && fan.data.count > 0 ? fan.data : null;

  return (
    <View className="gap-4">
      <Pressable onPress={onBack} hitSlop={6} className="self-start">
        <Text className={STEP_TEXT}>{backLabel}</Text>
      </Pressable>

      {/* Game summary — web: rounded-lg border-[2.5px] border-ink-soft bg-[#f4f4f4] px-4 py-[13px] */}
      <View className="rounded-lg border-[2.5px] border-ink-soft bg-[#f4f4f4] px-4 py-[13px]">
        <View className="flex-row flex-wrap items-center gap-2">
          <TeamLogo uri={game.away.logo} abbr={game.away.abbr} size={26} />
          <Text className="font-body-x text-[18px] text-ink-soft">{teamShort(game, 'away')}</Text>
          <Text className="font-body-bold text-[13px] text-muted">@</Text>
          <TeamLogo uri={game.home.logo} abbr={game.home.abbr} size={26} />
          <Text className="font-body-x text-[18px] text-ink-soft">{teamShort(game, 'home')}</Text>
        </View>
        <Text className="mt-1.5 font-body-semi text-[12.5px] uppercase tracking-[.3px] text-muted">
          {LEAGUE_LABEL[game.league]}
          {game.venue.name ? ` · ${game.venue.name}` : ''}
          {game.venue.city ? ` · ${game.venue.city}` : ''} · {fmtDate(game.date)}
        </Text>
      </View>

      <View className="gap-5">
        {PILLARS.map(p => (
          <PillarRow
            key={p.key}
            label={p.label}
            desc={p.desc}
            value={s[p.key]}
            fanAvg={fanStats ? fanStats[p.key] : undefined}
            sbx={exp ? exp[p.key] : undefined}
            onChange={n => setS(prev => ({ ...prev, [p.key]: n }))}
          />
        ))}
      </View>

      {/* Footer — web: border-t-2 dashed #ddd pt-5; 44px display score + notched brand CTA.
          RN can't dash a single-side border, so the rule is an SVG line. */}
      <View className="gap-3.5">
        <Svg height={2} width="100%">
          <Line x1="0" y1="1" x2="100%" y2="1" stroke="#ddd" strokeWidth={2} strokeDasharray="6 4" />
        </Svg>
        <View className="flex-row items-baseline justify-center gap-2.5 pt-1.5">
          {/* No lineHeight pin: Anton's glyphs overshoot the em box and iOS
              clips them when the line box is forced to fontSize. */}
          <Text className="font-display text-[44px] text-[#111]">{total.toFixed(1)}</Text>
          <Text className="font-body-bold text-[12px] uppercase tracking-[.5px] text-muted">your score</Text>
        </View>
        <NotchButton title={saveLabel} onPress={() => onSave(s)} className="self-stretch" />
      </View>
    </View>
  );
}
