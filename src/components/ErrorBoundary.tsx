import React, { Component, ErrorInfo, ReactNode } from "react";
import { RefreshCw, Sparkles } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  autoRecovering: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
    errorMessage: "",
    autoRecovering: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || "حدث خطأ غير متوقع",
      autoRecovering: true,
    };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.warn("ErrorBoundary caught a runtime error:", error, errorInfo);
  }

  private handleReset = () => {
    try {
      localStorage.removeItem("bt_wa_pattern_registered");
      sessionStorage.clear();
    } catch (e) {}

    this.setState({
      hasError: false,
      errorMessage: "",
      autoRecovering: false,
    });
  };

  public override render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center font-sans z-50" dir="rtl">
          <div className="w-16 h-16 bg-emerald-950 border border-emerald-500/40 rounded-2xl flex items-center justify-center mb-4 text-emerald-400 shadow-xl">
            <Sparkles className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-bold text-emerald-400 mb-2">
            حدث تنبيه بسيط وأمكن معالجته 🛠️
          </h2>
          <p className="text-xs text-slate-300 max-w-xs mb-6 leading-relaxed">
            {this.state.errorMessage || "يمكنك الضغط على الزر أدناه لبدء تشغيل التطبيق مجدداً بسلاسة."}
          </p>
          <button
            onClick={this.handleReset}
            className="px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold rounded-xl shadow-lg transition-all flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>إعادة تشغيل التطبيق الآن ✅</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
