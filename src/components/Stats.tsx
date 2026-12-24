/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { Calendar, Flame, Smile, Meh, Frown, Sparkles, PlusCircle } from 'lucide-react';
import { YearStats } from '../types';

interface StatsProps {
  year: number;
  stats: YearStats;
  onQuickLogToday: () => void;
  hasRecordedToday: boolean;
}

export default function Stats({ year, stats, onQuickLogToday, hasRecordedToday }: StatsProps) {
  // Percent calculations
  const recordedPercent = Math.round((stats.recorded / stats.total) * 100) || 0;
  
  const moodBreakdown = [
    { label: '棒極了', count: stats.goodCount, color: 'bg-emerald-500', text: 'text-emerald-600', icon: Smile },
    { label: '一般', count: stats.okCount, color: 'bg-amber-400', text: 'text-amber-500', icon: Meh },
    { label: '糟糕', count: stats.badCount, color: 'bg-red-500', text: 'text-red-500', icon: Frown },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* App Quick Intro */}
      <div className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
        <h2 className="font-display text-2xl font-bold tracking-tight text-neutral-900 flex items-center gap-2">
          今日點點 <span className="text-amber-400">Daily Dots</span>
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-500">
          全年的情緒是一幅巨幅月曆畫布。點擊黃色呼吸燈聚焦的「今天」，用三種色彩織補出 {year} 年的情緒像素圖。專注當下，日拱一卒。
        </p>
        
        {!hasRecordedToday ? (
          <button
            onClick={onQuickLogToday}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3 text-sm font-semibold text-white shadow-md shadow-amber-400/20 transition-all hover:bg-amber-500 hover:shadow-lg active:scale-98 cursor-pointer"
          >
            <PlusCircle className="h-4 w-4" />
            點亮今天的點點 🎨
          </button>
        ) : (
          <button
            onClick={onQuickLogToday}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-50 py-3 text-sm font-semibold text-emerald-700 border border-emerald-100 transition-all hover:bg-emerald-100/70 active:scale-98 cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-emerald-500" />
            今天的心情已成功點亮 ✨（點擊編輯）
          </button>
        )}
      </div>

      {/* Streak and Summary */}
      <div className="grid grid-cols-2 gap-4">
        {/* Streak card */}
        <div className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-400 tracking-wider uppercase">持續天數</span>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-50 text-orange-500">
              <Flame className="h-4 w-4 fill-current" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-1">
              <span className="font-display text-3xl font-bold text-neutral-800">{stats.streak}</span>
              <span className="text-xs text-neutral-500">天</span>
            </div>
            <p className="mt-1 text-[10px] text-neutral-400">連續記錄不斷點！</p>
          </div>
        </div>

        {/* Progress card */}
        <div className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-400 tracking-wider uppercase">點亮比例</span>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-500">
              <Calendar className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-1">
              <span className="font-display text-3xl font-bold text-neutral-800">{recordedPercent}</span>
              <span className="text-xs text-neutral-500">%</span>
            </div>
            <p className="mt-1 text-[10px] text-neutral-400">
              {stats.recorded} / {stats.total} 天
            </p>
          </div>
        </div>
      </div>

      {/* Mood breakdown */}
      <div className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
        <h3 className="mb-4 font-display text-sm font-bold text-neutral-800 tracking-wide uppercase">
          情緒比例分佈
        </h3>
        
        <div className="flex flex-col gap-3.5">
          {moodBreakdown.map((item) => {
            const countPercent = stats.recorded > 0 ? Math.round((item.count / stats.recorded) * 100) : 0;
            const Icon = item.icon;
            
            return (
              <div key={item.label} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-neutral-600">
                    <Icon className={`h-4 w-4 ${item.text}`} />
                    <span>{item.label}</span>
                  </div>
                  <div className="font-mono text-neutral-500">
                    {item.count} 天 <span className="text-neutral-300">/</span> {countPercent}%
                  </div>
                </div>
                {/* Micro Progress bar */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${countPercent}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                    className={`h-full rounded-full ${item.color}`}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Combined color balance line */}
        {stats.recorded > 0 && (
          <div className="mt-5">
            <span className="mb-2 block text-[10px] font-semibold text-neutral-400 uppercase">
              畫布年度色調平衡
            </span>
            <div className="flex h-3 w-full overflow-hidden rounded-lg">
              {stats.goodCount > 0 && (
                <div
                  style={{ width: `${(stats.goodCount / stats.recorded) * 100}%` }}
                  className="bg-emerald-500 h-full transition-all"
                  title={`棒極了: ${stats.goodCount}天`}
                />
              )}
              {stats.okCount > 0 && (
                <div
                  style={{ width: `${(stats.okCount / stats.recorded) * 100}%` }}
                  className="bg-amber-400 h-full transition-all"
                  title={`一般: ${stats.okCount}天`}
                />
              )}
              {stats.badCount > 0 && (
                <div
                  style={{ width: `${(stats.badCount / stats.recorded) * 100}%` }}
                  className="bg-red-500 h-full transition-all"
                  title={`糟糕: ${stats.badCount}天`}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Visual Instruction card */}
      <div className="rounded-3xl border border-dashed border-neutral-200 p-5">
        <h4 className="text-xs font-semibold text-neutral-700 flex items-center gap-1">
          💡 操作小技巧
        </h4>
        <ul className="mt-2.5 flex flex-col gap-2 text-xs leading-relaxed text-neutral-500 list-disc list-inside">
          <li><strong>滑鼠拖曳：</strong>按住畫布空白處可任意平移。</li>
          <li><strong>中心縮放：</strong>按住 <kbd className="rounded bg-neutral-100 px-1 py-0.5 font-mono text-[10px] text-neutral-600 border border-neutral-200">Ctrl</kbd> 或 <kbd className="rounded bg-neutral-100 px-1 py-0.5 font-mono text-[10px] text-neutral-600 border border-neutral-200">⌘ Cmd</kbd> 滾動滾輪，可跟隨滑鼠指針中心縮放！</li>
          <li><strong>手機滑動：</strong>在手機上可以直接上下左右流暢划動。</li>
        </ul>
      </div>
    </div>
  );
}
