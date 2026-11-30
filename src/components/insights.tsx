// Chart building blocks for the Progress page. One quiet visual language: bone marks on espresso, thin
// lines, 4px rounded bar ends on a single baseline, brass only for PRs, olive only for "goal hit".
// Every chart can be tapped to read a value, and every card can switch to a plain table of the numbers.
import { type ReactNode, useState } from 'react';
import { type GestureResponderEvent, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { colors, fonts, radius, space } from '../theme';
import { Card, Icon, Row } from './ui';

/** Single-hue ramp for "how much" (validated against the card surface): light = more. */
export const RAMP = ['#6E5D50', '#94816F', '#BBAA96', '#E8E0D2'];
const GRID = 'rgba(232, 224, 210, 0.10)';
const MARK = colors.latte;
const MUTED_MARK = '#94816F';
const PR = colors.brass;
const GOOD = colors.olive;

// ───────────────────────── Card wrapper ─────────────────────────

export function ChartCard({
  title,
  subtitle,
  table,
  children,
  right,
}: {
  title: string;
  subtitle?: string;
  /** rows for the "Show numbers" view: [label, value] */
  table?: [string, string][];
  children: ReactNode;
  right?: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card style={{ gap: space(3) }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={st.title}>{title}</Text>
          {subtitle ? <Text style={st.sub}>{subtitle}</Text> : null}
        </View>
        {right}
        {table?.length ? (
          <Pressable
            onPress={() => setAsTable((v) => !v)}
            hitSlop={8}
            accessibilityLabel={asTable ? `Show ${title} as a chart` : `Show ${title} as numbers`}
          >
            <Icon name={asTable ? 'bar-chart-outline' : 'list-outline'} size={17} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </Row>
      {asTable && table ? <Table rows={table} /> : children}
    </Card>
  );
}

function Table({ rows }: { rows: [string, string][] }) {
  return (
    <View>
      {rows.map(([k, v], i) => (
        <Row
          key={i}
          style={{ justifyContent: 'space-between', paddingVertical: 5, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}
        >
          <Text style={st.cell}>{k}</Text>
          <Text style={[st.cell, { color: colors.cream }]}>{v}</Text>
        </Row>
      ))}
    </View>
  );
}

/** The line above a chart that shows what you tapped. */
function Readout({ text, hint }: { text?: string; hint: string }) {
  return <Text style={[st.readout, !text && { color: colors.textFaint }]}>{text ?? hint}</Text>;
}

// ───────────────────────── Figures ─────────────────────────

/** A number with an optional change vs the previous period (▲/▼ + words, never colour alone). */
export function DeltaTile({
  label,
  value,
  unit,
  delta,
  upIsGood = true,
  width,
  compare = false,
}: {
  label: string;
  value: string;
  unit?: string;
  /** percent change vs the previous period */
  delta?: number;
  upIsGood?: boolean;
  width?: number;
  /** show the "vs before" line (a comparison tile) */
  compare?: boolean;
}) {
  const flat = delta == null || Math.abs(delta) < 0.5;
  const good = !flat && delta! > 0 === upIsGood;
  return (
    <View style={[st.tile, width ? { width } : { flexGrow: 1, flexBasis: '45%' }]}>
      <Text style={st.tileLabel}>{label}</Text>
      <Text style={st.tileValue}>
        {value}
        {unit ? <Text style={st.tileUnit}>{` ${unit}`}</Text> : null}
      </Text>
      {!compare ? null : delta === undefined ? (
        <Text style={st.tileDelta}>no earlier data</Text>
      ) : (
        <Row gap={1}>
          {!flat ? <Icon name={delta > 0 ? 'caret-up' : 'caret-down'} size={11} color={good ? GOOD : colors.danger} /> : null}
          <Text style={[st.tileDelta, !flat && { color: good ? '#A9A77E' : colors.danger }]}>
            {flat ? 'same as before' : `${delta > 0 ? '+' : ''}${Math.round(delta)}% vs before`}
          </Text>
        </Row>
      )}
    </View>
  );
}

// ───────────────────────── Columns ─────────────────────────

export function Columns({
  data,
  width,
  height = 130,
  goal,
  goalLabel,
  format,
  hint = 'Tap a bar for its value',
}: {
  data: { label: string; value: number; tip: string; pr?: boolean }[];
  width: number;
  height?: number;
  /** dashed reference line; bars at or above it turn olive */
  goal?: number;
  goalLabel?: string;
  format: (n: number) => string;
  hint?: string;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const max = niceMax(Math.max(goal ?? 0, ...data.map((d) => d.value), 1));
  const top = 14;
  const h = height - top;
  const slot = width / Math.max(1, data.length);
  const bw = Math.min(24, Math.max(4, slot - 4));
  const y = (v: number) => top + h - (v / max) * h;
  const every = Math.max(1, Math.ceil(data.length / 5));
  return (
    <View>
      <Readout text={sel != null ? data[sel]?.tip : undefined} hint={hint} />
      <View>
        <Svg width={width} height={height}>
          {[0.5, 1].map((f) => (
            <Line key={f} x1={0} x2={width} y1={y(max * f)} y2={y(max * f)} stroke={GRID} strokeWidth={1} />
          ))}
          {goal ? (
            <Line x1={0} x2={width} y1={y(goal)} y2={y(goal)} stroke={colors.latte} strokeDasharray="3 4" strokeWidth={1} opacity={0.7} />
          ) : null}
          {data.map((d, i) => {
            const bh = d.value > 0 ? Math.max(2, (d.value / max) * h) : 0;
            const x = i * slot + (slot - bw) / 2;
            const fill = d.pr ? PR : goal != null && d.value >= goal ? GOOD : MARK;
            return bh ? (
              <Path key={i} d={topRounded(x, top + h - bh, bw, bh, 4)} fill={fill} opacity={sel == null || sel === i ? 1 : 0.45} />
            ) : (
              <Rect key={i} x={x} y={top + h - 1} width={bw} height={1} fill={GRID} />
            );
          })}
        </Svg>
        <Row gap={0} style={{ position: 'absolute', left: 0, top: 0, height, width }}>
          {data.map((d, i) => (
            <Pressable key={i} onPress={() => setSel(sel === i ? null : i)} style={{ width: slot, height }} accessibilityLabel={d.tip} />
          ))}
        </Row>
        <Text style={[st.axis, { position: 'absolute', left: 0, top: 0 }]}>{format(max)}</Text>
        {goal && goalLabel ? (
          <Text style={[st.axis, { position: 'absolute', right: 0, top: Math.max(0, y(goal) - 14) }]}>{goalLabel}</Text>
        ) : null}
      </View>
      <View style={{ height: 14, marginTop: 4 }}>
        {data.map((d, i) =>
          // every few bars, counted back from the newest so the latest week is always labelled
          (data.length - 1 - i) % every === 0 ? (
            <Text
              key={i}
              style={[
                st.axis,
                { position: 'absolute', width: 56, textAlign: 'center', left: Math.min(width - 56, Math.max(0, i * slot + slot / 2 - 28)) },
              ]}
              numberOfLines={1}
            >
              {d.label}
            </Text>
          ) : null,
        )}
      </View>
    </View>
  );
}

// ───────────────────────── Trend (dots + smoothed line) ─────────────────────────

export function Trend({
  points,
  smooth,
  width,
  height = 150,
  goal,
  goalLabel,
  formatY,
  tip,
  smoothLabel,
  rawLabel,
  domain,
}: {
  points: { t: number; v: number; pr?: boolean }[];
  /** a rolling average drawn as the line (same length as points) */
  smooth?: number[];
  width: number;
  height?: number;
  goal?: number;
  goalLabel?: string;
  formatY: (n: number) => string;
  tip: (i: number) => string;
  smoothLabel?: string;
  rawLabel?: string;
  /** fixed y range, e.g. a 1–5 rating (otherwise it fits the data) */
  domain?: [number, number];
}) {
  const [sel, setSel] = useState<number | null>(null);
  if (points.length < 2) return <Text style={st.sub}>Not enough data yet — a couple more entries and the trend appears.</Text>;
  const vals = points.map((p) => p.v).concat(goal != null ? [goal] : []);
  let lo = domain ? domain[0] : Math.min(...vals);
  let hi = domain ? domain[1] : Math.max(...vals);
  const padV = domain ? 0 : (hi - lo) * 0.12 || 1;
  lo -= padV;
  hi += padV;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t || t0 + 1;
  const pad = 6;
  const x = (t: number) => pad + ((t - t0) / Math.max(1, t1 - t0)) * (width - pad * 2);
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (height - pad * 2);
  const line = smooth ?? points.map((p) => p.v);
  const d = line.map((v, i) => `${i ? 'L' : 'M'} ${x(points[i].t).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const pick = (e: GestureResponderEvent) => {
    const lx = e.nativeEvent.locationX;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(points[i].t) - lx) < Math.abs(x(points[best].t) - lx)) best = i;
    setSel(best);
  };
  return (
    <View>
      <Readout text={sel != null ? tip(sel) : undefined} hint="Tap the chart to read a point" />
      <Pressable onPress={pick}>
        <Svg width={width} height={height}>
          {[0, 0.5, 1].map((f) => (
            <Line
              key={f}
              x1={0}
              x2={width}
              y1={pad + f * (height - pad * 2)}
              y2={pad + f * (height - pad * 2)}
              stroke={GRID}
              strokeWidth={1}
            />
          ))}
          {goal != null ? (
            <Line x1={0} x2={width} y1={y(goal)} y2={y(goal)} stroke={colors.latte} strokeDasharray="3 4" opacity={0.7} />
          ) : null}
          {smooth ? points.map((p, i) => <Circle key={i} cx={x(p.t)} cy={y(p.v)} r={2.5} fill={MUTED_MARK} />) : null}
          <Path d={d} stroke={MARK} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {points.map((p, i) =>
            p.pr ? <Circle key={`pr${i}`} cx={x(p.t)} cy={y(line[i])} r={4.5} fill={PR} stroke={colors.card} strokeWidth={2} /> : null,
          )}
          {sel != null ? (
            <>
              <Line x1={x(points[sel].t)} x2={x(points[sel].t)} y1={0} y2={height} stroke={GRID} strokeWidth={1} />
              <Circle cx={x(points[sel].t)} cy={y(line[sel])} r={5} fill={MARK} stroke={colors.card} strokeWidth={2} />
            </>
          ) : (
            <Circle
              cx={x(points[points.length - 1].t)}
              cy={y(line[line.length - 1])}
              r={4.5}
              fill={MARK}
              stroke={colors.card}
              strokeWidth={2}
            />
          )}
        </Svg>
      </Pressable>
      <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
        <Text style={st.axis}>{fmtDay(points[0].t)}</Text>
        <Text style={st.axis}>{`${formatY(lo + padV)} – ${formatY(hi - padV)}`}</Text>
        <Text style={st.axis}>{fmtDay(points[points.length - 1].t)}</Text>
      </Row>
      {smooth || goal != null || points.some((p) => p.pr) ? (
        <Row gap={3} style={{ marginTop: 6, flexWrap: 'wrap' }}>
          {smooth ? <Key kind="line" label={smoothLabel ?? 'Average'} /> : null}
          {smooth ? <Key kind="dot" color={MUTED_MARK} label={rawLabel ?? 'Each entry'} /> : null}
          {points.some((p) => p.pr) ? <Key kind="dot" color={PR} label="New best" /> : null}
          {goal != null ? <Key kind="dash" label={goalLabel ?? 'Goal'} /> : null}
        </Row>
      ) : null}
    </View>
  );
}

export function Key({ kind, label, color = MARK }: { kind: 'line' | 'dot' | 'dash' | 'box'; label: string; color?: string }) {
  return (
    <Row gap={1.5}>
      {kind === 'dot' ? (
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      ) : kind === 'box' ? (
        <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color }} />
      ) : (
        <View
          style={{
            width: 14,
            height: kind === 'dash' ? 0 : 2,
            borderTopWidth: kind === 'dash' ? 1 : 0,
            borderStyle: 'dashed',
            borderColor: color,
            backgroundColor: kind === 'line' ? color : 'transparent',
          }}
        />
      )}
      <Text style={st.axis}>{label}</Text>
    </Row>
  );
}

// ───────────────────────── Calendar heatmap ─────────────────────────

export function Heatmap({
  counts,
  intensity,
  describe,
  weeks,
  width,
}: {
  /** workouts per day */
  counts: Record<string, number>;
  /** how hard each day was (e.g. volume) — shades the cells; defaults to the workout count */
  intensity?: Record<string, number>;
  describe?: (day: string) => string;
  weeks: number;
  width: number;
}) {
  const [sel, setSel] = useState<string | null>(null);
  const labelW = 18;
  const gap = 2;
  const cell = Math.max(6, Math.min(26, Math.floor((width - labelW) / weeks) - gap));
  // shade by thirds of this person's own training days, so the colours mean something for everyone
  const vals = Object.values(intensity ?? counts)
    .filter((v) => v > 0)
    .sort((x, y) => x - y);
  const q1 = vals[Math.floor(vals.length / 3)] ?? 1;
  const q2 = vals[Math.floor((vals.length * 2) / 3)] ?? 2;
  const level = (k: string) => {
    if (!(counts[k] ?? 0)) return 0;
    const v = (intensity ?? counts)[k] ?? 0;
    return v >= q2 ? 3 : v >= q1 ? 2 : 1;
  };
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7) - 7 * (weeks - 1));
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const cols: { date: Date; k: string }[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const x = new Date(monday);
      x.setDate(monday.getDate() + w * 7 + d);
      col.push({ date: x, k: key(x) });
    }
    cols.push(col);
  }
  return (
    <View>
      <Readout
        text={
          sel
            ? describe
              ? describe(sel)
              : `${new Date(sel + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${counts[sel] ?? 0} workout${(counts[sel] ?? 0) === 1 ? '' : 's'}`
            : undefined
        }
        hint="Tap a day"
      />
      <Row gap={0} style={{ alignItems: 'flex-start' }}>
        <View style={{ width: labelW, gap }}>
          {['M', '', 'W', '', 'F', '', 'Su'].map((l, i) => (
            <Text key={i} style={[st.axis, { height: cell, lineHeight: cell, fontSize: 9 }]}>
              {l}
            </Text>
          ))}
        </View>
        {cols.map((col, ci) => (
          <View key={ci} style={{ gap, marginRight: gap }}>
            {col.map(({ date, k }) => {
              const future = +date > +today;
              const n = counts[k] ?? 0;
              return (
                <Pressable
                  key={k}
                  onPress={() => !future && setSel(sel === k ? null : k)}
                  accessibilityLabel={`${k}: ${n} workouts`}
                  style={{
                    width: cell,
                    height: cell,
                    borderRadius: 3,
                    backgroundColor: future ? 'transparent' : n ? RAMP[level(k)] : colors.bgRaised,
                    borderWidth: sel === k || key(today) === k ? 1 : 0,
                    borderColor: colors.latte,
                  }}
                />
              );
            })}
          </View>
        ))}
      </Row>
      <Row gap={1.5} style={{ marginTop: 6, justifyContent: 'flex-end' }}>
        <Text style={st.axis}>Less</Text>
        <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: colors.bgRaised }} />
        {RAMP.slice(1).map((c) => (
          <View key={c} style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: c }} />
        ))}
        <Text style={st.axis}>More</Text>
      </Row>
    </View>
  );
}

// ───────────────────────── Horizontal bars ─────────────────────────

export function HBars({
  rows,
  format,
  highlightMax = false,
}: {
  rows: { label: string; value: number; note?: string }[];
  format: (n: number) => string;
  highlightMax?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <View style={{ gap: space(2) }}>
      {rows.map((r) => (
        <View key={r.label} accessibilityLabel={`${r.label}: ${format(r.value)}`}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={st.cell} numberOfLines={1}>
              {r.label}
            </Text>
            <Text style={[st.cell, { color: colors.cream }]}>
              {format(r.value)}
              {r.note ? <Text style={st.axis}>{`  ${r.note}`}</Text> : null}
            </Text>
          </Row>
          <View style={{ height: 8, marginTop: 4, backgroundColor: colors.bgRaised, borderRadius: 4 }}>
            <View
              style={{
                width: `${(r.value / max) * 100}%`,
                height: 8,
                borderRadius: 4,
                backgroundColor: highlightMax && r.value === max ? MARK : r.value ? '#BBAA96' : 'transparent',
              }}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

// ───────────────────────── Segmented bar (parts of one whole) ─────────────────────────

export function SplitBar({ parts }: { parts: { label: string; value: number }[] }) {
  const total = parts.reduce((a, b) => a + b.value, 0);
  if (!total) return <Text style={st.sub}>Nothing logged in this period yet.</Text>;
  const colorsFor = [RAMP[3], RAMP[2], RAMP[1], RAMP[0]];
  return (
    <View style={{ gap: space(2) }}>
      <View style={{ flexDirection: 'row', height: 14, gap: 2 }}>
        {parts.map((p, i) =>
          p.value ? (
            <View
              key={p.label}
              style={{ flex: p.value, backgroundColor: colorsFor[i % 4], borderRadius: 4 }}
              accessibilityLabel={`${p.label}: ${Math.round((p.value / total) * 100)}%`}
            />
          ) : null,
        )}
      </View>
      <Row gap={3} style={{ flexWrap: 'wrap' }}>
        {parts.map((p, i) => (
          <Row key={p.label} gap={1.5}>
            <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: colorsFor[i % 4] }} />
            <Text style={st.axis}>{`${p.label} · ${Math.round((p.value / total) * 100)}%`}</Text>
          </Row>
        ))}
      </Row>
    </View>
  );
}

// ───────────────────────── helpers ─────────────────────────

/** A rect with 4px-rounded top corners and a square base. */
function topRounded(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h);
  return `M ${x} ${y + h} L ${x} ${y + rr} Q ${x} ${y} ${x + rr} ${y} L ${x + w - rr} ${y} Q ${x + w} ${y} ${x + w} ${y + rr} L ${x + w} ${y + h} Z`;
}

/** Round an axis maximum up to a clean number (1, 2, 2.5, 5 × 10ⁿ). */
export function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * p) return m * p;
  return 10 * p;
}

const fmtDay = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export const compact = (n: number) =>
  n >= 1e6
    ? `${(n / 1e6).toFixed(1)}M`
    : n >= 10000
      ? `${Math.round(n / 1000)}K`
      : n >= 1000
        ? `${(n / 1000).toFixed(1)}K`
        : `${Math.round(n)}`;

const st = {
  title: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.cream },
  sub: { fontFamily: fonts.body, fontSize: 12, color: colors.textMuted, marginTop: 2, lineHeight: 17 },
  readout: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.cream, marginBottom: 6, minHeight: 16 },
  axis: { fontFamily: fonts.body, fontSize: 10, color: colors.textFaint },
  cell: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
  tile: {
    padding: space(3),
    borderRadius: radius.md,
    backgroundColor: colors.bgRaised,
    gap: 2,
  },
  tileLabel: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.textMuted, letterSpacing: 0.3 },
  tileValue: { fontFamily: fonts.display, fontSize: 26, color: colors.cream },
  tileUnit: { fontFamily: fonts.body, fontSize: 12, color: colors.textMuted },
  tileDelta: { fontFamily: fonts.body, fontSize: 11, color: colors.textFaint },
} as const;
