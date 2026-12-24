/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Calendar, ChevronLeft, ChevronRight, Crosshair } from 'lucide-react';
import { DotData, MoodType, MoodRecord, YearStats } from './types';
import Modal from './components/Modal';
import Stats from './components/Stats';
import PreviewModal from './components/PreviewModal';

// Constants for 2027 calendar canvas dimensions (4x3 month grid with compact spacing)
const BASE_WIDTH = 1008;
const BASE_HEIGHT = 1000;
const MONTH_CARD_WIDTH = 232;
const MONTH_CARD_HEIGHT = 252;
const CALENDAR_YEAR = 2027;
const TODAY_FOCUS_SCALE_DESKTOP = 3.5;
const TODAY_FOCUS_SCALE_MOBILE = 2.6;

const MONTHS_META = [
  { month: 1, zh: '1月', en: 'JAN' },
  { month: 2, zh: '2月', en: 'FEB' },
  { month: 3, zh: '3月', en: 'MAR' },
  { month: 4, zh: '4月', en: 'APR' },
  { month: 5, zh: '5月', en: 'MAY' },
  { month: 6, zh: '6月', en: 'JUN' },
  { month: 7, zh: '7月', en: 'JUL' },
  { month: 8, zh: '8月', en: 'AUG' },
  { month: 9, zh: '9月', en: 'SEP' },
  { month: 10, zh: '10月', en: 'OCT' },
  { month: 11, zh: '11月', en: 'NOV' },
  { month: 12, zh: '12月', en: 'DEC' },
];

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

type ViewMode = 'today' | 'month' | 'year' | 'custom';

