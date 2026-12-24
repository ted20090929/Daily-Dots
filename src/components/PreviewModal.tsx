/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Download, Share2, Send, ClipboardCheck, Clipboard } from 'lucide-react';

interface PreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageSrc: string | null;
  appUrl: string;
  year: number;
}

export default function PreviewModal({ isOpen, onClose, imageSrc, appUrl, year }: PreviewModalProps) {
  const [copied, setCopied] = useState(false);
  const [canShareFile, setCanShareFile] = useState(false);
  const [isShareSupported, setIsShareSupported] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  // Check if Web Share API and file sharing is supported
  React.useEffect(() => {
    if (typeof navigator !== 'undefined') {
      setIsShareSupported(!!navigator.share);
      if (navigator.canShare && imageSrc) {
        try {
          const file = new File([new Blob([''], { type: 'image/png' })], 'test.png', { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            setCanShareFile(true);
          }
        } catch (e) {
          console.warn('File share capability check failed:', e);
        }
      }
    }
  }, [imageSrc]);

  if (!isOpen || !imageSrc) return null;

  const shareText = "這是我在「今日點點 Daily Dots」記錄的我的一年！🔴 糟糕 🟡 一般 🟢 棒極了。快來記錄你的生活吧！✨";

  // Download action
  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = imageSrc;
    link.download = `daily_dots_canvas_${year}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Copy link action
  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${shareText}\n${appUrl}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  };

  // Native share handler
  const handleNativeShare = async () => {
    if (isSharing || !imageSrc) return;
    setIsSharing(true);

    if (!navigator.share) {
      alert("💡 您的裝置/瀏覽器不支援直接分享\n\n這通常是因為您正處於預覽框架中，或是在不支援原生分享的電腦/App 內建瀏覽器上。\n\n【100% 成功分享方法】：\n1. 點擊上方的「下載到裝置」儲存圖片。\n2. 手動發文並上傳選取這張圖片，即可完美分享！✨");
      setIsSharing(false);
      return;
    }

    try {
      // Try sharing WITH file first if supported
      try {
        const response = await fetch(imageSrc);
        const blob = await response.blob();
        const file = new File([blob], `daily_dots_canvas_${year}.png`, { type: 'image/png' });
        
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: '今日點點 Daily Dots',
            text: `${shareText}\n${appUrl}`,
          });
          setIsSharing(false);
          return;
        }
      } catch (fileErr) {
        console.warn('Failed to share with file, falling back to text/link share:', fileErr);
      }

      // Fallback: share text and link directly
      await navigator.share({
        title: '今日點點 Daily Dots',
        text: `${shareText}\n${appUrl}`,
      });
    } catch (err: any) {
      if (err && (err.name === 'AbortError' || (err.message && err.message.toLowerCase().includes('cancel')))) {
        console.warn('Native share was canceled or dismissed by the user.');
      } else {
        console.error('Failed to trigger native share:', err);
        alert("💡 本裝置此時無法傳送實體圖片檔案，已自動複製文字與網址，建議您下載圖片後手動上傳分享！✨");
      }
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-neutral-900/60 backdrop-blur-[5px]"
      />

      {/* Main modal container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.93, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.93, y: 20 }}
        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
        className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-white/40 bg-white/90 p-6 shadow-2xl backdrop-blur-2xl flex flex-col md:flex-row gap-6 max-h-[90vh]"
      >
        {/* Left Side: Image Preview */}
        <div className="flex-1 flex flex-col justify-between overflow-hidden">
          <div className="text-center md:text-left mb-3">
            <h3 className="font-display text-lg font-bold text-neutral-900 flex items-center justify-center md:justify-start gap-1.5">
              ✨ 分享我的畫布
            </h3>
            <p className="text-xs text-neutral-400">已成功產出情緒像素高畫質截圖</p>
          </div>

          <div className="flex-1 flex items-center justify-center bg-neutral-100 rounded-2xl overflow-hidden border border-neutral-200/50 p-4 max-h-[45vh] md:max-h-none">
            <img
              src={imageSrc}
              alt="Daily Dots Canvas Preview"
              referrerPolicy="no-referrer"
              className="max-w-full max-h-full object-contain rounded-lg shadow-md hover:scale-[1.01] transition-transform"
            />
          </div>

          <p className="mt-2 text-center text-[10px] text-neutral-400">
            💡 行動裝置使用者可<strong>長按圖片</strong>直接儲存至相簿
          </p>
        </div>

        {/* Right Side: Actions and Share buttons */}
        <div className="w-full md:w-64 flex flex-col justify-between gap-5 border-t md:border-t-0 md:border-l border-neutral-100 pt-5 md:pt-0 md:pl-6 overflow-y-auto">
          {/* Close button at top-right on desktop */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-neutral-500 transition-colors hover:bg-neutral-200 hover:text-neutral-700"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Download and quick copy */}
          <div className="flex flex-col gap-3">
            <span className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">儲存檔案</span>
            
            <button
              onClick={handleDownload}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-neutral-900 py-3.5 text-sm font-semibold text-white shadow-md hover:bg-neutral-800 transition-all active:scale-98"
            >
              <Download className="h-4 w-4" />
              下載到裝置
            </button>

            <button
              onClick={handleCopyLink}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl border py-3 text-sm font-medium transition-all active:scale-98 ${
                copied
                  ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                  : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
              }`}
            >
              {copied ? (
                <>
                  <ClipboardCheck className="h-4 w-4" />
                  已複製邀請連結！
                </>
              ) : (
                <>
                  <Clipboard className="h-4 w-4" />
                  複製推廣與網址
                </>
              )}
            </button>
          </div>

          {/* Social Share Group */}
          <div className="flex flex-col gap-3">
            <span className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">分享至社群平台</span>
            
            {/* Elegant warning & instructions card */}
            <div className="rounded-2xl bg-amber-50/80 border border-amber-200/50 p-3.5 text-xs text-amber-950">
              <p className="font-bold flex items-center gap-1 text-amber-900 mb-1">
                📢 點點分享小訣竅 (Share Tips)
              </p>
              <div className="space-y-1.5 text-[11px] text-amber-900/90 leading-relaxed">
                <div>✨ <span className="font-bold text-amber-950">100% 成功方法：</span>請先點擊上方「<strong>下載到裝置</strong>」或在手機上長按儲存圖片，隨後開啟 LINE / IG / FB 並直接上傳這張畫布，即可擁有最清晰的分享效果！</div>
                <div>📱 <span className="font-bold text-amber-950">直接分享功能：</span>點擊下方的「<strong>直接分享至社群</strong>」，系統會智慧偵測您的裝置。如支援原生分享，可直接夾帶截圖發送。</div>
              </div>
            </div>

            <button
              onClick={handleNativeShare}
              disabled={isSharing}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 py-3.5 text-sm font-semibold text-white shadow-md transition-all active:scale-98 cursor-pointer ${
                isSharing ? 'opacity-70 cursor-wait' : 'hover:from-amber-500 hover:to-amber-600'
              }`}
            >
              <Share2 className={`h-4 w-4 ${isSharing ? 'animate-spin' : 'animate-pulse'}`} />
              {isSharing ? '請在系統分享視窗中操作...' : '直接分享至社群 (圖片+文字)'}
            </button>
          </div>
          
          <div className="text-center font-mono text-[9px] text-neutral-400 border-t border-neutral-50 pt-3">
            Daily Dots PWA Applet
          </div>
        </div>
      </motion.div>
    </div>
  );
}
