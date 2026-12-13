import React, { useMemo, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { exportArchivesToCsv } from '../lib/csvExport';
import type { ChecklistTab, DailyArchive, Student } from '../types/classroom';

interface EvaluationViewProps {
  className: string;
  archives: DailyArchive[];
  students: Student[];
  tabs: ChecklistTab[];
}

export const EvaluationView: React.FC<EvaluationViewProps> = ({
  className,
  archives,
  students,
  tabs,
}) => {
  const [selectedTabId, setSelectedTabId] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'daily' | 'student'>('daily');

  const filteredArchives = useMemo(() => {
    const list =
      selectedTabId === 'ALL'
        ? archives
        : archives.filter((a) => a.tabId === selectedTabId);
    return [...list].sort((a, b) => b.date.localeCompare(a.date));
  }, [archives, selectedTabId]);

  const summaryStats = useMemo(() => {
    if (filteredArchives.length === 0) {
      return { avgRate: 0, totalSessions: 0, perfectDays: 0 };
    }
    let sumRate = 0;
    let perfectDays = 0;
    for (const arch of filteredArchives) {
      const rate =
        arch.totalTarget > 0 ? (arch.doneCount / arch.totalTarget) * 100 : 0;
      sumRate += rate;
      if (arch.totalTarget > 0 && arch.doneCount >= arch.totalTarget) {
        perfectDays += 1;
      }
    }
    return {
      avgRate: Math.round(sumRate / filteredArchives.length),
      totalSessions: filteredArchives.length,
      perfectDays,
    };
  }, [filteredArchives]);

  const studentSummaries = useMemo(() => {
    return students
      .filter((s) => s.isActive)
      .map((student) => {
        let done = 0;
        let target = 0;
        let excused = 0;

        for (const arch of filteredArchives) {
          const entry = arch.studentStatuses[student.id];
          if (!entry) {
            target += 1;
            continue;
          }
          if (entry.status === 'EXCUSED') {
            excused += 1;
          } else {
            target += 1;
            if (entry.status === 'DONE') {
              done += 1;
            }
          }
        }

        const rate = target > 0 ? Math.round((done / target) * 100) : 0;
        return { student, done, target, excused, rate };
      });
  }, [students, filteredArchives]);

  return (
    <div className="h-full w-full flex flex-col gap-3 overflow-hidden">
      {/* Top Summary & Controls Header */}
      <div className="rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] px-5 py-3 flex flex-wrap items-center justify-between gap-4 shrink-0 shadow-xs">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-orange-500 shrink-0" />
            <h1 className="font-display text-lg md:text-xl text-amber-950 dark:text-amber-100 whitespace-nowrap">
              누적 평가 · 리포트
            </h1>
          </div>

          <div className="flex items-center gap-4 text-xs md:text-sm font-semibold tabular-nums">
            <span className="text-amber-900/75 dark:text-slate-300">
              평균 달성률 <strong className="font-mono text-base text-orange-600 dark:text-orange-400">{summaryStats.avgRate}%</strong>
            </span>
            <span className="text-amber-200 dark:text-slate-700">·</span>
            <span className="text-amber-900/75 dark:text-slate-300">
              기록 횟수 <strong className="font-mono text-base text-slate-900 dark:text-white">{summaryStats.totalSessions}</strong>회
            </span>
            <span className="text-amber-200 dark:text-slate-700">·</span>
            <span className="text-emerald-700 dark:text-emerald-400">
              100% 달성 <strong className="font-mono text-base">{summaryStats.perfectDays}</strong>일
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="체크리스트 탭 필터"
            value={selectedTabId}
            onChange={(e) => setSelectedTabId(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-[#FFF9EE] dark:bg-slate-800 text-xs font-bold text-amber-950 dark:text-slate-100"
          >
            <option value="ALL">전체 탭</option>
            {tabs.map((tab) => (
              <option key={tab.id} value={tab.id}>
                {tab.title}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-[#FFF4E0] dark:bg-[#131726]">
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                viewMode === 'daily'
                  ? 'bg-white dark:bg-[#232B45] text-orange-600 dark:text-orange-400 shadow-xs'
                  : 'text-amber-900/70 dark:text-slate-400'
              }`}
            >
              날짜별 기록
            </button>
            <button
              type="button"
              onClick={() => setViewMode('student')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                viewMode === 'student'
                  ? 'bg-white dark:bg-[#232B45] text-orange-600 dark:text-orange-400 shadow-xs'
                  : 'text-amber-900/70 dark:text-slate-400'
              }`}
            >
              학생별 누적
            </button>
          </div>

          <button
            type="button"
            disabled={filteredArchives.length === 0}
            onClick={() =>
              exportArchivesToCsv(className, filteredArchives, students)
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV 저장</span>
          </button>
        </div>
      </div>

      {/* Body Table */}
      <div className="flex-1 min-h-0 rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] overflow-hidden flex flex-col shadow-xs">
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
          {filteredArchives.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <p className="font-display text-lg text-amber-950 dark:text-amber-100 mb-1">
                아직 저장된 일일 기록이 없습니다
              </p>
              <p className="text-sm text-amber-900/60 dark:text-slate-400">
                하단의 &quot;저장·초기화&quot; 버튼을 누르면 날짜별 기록이 이곳에 누적됩니다.
              </p>
            </div>
          ) : viewMode === 'daily' ? (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[#EFE2CD] dark:border-[#2A324B] text-xs font-bold text-amber-900/70 dark:text-slate-400">
                  <th className="py-2.5 pr-4">날짜</th>
                  <th className="py-2.5 pr-4">체크리스트</th>
                  <th className="py-2.5 pr-4 text-right">완료 / 대상</th>
                  <th className="py-2.5 pr-4 text-right">결석 예외</th>
                  <th className="py-2.5 text-right w-48">달성률</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5EBDC] dark:divide-[#262E45] text-sm">
                {filteredArchives.map((arch) => {
                  const rate =
                    arch.totalTarget > 0
                      ? Math.round((arch.doneCount / arch.totalTarget) * 100)
                      : 0;
                  return (
                    <tr
                      key={arch.id}
                      className="hover:bg-amber-50/40 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 pr-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {arch.date}
                      </td>
                      <td className="py-3 pr-4 font-bold text-slate-900 dark:text-slate-100">
                        {arch.tabTitle}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {arch.doneCount} / {arch.totalTarget}명
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {arch.excusedCount}명
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2.5 w-full">
                          <div className="w-28 h-2.5 rounded-full bg-amber-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 w-10 text-right">
                            {rate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[#EFE2CD] dark:border-[#2A324B] text-xs font-bold text-amber-900/70 dark:text-slate-400">
                  <th className="py-2.5 pr-4 w-16">번호</th>
                  <th className="py-2.5 pr-4">이름</th>
                  <th className="py-2.5 pr-4 text-right">완료 횟수</th>
                  <th className="py-2.5 pr-4 text-right">결석/예외</th>
                  <th className="py-2.5 text-right w-48">누적 수행률</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5EBDC] dark:divide-[#262E45] text-sm">
                {studentSummaries.map(({ student, done, target, excused, rate }) => (
                  <tr
                    key={student.id}
                    className="hover:bg-amber-50/40 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-amber-900/70 dark:text-slate-400">
                      {String(student.number).padStart(2, '0')}
                    </td>
                    <td className="py-2.5 pr-4 font-bold text-slate-900 dark:text-slate-100">
                      {student.name}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {done} / {target}회
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {excused}회
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2.5 w-full">
                        <div className="w-28 h-2.5 rounded-full bg-amber-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-orange-500 rounded-full"
                            style={{ width: `${rate}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 w-10 text-right">
                          {rate}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