// Helper to get today's formatted string "YYYY-MM-DD" mapped to the calendar year
const getTodayDateStr = () => {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${CALENDAR_YEAR}-${month}-${day}`;
};

// Generates 365 days of CALENDAR_YEAR (2027) starting from Jan 1st
const generateYearDots = (): DotData[] => {
  const dots: DotData[] = [];
  const todayStr = getTodayDateStr();
  
  const start = new Date(CALENDAR_YEAR, 0, 1);
  const end = new Date(CALENDAR_YEAR, 11, 31);
  
  const current = new Date(start);
  while (current <= end) {
    const y = current.getFullYear();
    const m = current.getMonth() + 1;
    const d = current.getDate();
    
    const id = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dateStr = `${m}/${d}`;
    
    dots.push({
      id,
      dateStr,
      month: m,
      day: d,
      isToday: id === todayStr,
    });
    
    current.setDate(current.getDate() + 1);
  }
  return dots;
};

// Math formulas to convert oklch to standard rgb/rgba to prevent html2canvas parsing errors
const oklchToRgb = (L: number, C: number, H: number, alpha: number = 1): string => {
  const hRad = (H * Math.PI) / 180;
  const valA = C * Math.cos(hRad);
  const valB = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * valA + 0.2158037573 * valB;
  const m_ = L - 0.1055613458 * valA - 0.0638541728 * valB;
  const s_ = L - 0.0894841775 * valA - 1.2914855480 * valB;

  const l_cube = l_ * l_ * l_;
  const m_cube = m_ * m_ * m_;
  const s_cube = s_ * s_ * s_;

  const r_lin = +4.0767416621 * l_cube - 3.3077115913 * m_cube + 0.2309699292 * s_cube;
  const g_lin = -1.2684380046 * l_cube + 2.6097574011 * m_cube - 0.3413193965 * s_cube;
  const b_lin = -0.0041960863 * l_cube - 0.7034186147 * m_cube + 1.7076147010 * s_cube;

  const toSRGB = (x: number) => {
    const clamped = Math.max(0, Math.min(1, x));
    return clamped <= 0.0031308
      ? clamped * 12.92
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  };

  const valR = Math.round(toSRGB(r_lin) * 255);
  const valG = Math.round(toSRGB(g_lin) * 255);
  const valBOut = Math.round(toSRGB(b_lin) * 255);

  return `rgba(${valR}, ${valG}, ${valBOut}, ${alpha})`;
};

const replaceOklch = (cssText: string): string => {
  return cssText.replace(/oklch\(([^)]+)\)/g, (match, content) => {
    try {
      if (content.includes('var(')) {
        return 'rgba(156, 163, 175, 0.8)'; // Safe placeholder for CSS variables
      }
      let parts = content.trim().split(/\s+/).filter(p => p !== '/');
      if (parts.length < 3) {
        return 'rgb(156, 163, 175)';
      }
      const lStr = parts[0];
      const cStr = parts[1];
      const hStr = parts[2];
      const aStr = parts[3] || '1';

      const L = lStr.endsWith('%') ? parseFloat(lStr) / 100 : parseFloat(lStr);
      const C = parseFloat(cStr);
      const H = parseFloat(hStr);
      const alpha = aStr.endsWith('%') ? parseFloat(aStr) / 100 : parseFloat(aStr);

      if (isNaN(L) || isNaN(C) || isNaN(H)) {
        return 'rgb(156, 163, 175)';
      }
      return oklchToRgb(L, C, H, isNaN(alpha) ? 1 : alpha);
    } catch {
      return 'rgb(156, 163, 175)';
    }
  });
};

export default function App() {
  const [scale, setScale] = useState(TODAY_FOCUS_SCALE_DESKTOP);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [moods, setMoods] = useState<Record<string, MoodRecord>>({});

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/moods', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Failed to load moods');
        }
        return (await res.json()) as Record<string, MoodRecord>;
      })
      .then((data) => {
        setMoods(data);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error('載入心情紀錄失敗:', err);
      });

    return () => controller.abort();
  }, []);

  const [selectedDot, setSelectedDot] = useState<DotData | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const didDrag = useRef(false);
  const startX = useRef(0);
  const startY = useRef(0);
  const scrollLeftStart = useRef(0);
  const scrollTopStart = useRef(0);
  const scaleRef = useRef(TODAY_FOCUS_SCALE_DESKTOP);
  const pendingScrollRef = useRef<{ left: number; top: number } | null>(null);

  // Sync scale ref for wheel handler
  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  // Generate all 365 dots for 2027
  const allDots = useMemo(() => generateYearDots(), []);
  
  const todayStr = useMemo(() => getTodayDateStr(), []);
  const todayDot = useMemo(() => allDots.find(d => d.isToday), [allDots]);
  const todayMonth = todayDot?.month ?? new Date().getMonth() + 1;

  const [viewMode, setViewMode] = useState<ViewMode>('today');
  const [activeMonth, setActiveMonth] = useState<number>(todayMonth);
  const [focusRequest, setFocusRequest] = useState<{
    targetId: string;
    behavior: ScrollBehavior;
    nonce: number;
  } | null>(null);

  // Group dots by month (1..12) with calendar weekday padding (6 rows x 7 cols = 42 slots)
  const monthGroups = useMemo(() => {
    return MONTHS_META.map((meta) => {
      const dots = allDots.filter((d) => d.month === meta.month);
      const firstDayOfWeek = new Date(CALENDAR_YEAR, meta.month - 1, 1).getDay();
      const trailingEmptyCount = Math.max(0, 42 - firstDayOfWeek - dots.length);
      return {
        ...meta,
        dots,
        firstDayOfWeek,
        trailingEmptyCount,
      };
    });
  }, [allDots]);

  // Compute stats strictly for CALENDAR_YEAR dots
  const stats = useMemo((): YearStats => {
    let goodCount = 0;
    let okCount = 0;
    let badCount = 0;

    allDots.forEach((dot) => {
      const m = moods[dot.id];
      if (!m) return;
      if (m.mood === 'good') goodCount++;
      else if (m.mood === 'ok') okCount++;
      else if (m.mood === 'bad') badCount++;
    });

    const recorded = goodCount + okCount + badCount;

    // Calculate GitHub-style streak up to today
    let streak = 0;
    const todayIndex = allDots.findIndex((d) => d.id === todayStr);
    
    if (todayIndex !== -1) {
      // If user recorded today, start streak counting from today, else start from yesterday
      const hasRecordedToday = !!moods[todayStr];
      let checkIndex = hasRecordedToday ? todayIndex : todayIndex - 1;
      
      while (checkIndex >= 0) {
        const dotId = allDots[checkIndex].id;
        if (moods[dotId]) {
          streak++;
          checkIndex--;
        } else {
          break;
        }
      }
    }

    return {
      total: allDots.length,
      recorded,
      unrecorded: allDots.length - recorded,
      goodCount,
      okCount,
      badCount,
      streak,
    };
  }, [moods, allDots, todayStr]);

  const getContainerDims = () => {
    const container = containerRef.current;
    return {
      width: container?.clientWidth || containerSize.width || 800,
      height: container?.clientHeight || containerSize.height || 560,
    };
  };

  const applyZoomCenteredOnPoint = (newScale: number, clientOffsetX: number, clientOffsetY: number) => {
    const container = containerRef.current;
    if (!container) {
      scaleRef.current = newScale;
      setScale(newScale);
      return;
    }

    const currentScale = scaleRef.current;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const oldWrapperLeft = Math.max(0, (cw - BASE_WIDTH * currentScale) / 2);
    const oldWrapperTop = Math.max(0, (ch - BASE_HEIGHT * currentScale) / 2);

    const canvasX = (container.scrollLeft + clientOffsetX - oldWrapperLeft) / currentScale;
    const canvasY = (container.scrollTop + clientOffsetY - oldWrapperTop) / currentScale;

    const newWrapperLeft = Math.max(0, (cw - BASE_WIDTH * newScale) / 2);
    const newWrapperTop = Math.max(0, (ch - BASE_HEIGHT * newScale) / 2);

    pendingScrollRef.current = {
      left: Math.max(0, newWrapperLeft + canvasX * newScale - clientOffsetX),
      top: Math.max(0, newWrapperTop + canvasY * newScale - clientOffsetY),
    };
    scaleRef.current = newScale;
    setScale(newScale);
  };

  // Focus tightly on today's dot
  const focusToday = (behavior: ScrollBehavior = 'smooth') => {
    const { width } = getContainerDims();
    const targetScale = width < 500 ? TODAY_FOCUS_SCALE_MOBILE : TODAY_FOCUS_SCALE_DESKTOP;
    pendingScrollRef.current = null;
    setViewMode('today');
    setActiveMonth(todayMonth);
    scaleRef.current = targetScale;
    setScale(targetScale);
    setFocusRequest({
      targetId: `dot-${todayStr}`,
      behavior,
      nonce: Date.now() + Math.random(),
    });
  };

  // Zoom out/adjust to fit an entire month card cleanly in viewport
  const focusMonth = (month: number, behavior: ScrollBehavior = 'smooth') => {
    const { width, height } = getContainerDims();
    const padding = width < 500 ? 24 : 48;
    const fitX = (width - padding) / MONTH_CARD_WIDTH;
    const fitY = (height - padding) / MONTH_CARD_HEIGHT;
    const targetScale = Math.max(0.5, Math.min(3.0, Number(Math.min(fitX, fitY).toFixed(3))));

    pendingScrollRef.current = null;
    setViewMode('month');
    setActiveMonth(month);
    scaleRef.current = targetScale;
    setScale(targetScale);
    setFocusRequest({
      targetId: `month-card-${month}`,
      behavior,
      nonce: Date.now() + Math.random(),
    });
  };

  // Fit entire 2027 12-month calendar inside viewport
  const handleViewYear = (behavior: ScrollBehavior = 'smooth') => {
    const { width, height } = getContainerDims();
    const padding = width < 500 ? 16 : 28;
    const fitX = (width - padding) / BASE_WIDTH;
    const fitY = (height - padding) / BASE_HEIGHT;
    const targetScale = Math.max(0.2, Math.min(2.0, Number(Math.min(fitX, fitY).toFixed(3))));

    pendingScrollRef.current = null;
    setViewMode('year');
    scaleRef.current = targetScale;
    setScale(targetScale);
    setFocusRequest({
      targetId: 'canvas',
      behavior,
      nonce: Date.now() + Math.random(),
    });
  };

  // Apply pointer/center-compensated scroll synchronously after scale render
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (container && pendingScrollRef.current) {
      container.scrollLeft = pendingScrollRef.current.left;
      container.scrollTop = pendingScrollRef.current.top;
      pendingScrollRef.current = null;
    }
  }, [scale]);

  // Execute focus scroll after target scale is committed and painted
  useEffect(() => {
    if (!focusRequest) return;
    const container = containerRef.current;
    if (!container) return;

    const rafId = requestAnimationFrame(() => {
      const targetEl = document.getElementById(focusRequest.targetId);
      if (!targetEl) return;

      const containerRect = container.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const deltaLeft =
        targetRect.left - containerRect.left - (containerRect.width - targetRect.width) / 2;
      const deltaTop =
        targetRect.top - containerRect.top - (containerRect.height - targetRect.height) / 2;

      container.scrollBy({
        left: deltaLeft,
        top: deltaTop,
        behavior: focusRequest.behavior,
      });
    });

    return () => cancelAnimationFrame(rafId);
  }, [focusRequest]);

  // On initial mount, zoom close onto today's dot
  useEffect(() => {
    const timer = setTimeout(() => {
      focusToday('auto');
    }, 60);
    return () => clearTimeout(timer);
  }, []);

  // Monitor container client dimensions for dynamic centering and auto-fit math
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      setContainerSize({
        width: container.clientWidth,
        height: container.clientHeight,
      });
    };

    updateSize();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });

    resizeObserver.observe(container);
    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  // Set up Ctrl/Cmd + Wheel pointer-centric zoom on mounting
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault(); // Stop normal browser page zoom

        const rect = container.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const currentScale = scaleRef.current;
        const zoomFactor = 1.15;
        let newScale = currentScale;
        if (e.deltaY < 0) {
          newScale = Math.min(4.0, currentScale * zoomFactor);
        } else {
          newScale = Math.max(0.2, currentScale / zoomFactor);
        }

        setViewMode('custom');
        applyZoomCenteredOnPoint(newScale, mouseX, mouseY);
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheel);
    };
  }, []);

  // Handle Drag-to-Scroll (Mouse)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only trigger dragging with left-click

    const target = e.target as HTMLElement;
    // Bypass drag if click is on buttons, inputs, textareas, or interactive popups
    if (target.closest('button') || target.closest('textarea') || target.closest('.interactive-action')) {
      return;
    }

    isDragging.current = true;
    didDrag.current = false;
    startX.current = e.clientX;
    startY.current = e.clientY;

    if (containerRef.current) {
      scrollLeftStart.current = containerRef.current.scrollLeft;
      scrollTopStart.current = containerRef.current.scrollTop;
      containerRef.current.classList.add('grabbing');
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging.current || !containerRef.current) return;
    
    const dx = e.clientX - startX.current;
    const dy = e.clientY - startY.current;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      didDrag.current = true;
    }

    containerRef.current.scrollLeft = scrollLeftStart.current - dx;
    containerRef.current.scrollTop = scrollTopStart.current - dy;
  };

  const handleMouseUpOrLeave = () => {
    isDragging.current = false;
    if (containerRef.current) {
      containerRef.current.classList.remove('grabbing');
    }
  };

  // Click handler for pixel dots (today is editable; other dates open in read-only view mode)
  const handleDotClick = (dot: DotData) => {
    setSelectedDot(dot);
    setIsModalOpen(true);
  };

  // Save mood log (and optional photo) to SQLite via Express API, update state, and zoom out to show the full month
  const handleSaveMood = async (mood: MoodType, note: string, photo?: string) => {
    if (!selectedDot || !selectedDot.isToday) return;
    const response = await fetch(`/api/moods/${encodeURIComponent(selectedDot.id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ mood, note, photo: photo ?? null }),
    });

    if (!response.ok) {
      let message = '儲存失敗，請稍後再試。';
      try {
        const data = (await response.json()) as { error?: string };
        if (data.error) message = data.error;
      } catch {
        // Ignore JSON parse failure and keep default error message
      }
      throw new Error(message);
    }

    const nextRecord: MoodRecord = photo ? { mood, note, photo } : { mood, note };
    setMoods((prev) => ({
      ...prev,
      [selectedDot.id]: nextRecord,
    }));
    setIsModalOpen(false);
    focusMonth(selectedDot.month, 'smooth');
  };

  // Manual month navigation & slider zoom handlers
  const handlePrevMonth = () => {
    const nextMonth = activeMonth <= 1 ? 12 : activeMonth - 1;
    focusMonth(nextMonth, 'smooth');
  };

  const handleNextMonth = () => {
    const nextMonth = activeMonth >= 12 ? 1 : activeMonth + 1;
    focusMonth(nextMonth, 'smooth');
  };

  const handleSliderZoom = (newScale: number) => {
    setViewMode('custom');
    const container = containerRef.current;
    if (!container) {
      scaleRef.current = newScale;
      setScale(newScale);
      return;
    }
    const rect = container.getBoundingClientRect();
    applyZoomCenteredOnPoint(newScale, rect.width / 2, rect.height / 2);
  };

  // High-res capture utilizing html2canvas
  const handleCapture = async () => {
    const canvasElement = document.getElementById('canvas');
    if (!canvasElement) return;

    setIsCapturing(true);
    const originalScale = scale;
    const originalScroll = containerRef.current
      ? { left: containerRef.current.scrollLeft, top: containerRef.current.scrollTop }
      : null;

    // Temporarily reset zoom to scale 1.0 to secure clear snapshot without cropping
    pendingScrollRef.current = null;
    setScale(1.0);

    // Short timeout to guarantee React DOM finishes repaint
    await new Promise((resolve) => setTimeout(resolve, 180));

    // Backup arrays to restore original document state after capture
    const styleBackup: { element: HTMLStyleElement; originalText: string }[] = [];
    const linkBackup: { element: HTMLLinkElement; originalRel: string }[] = [];
    const inlineStyleBackup: { element: HTMLElement; originalStyle: string }[] = [];
    const tempStyleElements: HTMLStyleElement[] = [];

    try {
      // 1. Sanitize all <style> tags (common in development)
      const styleElements = Array.from(document.querySelectorAll('style'));
      for (const style of styleElements) {
        try {
          const originalText = style.textContent || '';
          if (originalText.includes('oklch')) {
            styleBackup.push({ element: style, originalText });
            style.textContent = replaceOklch(originalText);
          }
        } catch (e) {
          console.warn('Failed to sanitize style element:', e);
        }
      }

      // 2. Sanitize same-origin <link> stylesheets (common in production builds)
      const linkElements = Array.from(document.querySelectorAll('link[rel="stylesheet"]')) as HTMLLinkElement[];
      for (const link of linkElements) {
        try {
          const href = link.href;
          if (href && href.startsWith(window.location.origin)) {
            const res = await fetch(href);
            const cssText = await res.text();
            if (cssText.includes('oklch')) {
              // Backup the link rel to disable it temporarily during screenshot capture
              linkBackup.push({ element: link, originalRel: link.rel });
              link.rel = 'alternate';

              // Create a temporary style element with cleaned CSS
              const tempStyle = document.createElement('style');
              tempStyle.className = 'temp-cleaned-style';
              tempStyle.textContent = replaceOklch(cssText);
              document.head.appendChild(tempStyle);
              tempStyleElements.push(tempStyle);
            }
          }
        } catch (e) {
          console.warn('Failed to sanitize link stylesheet:', e);
        }
      }

      // 3. Recursively sanitize oklch in inline styles on the canvas DOM tree
      const cleanInlineStyles = (el: HTMLElement) => {
        if (el.getAttribute && el.getAttribute('style')?.includes('oklch')) {
          const originalStyle = el.getAttribute('style') || '';
          inlineStyleBackup.push({ element: el, originalStyle });
          el.setAttribute('style', replaceOklch(originalStyle));
        }
        Array.from(el.children).forEach((child) => cleanInlineStyles(child as HTMLElement));
      };
      cleanInlineStyles(canvasElement);

      // 4. Perform the capture using html2canvas
      const html2canvas = (await import('html2canvas')).default;

      const capturedCanvas = await html2canvas(canvasElement, {
        backgroundColor: '#ffffff',
        scale: 2.2, // Retina resolution multiplier
        useCORS: true,
        logging: false,
        width: BASE_WIDTH,
        height: BASE_HEIGHT,
      });

      const base64Image = capturedCanvas.toDataURL('image/png');
      setPreviewImage(base64Image);
      setIsPreviewModalOpen(true);
    } catch (error) {
      console.error('Failed to capture canvas:', error);
      window.alert('生成圖片失敗，請重試！');
    } finally {
      // 5. Restore stylesheet and inline style backups to original state
      for (const item of linkBackup) {
        try {
          item.element.rel = item.originalRel;
        } catch (e) {
          // Ignore
        }
      }
      for (const tempStyle of tempStyleElements) {
        try {
          tempStyle.remove();
        } catch (e) {
          // Ignore
        }
      }
      for (const item of styleBackup) {
        try {
          item.element.textContent = item.originalText;
        } catch (e) {
          // Ignore
        }
      }
      for (const item of inlineStyleBackup) {
        try {
          item.element.setAttribute('style', item.originalStyle);
        } catch (e) {
          // Ignore
        }
      }

      // Revert user back to original zoom and scroll position
      pendingScrollRef.current = originalScroll;
      setScale(originalScale);
      setIsCapturing(false);
    }
  };

  // Dynamic URL origin computation
  const appUrl = typeof window !== 'undefined' ? window.location.origin : 'https://daily-dots.pwa';

  const canvasWidth = BASE_WIDTH * scale;
  const canvasHeight = BASE_HEIGHT * scale;

  return (
    <div className="min-h-screen bg-[#F3F4F6] pb-12 font-sans selection:bg-amber-100 selection:text-neutral-900">
      
      {/* Dynamic spinner overlay while capturing */}
      <AnimatePresence>
        {isCapturing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/80 backdrop-blur-md"
          >
            <div className="relative flex h-20 w-20 items-center justify-center">
              <div className="absolute h-16 w-16 animate-spin rounded-full border-4 border-amber-200 border-t-amber-400" />
              <Sparkles className="h-6 w-6 text-amber-500 animate-pulse" />
            </div>
            <h3 className="mt-4 font-display text-lg font-bold text-neutral-800 tracking-wide">
              正在生成您的情緒像素畫布...
            </h3>
            <p className="mt-1 text-xs text-neutral-400 font-mono">
              Capturing high-definition daily dots layout
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Container Wrapper */}
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        
        {/* Header section with Geometric Balance styling */}
        <header className="mb-8 h-20 bg-white border-b border-gray-200 px-6 sm:px-8 rounded-3xl flex items-center justify-between z-20 shrink-0 shadow-sm gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-8 h-8 bg-[#FFD25F] rounded-full shadow-[0_0_10px_rgba(255,210,95,0.4)]"></div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-gray-800 flex items-baseline gap-2">
                今日點點 <span className="text-gray-400 font-light text-sm sm:text-base hidden sm:inline">Daily Dots</span>
              </h1>
            </div>
          </div>

          {/* Interactive Share button conforming to Geometric Balance */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleCapture}
              className="bg-white border border-gray-200 hover:border-gray-300 text-gray-700 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 transition-all shadow-sm active:scale-95 cursor-pointer"
            >
              <span>✨ 分享我的畫布</span>
            </button>
          </div>
        </header>

        {/* Workspace Layout Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Left panel: Stats, controls, info */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            <Stats
              year={CALENDAR_YEAR}
              stats={stats}
              hasRecordedToday={!!moods[todayStr]}
              onQuickLogToday={() => {
                if (todayDot) {
                  handleDotClick(todayDot);
                }
              }}
            />
          </div>

          {/* Right panel: Map Canvas Stage */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            
            {/* View Mode & Month Switcher Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white border border-gray-200 p-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleViewYear('smooth')}
                  title="檢視 2027 整年總覽"
                  className={`flex h-9 px-3 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                    viewMode === 'year'
                      ? 'bg-amber-400 text-white border-amber-400 shadow-sm'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>檢視整年</span>
                </button>

                <div
                  className={`flex h-9 items-center rounded-xl border p-0.5 transition-colors ${
                    viewMode === 'month'
                      ? 'border-amber-300 bg-amber-50/70'
                      : 'border-gray-200 bg-gray-50/70'
                  }`}
                >
                  <button
                    onClick={handlePrevMonth}
                    title="上一個月"
                    aria-label="上一個月"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-600 hover:bg-white hover:text-gray-900 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <select
                    value={viewMode === 'year' ? 'year' : String(activeMonth)}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'year') {
                        handleViewYear('smooth');
                      } else {
                        focusMonth(Number(val), 'smooth');
                      }
                    }}
                    aria-label="選擇檢視月份"
                    className="bg-transparent px-1.5 text-xs font-bold text-gray-700 outline-none cursor-pointer"
                  >
                    <option value="year">{CALENDAR_YEAR} 整年</option>
                    {MONTHS_META.map((m) => (
                      <option key={m.month} value={m.month}>
                        {CALENDAR_YEAR} 年 {m.zh} ({m.en})
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={handleNextMonth}
                    title="下一個月"
                    aria-label="下一個月"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-600 hover:bg-white hover:text-gray-900 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <button
                  onClick={() => focusToday('smooth')}
                  title="拉近聚焦今天"
                  className={`flex h-9 px-3 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                    viewMode === 'today'
                      ? 'bg-amber-500/15 text-amber-700 border-amber-400/50'
                      : 'bg-amber-50 text-amber-600 border-amber-200/60 hover:bg-amber-100 hover:text-amber-700'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  <span>聚焦今天</span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs text-neutral-500 font-medium">
                <span className="h-2 w-2 rounded-full bg-green-400 animate-pulse" />
                <span>視野縮放</span>
                <input
                  type="range"
                  min={0.25}
                  max={4.0}
                  step={0.05}
                  value={Math.min(4.0, Math.max(0.25, scale))}
                  onChange={(e) => handleSliderZoom(parseFloat(e.target.value))}
                  aria-label="手動調整畫布縮放"
                  className="w-24 sm:w-28 accent-amber-400 cursor-pointer"
                />
                <span className="font-mono bg-neutral-100 px-2 py-0.5 rounded text-neutral-700 font-bold w-12 text-center">
                  {(scale * 100).toFixed(0)}%
                </span>
              </div>
            </div>

            {/* Scrollable Canvas container with Geometric Balance background */}
            <div
              ref={containerRef}
              id="canvas-container"
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUpOrLeave}
              onMouseLeave={handleMouseUpOrLeave}
              className="w-full h-[60vh] sm:h-[65vh] overflow-auto relative rounded-3xl border border-gray-300/60 bg-[#E5E7EB] flex shadow-inner cursor-grab active:cursor-grabbing no-select"
              style={{ touchAction: 'pan-x pan-y' }}
            >
              {/* Infinite sizing wrapper */}
              <div
                id="canvas-wrapper"
                style={{
                  width: `${canvasWidth}px`,
                  height: `${canvasHeight}px`,
                  minWidth: `${canvasWidth}px`,
                  minHeight: `${canvasHeight}px`,
                  position: 'relative',
                  marginLeft: containerSize.width > canvasWidth ? `${(containerSize.width - canvasWidth) / 2}px` : '0px',
                  marginTop: containerSize.height > canvasHeight ? `${(containerSize.height - canvasHeight) / 2}px` : '0px',
                }}
              >
                {/* Captured Canvas Box with Geometric Balance styling */}
                <div
                  id="canvas"
                  className="canvas-card-root p-7 rounded-3xl shadow-2xl flex flex-col justify-between items-center"
                  style={{
                    width: `${BASE_WIDTH}px`,
                    height: `${BASE_HEIGHT}px`,
                    transform: `scale(${scale})`,
                    transformOrigin: '0 0',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                  }}
                >
                  {/* Canvas Upper Heading */}
                  <div className="w-full flex justify-between items-end canvas-card-header pb-3 mb-3 select-none">
                    <div>
                      <h2 className="font-display text-lg font-black tracking-[0.15em] canvas-text-title uppercase">
                        DAILY DOTS
                      </h2>
                      <p className="font-mono text-[9px] canvas-text-subtitle mt-0.5 font-bold tracking-wider">
                        MY 365 EMOTIONAL PIXEL CANVAS FOR {CALENDAR_YEAR}
                      </p>
                    </div>
                    <div className="text-right font-mono text-[10px] canvas-text-subtitle font-bold">
                      {CALENDAR_YEAR} / {todayStr.split('-').slice(1).join('/')}
                    </div>
                  </div>

                  {/* 2027 12-Month Calendar Grid (4 columns x 3 rows, compact spacing) */}
                  <div
                    className="grid grid-cols-4 gap-2 my-auto select-none"
                    style={{ width: '952px' }}
                  >
                    {monthGroups.map((group) => {
                      const isCurrentMonth = group.month === todayMonth;
                      const monthRecordedCount = group.dots.filter((d) => !!moods[d.id]).length;

                      return (
                        <div
                          key={group.month}
                          id={`month-card-${group.month}`}
                          onClick={() => {
                            if (!didDrag.current) {
                              focusMonth(group.month, 'smooth');
                            }
                          }}
                          style={{
                            width: `${MONTH_CARD_WIDTH}px`,
                            height: `${MONTH_CARD_HEIGHT}px`,
                          }}
                          className={`rounded-2xl p-3 flex flex-col box-border transition-colors cursor-pointer ${
                            isCurrentMonth ? 'canvas-month-card-current' : 'canvas-month-card'
                          }`}
                        >
                          {/* Month Card Header (clickable to zoom to this month) */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              focusMonth(group.month, 'smooth');
                            }}
                            title={`點擊檢視 ${CALENDAR_YEAR} 年 ${group.zh}`}
                            className="flex items-center justify-between h-[22px] mb-2 w-full text-left cursor-pointer group"
                          >
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-display text-sm font-bold canvas-month-title group-hover:underline">
                                {group.zh}
                              </span>
                              <span className="font-mono text-[10px] font-bold tracking-wider canvas-month-en">
                                {group.en}
                              </span>
                            </div>
                            <span
                              className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded-md ${
                                isCurrentMonth ? 'canvas-month-count-current' : 'canvas-month-count'
                              }`}
                            >
                              {monthRecordedCount}/{group.dots.length}
                            </span>
                          </button>

                          {/* Weekday Headers (Sun - Sat) */}
                          <div className="grid grid-cols-7 gap-[4px] h-[16px] mb-1">
                            {WEEKDAYS.map((wd, idx) => (
                              <div
                                key={wd}
                                className={`flex items-center justify-center text-[9px] font-bold font-sans ${
                                  idx === 0 || idx === 6 ? 'canvas-weekday-weekend' : 'canvas-weekday'
                                }`}
                              >
                                {wd}
                              </div>
                            ))}
                          </div>

                          {/* 6x7 Calendar Day Cells */}
                          <div className="grid grid-cols-7 gap-[4px]">
                            {Array.from({ length: group.firstDayOfWeek }).map((_, idx) => (
                              <div key={`lead-${group.month}-${idx}`} className="w-[26px] h-[26px]" />
                            ))}

                            {group.dots.map((dot) => {
                              const record = moods[dot.id];
                              const isRecorded = !!record;
                              const isToday = dot.isToday;
                              const hasPhoto = !!record?.photo;

                              let dotBgClass = 'canvas-bg-white';
                              let borderClass = 'canvas-border-neutral-300';
                              let textClass = 'canvas-text-neutral-400';
                              let shadowStyle = {};

                              if (isToday) {
                                borderClass = 'canvas-border-today';
                                dotBgClass = 'canvas-bg-white';
                              }

                              if (isRecorded) {
                                borderClass = isToday ? 'canvas-border-today' : 'canvas-border-none';
                                if (record.mood === 'good') {
                                  dotBgClass = 'canvas-bg-green-500';
                                  shadowStyle = { boxShadow: '0 3px 10px rgba(34,197,94,0.35)' };
                                  textClass = 'canvas-text-white font-bold';
                                } else if (record.mood === 'ok') {
                                  dotBgClass = 'canvas-bg-yellow-400';
                                  shadowStyle = { boxShadow: '0 3px 10px rgba(250,204,21,0.35)' };
                                  textClass = 'canvas-text-white font-bold';
                                } else if (record.mood === 'bad') {
                                  dotBgClass = 'canvas-bg-red-400';
                                  shadowStyle = { boxShadow: '0 3px 10px rgba(248,113,113,0.35)' };
                                  textClass = 'canvas-text-white font-bold';
                                }
                              }

                              const dotTitle = isRecorded
                                ? `${dot.dateStr} - 心情: ${
                                    record.mood === 'good' ? '棒極了 😊' : record.mood === 'ok' ? '一般 😐' : '糟糕 😠'
                                  }\n備忘: ${record.note || '無'}${hasPhoto ? '\n📷 已附加照片（點擊檢視）' : ''}`
                                : `${dot.dateStr}${isToday ? ' (今天 - 按下點亮 🎨)' : ' (未點亮 - 點擊僅供檢視)'}`;

                              return (
                                <button
                                  key={dot.id}
                                  id={`dot-${dot.id}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!didDrag.current) {
                                      handleDotClick(dot);
                                    }
                                  }}
                                  title={dotTitle}
                                  style={shadowStyle}
                                  className={`dot-button relative w-[26px] h-[26px] rounded-[6px] flex items-center justify-center cursor-pointer transition-all duration-200 outline-none hover:scale-115 active:scale-95 ${dotBgClass} ${borderClass} ${
                                    isToday ? 'pulse-today z-10' : !isRecorded ? 'opacity-70 hover:opacity-100' : 'opacity-100'
                                  }`}
                                >
                                  <span className={`text-[9.5px] font-mono leading-none select-none pointer-events-none ${textClass}`}>
                                    {dot.day}
                                  </span>
                                  {hasPhoto && (
                                    <span
                                      aria-hidden="true"
                                      className="canvas-photo-dot absolute top-[2px] right-[2px] w-[4.5px] h-[4.5px] rounded-full pointer-events-none"
                                    />
                                  )}
                                </button>
                              );
                            })}

                            {Array.from({ length: group.trailingEmptyCount }).map((_, idx) => (
                              <div key={`trail-${group.month}-${idx}`} className="w-[26px] h-[26px]" />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Canvas Legend bottom footer */}
                  <div className="w-full flex items-center justify-between canvas-card-footer pt-3 mt-3 select-none">
                    <div className="flex gap-4 text-[9px] font-semibold canvas-text-footer-neutral-400 uppercase tracking-wider font-mono">
                      <div className="flex items-center gap-1">
                        <span className="w-2.5 h-[11px] rounded-[2px] canvas-legend-good inline-block" />
                        <span>棒極了 (GOOD)</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="w-2.5 h-[11px] rounded-[2px] canvas-legend-ok inline-block" />
                        <span>一般 (OK)</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="w-2.5 h-[11px] rounded-[2px] canvas-legend-bad inline-block" />
                        <span>糟糕 (BAD)</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="w-2.5 h-[11px] rounded-[2px] canvas-legend-empty inline-block" />
                        <span>未記錄 (EMPTY)</span>
                      </div>
                    </div>

                    <div className="text-[9px] canvas-text-footer-neutral-400 font-semibold uppercase tracking-wider font-mono">
                      * DAILY DOTS DIARY {CALENDAR_YEAR}
                    </div>
                  </div>

                  {/* Aesthetic Promo Branding Card directly inside captured screenshot */}
                  <div className="w-full canvas-promo-container rounded-2xl p-3.5 mt-3 flex items-center justify-between select-none">
                    <div className="flex flex-col gap-1">
                      <p className="text-xs font-bold canvas-promo-text font-sans">
                        ✨ 這是我在「今日點點 Daily Dots」記錄的一年！快來記錄你的生活吧！
                      </p>
                      <p className="text-[10px] text-neutral-400 font-mono">
                        🔴 糟糕 (BAD) &nbsp; 🟡 一般 (OK) &nbsp; 🟢 棒極了 (GOOD)
                      </p>
                    </div>
                    <div>
                      <span className="canvas-promo-url px-3 py-1.5 rounded-xl text-[10px] font-mono font-bold tracking-wide shadow-sm">
                        {appUrl.replace(/^https?:\/\//, '')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom mini tip */}
            <p className="text-center text-xs text-neutral-400">
              💡 畫布支援全方位任意平移拖拽，使用 <kbd className="rounded bg-white px-1.5 py-0.5 border border-neutral-200 text-[10px]">Ctrl / ⌘</kbd> + 滾動滾輪即可進行中心縮放！
            </p>
          </div>
        </div>
      </div>

      {/* Popups & Dialogs Area */}
      
      {/* 1. Mood logging / Read-only inspection Glass Modal */}
      <AnimatePresence>
        {isModalOpen && selectedDot && (
          <Modal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            dot={selectedDot}
            initialMood={moods[selectedDot.id]?.mood}
            initialNote={moods[selectedDot.id]?.note}
            initialPhoto={moods[selectedDot.id]?.photo}
            readOnly={!selectedDot.isToday}
            onSave={handleSaveMood}
          />
        )}
      </AnimatePresence>

      {/* 2. Photo Screenshot & Sharing glass modal */}
      <AnimatePresence>
        {isPreviewModalOpen && (
          <PreviewModal
            isOpen={isPreviewModalOpen}
            onClose={() => setIsPreviewModalOpen(false)}
            imageSrc={previewImage}
            appUrl={appUrl}
            year={CALENDAR_YEAR}
          />
        )}
      </AnimatePresence>

    </div>
  );
}
