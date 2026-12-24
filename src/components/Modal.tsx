/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { X, Smile, Meh, Frown, Sparkles, Camera, Trash2, Lock, Eye, Check } from 'lucide-react';
import { MoodType, DotData } from '../types';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  dot: DotData;
  initialMood?: MoodType;
  initialNote?: string;
  initialPhoto?: string;
  readOnly?: boolean;
  onSave: (mood: MoodType, note: string, photo?: string) => void | Promise<void>;
}

const MOOD_META: Record<
  MoodType,
  {
    label: string;
    icon: typeof Smile;
    badgeClass: string;
    iconClass: string;
  }
> = {
  bad: {
    label: '糟糕',
    icon: Frown,
    badgeClass: 'bg-red-50 border-red-200 text-red-700',
    iconClass: 'text-red-500',
  },
  ok: {
    label: '一般',
    icon: Meh,
    badgeClass: 'bg-amber-50 border-amber-200 text-amber-700',
    iconClass: 'text-amber-500',
  },
  good: {
    label: '棒極了',
    icon: Smile,
    badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    iconClass: 'text-emerald-500',
  },
};

// Compress uploaded image via canvas so it stays lightweight before uploading
const compressImageFile = (file: File, maxDimension = 800, quality = 0.78): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取圖片失敗'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('無法解析圖片格式'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
};

