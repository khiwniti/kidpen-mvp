/**
 * ================================================================
 * KIDPEN.SPACE — Learning Session Page
 * ================================================================
 *
 * Chat layout with:
 * - Streaming bubble renderer
 * - Mastery indicator
 * - Scaffolding badge
 * - KaTeX for math
 */

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import {
  Brain,
  ChevronLeft,
  Lightbulb,
  Send,
  Sparkles,
  Target,
  BookOpen,
  Activity,
} from 'lucide-react';
import { useChatStream } from '@/lib/use-chat-stream';
import { UIResourceRenderer } from '@/components/UIResourceRenderer';
import type {
  TextFrameData,
  WidgetFrameData,
  MasteryFrameData,
} from '@/lib/use-chat-stream';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  content: string;
  timestamp: string;
  uiResources?: string[];
}

interface KCInfo {
  id: string;
  name_th: string;
  ipst_standard_code: string;
  course_name_th: string;
  mastery?: {
    p_mastery: number;
    scaffolding_level: string;
    attempts: number;
  };
}

export default function LearningSessionPage() {
  const params = useParams();
  const router = useRouter();
  const kcId = params.kcId as string;

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [kcInfo, setKcInfo] = useState<KCInfo | null>(null);
  const [masteryState, setMasteryState] = useState<MasteryFrameData['mastery'] | null>(null);
  const [pendingWidget, setPendingWidget] = useState<WidgetFrameData | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Initialize session
  useEffect(() => {
    const initSession = async () => {
      try {
        const { supabase } = await import('@/lib/supabase');
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
          router.push('/(auth)/sign-in');
          return;
        }

        // Get KC info
        const { data: kcData } = await supabase
          .from('knowledge_components')
          .select('*, courses!inner(name_th)')
          .eq('id', kcId)
          .single();

        if (kcData) {
          setKcInfo({
            id: kcData.id,
            name_th: kcData.name_th,
            ipst_standard_code: kcData.ipst_standard_code,
            course_name_th: (kcData.courses as { name_th: string }).name_th,
          });
        }

        // Initialize chat session
        const { data: sessionData } = await supabase
          .from('chat_sessions')
          .select('id')
          .eq('student_id', user.id)
          .eq('kc_id', kcId)
          .eq('is_active', true)
          .single();

        if (sessionData) {
          setSessionId(sessionData.id);

          // Load history
          const { data: historyData } = await supabase
            .from('chat_messages')
            .select('*')
            .eq('session_id', sessionData.id)
            .order('created_at');

          if (historyData && historyData.length > 0) {
            setMessages(
              historyData.map((m) => ({
                id: m.id,
                role: m.role as 'assistant' | 'user',
                content: m.content,
                timestamp: new Date(m.created_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              }))
            );
          }
        } else {
          // Create new session
          const { data: newSession } = await supabase
            .from('chat_sessions')
            .insert({
              student_id: user.id,
              kc_id: kcId,
              is_active: true,
              scaffolding_level: 'Guided',
            })
            .select('id')
            .single();

          if (newSession) {
            setSessionId(newSession.id);

            // Add initial greeting
            setMessages([
              {
                id: 'init',
                role: 'assistant',
                content: `สวัสดีครับ! ยินดีต้อนรับสู่ **${kcData?.name_th || 'บทเรียน'}**\n\nลองถามคำถามหรือขอคำอธิบายได้เลยนะครับ เราจะค่อยๆ วิเคราะห์ไปด้วยกัน ไม่รีบนะครับ 😊`,
                timestamp: new Date().toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              },
            ]);
          }
        }
      } catch (err) {
        console.error('Failed to initialize session:', err);
      }
    };

    initSession();
  }, [kcId, router]);

  // SSE Chat hook
  const { startStream, isConnected, accumulatedText } = useChatStream({
    onText: (content) => {
      // Accumulated text is handled separately
    },
    onWidget: (widget) => {
      setPendingWidget(widget);
    },
    onMastery: (mastery) => {
      setMasteryState(mastery);
    },
    onDone: () => {
      // Finalize any accumulated text
      setPendingWidget(null);
    },
  });

  // Track streaming response
  const [streamingContent, setStreamingContent] = useState('');

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputValue.trim() || !sessionId) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: inputValue,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setStreamingContent('');
    setPendingWidget(null);

    // Start streaming response
    await startStream({
      sessionId,
      message: inputValue,
      kcId,
      scaffoldingLevel: masteryState?.scaffolding_level || 'Guided',
    });
  };

  // Listen to accumulatedText changes (simulating stream)
  useEffect(() => {
    if (accumulatedText) {
      setStreamingContent((prev) => prev + accumulatedText);
    }
  }, [accumulatedText]);

  // When streaming completes, add as assistant message
  useEffect(() => {
    if (!isConnected && streamingContent) {
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: streamingContent,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setMessages((prev) => [...prev, assistantMessage]);
      setStreamingContent('');
    }
  }, [isConnected, streamingContent]);

  const handleHint = () => {
    setInputValue('ขอคำใบ้หน่อยครับ');
  };

  const getScaffoldingBadgeColor = (level: string) => {
    switch (level) {
      case 'Atomic':
        return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'Narrowing':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'Guided':
        return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'Challenge':
        return 'bg-green-100 text-green-700 border-green-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getMasteryColor = (p: number) => {
    if (p >= 0.95) return 'from-green-500 to-green-600';
    if (p >= 0.7) return 'from-amber-500 to-amber-600';
    if (p >= 0.4) return 'from-blue-500 to-blue-600';
    return 'from-purple-500 to-purple-600';
  };

  return (
    <div className="min-h-screen bg-[#FFFCF7] flex flex-col font-sans text-[#1A1B2E]">
      {/* Top Header */}
      <header className="h-16 bg-white border-b border-black/5 flex items-center justify-between px-6 sticky top-0 z-20">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-gray-100 transition-colors text-gray-500"
          >
            <ChevronLeft size={24} />
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EEF4FF] text-[#4D8AFF] flex items-center justify-center">
              <BookOpen size={20} />
            </div>
            <div>
              <h1 className="font-bold text-[#1A1B2E] leading-tight">
                {kcInfo?.course_name_th || 'Loading...'}
              </h1>
              <div className="text-xs text-[#5C5E7A] flex items-center gap-1">
                <span>{kcInfo?.ipst_standard_code}</span>
                <span className="w-1 h-1 rounded-full bg-gray-300" />
                <span className="text-amber-600 font-medium">
                  {kcInfo?.name_th}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium border ${
              isConnected
                ? 'bg-green-50 text-green-600 border-green-100'
                : 'bg-gray-50 text-gray-500 border-gray-200'
            }`}
          >
            <Activity size={16} />
            <span>{isConnected ? 'เชื่อมต่อแล้ว' : 'รอการตอบกลับ...'}</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Chat Area */}
        <main className="flex-1 flex flex-col relative">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 scroll-smooth">
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Date Divider */}
              <div className="flex justify-center">
                <span className="text-xs font-medium text-gray-400 bg-gray-50 px-3 py-1 rounded-full border border-gray-100">
                  วันนี้
                </span>
              </div>

              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
                >
                  {/* Avatar */}
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                      msg.role === 'assistant'
                        ? 'bg-amber-500 text-white font-display font-bold text-xl'
                        : 'bg-gradient-to-tr from-blue-500 to-blue-300 text-white font-bold'
                    }`}
                  >
                    {msg.role === 'assistant' ? 'k' : 'น'}
                  </div>

                  {/* Message Bubble */}
                  <div
                    className={`max-w-[80%] ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    } flex flex-col gap-1`}
                  >
                    <div className="flex items-center gap-2 px-1">
                      <span className="text-xs font-medium text-gray-500">
                        {msg.role === 'assistant' ? 'คิดเป็น (kidpen)' : 'นักเรียน'}
                      </span>
                      <span className="text-[10px] text-gray-400">
                        {msg.timestamp}
                      </span>
                    </div>

                    <div
                      className={`px-5 py-3.5 rounded-2xl shadow-sm text-[15px] leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-blue-500 text-white rounded-tr-sm'
                          : 'bg-white border border-black/5 text-[#1A1B2E] rounded-tl-sm'
                      }`}
                    >
                      <div className="markdown-body">
                        <ReactMarkdown
                          remarkPlugins={[remarkMath]}
                          rehypePlugins={[rehypeKatex]}
                          components={{
                            p: ({ node, ...props }) => (
                              <p className="mb-2 last:mb-0" {...props} />
                            ),
                            strong: ({ node, ...props }) => (
                              <strong className="font-bold" {...props} />
                            ),
                          }}
                        >
                          {msg.content}
                        </ReactMarkdown>
                      </div>

                      {/* Render any UI resources */}
                      {msg.uiResources && msg.uiResources.length > 0 && (
                        <div className="mt-3">
                          <UIResourceRenderer resources={msg.uiResources} />
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}

              {/* Streaming indicator */}
              {isConnected && streamingContent && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex gap-4"
                >
                  <div className="w-10 h-10 rounded-full bg-amber-500 text-white font-display font-bold text-xl flex items-center justify-center shrink-0">
                    k
                  </div>
                  <div className="bg-white border border-black/5 px-5 py-4 rounded-2xl rounded-tl-sm shadow-sm">
                    <div className="flex items-center gap-1.5">
                      <motion.div
                        animate={{ y: [0, -5, 0] }}
                        transition={{
                          duration: 0.6,
                          repeat: Infinity,
                          delay: 0,
                        }}
                        className="w-2 h-2 bg-gray-400 rounded-full"
                      />
                      <motion.div
                        animate={{ y: [0, -5, 0] }}
                        transition={{
                          duration: 0.6,
                          repeat: Infinity,
                          delay: 0.2,
                        }}
                        className="w-2 h-2 bg-gray-400 rounded-full"
                      />
                      <motion.div
                        animate={{ y: [0, -5, 0] }}
                        transition={{
                          duration: 0.6,
                          repeat: Infinity,
                          delay: 0.4,
                        }}
                        className="w-2 h-2 bg-gray-400 rounded-full"
                      />
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Pending Widget */}
              {pendingWidget && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="max-w-[80%] ml-14"
                >
                  <UIResourceRenderer
                    resources={[
                      {
                        id: `widget-${Date.now()}`,
                        type: pendingWidget.type,
                        schema_version: pendingWidget.schema_version,
                        props: pendingWidget.props,
                      },
                    ]}
                  />
                </motion.div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Input Area */}
          <div className="p-4 bg-white border-t border-black/5">
            <div className="max-w-3xl mx-auto">
              <form
                onSubmit={handleSendMessage}
                className="relative bg-[#FFFCF7] border border-gray-200 rounded-2xl shadow-sm focus-within:border-amber-500 focus-within:ring-1 focus-within:ring-amber-500 transition-all"
              >
                <textarea
                  ref={textareaRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder="พิมพ์คำตอบของคุณที่นี่... (กด Enter เพื่อส่ง)"
                  className="w-full bg-transparent resize-none outline-none py-4 pl-4 pr-32 min-h-[60px] max-h-[200px] text-[#1A1B2E] placeholder:text-gray-400"
                  rows={1}
                />

                <div className="absolute right-2 bottom-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleHint}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-amber-600 hover:bg-amber-50 transition-colors text-sm font-medium border border-transparent hover:border-amber-200"
                    title="ขอคำใบ้ (Hint)"
                  >
                    <Lightbulb size={18} />
                    <span className="hidden sm:inline">ขอคำใบ้</span>
                  </button>

                  <button
                    type="submit"
                    disabled={!inputValue.trim()}
                    className="w-10 h-10 rounded-xl bg-blue-500 text-white flex items-center justify-center hover:bg-blue-600 disabled:opacity-50 disabled:hover:bg-blue-500 transition-colors shadow-sm"
                  >
                    <Send size={18} className="ml-0.5" />
                  </button>
                </div>
              </form>
              <div className="text-center mt-2">
                <span className="text-[10px] text-gray-400 flex items-center justify-center gap-1">
                  <Sparkles size={12} /> AI อาจให้ข้อมูลที่ไม่ถูกต้อง โปรดตรวจสอบเสมอ
                </span>
              </div>
            </div>
          </div>
        </main>

        {/* Mastery Sidebar (Right) */}
        <aside className="w-80 bg-white border-l border-black/5 hidden lg:flex flex-col overflow-y-auto">
          <div className="p-6 border-b border-black/5">
            <h2 className="font-bold text-[#1A1B2E] flex items-center gap-2 mb-1">
              <Brain size={20} className="text-purple-500" />
              สถานะการเรียนรู้ (Mastery)
            </h2>
            <p className="text-xs text-[#5C5E7A]">ระบบติดตามความเข้าใจด้วย pyBKT</p>
          </div>

          <div className="p-6 space-y-8">
            {/* Current KC */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-[#1A1B2E]">
                  {kcInfo?.name_th || 'Loading...'}
                </span>
                <span className="text-sm font-bold text-green-600">
                  {masteryState
                    ? `${Math.round(masteryState.p_mastery * 100)}%`
                    : '—'}
                </span>
              </div>
              <div className="h-2.5 w-full bg-gray-100 rounded-full overflow-hidden mb-2">
                {masteryState && (
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${masteryState.p_mastery * 100}%` }}
                    transition={{ duration: 1, type: 'spring' }}
                    className={`h-full rounded-full bg-gradient-to-r ${getMasteryColor(
                      masteryState.p_mastery
                    )}`}
                  />
                )}
              </div>
              <p className="text-[11px] text-[#5C5E7A]">
                P(mastery) > 0.95 เพื่อผ่านไปยังหัวข้อถัดไป
              </p>
            </div>

            {/* Scaffolding Level */}
            <div className="bg-[#FFF8EF] border border-amber-200/50 rounded-2xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Target size={18} className="text-amber-500" />
                <h3 className="text-sm font-bold text-[#1A1B2E]">
                  ระดับการช่วยเหลือ
                </h3>
              </div>

              <span
                className={`inline-block px-2 py-1 rounded-full text-xs font-medium border ${
                  getScaffoldingBadgeColor(
                    masteryState?.scaffolding_level || 'Guided'
                  )
                }`}
              >
                {masteryState?.scaffolding_level || 'Guided'}
              </span>

              <div className="mt-4 space-y-3">
                {['Challenge', 'Guided', 'Narrowing', 'Atomic'].map((level) => {
                  const levelIndex = ['Atomic', 'Narrowing', 'Guided', 'Challenge'].indexOf(level);
                  const currentIndex = ['Atomic', 'Narrowing', 'Guided', 'Challenge'].indexOf(
                    masteryState?.scaffolding_level || 'Guided'
                  );
                  const isActive = levelIndex <= currentIndex;

                  return (
                    <div
                      key={level}
                      className={`flex items-center gap-3 ${
                        isActive ? 'opacity-100' : 'opacity-40'
                      }`}
                    >
                      <div
                        className={`w-2 h-2 rounded-full ${
                          isActive ? 'bg-amber-500' : 'bg-gray-300'
                        }`}
                      />
                      <span className="text-xs font-medium">{level}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quick stats */}
            <div className="space-y-2">
              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-xs text-slate-600">จำนวนครั้งที่ทำ</span>
                <span className="text-sm font-bold text-slate-800">
                  {masteryState?.attempts ?? 0}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}