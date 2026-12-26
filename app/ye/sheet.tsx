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

/** One chart, named plainly. */
function Panel({ span, title, children }: { span: number; title: string; children: React.ReactNode }) {
  return (
    <article className="bl-panel bl-chart-panel" style={{ "--span": span } as React.CSSProperties}>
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
            <h2>Charts</h2>
            <span className="bl-eyebrow">Last {n} days</span>
          </div>
          <IconButton name="close" label="Close" onClick={onClose} />
          <Segmented options={SHEET_TABS} value={tab} onChange={onTab} label="Chart group" />
        </header>
        <div className="bl-sheet-body" ref={body} key={tab}>
          {tab === "recovery" && (
            <>
              <Panel span={12} title="Recovery and strain">
                <RecoveryAndStrain />
              </Panel>
              <Panel span={7} title="Calendar">
                <RecoveryCalendar />
              </Panel>
              <Panel span={5} title="By weekday">
                <WeekShape />
              </Panel>
            </>
          )}
          {tab === "sleep" && (
            <>
              <Panel span={12} title="Sleep stages">
                <SleepStages />
              </Panel>
              <Panel span={5} title="Typical night">
                <TypicalNight />
              </Panel>
              <Panel span={7} title="Bedtime to wake">
                <SleepWindow />
              </Panel>
            </>
          )}
          {tab === "training" && (
            <>
              <Panel span={7} title="Workouts">
                <WorkoutLog />
              </Panel>
              <Panel span={5} title="Activity mix">
                <ActivityMix />
              </Panel>
              <Panel span={5} title="Strain by recovery">
                <StrainByZone />
              </Panel>
            </>
          )}
          {tab === "vitals" && (
            <>
              <Panel span={6} title="HRV">
                <VitalLine metric={metricById("hrv")} />
              </Panel>
              <Panel span={6} title="Resting heart rate">
                <VitalLine metric={metricById("rhr")} />
              </Panel>
              <Panel span={6} title="Respiratory rate">
                <VitalLine metric={metricById("respiration")} />
              </Panel>
              <Panel span={6} title="Blood oxygen">
                <VitalLine metric={metricById("spo2")} />
              </Panel>
              <Panel span={12} title="Skin temperature">
                <VitalLine metric={metricById("skin")} />
              </Panel>
            </>
          )}
        </div>
      </section>
    </ChartContext.Provider>
  );
}
