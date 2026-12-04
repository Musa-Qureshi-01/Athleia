"use client";

import { motion } from "framer-motion";

interface StatItem {
  id: string;
  metric: string;
  label: string;
  source: string;
}

const STATS: StatItem[] = [
  {
    id: "stat-1",
    metric: "19%",
    label: "Of the average knowledge worker's week is spent searching for and gathering internal information.",
    source: "McKinsey Global Institute — The Social Economy",
  },
  {
    id: "stat-2",
    metric: "62%",
    label: "Of employees say they spend too much time searching for information during their workday.",
    source: "Microsoft — Work Trend Index",
  },
  {
    id: "stat-3",
    metric: "2.8 hrs/wk",
    label: "Average time employees spend searching for or requesting the information needed to do their job.",
    source: "APQC — Knowledge Management Research",
  },
  {
    id: "stat-4",
    metric: "35%",
    label: "Estimated reduction in time spent searching when organizational knowledge is searchable.",
    source: "McKinsey Global Institute — The Social Economy",
  },
];

export function MetricsSection() {
  return (
    <section id="statistics" className="bg-white border-t border-neutral-200 font-sans overflow-hidden scroll-mt-10">
      <div className="max-w-[1120px] mx-auto border-x border-neutral-200 px-6 sm:px-12 lg:px-16 xl:pl-20 py-12 sm:py-16 lg:py-20">
        
        {/* Section Headline with Calibrated Proportionate Size */}
        <div className="max-w-3xl mb-8 sm:mb-10">
          <h2 className="text-[24px] sm:text-[32px] lg:text-[36px] font-bold tracking-[-0.03em] text-neutral-900 leading-[1.18] font-sans">
            Why organizational knowledge intelligence matters.
          </h2>
          <p className="mt-3 text-[14px] sm:text-[15px] text-neutral-600 leading-relaxed font-sans max-w-2xl">
            Independent workplace research highlights how fragmented tools and scattered documentation slow down engineering and operations teams.
          </p>
        </div>

        {/* 4 Boxed Cards: Concise 2-col on Mobile, 4-col on Desktop, Sharp Clean Corners */}
        <div className="rounded-md border border-neutral-200/90 bg-white overflow-hidden shadow-xs">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-neutral-200">
            {STATS.map((item) => (
              <div
                key={item.id}
                className="p-3.5 sm:p-5 lg:p-6 flex flex-col justify-between min-h-[130px] sm:min-h-[160px] bg-white hover:bg-[#FAFBFD] transition-colors"
              >
                <div>
                  <div className="text-[26px] sm:text-[36px] lg:text-[40px] font-light tracking-[-0.035em] text-neutral-900 leading-none mb-1.5 sm:mb-2.5 font-sans">
                    {item.metric}
                  </div>
                  <p className="text-[11px] sm:text-[12.5px] font-mono text-neutral-600 leading-snug uppercase tracking-tight">
                    {item.label}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-neutral-100 text-[9.5px] sm:text-[10.5px] font-mono text-neutral-400 truncate">
                  {item.source}
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </section>
  );
}
