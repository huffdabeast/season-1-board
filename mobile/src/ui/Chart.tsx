// Daily score chart: same geometry as renderChart() in the web app (viewBox 580x168).
import { useState } from "react";
import { View } from "react-native";
import Svg, { Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { BANK, DAYS, MAX } from "../logic/config";
import type { BoardView } from "../logic/board";
import { colors, fonts } from "./theme";

const W = 580;
const H = 168;
const padL = 26;
const padR = 56;
const padT = 14;
const padB = 26;
const plotW = W - padL - padR;
const plotH = H - padT - padB;
const gap = 2;
const barW = plotW / DAYS;

function barColor(score: number, logged: boolean): string {
  if (!logged) return colors.fill;
  if (score >= 80) return colors.go;
  if (score >= 50) return colors.heat;
  return colors.bad;
}

export function Chart({ chart, view, onSelect }: {
  chart: BoardView["chart"];
  view: string;
  onSelect: (iso: string) => void;
}) {
  const [width, setWidth] = useState(0);
  const yDaily = (v: number) => padT + plotH * (1 - v / 100);
  const yTotal = (v: number) => padT + plotH * (1 - Math.min(Math.max(v, 0), MAX) / MAX);
  const y80 = yDaily(80);
  const bankY = yTotal(BANK);
  const font = { fontFamily: fonts.mono, fontSize: 9 };

  let path = "";
  let last: { x: number; y: number; total: number } | null = null;
  chart.totals.forEach((c, idx) => {
    const x = padL + c.i * barW + barW / 2;
    const y = yTotal(c.total);
    path += (idx ? " L " : "M ") + x.toFixed(2) + " " + y.toFixed(2);
    last = { x, y, total: c.total };
  });
  const lastPt = last as { x: number; y: number; total: number } | null;

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, paddingTop: 10, paddingBottom: 4, paddingHorizontal: 4 }}
      accessibilityRole="image"
      accessibilityLabel={`Bar chart of daily points with period total toward ${BANK}. ${chart.meta}`}
    >
      {width > 0 ? (
        <Svg width={width - 10} height={((width - 10) * H) / W} viewBox={`0 0 ${W} ${H}`}>
          <Line x1={padL} y1={y80} x2={W - padR} y2={y80} stroke={colors.line} strokeDasharray="3 3" />
          <SvgText x={padL - 4} y={y80 + 3} fill={colors.mute} textAnchor="end" {...font}>80</SvgText>
          <SvgText x={padL - 4} y={padT + 8} fill={colors.mute} textAnchor="end" {...font}>100</SvgText>
          <SvgText x={padL - 4} y={padT + plotH} fill={colors.mute} textAnchor="end" {...font}>0</SvgText>

          <Line x1={W - padR} y1={padT} x2={W - padR} y2={padT + plotH} stroke={colors.line} />
          <Line x1={W - padR} y1={padT} x2={W - padR + 5} y2={padT} stroke={colors.mute} />
          <Line x1={W - padR} y1={bankY} x2={W - padR + 5} y2={bankY} stroke={colors.go} strokeWidth={1.5} />
          <Line x1={W - padR} y1={padT + plotH} x2={W - padR + 5} y2={padT + plotH} stroke={colors.mute} />
          <SvgText x={W - padR + 7} y={padT + 9} fill={colors.mute} textAnchor="start" {...font}>{MAX}</SvgText>
          <SvgText x={W - padR + 7} y={bankY + 3.5} fill={colors.go} textAnchor="start" fontFamily={fonts.monoSemi} fontSize={10}>{BANK}</SvgText>
          <SvgText x={W - padR + 7} y={padT + plotH} fill={colors.mute} textAnchor="start" {...font}>0</SvgText>
          <Line x1={padL} y1={bankY} x2={W - padR} y2={bankY} stroke={colors.go} strokeOpacity={0.85} strokeDasharray="5 4" strokeWidth={1.5} />

          {chart.points.map((p, i) => {
            const x = padL + i * barW + gap / 2;
            const h = p.logged ? Math.max(2, (p.score / 100) * plotH) : 2;
            const y = padT + plotH - h;
            const selected = p.iso === view;
            return (
              <Rect
                key={p.iso}
                x={x}
                y={y}
                width={barW - gap}
                height={h}
                fill={barColor(p.score, p.logged)}
                fillOpacity={p.warmup ? 0.45 : 1}
                stroke={selected ? colors.ink : "transparent"}
                strokeWidth={selected ? 1.5 : 0}
                onPress={() => onSelect(p.iso)}
              />
            );
          })}
          {/* Tall invisible hit targets so short bars are easy to tap */}
          {chart.points.map((p, i) => (
            <Rect
              key={"hit-" + p.iso}
              x={padL + i * barW}
              y={padT}
              width={barW}
              height={plotH}
              fill="transparent"
              onPress={() => onSelect(p.iso)}
            />
          ))}
          {chart.points.map((p, i) =>
            i % 7 === 0 || i === DAYS - 1 ? (
              <SvgText key={"lbl-" + p.iso} x={padL + i * barW + barW / 2} y={H - 8} fill={colors.mute} textAnchor="middle" {...font}>
                {String(parseInt(p.iso.slice(8), 10))}
              </SvgText>
            ) : null,
          )}
          {lastPt ? (
            <>
              <Path d={path} fill="none" stroke={colors.ink} strokeWidth={1.75} opacity={0.95} />
              <SvgText
                x={Math.min(lastPt.x + 6, W - padR - 28)}
                y={Math.max(padT + 11, Math.min(lastPt.y - 6, padT + plotH - 4))}
                fill={colors.ink}
                fontFamily={fonts.monoSemi}
                fontSize={11}
                textAnchor="start"
              >
                {String(lastPt.total)}
              </SvgText>
            </>
          ) : null}
        </Svg>
      ) : (
        <View style={{ aspectRatio: W / H }} />
      )}
    </View>
  );
}
