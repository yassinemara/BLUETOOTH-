import React, { useState, useEffect } from "react";
import { X, Copy, Check, Download, FileCode, Search, Terminal, ExternalLink, FileText } from "lucide-react";

interface CodeViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode?: boolean;
}

export const CodeViewerModal: React.FC<CodeViewerModalProps> = ({
  isOpen,
  onClose,
  isDarkMode = false,
}) => {
  const [fileData, setFileData] = useState<Record<string, string>>({});
  const [combinedText, setCombinedText] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<string>("combined");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (isOpen) {
      setLoading(true);
      fetch("/api/full-code")
        .then((res) => res.json())
        .then((data) => {
          if (data && data.files) {
            setFileData(data.files);
            setCombinedText(data.combinedText || "");
          }
        })
        .catch((err) => console.error("Error fetching code:", err))
        .finally(() => setLoading(false));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const currentCode =
    selectedFile === "combined"
      ? combinedText
      : fileData[selectedFile] || "// يتعذر تحميل الملف";

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate([40, 30, 40]);
    }
    navigator.clipboard.writeText(currentCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownload = () => {
    const filename = selectedFile === "combined" ? "full_project_code.txt" : selectedFile.replace(/\//g, "_");
    const blob = new Blob([currentCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const lineCount = currentCode.split("\n").length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 xs:p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div
        className={`w-full max-w-5xl h-[90vh] flex flex-col rounded-2xl shadow-2xl border overflow-hidden transition-colors ${
          isDarkMode
            ? "bg-[#111b21] border-[#222d34] text-slate-100"
            : "bg-white border-slate-200 text-slate-800"
        }`}
      >
        {/* Modal Header */}
        <div
          className={`px-4 py-3 border-b flex items-center justify-between gap-3 ${
            isDarkMode ? "bg-[#202c33] border-[#222d34]" : "bg-slate-100 border-slate-200"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/10 text-[#00a884]">
              <FileCode className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <span>الكود البرمجي الكامل للمشروع</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/20 text-[#00a884] font-mono">
                  {lineCount} سطر
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                مستعرض ومحمل جميع الأكواد البرمجية بالكامل
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/copy"
              download="full_project_code.txt"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 text-white hover:bg-sky-500 active:scale-95 transition-all shadow-sm cursor-pointer"
              title="تحميل كود المشروع بالكامل كملف نصي .txt"
            >
              <FileText className="w-4 h-4" />
              <span>تحميل ملف نصي (TXT) 📄</span>
            </a>

            <a
              href="/api/download-apk"
              download="Bluetooth.apk"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 active:scale-95 transition-all shadow-sm cursor-pointer"
              title="تنزيل البرنامج كملف APK لأجهزة الأندرويد"
            >
              <Download className="w-4 h-4" />
              <span>تحميل APK التطبيق 📱</span>
            </a>

            <a
              href="/api/download-zip"
              download="yassin_wael_developer_app.zip"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 active:scale-95 transition-all shadow-sm cursor-pointer"
              title="تنزيل حزمة الكود كاملة كملف مضغوط ZIP"
            >
              <Download className="w-4 h-4" />
              <span>تحميل ZIP الكود كامل</span>
            </a>

            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#00a884] text-white hover:bg-[#008f70] active:scale-95 transition-all shadow-sm cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-white font-bold" />
                  <span>تم النسخ بنجاح! ✓</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>نسخ الكود بالكامل</span>
                </>
              )}
            </button>

            <button
              onClick={handleDownload}
              className={`p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors ${
                isDarkMode ? "text-slate-300" : "text-slate-600"
              }`}
              title="تنزيل كملف نصي"
            >
              <Download className="w-5 h-5" />
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-500 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* File Selector Tabs Bar */}
        <div
          className={`px-4 py-2 border-b flex items-center gap-2 overflow-x-auto scrollbar-none text-xs font-mono ${
            isDarkMode ? "bg-[#0b141a] border-[#222d34]" : "bg-slate-50 border-slate-200"
          }`}
        >
          <button
            onClick={() => setSelectedFile("combined")}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 whitespace-nowrap transition-all ${
              selectedFile === "combined"
                ? "bg-[#00a884] text-white font-bold shadow-xs"
                : isDarkMode
                ? "bg-[#202c33] text-slate-300 hover:bg-[#2a3942]"
                : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>⚡ الكود المجمع كاملاً (All-in-One)</span>
          </button>

          {Object.keys(fileData).map((fileName) => (
            <button
              key={fileName}
              onClick={() => setSelectedFile(fileName)}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 whitespace-nowrap transition-all ${
                selectedFile === fileName
                  ? "bg-[#00a884] text-white font-bold shadow-xs"
                  : isDarkMode
                  ? "bg-[#202c33] text-slate-300 hover:bg-[#2a3942]"
                  : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              <FileCode className="w-3.5 h-3.5 text-teal-500" />
              <span>{fileName}</span>
            </button>
          ))}
        </div>

        {/* Code Content Viewport */}
        <div className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed relative bg-[#0d1117] text-[#c9d1d9] dir-ltr text-left">
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-400">
              <div className="w-8 h-8 border-3 border-teal-500 border-t-transparent rounded-full animate-spin" />
              <span>جاري تحميل الأكواد البرمجية بالكامل...</span>
            </div>
          ) : (
            <pre className="whitespace-pre-wrap break-all selection:bg-teal-500/30 selection:text-teal-200">
              {currentCode}
            </pre>
          )}
        </div>

        {/* Modal Footer */}
        <div
          className={`px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs dir-rtl ${
            isDarkMode ? "bg-[#202c33] border-[#222d34] text-slate-400" : "bg-slate-100 border-slate-200 text-slate-600"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>يمكنك نسخ الكود كاملاً بنقرة واحدة أو فتحه في نافذة خاصة</span>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono">
            <span>الملف المالي: <strong className="text-[#00a884]">{selectedFile}</strong></span>
            <span>عدد الأسطر: <strong>{lineCount}</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
};