export default function Modal({
  isOpen,
  onClose,
  dot,
  initialMood,
  initialNote = '',
  initialPhoto,
  readOnly = false,
  onSave,
}: ModalProps) {
  const [selectedMood, setSelectedMood] = useState<MoodType | undefined>(initialMood);
  const [note, setNote] = useState(initialNote);
  const [photo, setPhoto] = useState<string | undefined>(initialPhoto);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelectedMood(initialMood);
    setNote(initialNote);
    setPhoto(initialPhoto);
    setPhotoError(null);
    setSaveError(null);
  }, [dot.id, initialMood, initialNote, initialPhoto, isOpen]);

  if (!isOpen) return null;

  const yearStr = dot.id.slice(0, 4);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setPhotoError('請選擇圖片檔案（JPG、PNG、WebP 等）');
      return;
    }

    setPhotoError(null);
    setIsProcessingPhoto(true);
    try {
      const compressed = await compressImageFile(file);
      setPhoto(compressed);
    } catch {
      setPhotoError('圖片處理失敗，請換一張再試');
    } finally {
      setIsProcessingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSubmit = async () => {
    if (readOnly || !selectedMood || isProcessingPhoto || isSaving) return;
    setSaveError(null);
    setIsSaving(true);
    try {
      await onSave(selectedMood, note, photo);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : '儲存失敗，請稍後再試');
    } finally {
      setIsSaving(false);
    }
  };

  const readOnlyMoodInfo = initialMood ? MOOD_META[initialMood] : null;
  const ReadOnlyMoodIcon = readOnlyMoodInfo?.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Glass Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-neutral-900/30 backdrop-blur-[4px]"
      />

      {/* Modal Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        transition={{ type: 'spring', damping: 25, stiffness: 350 }}
        className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl border border-white/50 bg-white/90 p-6 shadow-2xl backdrop-blur-xl"
      >
        {/* Header */}
        <div className="mb-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                readOnly ? 'bg-neutral-100 text-neutral-600' : 'bg-amber-50 text-amber-500'
              }`}
            >
              {readOnly ? <Eye className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg font-bold text-neutral-900">
                  {readOnly ? '檢視點點紀錄' : '記錄今日點點'}
                </h3>
                {readOnly && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-500 border border-neutral-200">
                    <Lock className="h-2.5 w-2.5" />
                    僅供檢視
                  </span>
                )}
              </div>
              <p className="font-mono text-xs text-neutral-400">
                {readOnly ? `Date: ${yearStr} / ${dot.dateStr}` : `Today: ${yearStr} / ${dot.dateStr}`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="關閉視窗"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-neutral-500 transition-colors hover:bg-neutral-200 hover:text-neutral-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {readOnly ? (
          /* Read-Only View Mode */
          <div className="flex flex-col gap-3.5">
            <div>
              <span className="mb-2 block text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                當日心情
              </span>
              {readOnlyMoodInfo && ReadOnlyMoodIcon ? (
                <div
                  className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${readOnlyMoodInfo.badgeClass}`}
                >
                  <ReadOnlyMoodIcon className={`h-6 w-6 ${readOnlyMoodInfo.iconClass}`} />
                  <span className="text-sm font-bold">{readOnlyMoodInfo.label}</span>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-neutral-200 bg-neutral-50/70 px-4 py-3 text-xs text-neutral-400">
                  這一天尚未記錄心情點點
                </div>
              )}
            </div>

            <div>
              <span className="mb-2 block text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                想法與心情備忘
              </span>
              <div className="min-h-[60px] rounded-2xl border border-neutral-200/80 bg-neutral-50/60 p-3.5 text-sm text-neutral-700 whitespace-pre-wrap leading-relaxed">
                {initialNote ? (
                  initialNote
                ) : (
                  <span className="text-neutral-400">這一天沒有留下文字備忘</span>
                )}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                當日照片
              </span>
              {initialPhoto ? (
                <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100">
                  <img
                    src={initialPhoto}
                    alt={`${dot.dateStr} 心情照片`}
                    className="max-h-48 w-full object-contain"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-2xl border border-dashed border-neutral-200 bg-neutral-50/70 px-4 py-4 text-xs text-neutral-400">
                  <Camera className="h-4 w-4 shrink-0 text-neutral-300" />
                  <span>這一天沒有附上照片</span>
                </div>
              )}
            </div>

            <div className="mt-1 flex flex-col gap-3">
              <p className="flex items-center justify-center gap-1 font-mono text-[10px] text-neutral-400">
                <Lock className="h-3 w-3" />
                非當日日期僅供檢視，無法編輯內容
              </p>
              <button
                onClick={onClose}
                className="w-full rounded-2xl bg-neutral-900 py-3 text-sm font-semibold text-white transition-all hover:bg-neutral-800 active:scale-98 cursor-pointer"
              >
                關閉檢視
              </button>
            </div>
          </div>
        ) : (
          /* Editable Mode (Today Only) */
          <div className="flex flex-col gap-5">
            {/* Step 1: Mood Selector */}
            <div>
              <span className="mb-2.5 block text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                1. 選擇今天的點點顏色：
              </span>
              <div className="flex gap-3">
                {/* Bad Button */}
                <button
                  type="button"
                  onClick={() => setSelectedMood('bad')}
                  className={`flex-1 group flex flex-col items-center justify-center gap-1.5 h-20 rounded-2xl transition-all duration-200 border cursor-pointer hover:scale-[1.02] ${
                    selectedMood === 'bad'
                      ? 'bg-red-500 text-white shadow-lg shadow-red-500/25 border-red-500'
                      : 'bg-white text-neutral-700 border-red-100 hover:bg-red-50/50 hover:text-red-600'
                  }`}
                >
                  <Frown
                    className={`h-6 w-6 transition-transform group-hover:scale-110 ${
                      selectedMood === 'bad' ? 'text-white' : 'text-red-500'
                    }`}
                  />
                  <span className="text-xs font-bold">糟糕</span>
                </button>

                {/* Ok Button */}
                <button
                  type="button"
                  onClick={() => setSelectedMood('ok')}
                  className={`flex-1 group flex flex-col items-center justify-center gap-1.5 h-20 rounded-2xl transition-all duration-200 border cursor-pointer hover:scale-[1.02] ${
                    selectedMood === 'ok'
                      ? 'bg-amber-400 text-white shadow-lg shadow-amber-400/25 border-amber-400'
                      : 'bg-white text-neutral-700 border-amber-100 hover:bg-amber-50/50 hover:text-amber-600'
                  }`}
                >
                  <Meh
                    className={`h-6 w-6 transition-transform group-hover:scale-110 ${
                      selectedMood === 'ok' ? 'text-white' : 'text-amber-500'
                    }`}
                  />
                  <span className="text-xs font-bold">一般</span>
                </button>

                {/* Good Button */}
                <button
                  type="button"
                  onClick={() => setSelectedMood('good')}
                  className={`flex-1 group flex flex-col items-center justify-center gap-1.5 h-20 rounded-2xl transition-all duration-200 border cursor-pointer hover:scale-[1.02] ${
                    selectedMood === 'good'
                      ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/25 border-emerald-500'
                      : 'bg-white text-neutral-700 border-emerald-100 hover:bg-emerald-50/50 hover:text-emerald-600'
                  }`}
                >
                  <Smile
                    className={`h-6 w-6 transition-transform group-hover:scale-110 ${
                      selectedMood === 'good' ? 'text-white' : 'text-emerald-500'
                    }`}
                  />
                  <span className="text-xs font-bold">棒極了</span>
                </button>
              </div>
            </div>

            {/* Step 2: Text Area */}
            <div>
              <label className="mb-2 block text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                2. 寫下今天的想法與心情備忘（選填）：
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="今天發生了什麼特別的事嗎？或是單純寫下心情瑣事..."
                className="w-full h-24 rounded-2xl border border-neutral-200/80 bg-white/70 p-3.5 text-sm text-neutral-800 placeholder-neutral-400 transition-all focus:border-amber-300 focus:outline-none focus:ring-4 focus:ring-amber-100/50 resize-none"
              />
            </div>

            {/* Step 3: Photo Upload */}
            <div>
              <span className="mb-2 block text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                3. 加入今日照片（選填）：
              </span>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />

              {photo ? (
                <div className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100">
                  <img
                    src={photo}
                    alt="今日心情照片預覽"
                    className="max-h-48 w-full object-cover"
                  />
                  <div className="absolute bottom-2.5 right-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-1 rounded-xl bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-neutral-700 shadow-sm backdrop-blur hover:bg-white cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      更換照片
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhoto(undefined)}
                      aria-label="移除照片"
                      className="flex items-center gap-1 rounded-xl bg-red-500/90 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm backdrop-blur hover:bg-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      移除
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessingPhoto}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-neutral-200 bg-neutral-50/70 py-4 text-xs font-semibold text-neutral-500 transition-colors hover:border-amber-300 hover:bg-amber-50/40 hover:text-amber-700 cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  {isProcessingPhoto ? '正在處理照片...' : '點擊加入今天的紀念照片'}
                </button>
              )}

              {photoError && (
                <p className="mt-1.5 text-xs font-medium text-red-500">{photoError}</p>
              )}
            </div>

            {/* Save & Confirm Button */}
            <div className="flex flex-col gap-2 pt-1">
              {saveError && (
                <p className="text-center text-xs font-medium text-red-500">{saveError}</p>
              )}
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!selectedMood || isProcessingPhoto || isSaving}
                className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold transition-all ${
                  selectedMood && !isProcessingPhoto && !isSaving
                    ? 'bg-amber-400 text-white shadow-md shadow-amber-400/25 hover:bg-amber-500 active:scale-98 cursor-pointer'
                    : 'bg-neutral-100 text-neutral-400 cursor-not-allowed'
                }`}
              >
                <Check className="h-4 w-4" />
                {isSaving
                  ? '儲存中...'
                  : selectedMood
                    ? '完成並點亮今日點點 🎨'
                    : '請先選擇上方心情顏色'}
              </button>
              <p className="text-center font-mono text-[10px] text-neutral-400">
                儲存後畫布將自動拉大至整月檢視 ✨
              </p>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
