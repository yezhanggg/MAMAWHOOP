"use client";

import { useEffect, useRef } from "react";
import {
  ActivityMix,
  ChartContext,
  RecoveryAndStrain,
  RecoveryCalendar,
  SleepStages,
  SleepWindow,
  StrainByZone,
  TypicalNight,
  VitalLine,
  WeekShape,
  WorkoutLog,
  type ChartState,
} from "./charts";
import { metricById, type SheetTab } from "./model";
import { IconButton, Segmented } from "./ui";

export const SHEET_TABS: { id: SheetTab; label: string }[] = [
  { id: "recovery", label: "Recovery" },
  { id: "sleep", label: "Sleep" },
  { id: "training", label: "Training" },
  { id: "vitals", label: "Vitals" },
];

/** Panel titles are sentences that say what the chart shows. */
function Panel({ span, eyebrow, title, children }: { span: number; eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <article className="bl-panel bl-chart-panel" style={{ "--span": span } as React.CSSProperties}>
      <span className="bl-eyebrow">{eyebrow}</span>
      <h3>{title}</h3>
      {children}
    </article>
  );
}

export function Sheet({
  tab,
  onTab,
  onClose,
  chart,
}: {
  tab: SheetTab;
  onTab: (tab: SheetTab) => void;
  onClose: () => void;
  chart: ChartState;
}) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [tab]);
  const n = chart.days.length;
  return (
    <ChartContext.Provider value={chart}>
      <div className="bl-scrim" onClick={onClose} />
      <section className="bl-sheet" role="dialog" aria-modal="true" aria-label="Charts">
        <header className="bl-sheet-head">
          <div>
            <span className="bl-eyebrow">Charts · last {n} days</span>
            <h2>Everything in the range, laid out</h2>
          </div>
          <IconButton name="close" label="Close the charts (Esc)" onClick={onClose} />
          <Segmented options={SHEET_TABS} value={tab} onChange={onTab} label="Chart group" />
        </header>
        <div className="bl-sheet-body" ref={body} key={tab}>
          {tab === "recovery" && (
            <>
              <Panel span={12} eyebrow="Day by day" title="Recovery sets the day, strain spends it">
                <RecoveryAndStrain />
              </Panel>
              <Panel span={7} eyebrow="Calendar" title="Your range in colour">
                <RecoveryCalendar />
              </Panel>
              <Panel span={5} eyebrow="By weekday" title="Your week has a shape">
                <WeekShape />
              </Panel>
            </>
          )}
          {tab === "sleep" && (
            <>
              <Panel span={12} eyebrow="Stages per night" title="How each night was built">
                <SleepStages />
              </Panel>
              <Panel span={5} eyebrow="On average" title="A typical night">
                <TypicalNight />
              </Panel>
              <Panel span={7} eyebrow="Lights out to up" title="When you actually slept">
                <SleepWindow />
              </Panel>
            </>
          )}
          {tab === "training" && (
            <>
              <Panel span={7} eyebrow="Workout log" title="Every session, newest first">
                <WorkoutLog />
              </Panel>
              <Panel span={5} eyebrow="Activity mix" title="Where the time goes">
                <ActivityMix />
              </Panel>
              <Panel span={5} eyebrow="Strain against recovery" title="How hard you go at each recovery level">
                <StrainByZone />
              </Panel>
            </>
          )}
          {tab === "vitals" && (
            <>
              <Panel span={6} eyebrow="Heart rate variability" title="HRV: higher than usual means more recovered">
                <VitalLine metric={metricById("hrv")} />
              </Panel>
              <Panel span={6} eyebrow="Resting heart rate" title="Resting heart rate: lower than usual is a good sign">
                <VitalLine metric={metricById("rhr")} />
              </Panel>
              <Panel span={6} eyebrow="Respiratory rate" title="Breathing barely moves, so a jump stands out">
                <VitalLine metric={metricById("respiration")} />
              </Panel>
              <Panel span={6} eyebrow="Blood oxygen" title="Blood oxygen holds a narrow band">
                <VitalLine metric={metricById("spo2")} />
              </Panel>
              <Panel span={12} eyebrow="Skin temperature" title="Skin temperature against your own usual">
                <VitalLine metric={metricById("skin")} />
              </Panel>
            </>
          )}
        </div>
      </section>
    </ChartContext.Provider>
  );
}
