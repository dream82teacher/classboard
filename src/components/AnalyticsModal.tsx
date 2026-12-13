import React, { useMemo, useState } from 'react';
import { BarChart3, Download, X } from 'lucide-react';
import { exportArchivesToCsv } from '../lib/csvExport';
import type { ChecklistTab, DailyArchive, Student } from '../types/classroom';

interface AnalyticsModalProps {
  open: boolean;
  className: string;
  archives: DailyArchive[];
  students: Student[];
  tabs: ChecklistTab[];
  onClose: () => void;
}

export const AnalyticsModal: React.FC<AnalyticsModalProps> = ({
  open,
  className,
  archives,
  students,
  tabs,
  onClose,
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

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              누적 기록 리포트 · {className}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={filteredArchives.length === 0}
              onClick={() =>
                exportArchivesToCsv(className, filteredArchives, students)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>CSV(엑셀) 다운로드</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="리포트 닫기"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary & Filters */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-6">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                평균 달성률
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
                {summaryStats.avgRate}%
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" />
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                기록된 횟수
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
                {summaryStats.totalSessions}회
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" />
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                100% 달성일
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {summaryStats.perfectDays}일
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="체크리스트 탭 필터"
              value={selectedTabId}
              onChange={(e) => setSelectedTabId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">전체 탭</option>
              {tabs.map((tab) => (
                <option key={tab.id} value={tab.id}>
                  {tab.title}
                </option>
              ))}
            </select>

            <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('daily')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  viewMode === 'daily'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                날짜별 기록
              </button>
              <button
                type="button"
                onClick={() => setViewMode('student')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  viewMode === 'student'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                학생별 누적
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {filteredArchives.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-base font-semibold text-slate-700 dark:text-slate-300 mb-1">
                아직 저장된 일일 기록이 없습니다
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                하단의 &quot;기록 저장 후 초기화&quot; 버튼을 누르면 날짜별 기록이 누적됩니다.
              </p>
            </div>
          ) : viewMode === 'daily' ? (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">날짜</th>
                  <th className="py-2.5 pr-4">체크리스트</th>
                  <th className="py-2.5 pr-4 text-right">완료 / 대상</th>
                  <th className="py-2.5 pr-4 text-right">결석 예외</th>
                  <th className="py-2.5 text-right w-44">달성률</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {filteredArchives.map((arch) => {
                  const rate =
                    arch.totalTarget > 0
                      ? Math.round((arch.doneCount / arch.totalTarget) * 100)
                      : 0;
                  return (
                    <tr
                      key={arch.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 pr-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {arch.date}
                      </td>
                      <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100">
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
                          <div className="w-24 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full"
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
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 w-16">번호</th>
                  <th className="py-2.5 pr-4">이름</th>
                  <th className="py-2.5 pr-4 text-right">완료 횟수</th>
                  <th className="py-2.5 pr-4 text-right">결석/예외</th>
                  <th className="py-2.5 text-right w-44">누적 수행률</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {studentSummaries.map(({ student, done, target, excused, rate }) => (
                  <tr
                    key={student.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {String(student.number).padStart(2, '0')}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-slate-100">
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
                        <div className="w-24 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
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
