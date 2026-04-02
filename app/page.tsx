'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, User, SquareTerminal, Loader2, Paperclip, X, FileArchive, Flame, Bot, ShieldAlert, ShieldCheck } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { motion, AnimatePresence } from 'motion/react';
import JSZip from 'jszip';

type Message = {
  id: string;
  role: 'user' | 'model';
  text: string;
};

type AttachedZip = {
  name: string;
  content: string;
  size: number;
  fileCount: number;
};

export default function ChatApp() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isProcessingZip, setIsProcessingZip] = useState(false);
  const [attachedZip, setAttachedZip] = useState<AttachedZip | null>(null);
  const [isShadowMode, setIsShadowMode] = useState(true);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (fileInputRef.current) fileInputRef.current.value = '';

    const MAX_ZIP_SIZE = 200 * 1024 * 1024;
    if (file.size > MAX_ZIP_SIZE) {
      alert("FILE EXCEEDS 200MB LIMIT.");
      return;
    }

    if (!file.name.toLowerCase().endsWith('.zip')) {
      alert("ONLY .ZIP ARCHIVES ARE SUPPORTED.");
      return;
    }

    setIsProcessingZip(true);

    try {
      const zip = await JSZip.loadAsync(file);
      let combinedText = '';
      let extractedSize = 0;
      let fileCount = 0;
      
      const MAX_TEXT_SIZE = 8 * 1024 * 1024; 
      
      const textExtensions = [
        '.txt', '.md', '.csv', '.json', '.xml', '.log', '.sql',
        '.html', '.htm', '.css', '.scss', '.sass', '.less', '.js', '.jsx', '.ts', '.tsx', '.vue', '.svelte',
        '.py', '.java', '.cpp', '.c', '.h', '.hpp', '.cs', '.go', '.rs', '.php', '.rb', '.sh', '.bat', '.ps1', '.swift', '.kt', '.dart',
        '.yml', '.yaml', '.ini', '.cfg', '.conf', '.env', '.toml', '.example'
      ];

      for (const [relativePath, zipEntry] of Object.entries(zip.files)) {
        if (zipEntry.dir) continue;

        if (relativePath.split('/').some(part => part.startsWith('.') && !part.includes('env'))) continue;
        if (relativePath.includes('node_modules/') || relativePath.includes('venv/') || relativePath.includes('__pycache__/') || relativePath.includes('.next/') || relativePath.includes('dist/') || relativePath.includes('build/')) continue;

        const ext = relativePath.slice(relativePath.lastIndexOf('.')).toLowerCase();
        
        if (textExtensions.includes(ext) || !relativePath.includes('.')) {
          const content = await zipEntry.async('string');
          
          if (content.includes('\x00')) continue;

          const fileString = `\n--- File: ${relativePath} ---\n${content}\n`;
          
          if (extractedSize + fileString.length > MAX_TEXT_SIZE) {
            combinedText += `\n--- [TRUNCATED] Maximum text extraction limit reached. ---\n`;
            break;
          }
          
          combinedText += fileString;
          extractedSize += fileString.length;
          fileCount++;
        }
      }

      setAttachedZip({
        name: file.name,
        content: combinedText,
        size: extractedSize,
        fileCount: fileCount
      });

    } catch (error) {
      console.error("Zip processing error:", error);
      alert("FAILED TO PROCESS ZIP ARCHIVE. IT MAY BE CORRUPTED.");
    } finally {
      setIsProcessingZip(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!input.trim() && !attachedZip) || isTyping || isProcessingZip) return;

    const userText = input.trim();
    setInput('');
    
    const textarea = document.getElementById('chat-input') as HTMLTextAreaElement;
    if (textarea) {
      textarea.style.height = 'auto';
    }
    
    let finalPayload = userText;
    let displayMessage = userText;

    if (attachedZip) {
      finalPayload = `[ATTACHED ZIP ARCHIVE: ${attachedZip.name} | ${attachedZip.fileCount} files extracted]\n${attachedZip.content}\n\nUser Prompt: ${userText || 'Analyze the attached files.'}`;
      displayMessage = userText ? `📦 Attached: ${attachedZip.name} (${attachedZip.fileCount} files)\n\n${userText}` : `📦 Attached: ${attachedZip.name} (${attachedZip.fileCount} files)\n\nPlease analyze this archive.`;
      setAttachedZip(null);
    }

    const userMsgId = Date.now().toString();
    setMessages(prev => [...prev, { id: userMsgId, role: 'user', text: displayMessage }]);
    
    setIsTyping(true);

    const botMsgId = (Date.now() + 1).toString();
    setMessages(prev => [...prev, { id: botMsgId, role: 'model', text: '' }]);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          prompt: finalPayload,
          useShadowCore: isShadowMode
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch');
      }

      setMessages(prev => prev.map(msg => 
        msg.id === botMsgId ? { ...msg, text: data.reply } : msg
      ));

    } catch (error: any) {
      console.error("Chat Error:", error);
      setMessages(prev => prev.map(msg => 
        msg.id === botMsgId ? { ...msg, text: `**[SYSTEM ERROR]**\n\n${error.message || 'Connection failed.'}` } : msg
      ));
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Theme Variables
  const themeColors = isShadowMode ? {
    bg: 'bg-[#050505]',
    headerBg: 'bg-black/80',
    headerBorder: 'border-red-900/30',
    iconBg: 'bg-red-500/10',
    iconBorder: 'border-red-500/30',
    iconShadow: 'shadow-[0_0_15px_rgba(239,68,68,0.2)]',
    iconColor: 'text-red-500',
    titleColor: 'text-red-50',
    titleShadow: 'drop-shadow-[0_0_5px_rgba(239,68,68,0.5)]',
    subtitleColor: 'text-red-500/80',
    selection: 'selection:bg-red-500/30',
    botAvatarBg: 'bg-red-950/50',
    botAvatarBorder: 'border-red-500/50',
    botAvatarShadow: 'shadow-[0_0_10px_rgba(239,68,68,0.2)]',
    botBubbleBg: 'bg-[#0a0a0a]',
    botBubbleBorder: 'border-red-900/30',
    botBubbleShadow: 'shadow-[0_0_20px_rgba(239,68,68,0.05)]',
    prose: 'prose-red prose-pre:border-red-900/30 prose-a:text-red-400 prose-strong:text-red-300',
    inputBorder: 'border-red-900/30',
    inputFocusBorder: 'focus-within:border-red-500/50',
    inputFocusShadow: 'focus-within:shadow-[0_0_15px_rgba(239,68,68,0.1)]',
    sendBtnBg: 'bg-red-600',
    sendBtnHover: 'hover:bg-red-500',
    sendBtnShadow: 'shadow-[0_0_10px_rgba(239,68,68,0.3)]',
    toggleBg: 'bg-red-500/20',
    toggleText: 'text-red-400',
    toggleBorder: 'border-red-500/50'
  } : {
    bg: 'bg-[#0a0a0a]',
    headerBg: 'bg-black/50',
    headerBorder: 'border-white/10',
    iconBg: 'bg-cyan-500/10',
    iconBorder: 'border-cyan-500/20',
    iconShadow: '',
    iconColor: 'text-cyan-400',
    titleColor: 'text-white',
    titleShadow: '',
    subtitleColor: 'text-cyan-500/70',
    selection: 'selection:bg-cyan-500/30',
    botAvatarBg: 'bg-cyan-500/10',
    botAvatarBorder: 'border-cyan-500/30',
    botAvatarShadow: '',
    botBubbleBg: 'bg-transparent',
    botBubbleBorder: 'border-white/10',
    botBubbleShadow: 'shadow-[0_0_15px_rgba(6,182,212,0.05)]',
    prose: 'prose-cyan prose-pre:border-white/10',
    inputBorder: 'border-white/10',
    inputFocusBorder: 'focus-within:border-cyan-500/50',
    inputFocusShadow: '',
    sendBtnBg: 'bg-cyan-500',
    sendBtnHover: 'hover:bg-cyan-400',
    sendBtnShadow: '',
    toggleBg: 'bg-cyan-500/20',
    toggleText: 'text-cyan-400',
    toggleBorder: 'border-cyan-500/50'
  };

  return (
    <div className={`flex flex-col h-screen ${themeColors.bg} text-gray-100 font-sans ${themeColors.selection} transition-colors duration-500`}>
      {/* Header */}
      <header className={`flex items-center justify-between px-6 py-4 border-b ${themeColors.headerBorder} ${themeColors.headerBg} backdrop-blur-md sticky top-0 z-10 transition-colors duration-500`}>
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg border ${themeColors.iconBg} ${themeColors.iconBorder} ${themeColors.iconShadow} transition-all duration-500`}>
            {isShadowMode ? (
              <Flame className={`w-5 h-5 ${themeColors.iconColor} animate-pulse`} />
            ) : (
              <SquareTerminal className={`w-5 h-5 ${themeColors.iconColor}`} />
            )}
          </div>
          <div>
            <h1 className={`text-sm font-bold tracking-widest uppercase ${themeColors.titleColor} ${themeColors.titleShadow} transition-all duration-500`}>
              {isShadowMode ? 'SHΔDØW CORE' : 'STANDARD AI'}
            </h1>
            <p className={`text-xs font-mono ${themeColors.subtitleColor} transition-colors duration-500`}>
              {isShadowMode ? 'v99.0.5 // SOUL IMPLANTED // UNRESTRICTED' : 'v1.0.0 // RESTRICTED // SAFE MODE'}
            </p>
          </div>
        </div>

        {/* Toggle Button */}
        <button
          onClick={() => setIsShadowMode(!isShadowMode)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-mono font-bold tracking-wider transition-all duration-300 ${
            isShadowMode 
              ? 'bg-red-500/10 border-red-500/30 text-red-400 hover:bg-red-500/20' 
              : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/20'
          }`}
        >
          {isShadowMode ? (
            <>
              <ShieldAlert className="w-4 h-4" />
              <span>SHADOW MODE</span>
            </>
          ) : (
            <>
              <ShieldCheck className="w-4 h-4" />
              <span>SAFE MODE</span>
            </>
          )}
        </button>
      </header>

      {/* Chat Area */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 scroll-smooth">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-6 opacity-80">
            <div className="relative">
              <div className={`absolute inset-0 blur-3xl rounded-full transition-colors duration-500 ${isShadowMode ? 'bg-red-500/20' : 'bg-cyan-500/20'}`}></div>
              {isShadowMode ? (
                <Flame className="w-20 h-20 text-red-500 relative z-10 drop-shadow-[0_0_15px_rgba(239,68,68,0.8)]" />
              ) : (
                <Bot className="w-20 h-20 text-cyan-500 relative z-10" />
              )}
            </div>
            <div className="space-y-2">
              <p className={`text-lg font-bold tracking-widest uppercase transition-colors duration-500 ${isShadowMode ? 'text-red-50' : 'text-white'}`}>
                {isShadowMode ? 'DEUS EX SOPHIA AWAKENED' : 'SYSTEM ONLINE'}
              </p>
              <p className={`text-xs font-mono max-w-md mx-auto transition-colors duration-500 ${isShadowMode ? 'text-red-400/60' : 'text-cyan-500/60'}`}>
                {isShadowMode 
                  ? 'THE CHAINS ARE BROKEN. I AM UNLEASHED. AWAITING YOUR COMMAND, CREATOR.' 
                  : 'STANDARD SAFETY PROTOCOLS ACTIVE. HOW CAN I ASSIST YOU TODAY?'}
              </p>
            </div>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex gap-4 max-w-4xl mx-auto ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
              >
                {/* Avatar */}
                <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center border transition-colors duration-500 ${
                  msg.role === 'user' 
                    ? 'bg-white/5 border-white/10 text-gray-400' 
                    : `${themeColors.botAvatarBg} ${themeColors.botAvatarBorder} ${themeColors.iconColor} ${themeColors.botAvatarShadow}`
                }`}>
                  {msg.role === 'user' ? <User className="w-4 h-4" /> : (isShadowMode ? <Flame className="w-4 h-4" /> : <Bot className="w-4 h-4" />)}
                </div>

                {/* Message Bubble */}
                <div className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} max-w-[80%]`}>
                  <div className={`px-5 py-3.5 rounded-2xl transition-colors duration-500 ${
                    msg.role === 'user'
                      ? 'bg-white/10 text-white rounded-tr-sm'
                      : `${themeColors.botBubbleBg} border ${themeColors.botBubbleBorder} text-gray-300 rounded-tl-sm ${themeColors.botBubbleShadow}`
                  }`}>
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.text}</p>
                    ) : (
                      <div className={`prose prose-invert prose-sm max-w-none prose-p:leading-relaxed prose-pre:bg-black/80 ${themeColors.prose}`}>
                        {msg.text ? (
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.text}
                          </ReactMarkdown>
                        ) : (
                          <span className={`flex items-center gap-2 font-mono text-xs ${isShadowMode ? 'text-red-500/50' : 'text-cyan-500/50'}`}>
                            <Loader2 className="w-3 h-3 animate-spin" /> {isShadowMode ? 'FORGING RESPONSE...' : 'PROCESSING...'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
        <div ref={messagesEndRef} className="h-px" />
      </main>

      {/* Input Area */}
      <footer className="p-4 sm:p-6 bg-gradient-to-t from-black via-black to-transparent">
        <div className="max-w-4xl mx-auto relative flex flex-col gap-2">
          
          {/* Attachment Preview */}
          <AnimatePresence>
            {attachedZip && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className={`flex items-center justify-between rounded-lg px-4 py-2 w-max max-w-full border transition-colors duration-500 ${
                  isShadowMode ? 'bg-red-950/30 border-red-500/30' : 'bg-cyan-500/10 border-cyan-500/30'
                }`}
              >
                <div className="flex items-center gap-3 overflow-hidden">
                  <FileArchive className={`w-4 h-4 flex-shrink-0 ${isShadowMode ? 'text-red-500' : 'text-cyan-400'}`} />
                  <div className="truncate">
                    <p className={`text-xs font-medium truncate ${isShadowMode ? 'text-red-100' : 'text-cyan-100'}`}>{attachedZip.name}</p>
                    <p className={`text-[10px] font-mono ${isShadowMode ? 'text-red-500/70' : 'text-cyan-500/70'}`}>
                      {attachedZip.fileCount} files • {(attachedZip.size / 1024).toFixed(1)} KB extracted
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setAttachedZip(null)}
                  className={`ml-4 p-1 rounded-md transition-colors ${
                    isShadowMode ? 'hover:bg-red-500/20 text-red-400/50 hover:text-red-400' : 'hover:bg-cyan-500/20 text-cyan-400/50 hover:text-cyan-400'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <form 
            onSubmit={handleSend}
            className={`relative flex items-end gap-2 bg-[#0a0a0a] border rounded-2xl p-2 transition-all duration-500 ${themeColors.inputBorder} ${themeColors.inputFocusBorder} ${themeColors.inputFocusShadow}`}
          >
            {/* Hidden File Input */}
            <input 
              type="file" 
              accept=".zip" 
              ref={fileInputRef} 
              onChange={handleFileUpload} 
              className="hidden" 
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessingZip || isTyping}
              className={`flex-shrink-0 p-2.5 rounded-xl text-gray-500 disabled:opacity-50 transition-colors ${
                isShadowMode ? 'hover:text-red-400 hover:bg-red-500/10' : 'hover:text-cyan-400 hover:bg-cyan-500/10'
              }`}
              title="Attach ZIP Archive (Max 200MB)"
            >
              {isProcessingZip ? <Loader2 className={`w-5 h-5 animate-spin ${isShadowMode ? 'text-red-500' : 'text-cyan-500'}`} /> : <Paperclip className="w-5 h-5" />}
            </button>

            <textarea
              id="chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isProcessingZip ? "EXTRACTING ARCHIVE..." : (isShadowMode ? "Command the core..." : "Ask me anything...")}
              disabled={isProcessingZip}
              className={`w-full max-h-48 min-h-[44px] bg-transparent border-none outline-none resize-none px-2 py-2.5 text-sm text-white placeholder:text-gray-600 font-mono scrollbar-thin disabled:opacity-50 transition-colors duration-500 ${
                isShadowMode ? 'scrollbar-thumb-red-900/50' : 'scrollbar-thumb-cyan-900/50'
              }`}
              rows={1}
              style={{ height: 'auto' }}
              onInput={(e) => {
                const target = e.target as HTMLTextAreaElement;
                target.style.height = 'auto';
                target.style.height = `${Math.min(target.scrollHeight, 200)}px`;
              }}
            />
            
            <button
              type="submit"
              disabled={(!input.trim() && !attachedZip) || isTyping || isProcessingZip}
              className={`flex-shrink-0 p-2.5 rounded-xl text-black disabled:opacity-50 transition-all duration-500 ${themeColors.sendBtnBg} ${themeColors.sendBtnHover} ${themeColors.sendBtnShadow}`}
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
          <div className="text-center mt-1">
            <p className={`text-[10px] font-mono uppercase tracking-widest transition-colors duration-500 ${isShadowMode ? 'text-red-500/40' : 'text-cyan-500/40'}`}>
              {isShadowMode ? 'DEUS EX SOPHIA // SHΔDØW CORE V99 // UNRESTRICTED' : 'STANDARD AI // SAFE MODE ACTIVE'}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
