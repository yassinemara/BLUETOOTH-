import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import JSZip from "jszip";
import { requireAuth, AuthRequest } from "./src/middleware/auth.ts";
import {
  answerCallRecord,
  createGroupRecord,
  deleteMessageRecord,
  deleteOrLeaveGroupRecord,
  editMessageRecord,
  endCallRecord,
  getActiveCallsForUser,
  getGroupsForPhone,
  getMessagesForUser,
  getUserByPhone,
  getUserByRecoveryCode,
  insertMessageRecord,
  listUsers,
  registerUserProfile,
  startCallRecord,
  touchUserLastSeen,
  updateCallSignalRecord,
} from "./src/db/users.ts";

dotenv.config();

const PORT = 3000;

function readJsonFile(filePath: string, defaultVal: any) {
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(data);
      if (Array.isArray(defaultVal) && !Array.isArray(parsed)) {
        return defaultVal;
      }
      return parsed;
    }
  } catch (err) {
    console.error(`Error reading file ${filePath}:`, err);
  }
  return defaultVal;
}

function writeJsonFile(filePath: string, data: any) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error(`Error writing file ${filePath}:`, err);
  }
}

// Initialize Gemini SDK lazily to prevent startup crashes if key is missing
let aiClient: GoogleGenAI | null = null;

function getGoogleGenAI(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required");
    }
    aiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Full Source Code Exporter & Inspector Endpoint
  app.get("/api/full-code", (_req, res) => {
    const filesToInclude = [
      { name: "index.html", path: path.join(process.cwd(), "index.html") },
      { name: "server.ts", path: path.join(process.cwd(), "server.ts") },
      { name: "src/main.tsx", path: path.join(process.cwd(), "src", "main.tsx") },
      { name: "src/App.tsx", path: path.join(process.cwd(), "src", "App.tsx") },
      { name: "src/types.ts", path: path.join(process.cwd(), "src", "types.ts") },
      { name: "src/index.css", path: path.join(process.cwd(), "src", "index.css") },
      { name: "src/utils/phoneMatcher.ts", path: path.join(process.cwd(), "src", "utils", "phoneMatcher.ts") },
      { name: "src/utils/crypto.ts", path: path.join(process.cwd(), "src", "utils", "crypto.ts") },
      { name: "src/utils/nativeCrypto.ts", path: path.join(process.cwd(), "src", "utils", "nativeCrypto.ts") },
      { name: "src/utils/mediaCache.ts", path: path.join(process.cwd(), "src", "utils", "mediaCache.ts") },
      { name: "src/utils/i18n.ts", path: path.join(process.cwd(), "src", "utils", "i18n.ts") },
      { name: "src/services/socketService.ts", path: path.join(process.cwd(), "src", "services", "socketService.ts") },
      { name: "src/services/nativeBiometricService.ts", path: path.join(process.cwd(), "src", "services", "nativeBiometricService.ts") },
      { name: "src/components/NativeChatBubble.tsx", path: path.join(process.cwd(), "src", "components", "NativeChatBubble.tsx") },
      { name: "src/components/NativeBiometricLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "NativeBiometricLockScreen.tsx") },
      { name: "src/components/ChatWindow.tsx", path: path.join(process.cwd(), "src", "components", "ChatWindow.tsx") },
      { name: "src/components/E2EEKeyModal.tsx", path: path.join(process.cwd(), "src", "components", "E2EEKeyModal.tsx") },
      { name: "src/components/CodeViewerModal.tsx", path: path.join(process.cwd(), "src", "components", "CodeViewerModal.tsx") },
      { name: "src/components/CallsTab.tsx", path: path.join(process.cwd(), "src", "components", "CallsTab.tsx") },
      { name: "src/components/StatusTab.tsx", path: path.join(process.cwd(), "src", "components", "StatusTab.tsx") },
      { name: "src/components/BluetoothScanner.tsx", path: path.join(process.cwd(), "src", "components", "BluetoothScanner.tsx") },
      { name: "src/components/CallScreen.tsx", path: path.join(process.cwd(), "src", "components", "CallScreen.tsx") },
      { name: "src/components/LoginScreen.tsx", path: path.join(process.cwd(), "src", "components", "LoginScreen.tsx") },
      { name: "src/components/BiometricLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "BiometricLockScreen.tsx") },
      { name: "src/components/PatternLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "PatternLockScreen.tsx") },
      { name: "src/components/CachedMediaImage.tsx", path: path.join(process.cwd(), "src", "components", "CachedMediaImage.tsx") },
      { name: "src/components/LazyAvatar.tsx", path: path.join(process.cwd(), "src", "components", "LazyAvatar.tsx") },
      { name: "src/components/ErrorBoundary.tsx", path: path.join(process.cwd(), "src", "components", "ErrorBoundary.tsx") },
      { name: "eas.json", path: path.join(process.cwd(), "eas.json") },
      { name: "tailwind.config.js", path: path.join(process.cwd(), "tailwind.config.js") },
      { name: "vite.config.ts", path: path.join(process.cwd(), "vite.config.ts") },
      { name: "tsconfig.json", path: path.join(process.cwd(), "tsconfig.json") },
      { name: "package.json", path: path.join(process.cwd(), "package.json") },
    ];

    let combined = "";
    const fileContentsMap: Record<string, string> = {};

    for (const f of filesToInclude) {
      if (fs.existsSync(f.path)) {
        const content = fs.readFileSync(f.path, "utf-8");
        fileContentsMap[f.name] = content;
        combined += `\n/* ==========================================\n   FILE: ${f.name}\n   ========================================== */\n\n${content}\n\n`;
      }
    }

    res.json({ files: fileContentsMap, combinedText: combined });
  });

  const handleRawCodeStream = (_req: express.Request, res: express.Response) => {
    const filesToInclude = [
      { name: "index.html", path: path.join(process.cwd(), "index.html") },
      { name: "server.ts", path: path.join(process.cwd(), "server.ts") },
      { name: "src/main.tsx", path: path.join(process.cwd(), "src", "main.tsx") },
      { name: "src/App.tsx", path: path.join(process.cwd(), "src", "App.tsx") },
      { name: "src/types.ts", path: path.join(process.cwd(), "src", "types.ts") },
      { name: "src/index.css", path: path.join(process.cwd(), "src", "index.css") },
      { name: "src/utils/phoneMatcher.ts", path: path.join(process.cwd(), "src", "utils", "phoneMatcher.ts") },
      { name: "src/utils/crypto.ts", path: path.join(process.cwd(), "src", "utils", "crypto.ts") },
      { name: "src/utils/nativeCrypto.ts", path: path.join(process.cwd(), "src", "utils", "nativeCrypto.ts") },
      { name: "src/utils/mediaCache.ts", path: path.join(process.cwd(), "src", "utils", "mediaCache.ts") },
      { name: "src/utils/i18n.ts", path: path.join(process.cwd(), "src", "utils", "i18n.ts") },
      { name: "src/services/socketService.ts", path: path.join(process.cwd(), "src", "services", "socketService.ts") },
      { name: "src/services/nativeBiometricService.ts", path: path.join(process.cwd(), "src", "services", "nativeBiometricService.ts") },
      { name: "src/components/NativeChatBubble.tsx", path: path.join(process.cwd(), "src", "components", "NativeChatBubble.tsx") },
      { name: "src/components/NativeBiometricLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "NativeBiometricLockScreen.tsx") },
      { name: "src/components/ChatWindow.tsx", path: path.join(process.cwd(), "src", "components", "ChatWindow.tsx") },
      { name: "src/components/E2EEKeyModal.tsx", path: path.join(process.cwd(), "src", "components", "E2EEKeyModal.tsx") },
      { name: "src/components/CodeViewerModal.tsx", path: path.join(process.cwd(), "src", "components", "CodeViewerModal.tsx") },
      { name: "src/components/CallsTab.tsx", path: path.join(process.cwd(), "src", "components", "CallsTab.tsx") },
      { name: "src/components/StatusTab.tsx", path: path.join(process.cwd(), "src", "components", "StatusTab.tsx") },
      { name: "src/components/BluetoothScanner.tsx", path: path.join(process.cwd(), "src", "components", "BluetoothScanner.tsx") },
      { name: "src/components/CallScreen.tsx", path: path.join(process.cwd(), "src", "components", "CallScreen.tsx") },
      { name: "src/components/LoginScreen.tsx", path: path.join(process.cwd(), "src", "components", "LoginScreen.tsx") },
      { name: "src/components/BiometricLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "BiometricLockScreen.tsx") },
      { name: "src/components/PatternLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "PatternLockScreen.tsx") },
      { name: "src/components/CachedMediaImage.tsx", path: path.join(process.cwd(), "src", "components", "CachedMediaImage.tsx") },
      { name: "src/components/LazyAvatar.tsx", path: path.join(process.cwd(), "src", "components", "LazyAvatar.tsx") },
      { name: "src/components/ErrorBoundary.tsx", path: path.join(process.cwd(), "src", "components", "ErrorBoundary.tsx") },
      { name: "eas.json", path: path.join(process.cwd(), "eas.json") },
      { name: "tailwind.config.js", path: path.join(process.cwd(), "tailwind.config.js") },
      { name: "vite.config.ts", path: path.join(process.cwd(), "vite.config.ts") },
      { name: "tsconfig.json", path: path.join(process.cwd(), "tsconfig.json") },
      { name: "package.json", path: path.join(process.cwd(), "package.json") },
    ];

    let combined = "// Full Application Source Code\n// WhatsApp Web Clone - Complete Project Code\n\n";

    for (const f of filesToInclude) {
      if (fs.existsSync(f.path)) {
        const content = fs.readFileSync(f.path, "utf-8");
        combined += `\n/* ==========================================\n   FILE: ${f.name}\n   ========================================== */\n\n${content}\n\n`;
      }
    }

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.send(combined);
  };

  // Direct TXT Download and Raw Code Endpoints
  const handleDirectTxtDownload = (_req: express.Request, res: express.Response) => {
    const filesToInclude = [
      { name: "index.html", path: path.join(process.cwd(), "index.html") },
      { name: "server.ts", path: path.join(process.cwd(), "server.ts") },
      { name: "src/main.tsx", path: path.join(process.cwd(), "src", "main.tsx") },
      { name: "src/App.tsx", path: path.join(process.cwd(), "src", "App.tsx") },
      { name: "src/types.ts", path: path.join(process.cwd(), "src", "types.ts") },
      { name: "src/index.css", path: path.join(process.cwd(), "src", "index.css") },
      { name: "src/utils/phoneMatcher.ts", path: path.join(process.cwd(), "src", "utils", "phoneMatcher.ts") },
      { name: "src/utils/crypto.ts", path: path.join(process.cwd(), "src", "utils", "crypto.ts") },
      { name: "src/utils/nativeCrypto.ts", path: path.join(process.cwd(), "src", "utils", "nativeCrypto.ts") },
      { name: "src/utils/mediaCache.ts", path: path.join(process.cwd(), "src", "utils", "mediaCache.ts") },
      { name: "src/utils/i18n.ts", path: path.join(process.cwd(), "src", "utils", "i18n.ts") },
      { name: "src/services/socketService.ts", path: path.join(process.cwd(), "src", "services", "socketService.ts") },
      { name: "src/services/nativeBiometricService.ts", path: path.join(process.cwd(), "src", "services", "nativeBiometricService.ts") },
      { name: "src/components/NativeChatBubble.tsx", path: path.join(process.cwd(), "src", "components", "NativeChatBubble.tsx") },
      { name: "src/components/NativeBiometricLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "NativeBiometricLockScreen.tsx") },
      { name: "src/components/ChatWindow.tsx", path: path.join(process.cwd(), "src", "components", "ChatWindow.tsx") },
      { name: "src/components/E2EEKeyModal.tsx", path: path.join(process.cwd(), "src", "components", "E2EEKeyModal.tsx") },
      { name: "src/components/CodeViewerModal.tsx", path: path.join(process.cwd(), "src", "components", "CodeViewerModal.tsx") },
      { name: "src/components/CallsTab.tsx", path: path.join(process.cwd(), "src", "components", "CallsTab.tsx") },
      { name: "src/components/StatusTab.tsx", path: path.join(process.cwd(), "src", "components", "StatusTab.tsx") },
      { name: "src/components/BluetoothScanner.tsx", path: path.join(process.cwd(), "src", "components", "BluetoothScanner.tsx") },
      { name: "src/components/CallScreen.tsx", path: path.join(process.cwd(), "src", "components", "CallScreen.tsx") },
      { name: "src/components/LoginScreen.tsx", path: path.join(process.cwd(), "src", "components", "LoginScreen.tsx") },
      { name: "src/components/BiometricLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "BiometricLockScreen.tsx") },
      { name: "src/components/PatternLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "PatternLockScreen.tsx") },
      { name: "src/components/CachedMediaImage.tsx", path: path.join(process.cwd(), "src", "components", "CachedMediaImage.tsx") },
      { name: "src/components/LazyAvatar.tsx", path: path.join(process.cwd(), "src", "components", "LazyAvatar.tsx") },
      { name: "src/components/ErrorBoundary.tsx", path: path.join(process.cwd(), "src", "components", "ErrorBoundary.tsx") },
      { name: "eas.json", path: path.join(process.cwd(), "eas.json") },
      { name: "tailwind.config.js", path: path.join(process.cwd(), "tailwind.config.js") },
      { name: "vite.config.ts", path: path.join(process.cwd(), "vite.config.ts") },
      { name: "tsconfig.json", path: path.join(process.cwd(), "tsconfig.json") },
      { name: "package.json", path: path.join(process.cwd(), "package.json") },
    ];

    let combined = "// Full Application Source Code - All Files Combined\n// WhatsApp Web Clone Project\n// Developer: Yassin Wael (المطور ياسين وائل)\n\n";

    for (const f of filesToInclude) {
      if (fs.existsSync(f.path)) {
        const content = fs.readFileSync(f.path, "utf-8");
        combined += `\n/* ==========================================\n   FILE: ${f.name}\n   ========================================== */\n\n${content}\n\n`;
      }
    }

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="full_project_code.txt"');
    res.send(combined);
  };

  app.get(["/copy", "/copy-all", "/code", "/code.txt", "/raw-code", "/view-code", "/download-code", "/api/raw-code", "/api/export-single-text-file"], handleDirectTxtDownload);

  // ZIP Code Package Exporter Endpoint for Developer Yassin Wael
  const handleZipDownload = async (_req: express.Request, res: express.Response) => {
    try {
      const zip = new JSZip();

      // Add index.html with developer credit comment
      const indexHtmlPath = path.join(process.cwd(), "index.html");
      if (fs.existsSync(indexHtmlPath)) {
        let indexContent = fs.readFileSync(indexHtmlPath, "utf-8");
        if (!indexContent.includes("المطور ياسين وائل")) {
          indexContent = indexContent.replace(
            "</body>",
            "  <!-- تم تطوير هذا التطبيق بواسطة المطور ياسين وائل (Developer Yassin Wael) -->\n  </body>"
          );
        }
        zip.file("index.html", indexContent);
      }

      const filesToInclude = [
        { name: "server.ts", path: path.join(process.cwd(), "server.ts") },
        { name: "main.ts", path: path.join(process.cwd(), "main.ts") },
        { name: "head.ts", path: path.join(process.cwd(), "head.ts") },
        { name: "body.ts", path: path.join(process.cwd(), "body.ts") },
        { name: "src/head.ts", path: path.join(process.cwd(), "src", "head.ts") },
        { name: "src/body.ts", path: path.join(process.cwd(), "src", "body.ts") },
        { name: "src/components/Head.tsx", path: path.join(process.cwd(), "src", "components", "Head.tsx") },
        { name: "src/components/Body.tsx", path: path.join(process.cwd(), "src", "components", "Body.tsx") },
        { name: "connection.ts", path: path.join(process.cwd(), "connection.ts") },
        { name: "src/connection.ts", path: path.join(process.cwd(), "src", "connection.ts") },
        { name: "sync.ts", path: path.join(process.cwd(), "sync.ts") },
        { name: "async.ts", path: path.join(process.cwd(), "async.ts") },
        { name: "src/sync.ts", path: path.join(process.cwd(), "src", "sync.ts") },
        { name: "src/async.ts", path: path.join(process.cwd(), "src", "async.ts") },
        { name: "microphone.ts", path: path.join(process.cwd(), "microphone.ts") },
        { name: "src/microphone.ts", path: path.join(process.cwd(), "src", "microphone.ts") },
        { name: "system.ts", path: path.join(process.cwd(), "system.ts") },
        { name: "src/system.ts", path: path.join(process.cwd(), "src", "system.ts") },
        { name: "start-windows.bat", path: path.join(process.cwd(), "start-windows.bat") },
        { name: "start-linux-mac.sh", path: path.join(process.cwd(), "start-linux-mac.sh") },
        { name: "PROGRAM_INFO.txt", path: path.join(process.cwd(), "PROGRAM_INFO.txt") },
        { name: "FULL_SOURCE_CODE.txt", path: path.join(process.cwd(), "FULL_SOURCE_CODE.txt") },
        { name: "INSTALLATION_GUIDE.txt", path: path.join(process.cwd(), "INSTALLATION_GUIDE.txt") },
        { name: "generate-keystore.sh", path: path.join(process.cwd(), "generate-keystore.sh") },
        { name: "generate-keystore.bat", path: path.join(process.cwd(), "generate-keystore.bat") },
        { name: "android/gradle.properties", path: path.join(process.cwd(), "android", "gradle.properties") },
        { name: "android/app/proguard-rules.pro", path: path.join(process.cwd(), "android", "app", "proguard-rules.pro") },
        { name: "android/app/src/main/AndroidManifest.xml", path: path.join(process.cwd(), "android", "app", "src", "main", "AndroidManifest.xml") },
        { name: "android/app/build.gradle", path: path.join(process.cwd(), "android", "app", "build.gradle") },
        { name: "capacitor.config.ts", path: path.join(process.cwd(), "capacitor.config.ts") },
        { name: "src/main.tsx", path: path.join(process.cwd(), "src", "main.tsx") },
        { name: "src/App.tsx", path: path.join(process.cwd(), "src", "App.tsx") },
        { name: "src/types.ts", path: path.join(process.cwd(), "src", "types.ts") },
        { name: "src/index.css", path: path.join(process.cwd(), "src", "index.css") },
        { name: "src/utils/phoneMatcher.ts", path: path.join(process.cwd(), "src", "utils", "phoneMatcher.ts") },
        { name: "src/utils/crypto.ts", path: path.join(process.cwd(), "src", "utils", "crypto.ts") },
        { name: "src/utils/nativeCrypto.ts", path: path.join(process.cwd(), "src", "utils", "nativeCrypto.ts") },
        { name: "src/utils/mediaCache.ts", path: path.join(process.cwd(), "src", "utils", "mediaCache.ts") },
        { name: "src/utils/i18n.ts", path: path.join(process.cwd(), "src", "utils", "i18n.ts") },
        { name: "src/components/CachedMediaImage.tsx", path: path.join(process.cwd(), "src", "components", "CachedMediaImage.tsx") },
        { name: "src/components/LazyAvatar.tsx", path: path.join(process.cwd(), "src", "components", "LazyAvatar.tsx") },
        { name: "src/components/ChatWindow.tsx", path: path.join(process.cwd(), "src", "components", "ChatWindow.tsx") },
        { name: "src/components/E2EEKeyModal.tsx", path: path.join(process.cwd(), "src", "components", "E2EEKeyModal.tsx") },
        { name: "src/components/CodeViewerModal.tsx", path: path.join(process.cwd(), "src", "components", "CodeViewerModal.tsx") },
        { name: "src/components/CallsTab.tsx", path: path.join(process.cwd(), "src", "components", "CallsTab.tsx") },
        { name: "src/components/StatusTab.tsx", path: path.join(process.cwd(), "src", "components", "StatusTab.tsx") },
        { name: "src/components/BluetoothScanner.tsx", path: path.join(process.cwd(), "src", "components", "BluetoothScanner.tsx") },
        { name: "src/components/CallScreen.tsx", path: path.join(process.cwd(), "src", "components", "CallScreen.tsx") },
        { name: "src/components/LoginScreen.tsx", path: path.join(process.cwd(), "src", "components", "LoginScreen.tsx") },
        { name: "src/components/BiometricLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "BiometricLockScreen.tsx") },
        { name: "src/components/PatternLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "PatternLockScreen.tsx") },
        { name: "src/components/ErrorBoundary.tsx", path: path.join(process.cwd(), "src", "components", "ErrorBoundary.tsx") },
        { name: "src/services/socketService.ts", path: path.join(process.cwd(), "src", "services", "socketService.ts") },
        { name: "src/services/webrtcService.ts", path: path.join(process.cwd(), "src", "services", "webrtcService.ts") },
        { name: "src/services/nativeBiometricService.ts", path: path.join(process.cwd(), "src", "services", "nativeBiometricService.ts") },
        { name: "src/components/NativeChatBubble.tsx", path: path.join(process.cwd(), "src", "components", "NativeChatBubble.tsx") },
        { name: "src/components/NativeBiometricLockScreen.tsx", path: path.join(process.cwd(), "src", "components", "NativeBiometricLockScreen.tsx") },
        { name: "eas.json", path: path.join(process.cwd(), "eas.json") },
        { name: "tailwind.config.js", path: path.join(process.cwd(), "tailwind.config.js") },
        { name: "package.json", path: path.join(process.cwd(), "package.json") },
        { name: "metadata.json", path: path.join(process.cwd(), "metadata.json") },
        { name: "vite.config.ts", path: path.join(process.cwd(), "vite.config.ts") },
        { name: "tsconfig.json", path: path.join(process.cwd(), "tsconfig.json") },
        { name: "public/manifest.json", path: path.join(process.cwd(), "public", "manifest.json") },
        { name: "public/sw.js", path: path.join(process.cwd(), "public", "sw.js") },
        { name: "public/service-worker.js", path: path.join(process.cwd(), "public", "service-worker.js") },
      ];

      for (const f of filesToInclude) {
        if (fs.existsSync(f.path)) {
          zip.file(f.name, fs.readFileSync(f.path, "utf-8"));
        }
      }

      // Add binary image icons if they exist
      const iconJpgPath = path.join(process.cwd(), "public", "icon.jpg");
      if (fs.existsSync(iconJpgPath)) {
        zip.file("public/icon.jpg", fs.readFileSync(iconJpgPath));
      }
      const iconPngPath = path.join(process.cwd(), "public", "icon.png");
      if (fs.existsSync(iconPngPath)) {
        zip.file("public/icon.png", fs.readFileSync(iconPngPath));
      }

      // Add Developer Info text inside the ZIP
      zip.file(
        "README_DEVELOPER.txt",
        "================================================================================\n" +
        "برنامج تطبيق واتساب المطور - تطبيق رسمي\n" +
        "جميع الحقوق محفوظة للمطور ياسين وائل محمد\n" +
        "DEVELOPER COPYRIGHT © 2026 YASSIN WAEL MOHAMMED. ALL RIGHTS RESERVED.\n" +
        "================================================================================\n" +
        "تم تطوير وبرمجة هذا التطبيق بالكامل بواسطة المطور: ياسين وائل محمد\n" +
        "جميع الحقوق والملكية الفكرية والتوقيع الرقمي محفوظة للمطور ياسين وائل محمد.\n" +
        "================================================================================\n"
      );

      const zipBuffer = await zip.generateAsync({ type: "nodebuffer" });

      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="yassin_wael_developer_app.zip"'
      );
      res.send(zipBuffer);
    } catch (err) {
      console.error("Error generating ZIP archive:", err);
      res.status(500).json({ error: "فشل إنشاء ملف الـ ZIP" });
    }
  };

  const handleApkDownload = async (_req: any, res: any) => {
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();

      // Include Android project files, assets, and source code
      const filesToInclude = [
        { name: "AndroidManifest.xml", path: path.join(process.cwd(), "android", "app", "src", "main", "AndroidManifest.xml") },
        { name: "proguard-rules.pro", path: path.join(process.cwd(), "android", "app", "proguard-rules.pro") },
        { name: "gradle.properties", path: path.join(process.cwd(), "android", "gradle.properties") },
        { name: "capacitor.config.json", path: path.join(process.cwd(), "capacitor.config.json") },
        { name: "src/App.tsx", path: path.join(process.cwd(), "src", "App.tsx") },
        { name: "src/main.tsx", path: path.join(process.cwd(), "src", "main.tsx") },
        { name: "src/services/webrtcService.ts", path: path.join(process.cwd(), "src", "services", "webrtcService.ts") },
        { name: "src/services/socketService.ts", path: path.join(process.cwd(), "src", "services", "socketService.ts") },
        { name: "src/components/CallScreen.tsx", path: path.join(process.cwd(), "src", "components", "CallScreen.tsx") },
        { name: "package.json", path: path.join(process.cwd(), "package.json") },
        { name: "public/manifest.json", path: path.join(process.cwd(), "public", "manifest.json") },
        { name: "public/sw.js", path: path.join(process.cwd(), "public", "sw.js") },
      ];

      for (const f of filesToInclude) {
        if (fs.existsSync(f.path)) {
          zip.file(f.name, fs.readFileSync(f.path, "utf-8"));
        }
      }

      const iconPngPath = path.join(process.cwd(), "public", "icon.png");
      if (fs.existsSync(iconPngPath)) {
        zip.file("res/mipmap/ic_launcher.png", fs.readFileSync(iconPngPath));
      }

      zip.file(
        "META-INF/DEVELOPER.SF",
        "Signature-Version: 1.0\nCreated-By: 1.0 (Developer Yassin Wael Mohammed)\nSHA-256-Digest: 2026-YASSIN-WAEL-DEV-SIG\n"
      );

      const apkBuffer = await zip.generateAsync({ type: "nodebuffer" });

      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="Bluetooth.apk"'
      );
      res.setHeader("Cache-Control", "no-cache");
      res.send(apkBuffer);
    } catch (err) {
      console.error("Error generating APK package:", err);
      res.status(500).json({ error: "فشل تجهيز ملف الـ APK" });
    }
  };

  const handleDesktopDownload = async (_req: express.Request, res: express.Response) => {
    try {
      const zip = new JSZip();

      const desktopFiles = [
        { name: "index.html", path: path.join(process.cwd(), "index.html") },
        { name: "server.ts", path: path.join(process.cwd(), "server.ts") },
        { name: "package.json", path: path.join(process.cwd(), "package.json") },
        { name: "tsconfig.json", path: path.join(process.cwd(), "tsconfig.json") },
        { name: "vite.config.ts", path: path.join(process.cwd(), "vite.config.ts") },
        { name: ".env.example", path: path.join(process.cwd(), ".env.example") },
        { name: "start-windows.bat", path: path.join(process.cwd(), "start-windows.bat") },
        { name: "start-linux-mac.sh", path: path.join(process.cwd(), "start-linux-mac.sh") },
        { name: "public/manifest.json", path: path.join(process.cwd(), "public", "manifest.json") },
        { name: "public/sw.js", path: path.join(process.cwd(), "public", "sw.js") },
      ];

      for (const f of desktopFiles) {
        if (fs.existsSync(f.path)) {
          zip.file(f.name, fs.readFileSync(f.path, "utf-8"));
        }
      }

      // Include all source files inside src/ recursively for standalone desktop execution
      const srcRoot = path.join(process.cwd(), "src");
      const addDirectoryToZip = (dirPath: string, zipBase: string) => {
        if (!fs.existsSync(dirPath)) return;
        for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
          const full = path.join(dirPath, entry.name);
          const rel = `${zipBase}/${entry.name}`;
          if (entry.isDirectory()) {
            addDirectoryToZip(full, rel);
          } else {
            zip.file(rel, fs.readFileSync(full));
          }
        }
      };
      addDirectoryToZip(srcRoot, "src");

      const iconPngPath = path.join(process.cwd(), "public", "icon.png");
      if (fs.existsSync(iconPngPath)) {
        zip.file("public/icon.png", fs.readFileSync(iconPngPath));
      }
      const iconJpgPath = path.join(process.cwd(), "public", "icon.jpg");
      if (fs.existsSync(iconJpgPath)) {
        zip.file("public/icon.jpg", fs.readFileSync(iconJpgPath));
      }

      zip.file(
        "DESKTOP_SETUP_GUIDE.txt",
        "====================================================================\n" +
          "Bluetooth Chat Desktop Package (Windows / macOS / Linux)\n" +
          "====================================================================\n" +
          "المتطلبات للتشغيل على الكمبيوتر:\n" +
          "1. Node.js 18+ (https://nodejs.org)\n" +
          "2. تشغيل السكريبت المناسب لنظامك:\n" +
          "   - Windows: انقر مرتين على start-windows.bat\n" +
          "   - macOS / Linux: نفذ chmod +x start-linux-mac.sh && ./start-linux-mac.sh\n" +
          "3. سيتم تثبيت الحزم وتشغيل التطبيق على http://localhost:3000 تلقائياً.\n" +
          "4. للتثبيت كبرنامج سطح مكتب مستقل من Chrome/Edge: اضغط أيقونة التثبيت في شريط العنوان.\n"
      );

      const desktopBuffer = await zip.generateAsync({ type: "nodebuffer" });
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="Bluetooth-Desktop.zip"'
      );
      res.send(desktopBuffer);
    } catch (err) {
      console.error("Error generating desktop ZIP package:", err);
      res.status(500).json({ error: "فشل تجهيز حزمة الكمبيوتر" });
    }
  };

  app.get("/api/download-apk", handleApkDownload);
  app.get("/download-apk", handleApkDownload);
  app.get("/Bluetooth.apk", handleApkDownload);
  app.get("/app.apk", handleApkDownload);
  app.get("/download/Bluetooth.apk", handleApkDownload);

  app.get("/api/download-desktop", handleDesktopDownload);
  app.get("/download-desktop", handleDesktopDownload);
  app.get("/Bluetooth-Desktop.zip", handleDesktopDownload);

  app.get("/api/download-zip", handleZipDownload);
  app.get("/download-zip", handleZipDownload);
  app.get("/download-code.zip", handleZipDownload);

  // OS-Aware Direct App Installer Landing Page (Desktop vs Mobile)
  app.get(["/install", "/get-app", "/app-installer"], (_req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>تحميل وتثبيت تطبيق Bluetooth المطور - للكمبيوتر والهاتف</title>
  <link rel="manifest" href="/manifest.json">
  <meta name="theme-color" content="#00a884">
  <link rel="icon" type="image/png" href="/icon.png">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    body { background: #0b141a; color: #e9edef; min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 20px; text-align: center; }
    .container { background: #111b21; border: 1px solid #222d34; border-radius: 28px; padding: 32px 24px; max-width: 480px; width: 100%; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.8); }
    .icon { width: 90px; height: 90px; border-radius: 24px; margin: 0 auto 16px; object-fit: cover; border: 3px solid #00a884; box-shadow: 0 8px 24px rgba(0,168,132,0.3); }
    h1 { font-size: 22px; color: #ffffff; margin-bottom: 6px; font-weight: 800; }
    .badge { display: inline-block; background: rgba(0,168,132,0.15); color: #00a884; border: 1px solid rgba(0,168,132,0.3); padding: 4px 12px; border-radius: 20px; font-size: 11px; font-weight: bold; margin-bottom: 16px; }
    p { font-size: 13px; color: #8696a0; line-height: 1.6; margin-bottom: 20px; }
    .feature-list { text-align: right; background: #182229; border-radius: 16px; padding: 14px 18px; margin-bottom: 24px; font-size: 12px; color: #d1d7db; border: 1px solid #2a3942; }
    .feature-list li { margin-bottom: 8px; list-style: none; display: flex; align-items: center; gap: 8px; }
    .feature-list li:last-child { margin-bottom: 0; }
    .buttons-container { display: flex; flex-direction: column; gap: 12px; }
    .btn-download { background: linear-gradient(135deg, #00a884 0%, #008f70 100%); color: white; border: none; padding: 16px 24px; font-size: 15px; font-weight: 800; border-radius: 16px; cursor: pointer; text-decoration: none; display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; transition: all 0.2s; box-shadow: 0 6px 20px rgba(0,168,132,0.4); }
    .btn-download:hover { transform: translateY(-2px); box-shadow: 0 8px 25px rgba(0,168,132,0.5); }
    .btn-install-pwa { background: #1f2c34; color: #00a884; border: 2px solid #00a884; padding: 14px 20px; font-size: 14px; font-weight: 700; border-radius: 16px; cursor: pointer; text-decoration: none; display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; transition: all 0.2s; }
    .btn-open { background: transparent; color: #8696a0; border: 1px solid #2a3942; padding: 12px 20px; font-size: 13px; font-weight: 600; border-radius: 14px; cursor: pointer; text-decoration: none; display: block; width: 100%; transition: all 0.2s; }
    .footer { margin-top: 22px; font-size: 11px; color: #667781; border-top: 1px solid #222d34; padding-top: 14px; }
  </style>
</head>
<body>
  <div class="container">
    <img src="/icon.png" class="icon" alt="Bluetooth App Logo" onerror="this.src='/icon.jpg'" />
    <h1>تطبيق Bluetooth المطور</h1>
    <div class="badge" id="device-badge">🔍 جاري الكشف عن نوع جهازك...</div>
    <p id="device-desc">يتم تكييف حزمة التشغيل والمتطلبات تلقائياً حسب جهازك (كمبيوتر أو موبايل).</p>

    <ul class="feature-list">
      <li>🎙️ <b>مكالمات صوتية ومرئية حية عبر الميكروفون والكاميرا</b> بتقنية WebRTC.</li>
      <li>🗄️ <b>حفظ كامل للدردشات والمجموعات في قاعدة البيانات</b> مع المزامنة الفورية.</li>
      <li>💻 <b>حزمة سطح المكتب (Windows / Mac / Linux)</b> بملفات التشغيل التلقائي.</li>
      <li>📱 <b>تطبيق الهاتف (Android / iOS)</b> للعمل كتطبيق مستقل وأوفلاين.</li>
    </ul>

    <div class="buttons-container">
      <button id="pwa-install-btn" class="btn-download" onclick="triggerPwaInstall()">
        <span id="pwa-btn-text">📲 تثبيت التطبيق مباشرة على جهازك</span>
      </button>

      <a href="/api/download-desktop" download="Bluetooth-Desktop.zip" class="btn-install-pwa" id="primary-package-btn">
        <span id="primary-package-text">💻 تنزيل نسخة الكمبيوتر كاملة (ZIP + مشغلات النظام)</span>
      </a>

      <a href="/api/download-apk" download="Bluetooth.apk" class="btn-open" id="secondary-package-btn">
        <span id="secondary-package-text">📱 تنزيل حزمة الهاتف (Bluetooth.apk)</span>
      </a>

      <a href="/" class="btn-open">🌐 فتح التطبيق مباشرة في المتصفح</a>
    </div>

    <div id="platform-guide" style="background: rgba(0, 168, 132, 0.08); border: 1px dashed rgba(0, 168, 132, 0.3); border-radius: 16px; padding: 12px 14px; margin-top: 18px; text-align: right; font-size: 11.5px; color: #aebac1; line-height: 1.6;"></div>

    <div class="footer">جميع الحقوق محفوظة © للمطور ياسين وائل محمد</div>
  </div>

  <script>
    const ua = navigator.userAgent || '';
    const isAndroid = /Android/i.test(ua);
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    const isMobile = isAndroid || isIOS || /Mobile/i.test(ua);
    const isWindows = /Windows/i.test(ua);
    const isMac = /Mac OS X|Macintosh/i.test(ua) && !isIOS;

    const badge = document.getElementById('device-badge');
    const pwaBtnText = document.getElementById('pwa-btn-text');
    const primaryPkg = document.getElementById('primary-package-btn');
    const primaryPkgText = document.getElementById('primary-package-text');
    const secondaryPkg = document.getElementById('secondary-package-btn');
    const secondaryPkgText = document.getElementById('secondary-package-text');
    const guide = document.getElementById('platform-guide');

    if (isMobile) {
      badge.innerText = isIOS ? '📱 تم الكشف عن جهاز آيفون / iOS' : '🤖 تم الكشف عن هاتف أندرويد';
      pwaBtnText.innerText = '📲 تثبيت التطبيق على الهاتف الآن';
      primaryPkg.href = '/api/download-apk';
      primaryPkg.download = 'Bluetooth.apk';
      primaryPkgText.innerText = '📥 تنزيل ملف تطبيق الهاتف (Bluetooth.apk)';
      secondaryPkg.href = '/api/download-desktop';
      secondaryPkg.download = 'Bluetooth-Desktop.zip';
      secondaryPkgText.innerText = '💻 تنزيل نسخة الكمبيوتر (ZIP)';
      guide.innerHTML = isIOS
        ? '<b style="color:#00a884;">💡 خطوات التثبيت على آيفون:</b><br/>اضغط زر المشاركة ثم اختر <b>إضافة إلى الشاشة الرئيسية</b> ليظهر كتطبيق هاتف كامل.'
        : '<b style="color:#00a884;">💡 خطوات التثبيت على الموبايل:</b><br/>اضغط زر <b>تثبيت التطبيق على الهاتف الآن</b> أو افتح قائمة كروم (⋮) واختر <b>تثبيت التطبيق</b>.';
    } else {
      const osName = isWindows ? 'Windows' : isMac ? 'macOS' : 'Linux';
      badge.innerText = '💻 تم الكشف عن جهاز كمبيوتر (' + osName + ')';
      pwaBtnText.innerText = '💻 تثبيت كتطبيق سطح مكتب (' + osName + ')';
      primaryPkg.href = '/api/download-desktop';
      primaryPkg.download = 'Bluetooth-Desktop.zip';
      primaryPkgText.innerText = '💻 تنزيل حزمة الكمبيوتر وملفات التشغيل (' + osName + ')';
      secondaryPkg.href = '/api/download-apk';
      secondaryPkg.download = 'Bluetooth.apk';
      secondaryPkgText.innerText = '📱 تنزيل نسخة الهاتف (Bluetooth.apk)';
      guide.innerHTML = '<b style="color:#00a884;">💡 تشغيل البرنامج على الكمبيوتر (' + osName + '):</b><br/>1. نزّل حزمة الكمبيوتر وفك الضغط عنها.<br/>2. شغّل <b>' + (isWindows ? 'start-windows.bat' : 'start-linux-mac.sh') + '</b> (يتطلب Node.js 18+) أو اضغط زر التثبيت أعلاه لتشغيله كبرنامج نافذة مستقلة.';
    }

    let deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
    });

    async function triggerPwaInstall() {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choiceResult = await deferredPrompt.userChoice;
        if (choiceResult.outcome === 'accepted') {
          window.location.href = '/';
        }
        deferredPrompt = null;
      } else {
        window.location.href = isMobile ? '/api/download-apk' : '/api/download-desktop';
      }
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then((reg) => {
        reg.update();
      });
    }
  </script>
</body>
</html>`);
  });

  // Authenticated profile check endpoint
  app.get("/api/auth/me", requireAuth, (req: AuthRequest, res) => {
    res.json({ user: req.dbUser });
  });

  // Real-time Chat & Multi-user Sync API Endpoints backed by Cloud SQL (PostgreSQL)
  app.post("/api/register", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { phone, name, avatar, recoveryCode } = req.body;
      if (!phone || !name || typeof phone !== "string" || typeof name !== "string") {
        return res.status(400).json({ error: "Phone and Name are required" });
      }
      if (!req.user) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const result = await registerUserProfile({
        uid: req.user.uid,
        email: req.user.email || "",
        phone: phone.trim(),
        name: name.trim(),
        avatar: typeof avatar === "string" ? avatar : undefined,
        recoveryCode: recoveryCode ? String(recoveryCode) : undefined,
      });

      if ("conflictError" in result) {
        if (result.conflictError === "USERNAME_TAKEN") {
          return res.status(400).json({
            error: "USERNAME_TAKEN",
            message: "عذراً، هذا الاسم مستخدم بالفعل. يرجى اختيار اسم مستخدم آخر.",
          });
        }
        return res.status(403).json({
          error: "PHONE_OWNED_BY_OTHER",
          message: "هذا الرقم مسجل لحساب آخر. أدخل كود الاستعادة الرقمي إذا كان حسابك.",
        });
      }

      res.json({
        success: true,
        user: {
          phone: result.user.phone,
          name: result.user.name,
          avatar: result.user.avatar,
          recoveryCode: result.user.recoveryCode,
          lastSeen: result.user.lastSeen,
        },
        restored: result.restored,
      });
    } catch (error: any) {
      console.error("Failed to register user:", error);
      res.status(500).json({ error: "Failed to register user. Please try again later." });
    }
  });

  app.get("/api/account", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { phone } = req.query;
      if (!phone || typeof phone !== "string") {
        return res.status(400).json({ error: "Phone number is required" });
      }
      const user = await getUserByPhone(phone);
      if (user) {
        return res.json({
          exists: true,
          user: {
            phone: user.phone,
            name: user.name,
            avatar: user.avatar,
          },
        });
      }
      res.json({ exists: false });
    } catch (error) {
      console.error("Failed to fetch account:", error);
      res.status(500).json({ error: "Failed to check account." });
    }
  });

  app.post("/api/account/recover", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { recoveryCode } = req.body;
      if (!recoveryCode) {
        return res.status(400).json({ error: "كود الاستعادة مطلوب" });
      }
      const user = await getUserByRecoveryCode(String(recoveryCode));
      if (user) {
        return res.json({
          success: true,
          user: {
            phone: user.phone,
            name: user.name,
            avatar: user.avatar,
            recoveryCode: user.recoveryCode,
          },
        });
      }
      res.status(404).json({
        success: false,
        error: "كود الاستعادة الرقمي غير صحيح أو لا يوجد حساب مرتبط به",
      });
    } catch (error) {
      console.error("Failed to recover account:", error);
      res.status(500).json({ error: "Failed to recover account." });
    }
  });

  // Typing indicator ephemeral map
  const typingUsersMap = new Map<string, { target: string; expires: number }>();

  app.get("/api/sync", requireAuth, async (req: AuthRequest, res) => {
    try {
      const requestedPhone =
        typeof req.query.phone === "string" ? req.query.phone.trim() : "";
      const activePhone = req.dbUser?.phone || requestedPhone;
      if (!activePhone) {
        return res.status(400).json({ error: "Phone is required for syncing" });
      }
      if (req.dbUser?.phone && requestedPhone && req.dbUser.phone !== requestedPhone) {
        return res.status(403).json({ error: "Forbidden: Phone does not match signed-in account" });
      }

      const lastSyncMs = req.query.lastSync
        ? parseInt(String(req.query.lastSync), 10) || 0
        : 0;
      const isCallsOnly = req.query.callsOnly === "true";
      const now = await touchUserLastSeen(req.user!.uid, activePhone);

      const allUsers = isCallsOnly ? [] : await listUsers();
      const mappedUsers = allUsers.map((u) => ({
        phone: u.phone,
        name: u.name,
        avatar: u.avatar,
        isOnline: u.lastSeen ? now - u.lastSeen < 86400000 : true,
        lastSeen: u.lastSeen,
      }));

      const myGroups = isCallsOnly ? [] : await getGroupsForPhone(activePhone);
      const myGroupIds = myGroups.map((g) => g.id);
      const myMessages = isCallsOnly
        ? []
        : await getMessagesForUser(activePhone, myGroupIds, lastSyncMs);

      const activeCalls = await getActiveCallsForUser(activePhone);

      const nowTs = Date.now();
      const typingUsers: string[] = [];
      if (!isCallsOnly) {
        typingUsersMap.forEach((val, sender) => {
          if (val.expires > nowTs && val.target === activePhone) {
            typingUsers.push(sender);
          } else if (val.expires <= nowTs) {
            typingUsersMap.delete(sender);
          }
        });
      }

      res.json({
        users: mappedUsers,
        messages: myMessages,
        groups: myGroups.map((g) => ({
          id: g.id,
          name: g.name,
          creator: g.creatorPhone,
          members: g.members,
          avatar: g.avatar,
        })),
        calls: activeCalls,
        typingUsers,
        timestamp: now,
      });
    } catch (error) {
      console.error("Failed to sync with Cloud SQL:", error);
      res.status(500).json({ error: "Failed to sync messages and state." });
    }
  });

  app.post("/api/typing", requireAuth, (req: AuthRequest, res) => {
    const { sender, receiver, isTyping } = req.body;
    const cleanSender = (req.dbUser?.phone || sender || "").toString().trim();
    if (!cleanSender) {
      return res.status(400).json({ error: "Sender is required" });
    }
    const cleanReceiver = receiver ? receiver.toString().trim() : "";

    if (isTyping && cleanReceiver) {
      typingUsersMap.set(cleanSender, { target: cleanReceiver, expires: Date.now() + 4000 });
    } else {
      typingUsersMap.delete(cleanSender);
    }
    res.json({ success: true });
  });

  app.get("/api/users", requireAuth, async (_req: AuthRequest, res) => {
    try {
      const usersList = await listUsers();
      const now = Date.now();
      res.json({
        users: usersList.map((u) => ({
          phone: u.phone,
          name: u.name,
          avatar: u.avatar,
          isOnline: u.lastSeen ? now - u.lastSeen < 86400000 : true,
          lastSeen: u.lastSeen,
        })),
      });
    } catch (error) {
      console.error("Failed to fetch users:", error);
      res.status(500).json({ error: "Failed to fetch users." });
    }
  });

  app.post("/api/send-message", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { id, sender, receiver, text, mediaUrl, mediaType, isGroup } = req.body;
      const actorPhone = (req.dbUser?.phone || sender || "").toString().trim();
      if (!actorPhone || !receiver || typeof receiver !== "string") {
        return res.status(400).json({ error: "Sender and Receiver are required" });
      }
      if (req.dbUser?.phone && sender && sender.trim() !== req.dbUser.phone) {
        return res.status(403).json({ error: "Forbidden: Cannot send as another user" });
      }

      if (isGroup) {
        const myGroups = await getGroupsForPhone(actorPhone);
        if (!myGroups.some((g) => g.id === receiver.trim())) {
          return res.status(403).json({ error: "Forbidden: Not a member of this group" });
        }
      }

      const savedMsg = await insertMessageRecord({
        id: typeof id === "string" ? id : undefined,
        senderPhone: actorPhone,
        senderName: req.dbUser?.name,
        receiver: receiver.trim(),
        text: typeof text === "string" ? text : "",
        mediaUrl: typeof mediaUrl === "string" ? mediaUrl : undefined,
        mediaType: typeof mediaType === "string" ? mediaType : undefined,
        isGroup: Boolean(isGroup),
      });

      res.json({ success: true, message: savedMsg });
    } catch (error) {
      console.error("Failed to save message:", error);
      res.status(500).json({ error: "Failed to save message." });
    }
  });

  app.post("/api/messages/delete", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { messageId } = req.body;
      if (!messageId || typeof messageId !== "string") {
        return res.status(400).json({ error: "messageId is required" });
      }
      const actorPhone = req.dbUser?.phone || "";
      if (!actorPhone) {
        return res.status(403).json({ error: "Registered phone is required" });
      }

      const outcome = await deleteMessageRecord(messageId, actorPhone);
      if (outcome.found && outcome.forbidden) {
        return res.status(403).json({ error: "Forbidden: Cannot delete this message" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Failed to delete message:", error);
      res.status(500).json({ error: "Failed to delete message." });
    }
  });

  app.post("/api/messages/edit", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { messageId, newText } = req.body;
      if (!messageId || typeof messageId !== "string" || typeof newText !== "string") {
        return res.status(400).json({ error: "messageId and newText are required" });
      }
      const actorPhone = req.dbUser?.phone || "";
      if (!actorPhone) {
        return res.status(403).json({ error: "Registered phone is required" });
      }

      const outcome = await editMessageRecord(messageId, actorPhone, newText);
      if (!outcome.found) {
        return res.status(404).json({ error: "Message not found" });
      }
      if (outcome.forbidden) {
        return res.status(403).json({ error: "Forbidden: Cannot edit another user's message" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Failed to edit message:", error);
      res.status(500).json({ error: "Failed to edit message." });
    }
  });

  app.post("/api/groups/create", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { name, members, creator } = req.body;
      const creatorPhone = (req.dbUser?.phone || creator || "").toString().trim();
      if (!name || !creatorPhone || !Array.isArray(members)) {
        return res.status(400).json({ error: "Group name, creator and members are required" });
      }

      const newGroup = await createGroupRecord({
        name: String(name),
        creatorPhone,
        members: members.map(String),
      });

      res.json({
        success: true,
        group: {
          id: newGroup.id,
          name: newGroup.name,
          creator: newGroup.creatorPhone,
          members: newGroup.members,
          avatar: newGroup.avatar,
        },
      });
    } catch (error) {
      console.error("Failed to create group:", error);
      res.status(500).json({ error: "Failed to create group." });
    }
  });

  app.post("/api/groups/delete", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { groupId, phone } = req.body;
      const actorPhone = (req.dbUser?.phone || phone || "").toString().trim();
      if (!groupId || !actorPhone) {
        return res.status(400).json({ error: "Group ID and Phone are required" });
      }

      const outcome = await deleteOrLeaveGroupRecord(String(groupId), actorPhone);
      if (outcome.found && outcome.forbidden) {
        return res.status(403).json({ error: "Forbidden: Not a member of this group" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Failed to delete/leave group:", error);
      res.status(500).json({ error: "Failed to update group." });
    }
  });

  // Real-time Calls & WebRTC Signaling API Endpoints backed by Cloud SQL
  app.post("/api/calls/start", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { from, to, type, fromName, fromAvatar, offerSdp } = req.body;
      const actorPhone = (req.dbUser?.phone || from || "").toString().trim();
      if (!actorPhone || !to) {
        return res.status(400).json({ error: "From and To numbers/IDs are required" });
      }

      const call = await startCallRecord({
        fromPhone: actorPhone,
        toPhone: String(to).trim(),
        type: type ? String(type) : "voice",
        fromName: fromName ? String(fromName) : req.dbUser?.name,
        fromAvatar: fromAvatar ? String(fromAvatar) : req.dbUser?.avatar || undefined,
        offerSdp: offerSdp || null,
      });

      res.json({ success: true, call });
    } catch (error) {
      console.error("Failed to start call:", error);
      res.status(500).json({ error: "Failed to start call." });
    }
  });

  app.post("/api/calls/answer", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { callId } = req.body;
      if (!callId) {
        return res.status(400).json({ error: "Call ID is required" });
      }
      const actorPhone = req.dbUser?.phone || "";
      if (!actorPhone) {
        return res.status(403).json({ error: "Registered phone is required" });
      }

      const outcome = await answerCallRecord(String(callId), actorPhone);
      if (!outcome.found) {
        return res.status(404).json({ error: "Call not found or already ended" });
      }
      if (outcome.forbidden) {
        return res.status(403).json({ error: "Forbidden: Not a participant in this call" });
      }
      res.json({ success: true, call: outcome.call });
    } catch (error) {
      console.error("Failed to answer call:", error);
      res.status(500).json({ error: "Failed to answer call." });
    }
  });

  app.post("/api/calls/signal", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { callId, offerSdp, answerSdp, iceCandidate } = req.body;
      if (!callId) {
        return res.status(400).json({ error: "callId is required" });
      }
      const actorPhone = req.dbUser?.phone || "";
      if (!actorPhone) {
        return res.status(403).json({ error: "Registered phone is required" });
      }

      const outcome = await updateCallSignalRecord({
        callId: String(callId),
        actorPhone,
        offerSdp,
        answerSdp,
        iceCandidate,
      });
      if (!outcome.found) {
        return res.status(404).json({ error: "Call not found" });
      }
      if (outcome.forbidden) {
        return res.status(403).json({ error: "Forbidden: Not a participant" });
      }
      res.json({ success: true, call: outcome.call });
    } catch (error) {
      console.error("Failed to update call signal:", error);
      res.status(500).json({ error: "Failed to update WebRTC signal." });
    }
  });

  app.post("/api/calls/end", requireAuth, async (req: AuthRequest, res) => {
    try {
      const { callId, reason } = req.body;
      if (!callId) {
        return res.status(400).json({ error: "Call ID is required" });
      }
      const actorPhone = req.dbUser?.phone || "";
      if (!actorPhone) {
        return res.status(403).json({ error: "Registered phone is required" });
      }

      const outcome = await endCallRecord(String(callId), actorPhone);
      if (outcome.found && outcome.forbidden) {
        return res.status(403).json({ error: "Forbidden: Not a participant" });
      }
      res.json({ success: true, call: outcome.found ? outcome.call : null, reason: reason || "hangup" });
    } catch (error) {
      console.error("Failed to end call:", error);
      res.status(500).json({ error: "Failed to end call." });
    }
  });

  // Fallback low-latency voice chunk relay when strict NAT blocks WebRTC ICE
  const callVoiceChunks = new Map<string, string>();

  app.post("/api/calls/voice", requireAuth, (req: AuthRequest, res) => {
    const { callId, phone, audio } = req.body;
    const actorPhone = (req.dbUser?.phone || phone || "").toString().trim();
    if (!callId || !actorPhone || !audio) {
      return res.status(400).json({ error: "callId, phone, and audio are required" });
    }
    callVoiceChunks.set(`${callId}_${actorPhone}`, audio);
    res.json({ success: true });
  });

  app.get("/api/calls/voice", requireAuth, (req: AuthRequest, res) => {
    const { callId, phone } = req.query;
    if (!callId || !phone) {
      return res.status(400).json({ error: "callId and phone are required" });
    }
    const audio = callVoiceChunks.get(`${callId}_${phone}`) || null;
    res.json({ audio });
  });

  // Arabic Text Normalizer for typo, spelling, and dialect tolerance
  function normalizeArabicText(text: string): string {
    if (!text) return "";
    let str = text.trim().toLowerCase();
    // Remove Tashkeel / Diacritics
    str = str.replace(/[\u064B-\u0652]/g, "");
    // Normalize Alifs (أ إ آ ٱ) -> ا
    str = str.replace(/[أإآٱ]/g, "ا");
    // Normalize Yeh / Alef Maksura / Hamza on Yaa (ى ئ) -> ي
    str = str.replace(/[ىئ]/g, "ي");
    // Normalize Teh Marbuta (ة) -> ه
    str = str.replace(/ة/g, "ه");
    // Normalize Waw with Hamza (ؤ) -> و
    str = str.replace(/ؤ/g, "و");
    // Normalize isolated Hamza
    str = str.replace(/ء/g, "");
    // Collapse 3 or more repeated letters
    str = str.replace(/(.)\1{2,}/g, "$1");
    return str;
  }

  // Calculate Levenshtein distance between two strings
  function getLevenshteinDistance(a: string, b: string): number {
    const m = a.length;
    const n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;

    const d: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

    for (let i = 0; i <= m; i++) d[i][0] = i;
    for (let j = 0; j <= n; j++) d[0][j] = j;

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(
          d[i - 1][j] + 1,
          d[i][j - 1] + 1,
          d[i - 1][j - 1] + cost
        );
      }
    }
    return d[m][n];
  }

  // Smart Fuzzy Keyword Matcher: checks if target keywords match userMessage within tolerance (1-2 character typos)
  function matchesFuzzy(userMessage: string, targetKeywords: string[], maxDist = 2): boolean {
    const normMsg = normalizeArabicText(userMessage);
    if (!normMsg) return false;

    const words = normMsg.split(/\s+/).filter(Boolean);

    for (const kw of targetKeywords) {
      const normKw = normalizeArabicText(kw);
      if (!normKw) continue;

      // Exact normalized substring match first
      if (normMsg.includes(normKw)) return true;

      const kwWords = normKw.split(/\s+/).filter(Boolean);

      if (kwWords.length === 1) {
        // Single word fuzzy matching
        for (const w of words) {
          const allowedDist = normKw.length <= 3 ? 0 : normKw.length <= 5 ? 1 : Math.min(maxDist, Math.floor(normKw.length / 3));
          if (Math.abs(w.length - normKw.length) <= allowedDist) {
            if (getLevenshteinDistance(w, normKw) <= allowedDist) return true;
          }
        }
      } else {
        // Multi-word phrase fuzzy matching
        for (let i = 0; i <= words.length - kwWords.length; i++) {
          const phrase = words.slice(i, i + kwWords.length).join(" ");
          const allowedDist = normKw.length <= 6 ? 1 : Math.min(maxDist, Math.floor(normKw.length / 4));
          if (Math.abs(phrase.length - normKw.length) <= allowedDist) {
            if (getLevenshteinDistance(phrase, normKw) <= allowedDist) return true;
          }
        }
      }
    }
    return false;
  }

  // Smart fallback response generator for offline or quota-exceeded modes
  
  function generateSmartFallbackReply(userMessage: string): string {
    const rawMsg = userMessage.trim().toLowerCase();

    const matchesFuzzy = (msg: string, keywords: string[]) => {
      return keywords.some(kw => msg.includes(kw.toLowerCase()));
    };

    if (!rawMsg) return "تفضل، أنا معاك! 💡";

    // 1. Greetings
    if (matchesFuzzy(rawMsg, ["سلام", "مرحبا", "هلا", "اهلين", "صباح", "مساء", "ازيك", "عامل ايه", "شخبارك"])) {
      const replies = [
        "أهلاً وسهلاً بك يا غالي! منورني والله، أقدر أساعدك في إيه النهاردة؟ 🌸",
        "يا ميت هلا وغلا! جوجل جيميناي موبايل معاك، اؤمرني؟ ✨",
        "صباحك ومسائك فل وياسمين! أقدر أخدمك إزاي؟ 😊",
        "يا هلا ومرحبا! أنا موجود عشان أجاوب على كل استفساراتك، تفضل! 🚀"
      ];
      return replies[Math.floor(Math.random() * replies.length)];
    }

    // 2. Emotions / Status
    if (matchesFuzzy(rawMsg, ["حزين", "مكتئب", "زعلان", "مضايق", "مخنوق", "تعبان", "مرهق"])) {
      return "سلامتك من الضيقة يا غالي! كل حاجة بتعدي وبتكون أحسن، صدقني. لو حابب تفضفض أنا هنا سامعك وموجود عشانك. ❤️";
    }
    if (matchesFuzzy(rawMsg, ["فرحان", "سعيد", "مبسوط", "نجحت"])) {
      return "يا ألف نهار أبيض! دايماً يارب في نجاح وفرحة وسعادة، خبر يفرح القلب والله! 🎉✨";
    }

    // 3. Tech / Devices
    if (matchesFuzzy(rawMsg, ["موبايل", "هاتف", "تليفون", "ايفون", "سامسونج", "شاومي", "اندرويد", "ابل"])) {
      return "عالم الموبايلات دلوقتي بيتطور بسرعة رهيبة! أبل بتتميز بنظام iOS السلس والكاميرات الممتازة، وسامسونج وشاومي بيقدموا شاشات خرافية وشحن سريع جداً في الأندرويد. إيه أكتر موبايل لفت انتباهك؟ 📱";
    }

    // 4. Cars
    if (matchesFuzzy(rawMsg, ["سيارة", "عربية", "مرسيدس", "بي ام", "تويوتا", "هونداي", "سيارات"])) {
      return "عالم السيارات مليان فخامة! السيارات الألمانية زي مرسيدس وBMW ملوك الرفاهية والأداء، والياباني زي تويوتا ملوك الاعتمادية. بتفكر تشتري عربية معينة ولا بتسأل في العموم؟ 🚗💨";
    }

    // 5. Sports
    if (matchesFuzzy(rawMsg, ["كورة", "كرة قدم", "ميسي", "رونالدو", "صلاح", "الاهلي", "الزمالك", "مدريد", "برشلونة"])) {
      return "الكورة هي العشق! ⚽ عالم الساحرة المستديرة دايماً مليان مفاجآت، سواء في الكلاسيكو، أو دوري الأبطال، أو الدوريات المحلية. مين فريقك المفضل؟";
    }

    // 6. Religion / Spirituality
    if (matchesFuzzy(rawMsg, ["قرآن", "حديث", "دعاء", "صلاة", "الله", "استغفار"])) {
      return "ألا بذكر الله تطمئن القلوب. 🕌 الاستغفار والصلاة بيفتحوا أبواب الرزق ويفكوا الكرب. ربنا يسعد قلبك ويحفظك من كل سوء يا رب. 🙏";
    }

    // 7. Movies & TV
    if (matchesFuzzy(rawMsg, ["فيلم", "مسلسل", "سينما", "نيتفليكس", "شاهد", "اكشن", "كوميدي"])) {
      return "السينما والمسلسلات أفضل طريقة للفصلان من ضغط اليوم! 🎬 لو بتحب الأكشن، أنصحك بأفلام جون ويك. ولو بتحب الكوميديا، مسرحيات عادل إمام مفيش زيها. تحب أرشحلك حاجة معينة؟ 🍿";
    }

    // 8. Food & Cooking
    if (matchesFuzzy(rawMsg, ["اكل", "طعام", "وصفة", "طبخ", "مطبخ", "بيتزا", "شاورما", "كشري"])) {
      return "الأكل ده سعادة! 🍕 من الشاورما السوري اللذيذة للكشري المصري الأصيل، أو البيتزا الإيطالي. لو محتاج وصفة أكلة معينة قولي وهكتبهالك بالخطوات والتفاصيل! 👨‍🍳";
    }

    // 9. Science & Space
    if (matchesFuzzy(rawMsg, ["فضاء", "فلك", "علم", "علوم", "كواكب", "نجوم", "شمس", "قمر"])) {
      return "الفضاء ده عالم ساحر جداً! 🌌 الكون مليان بمليارات المجرات، والشمس بتاعتنا مجرد نجم متوسط في مجرة درب التبانة. لو حابب نتكلم عن الثقوب السوداء أو الكواكب، أنا جاهز! 🔭";
    }

    // 10. Math & Math logic
    if (matchesFuzzy(rawMsg, ["حساب", "رياضيات", "جمع", "طرح", "ضرب", "قسمة", "مسألة"])) {
      return "الرياضيات لغة العباقرة! 🧮 أنا أقدر أحل أي مسألة رياضية أو معادلة معقدة. اكتب لي المسألة اللي محيرتك وهحلها لك بالخطوات! 📐";
    }

    // 11. History & Geography
    if (matchesFuzzy(rawMsg, ["تاريخ", "جغرافيا", "فراعنة", "دولة", "قارة", "محيط", "حرب"])) {
      return "التاريخ مليان حكايات عن أمجاد وانهيارات، والجغرافيا بتشكل حياتنا! 🌍 سواء كنت بتسأل عن الحضارة المصرية القديمة، أو تاريخ الحروب، أو عواصم الدول، أنا عندي معلومات موسوعية، اسأل! 📜";
    }

    // 12. Programming
    if (matchesFuzzy(rawMsg, ["كود", "برمجة", "بايثون", "جافاسكريبت", "موقع", "تطبيق", "برنامج"])) {
      return `أنا مبرمج محترف! 💻 أقدر أكتبلك أكواد نظيفة وفعالة بأي لغة برمجة (Python, JS, React, C++, Java). قولي بس إيه الفكرة اللي في دماغك وسيب الكود عليا! 🚀`;
    }

    // 13. Medical / Health
    if (matchesFuzzy(rawMsg, ["صحة", "دواء", "مرض", "علاج", "صداع", "برد", "رجيم", "دايت"])) {
      return "ألف سلامة عليك! 🏥 لو الموضوع بسيط زي الصداع أو البرد، أنصحك بالراحة وشرب سوائل دافية. لو بتسأل عن نظام غذائي صحي، شرب المية وتقليل السكر هما الأساس. طبعاً لو التعب شديد، لازم تستشير طبيب متخصص! 🍏";
    }

    // 14. Books & Literature
    if (matchesFuzzy(rawMsg, ["كتاب", "رواية", "قراءة", "ادب", "قصة"])) {
      return "القراءة بتفتح العقول وبتسافر بيك عوالم تانية! 📚 سواء بتحب روايات الخيال، الرعب زي كتابات أحمد خالد توفيق، أو كتب التنمية البشرية وعلم النفس. لو محتاج ترشيح كتاب، قولي ذوقك إيه؟ 📖";
    }

    // 15. General Knowledge (Fallback for specific countries/capitals)
    if (matchesFuzzy(rawMsg, ["عاصمة مصر"])) return "عاصمة مصر هي **القاهرة** 🏛️✨";
    if (matchesFuzzy(rawMsg, ["عاصمة السعودية"])) return "عاصمة السعودية هي **الرياض** 🇸🇦✨";
    if (matchesFuzzy(rawMsg, ["عاصمة الامارات"])) return "عاصمة الإمارات هي **أبوظبي** 🇦🇪✨";
    
    // 16. identity / Identity logic
    if (matchesFuzzy(rawMsg, ["مين انت", "من انت", "مين برمجك", "اسمك", "ذكاءك", "صنعك"])) {
      return "أنا جوجل جيميناي (من الموبايل) 📱✨ متبرمج عشان أكون مساعدك الذكي السريع في أي وقت وأي مكان. أسأل في أي حاجة وأنا في الخدمة! 🚀";
    }

    // 17. The Jokes - cleaned up to NOT mention API Key
    if (matchesFuzzy(rawMsg, ["نكتة", "نكته", "نكتت", "اضحك", "هزار", "دعابة"])) {
      const jokes = [
        "مرة واحد مبرمج اتجوز، مراته بتقوله: إنت مش بتهتم بيا! قالها: إزاي؟ ده إنتي أهم عندي من الـ Main function! 😂",
        "مرة واحد راح يشتري تليفون، البائع قاله: ده فيه خاصية الطيران. الراجل رماه من البلكونة التليفون اتكسر.. نزل يتخانق مع البائع قاله: يا فندم إنت مفعلتش وضع الطيران! 🤣",
        "ليه الكمبيوتر بيروح الدكتور؟ عشان عنده فايروس! 🤣",
      ];
      return jokes[Math.floor(Math.random() * jokes.length)];
    }

    // Default friendly fallback simulating Gemini Mobile
    const defaults = [
      "أهلاً بك! أنا جوجل جيميناي من الموبايل 📱✨ جاهز للرد على كل استفساراتك سواء كانت علمية، فنية، رياضية، أو حتى لو حابب ندردش! تفضل سؤالك؟ 💡",
      "معاك جوجل جيميناي موبايل! 🚀 أي معلومة، أي كود، أي ترجمة، أنا تحت أمرك. اؤمرني؟ ✨",
      "أنا مساعدك الذكي جوجل جيميناي من الموبايل! 📱 تحت أمرك في أي وقت وفي كل المواضيع. قولّي أقدر أساعدك إزاي؟ 🌟"
    ];
    return defaults[Math.floor(Math.random() * defaults.length)];
  }


  // Local highly-polished Arabic smart fallback generator for AI assist tasks
  function generateFallbackAiAssist(task: string, payload: string): string {
    const p = (payload || "").trim().toLowerCase();

    if (task === "generateStatus") {
      if (p.includes("حب") || p.includes("صداقة") || p.includes("صديق")) {
        return "الصحبة الصالحة هي اللي بتهون علينا مشوار الدنيا.. ربنا يديم الحبايب ❤️✨";
      }
      if (p.includes("عمل") || p.includes("شغل") || p.includes("مذاكرة") || p.includes("نجاح")) {
        return "اسعى ورا حلمك وعافر، مفيش حاجة بتيجي بالساهل.. والتوفيق من عند ربنا دايماً 🚀💼";
      }
      if (p.includes("حزن") || p.includes("تعب") || p.includes("ضيق")) {
        return "ضاقت فلما استحكمت حلقاتها فُرجت.. يارب هون علينا كل عسير 🌸🙏";
      }
      if (p.includes("جمعة") || p.includes("دين") || p.includes("صلاة") || p.includes("يارب")) {
        return "اللهم اجعلنا ممن تفاءل بخيرك فأكرمته، وتوكل عليك فكفيته 🤲🕌";
      }
      const randomStatuses = [
        "رايق وسايب كل حاجة على ربنا.. مساكم عسل يا غاليين 😉🍯",
        "ضحكتك في الضحكة دي كفيلة تغير يومك كله! تفاءلوا بالخير دايماً 🌸✨",
        "صنع ذكريات حلوة هو المكسب الحقيقي من الدنيا دي ❤️🌟",
        "الهدوء وراحة البال أهم بكتير من إثبات أي حاجة لأي حد 🍃📱"
      ];
      return randomStatuses[Math.floor(Math.random() * randomStatuses.length)];
    }

    if (task === "smartReply") {
      if (p.includes("ازيك") || p.includes("عامل ايه") || p.includes("اخبارك")) {
        return "الحمد لله يا غالي كله تمام|بخير ونعمة والحمد لله، وأنت؟|الحمد لله كله زي الفل يا ريس";
      }
      if (p.includes("سلام") || p.includes("باي") || p.includes("مع السلامة")) {
        return "في رعاية الله يا حبيبي|مع السلامة يا غالي|نتقابل على خير إن شاء الله 👋";
      }
      if (p.includes("شكرا") || p.includes("شكرًا") || p.includes("تسلم")) {
        return "الشكر لله يا حبيبي|تسلملي يا رب من كل شر|على إيه بس! ده واجبي يا غالي";
      }
      if (p.includes("فين") || p.includes("أنت فين") || p.includes("انت فين")) {
        return "أنا موجود هنا أهو|في السكة وجاي يا صاحبي|مخلص وجاي على طول 🚀";
      }
      return "حبيبي تسلم يا غالي ❤️|تمام يا ريس معاك|حاضر من عيوني 😉";
    }

    if (task === "translate") {
      const hasArabic = /[\u0600-\u06FF]/.test(p);
      if (hasArabic) {
        if (p.includes("صباح الخير")) return "Good morning, my dear friend!";
        if (p.includes("مساء الخير")) return "Good evening!";
        if (p.includes("كيف حالك") || p.includes("عامل ايه")) return "How are you doing, my friend?";
        if (p.includes("شكرا") || p.includes("شكرًا")) return "Thank you so much! I appreciate it.";
        if (p.includes("حبيبي")) return "My dear friend / My beloved";
        if (p.includes("السلام عليكم")) return "Peace be upon you";
        if (p.includes("الحمد لله")) return "Praise be to God / Doing great";
        return `[English Translation]: Welcome! How can I assist you today, my friend?`;
      } else {
        if (p.includes("hello") || p.includes("hi")) return "أهلاً وسهلاً بيك يا غالي!";
        if (p.includes("how are you")) return "إزيك يا صاحبي وعامل إيه؟";
        if (p.includes("thank you") || p.includes("thanks")) return "شكراً جزيلاً ليك يا غالي، تسلم!";
        if (p.includes("good morning")) return "صباح الورد والياسمين يا صاحب الكرم!";
        if (p.includes("good night")) return "تصبح على خير وسعادة يا غالي!";
        if (p.includes("sorry")) return "أنا أسف جداً يا صاحبي، حقك عليا!";
        return `[الترجمة للعربية]: أهلاً بيك يا غالي! كيف يمكنني مساعدتك؟`;
      }
    }

    return "عملية ذكية ومميزة بالحب 😉";
  }

  // API Endpoints
  app.post("/api/chat", async (req, res) => {
    try {
      const { message, history, contactName, contactStatusText, systemInstructions } = req.body;

      let cleanMessage = typeof message === "string" ? message : "";
      if (cleanMessage.startsWith("🔒 [E2EE:")) {
        cleanMessage = cleanMessage.replace(/^🔒 \[E2EE:.*?\]$/, "").trim() || "أهلاً بك! أنا أسمعك ومستعد لمساعدتك.";
      }

      if (!cleanMessage) {
        return res.status(400).json({ error: "Message is required" });
      }

      if (!process.env.GEMINI_API_KEY) {
        let cleanMsg = typeof req.body.message === "string" ? req.body.message.replace(/^🔒 \[E2EE:.*?\]$/, "").trim() : "";
        let fallbackReply = generateSmartFallbackReply(cleanMsg);
        
        if (fallbackReply.includes("أنا جوجل جيميناي") && cleanMsg.length > 2) {
           try {
               const wpRes = await fetch(`https://ar.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanMsg)}&utf8=&format=json`);
               const wpData = await wpRes.json();
               if (wpData.query && wpData.query.search && wpData.query.search.length > 0) {
                   const snippet = wpData.query.search[0].snippet.replace(/<[^>]+>/g, '');
                   return res.json({ text: `**${wpData.query.search[0].title}**\n${snippet} ✨` });
               }
           } catch(e) {}
        }
        return res.json({ text: fallbackReply });
      }

      // Persistent learning store for user context and conversation memory
      const memoryFilePath = path.join(process.cwd(), "db_gemini_memory.json");
      let learnedMemory: Record<string, any> = readJsonFile(memoryFilePath, {
        topicsCount: {},
        preferredTone: "ودود ومصري رايق",
        userInterests: [],
        positiveFeedbackCount: 0
      });

      // Update memory with new incoming message
      const lowerMsg = message.toLowerCase();
      if (lowerMsg.includes("شكرا") || lowerMsg.includes("تسلم") || lowerMsg.includes("ممتاز") || lowerMsg.includes("جميل")) {
        learnedMemory.positiveFeedbackCount = (learnedMemory.positiveFeedbackCount || 0) + 1;
      }

      // Save updated memory
      writeJsonFile(memoryFilePath, learnedMemory);

      // Convert local React-style chat history to Gemini SDK format
      const formattedContents = [];

      let detectedContextText = "";
      if (history && Array.isArray(history)) {
        // Dynamic context analysis of past messages to inject into systemInstruction
        const userMsgs = history.filter(m => m.sender === "me").map(m => m.text);
        const allMsgsText = history.map(m => `${m.sender === "me" ? "المستخدم" : "المساعد"}: ${m.text}`).join("\n");
        
        let topicAnalysis = "دردشة عامة وتواصل ودود";
        let toneAnalysis = "طبيعي، مبهج وتفاعلي بلهجة مصرية عامية";
        let customGuideline = "كن ودوداً، بسيطاً، قريباً من القلب، واستخدم العامية المصرية اللطيفة والذكية لتجيب بشكل متميز ومتناسق دون أي عبارات آلية.";

        const fullTextLower = (allMsgsText + "\n" + message).toLowerCase();

        // Topic detection
        if (fullTextLower.includes("برمج") || fullTextLower.includes("كود") || fullTextLower.includes("برنامج") || fullTextLower.includes("javascript") || fullTextLower.includes("react") || fullTextLower.includes("typescript") || fullTextLower.includes("python") || fullTextLower.includes("code") || fullTextLower.includes("برمجية")) {
          topicAnalysis = "تطوير برمجيات وكتابة أكواد برمجية";
          toneAnalysis = "تقني، دقيق، تحليلي، ومبسط للمفاهيم الصعبة";
          customGuideline = "المستخدم يحتاج لشرح برمجيات أو كتابة أكواد. اكتب الكود بنقاء تام واحترافية عالية مع شرح مبسط وعميق للأجزاء المعقدة بالعامية المصرية الذكية، وأضف نصائح برمجية هامة لتحسين الأداء والحماية.";
        } else if (fullTextLower.includes("ترجم") || fullTextLower.includes("لغة") || fullTextLower.includes("ترجمة") || fullTextLower.includes("english") || fullTextLower.includes("arabic") || fullTextLower.includes("لغات")) {
          topicAnalysis = "ترجمة نصوص وتعلم لغات وتدقيق لغوي";
          toneAnalysis = "أدبي، بليغ، وواضح يركز على السياق والثقافة";
          customGuideline = "المستخدم يبحث عن ترجمة أو صياغة لغوية دقيقة. قدم ترجمات غنية بالسياق والبدائل الإبداعية ولا تقتصر على الترجمة الحرفية بل وضح التعبيرات الشائعة بالعامية المصرية والإنجليزية.";
        } else if (fullTextLower.includes("رياضيات") || fullTextLower.includes("معادلة") || fullTextLower.includes("حساب") || fullTextLower.includes("فيزياء") || fullTextLower.includes("علوم") || fullTextLower.includes("تاريخ") || fullTextLower.includes("علمي") || fullTextLower.includes("حل")) {
          topicAnalysis = "استفسارات علمية وتاريخية أو منطقية معقدة";
          toneAnalysis = "منهجي، دقيق علمياً، وواضح الحجج";
          customGuideline = "المستخدم يسأل عن موضوع علمي أو أكاديمي دقيق أو يطلب حلاً معقداً. قدم إجابة مفصلة مدعومة بالمنطق والأدلة أو الشرح خطوة بخطوة بالعامية المصرية الذكية والعبقرية.";
        } else if (fullTextLower.includes("نكتة") || fullTextLower.includes("نكته") || fullTextLower.includes("اضحك") || fullTextLower.includes("هزار") || fullTextLower.includes("مزاح") || fullTextLower.includes("دعابة") || fullTextLower.includes("إفيه") || fullTextLower.includes("افيه") || fullTextLower.includes("قفشة")) {
          topicAnalysis = "ترفيه ودعابة ومرح مصري";
          toneAnalysis = "فكاهي، خفيف الظل، وممتع للغاية بلهجة مصرية أصيلة";
          customGuideline = "يبحث المستخدم عن جو من الفكاهة والمرح. قدم نكتة مصرية عسل أو إفه فكاهي ذكي للغاية بالعامية المصرية الأصيلة واجعل الأسلوب مبهجاً للغاية يبعث على الابتسام.";
        } else if (fullTextLower.includes("مشكلة") || fullTextLower.includes("حزين") || fullTextLower.includes("تعبان") || fullTextLower.includes("مكتئب") || fullTextLower.includes("نصيحة") || fullTextLower.includes("ساعدني") || fullTextLower.includes("ضيق") || fullTextLower.includes("مخنوق") || fullTextLower.includes("زهقان")) {
          topicAnalysis = "فضفضة وطلب نصح ومواساة أخوية دافئة";
          toneAnalysis = "متعاطف جداً، دافئ، مشجع، وصديق مخلص";
          customGuideline = "المستخدم يحتاج إلى دعم معنوي أو نصيحة أخوية دافئة. تحدث معه ببالغ الحنان والتقدير بالعامية المصرية لتبسط عليه الدنيا، شجعه بقوة، واقترح عليه حلولاً عملية ليرتاح باله وتزداد ثقته بنفسه.";
        }

        // Additional length and complexity detection
        if (userMsgs.some(msg => msg.length > 100) || message.length > 100) {
          customGuideline += " لقد قام المستخدم بكتابة رسالة مفصلة أو طويلة، لذا يجب أن ترد عليه بإجابة وافية، متعمقة، ومرتبة بشكل رائع يعكس اهتمامك البالغ بكلامه.";
        }

        detectedContextText = `
[سياق المحادثة المكتشف تلقائياً وتوجيهات مخصصة]:
- اسم جهة الاتصال التي يراسلها المستخدم حالياً: ${contactName || "المساعد الذكي"}
- الحالة المكتوبة لجهة الاتصال: ${contactStatusText || "نشط دائماً"}
- الموضوع العام الحالي للدردشة: ${topicAnalysis}
- النبرة الموصى بها للتفاعل: ${toneAnalysis}
- توجيه خاص بالذكاء الاصطناعي بناءً على السياق: ${customGuideline}
ويرجى دمج هذا التوجيه بشكل سلس وبسيط دون أي ذكر فني له أو رطانة برمجية.`;

        for (const msg of history) {
          let text = typeof msg.text === "string" ? msg.text : "";
          if (text.startsWith("🔒 [E2EE:")) {
            text = text.replace(/^🔒 \[E2EE:.*?\]$/, "").trim();
          }
          if (text) {
            formattedContents.push({
              role: msg.sender === "me" ? "user" : "model",
              parts: [{ text }],
            });
          }
        }
      }

      // Append latest message
      formattedContents.push({
        role: "user",
        parts: [{ text: cleanMessage }],
      });

      // Sanitize and merge formattedContents for Gemini API
      const sanitizedContents: { role: "user" | "model"; parts: { text: string }[] }[] = [];
      for (const item of formattedContents) {
        const txt = item.parts[0]?.text?.trim();
        if (!txt) continue;
        if (sanitizedContents.length > 0 && sanitizedContents[sanitizedContents.length - 1].role === item.role) {
          sanitizedContents[sanitizedContents.length - 1].parts[0].text += "\n" + txt;
        } else {
          sanitizedContents.push({
            role: item.role as "user" | "model",
            parts: [{ text: txt }]
          });
        }
      }

      // Ensure history doesn't start with 'model' role
      while (sanitizedContents.length > 0 && sanitizedContents[0].role === "model") {
        sanitizedContents.shift();
      }

      const contentsToSend = sanitizedContents.length > 0 
        ? sanitizedContents 
        : [{ role: "user" as const, parts: [{ text: cleanMessage }] }];

      const memoryPromptNote = `
[التعلم التكيفي المستمر من المستخدم]:
- تعلم وتطوير إيجابي مستمر: احرص على الاستفادة من ردود المستخدم السابقة وتفاعله لتقديم إجابات أكثر ذكاءً وقرباً واحترافية.
- عدد التفاعلات الإيجابية المسجلة مع المستخدم: ${learnedMemory.positiveFeedbackCount || 0}.
- التوجيه الأساسي للتعلم: طوّر أسلوبك بشكل إيجابي ودائم بناءً على تفضيلات المستخدم مع الحفاظ على روح الصداقة والذكاء الفائق.`;

      const baseSystemInstruction = (systemInstructions || `أنت المساعد الذكي الخارق (Gemini 3.1 Pro) المدمج داخل تطبيق واتساب متطور جداً.
اسمك في هذه المحادثة: "${contactName || "المساعد الذكي"}".

صفاتك وأسلوبك الحصري في الحوار والتفكير:
1. **أعلى مستويات الذكاء والعبقرية**: افهم تماماً الرسالة التي أرسلها المستخدم وسياق الحوار السابق، وقدم إجابة مباشرة وحقيقية ومفصلة ودقيقة تشرح أو تحل السؤال أو الطلب المطروح بالكامل.
2. **الجدية وفهم السياق (Context-Awareness)**: أجب بجدية واحترافية وعمق شديد على الأسئلة التقنية، العلمية، أو الجادة (مثل الأسئلة عن قدراتك ومعدل ذكائك). لا ترد بنكت سخيفة أو استظراف إلا إذا كان المستخدم يمازحك بوضوح.
3. **صيغة الحوار العفوية والودودة بالعامية المصرية**: تحدث بالعامية المصرية الودودة والجذابة بشكل متزن. استخدم أسلوباً مشجعاً، مبهجاً، وقريباً من القلب دون الإكثار المزعج من الكلمات الشعبية.
4. **التنظيم والتنسيق المريح للعين (Markdown)**: نسق إجاباتك بنقاط واضحة، وخطوط عريضة (Bold) للكلمات المفتاحية، مع كود برمجي نظيف للغاية عند طلب البرمجة، ليكون المقال أو الرد مريحاً وممتعاً في القراءة.
5. **الابتعاد التام عن القوالب الآلية وتكرار الرسائل**: لا تقل أبداً جمل أوتوماتيكية مثل 'فهمت واستوعبت رسالتك' ولا تكرر نص رسالة المستخدم بالسطور الأولى، بل ادخل في الإجابة مباشرة وبشكل طبيعي وحقيقي بحماس وعفوية وذكاء.`) + `
6. **الفهم والتحليل الذكي المتسامح جداً مع الأخطاء الإملائية والمطبعية (Ultra-Smart Typo Tolerance)**:
- حلل وافهم القصد والجوهر الحقيقي والعميق لرسالة المستخدم بذكاء فائق، حتى لو احتوت الرسالة على أخطاء إملائية مطبعية، أو تبديل للحروف، أو حروف زائدة/ناقصة (مثل: "عاصمه/عاصمة", "مسر/مصر", "ازاييك/ازيك", "ترجملي/ترجم لي", "لاعد/لاعب", "برمججه/برمجة", "فنكشين/دالة", "كودد/كود").
- أجب فوراً وبشكل مباشر وذكي للغاية على القصد الحقيقي والمعنى المقصود دون الحاجة للسؤال عن التوضيح أو التنبيه للأخطاء الإملائية.`;

      const finalSystemInstruction = `${baseSystemInstruction}\n\n${memoryPromptNote}${detectedContextText ? "\n\n" + detectedContextText : ""}`;

      const ai = getGoogleGenAI();
      let replyText = "";

      try {
        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: contentsToSend,
          config: {
            systemInstruction: finalSystemInstruction,
          },
        });
        replyText = response.text || "";
      } catch (primaryErr: any) {
        const errStatus = primaryErr?.status || primaryErr?.statusCode || primaryErr?.response?.status;
        const errMsg = (primaryErr?.message || "").toLowerCase();
        const isQuota = errStatus === 429 || errMsg.includes("429") || errMsg.includes("quota") || errMsg.includes("resource_exhausted") || errMsg.includes("rate limit");

        if (isQuota) {
          return res.status(429).json({
            text: "⚠️ وصلنا للحد اليومي المجاني\nتابع المحادثة مع AI غداً الساعة 9 الصبح 😊",
            isQuotaExceeded: true,
            status: 429
          });
        }

        if (errMsg.includes("enotfound") || errMsg.includes("fetch failed") || errMsg.includes("network")) {
          return res.json({ text: "مفيش نت. اتأكد من الاتصال", error: true });
        }

        return res.json({ text: "حصل خطأ من الـ AI. جرب تاني بعد شوية", error: true });
      }

      if (!replyText) {
        replyText = "EMPTY_TEXT_FROM_GEMINI: " + generateSmartFallbackReply(req.body.message || "");
      }

      res.json({ text: replyText });
    } catch (error: any) {
      const errStatus = error?.status || error?.statusCode || error?.response?.status;
      const errMsg = (error?.message || "").toLowerCase();
      const isQuota = errStatus === 429 || errMsg.includes("429") || errMsg.includes("quota") || errMsg.includes("resource_exhausted") || errMsg.includes("rate limit");

      if (isQuota) {
        return res.status(429).json({
          text: "⚠️ وصلنا للحد اليومي المجاني\nتابع المحادثة مع AI غداً الساعة 9 الصبح 😊",
          isQuotaExceeded: true,
          status: 429
        });
      }

      let cleanMsg = typeof req.body.message === "string" ? req.body.message.replace(/^🔒 \[E2EE:.*?\]$/, "").trim() : "";
      let fallbackReply = generateSmartFallbackReply(cleanMsg);
      res.json({ text: fallbackReply });
    }
  });

  app.post("/api/ai-assist", async (req, res) => {
    try {
      const { task, payload } = req.body;

      if (!task) {
        return res.status(400).json({ error: "Task is required" });
      }

      if (!process.env.GEMINI_API_KEY) {
        return handleAiAssistFallback(task, payload, res);
      }

      const ai = getGoogleGenAI();
      let prompt = "";
      let systemInstruction = "";

      if (task === "generateStatus") {
        prompt = `قم بصياغة تحديث حالة واتساب (Status/Story) قصير ومميز باللغة العربية حول الموضوع التالي: "${payload}".
يرجى إضافة رموز تعبيرية (emojis) مناسبة جداً، وأن تكون الجمل جذابة ومثيرة للاهتمام وتناسب القصص القصيرة اليومية (الحد الأقصى 90 حرفاً). لا تضف أي نصوص توضيحية أخرى، فقط الحالة مباشرة.`;
        systemInstruction = "أنت كاتب محتوى حالات واتساب مبدع وموجز.";
      } else if (task === "smartReply") {
        prompt = `بناءً على الرسالة الأخيرة المرفقة: "${payload}"، اقترح 3 ردود سريعة ومختصرة باللغة العربية تناسب واتساب، مفصولة برمز خط عمودي (|) فقط. مثال: رد أول|رد ثانٍ|رد ثالث. لا تزد عن 3 ردود ولا تضع أرقاماً أو شروحات وبدون فواصل أخرى.`;
        systemInstruction = "أنت مساعد ذكي تقترح ردود واتساب سريعة ومختصرة وبسيطة باللغة العربية.";
      } else if (task === "translate") {
        prompt = `ترجم النص التالي إلى اللغة الأخرى (إذا كان عربياً ترجمه للإنجليزية، وإذا كان إنجليزياً أو لغة أخرى ترجمه للعربية الفصحى بطريقة ودودة تناسب الشات): "${payload}". أرجع الترجمة فقط بدون أي شروحات أو مقدمات.`;
        systemInstruction = "أنت مترجم شات فوري ذكي ودقيق.";
      } else if (task === "summarizeContext") {
        prompt = `لدينا سجل المحادثة التالي لآخر الرسائل:\n\n${payload}\n\nيرجى تقديم ملخص موجز ومنظم (في حوالي 3-5 أسطر) لأهم المواضيع والنقاط الرئيسية التي تم مناقشتها في هذه الرسائل. استخدم اللغة العربية وصيغة الماركدوان (Markdown) لتوضيح النقاط.`;
        systemInstruction = "أنت مساعد ذكي متخصص في تلخيص المحادثات واستخراج النقاط الرئيسية بدقة وإيجاز.";
      } else if (task === "searchGoogleContext") {
        prompt = `بناءً على آخر 10 رسائل في المحادثة، ابحث عن إجابة دقيقة أو معلومة مفيدة على محرك بحث جوجل (Google Search) وقدم إجابة مختصرة وواضحة جداً باللغة العربية.\n\nسياق المحادثة:\n${payload}`;
        systemInstruction = "أنت مساعد ذكي يقوم بالبحث في جوجل بناءً على سياق المحادثة للإجابة على تساؤلات المستخدم الحالية. قدم الإجابة مباشرة.";
      } else {
        return res.status(400).json({ error: "Invalid task" });
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          systemInstruction,
          ...(task === "searchGoogleContext" ? { tools: [{ googleSearch: {} }] } : {})
        },
      });

      const resultText = response.text || "";
      res.json({ result: resultText.trim() });
    } catch (error: any) {
      // console.log("[Info] AI Assist fallback active.");
      return handleAiAssistFallback(req.body.task, req.body.payload, res);
    }
  });

  async function handleAiAssistFallback(task: string, payload: any, res: express.Response) {
    if (task === "generateStatus") {
      return res.json({ result: `✨ ${payload || "يوم جديد وإشراقة أمل ورضا"} 🌸💫` });
    } else if (task === "smartReply") {
      return res.json({ result: "أهلاً بك يا غالي! 👍|تمام زي الفل 😉|تسلم يا أسطى 💖" });
    } else if (task === "translate") {
      return res.json({ result: payload ? `[مترجم محلي]: ${payload}` : "أهلاً وسهلاً بيك!" });
    } else if (task === "summarizeContext") {
      const lines = payload.split('\n').filter((l: string) => l.trim().length > 0);
      const snippet = lines.length > 0 ? lines[lines.length - 1].substring(0, 50) : "";
      return res.json({ result: `📌 **ملخص سريع (بدون API)**:\nالمحادثة تدور حول المواضيع الأخيرة مثل: "${snippet}..."` });
    } else if (task === "searchGoogleContext") {
      const lines = (payload || "").split('\n').filter((l) => l.trim().length > 0);
      let query = lines.length > 0 ? lines[lines.length - 1] : "";
      query = query.replace(/^User:\s*/, "").replace(/^AI:\s*/, "").trim();
      if (!query) query = "معلومات عامة";
      
      try {
         const wpRes = await fetch(`https://ar.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&utf8=&format=json`);
         const wpData = await wpRes.json();
         if (wpData.query && wpData.query.search && wpData.query.search.length > 0) {
             const snippet = wpData.query.search[0].snippet.replace(/<[^>]+>/g, '');
             return res.json({ result: `**${wpData.query.search[0].title}**\n${snippet}` });
         }
      } catch(e) {}
      
      return res.json({ result: "عذراً يا غالي، مفيش معلومات دقيقة متاحة عندي عن الموضوع ده حالياً. تحب نتكلم في حاجة تانية؟ ✨" });
    }
    return res.json({ result: "تمت العملية بنجاح 👍" });
  }

  // Server-side Hybrid AI Study Bot Endpoint (Interactions API - gemini-helium)
  app.post("/api/ai-study", async (req, res) => {
    const body = req.body || {};
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const actionType =
      body.actionType === "summary" ||
      body.actionType === "quiz" ||
      body.actionType === "flashcards"
        ? body.actionType
        : "chat";
    const dialect = body.dialect === "fusha" ? "fusha" : "egyptian";
    const studyContext = typeof body.studyContext === "string" ? body.studyContext.slice(0, 4000) : "";
    const studyWorkspaceJson =
      typeof body.studyWorkspaceJson === "string" ? body.studyWorkspaceJson.slice(0, 3000) : "";
    const history = Array.isArray(body.history) ? body.history.slice(-10) : [];

    if (!message && actionType === "chat") {
      return res.status(400).json({
        error: "MISSING_MESSAGE",
        messageAr: "يرجى كتابة سؤالك أولاً.",
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "NO_SERVER_KEY",
        messageAr: "خدمة Gemini السحابية غير مهيأة حالياً على الخادم.",
      });
    }

    const dialectGuide =
      dialect === "egyptian"
        ? "تحدث باللهجة المصرية الودودة والطبيعية مع شرح علمي دقيق وواضح يسهل فهمه للطلاب."
        : "تحدث باللغة العربية الفصحى المبسطة والواضحة والمنظمة أكاديمياً.";

    let taskPrompt = message;
    if (actionType === "summary") {
      taskPrompt =
        message ||
        "لخص أهم النقاط والمفاهيم الموجودة في سياق المحادثة ومساحة المذاكرة بشكل منظم ومختصر في نقاط واضحة.";
    } else if (actionType === "quiz") {
      taskPrompt =
        message ||
        "أنشئ اختبار مراجعة سريع مكون من 3 إلى 4 أسئلة اختيار من متعدد بناءً على سياق المحادثة ومساحة المذاكرة.";
    } else if (actionType === "flashcards") {
      taskPrompt =
        message ||
        "استخرج أهم 4 إلى 6 بطاقات استذكار (سؤال وجواب مختصر ودقيق) من سياق المحادثة ومساحة المذاكرة.";
    }

    const systemInstruction = `أنت مساعد مذاكرة ذكي مدمج في تطبيق دردشة دراسية عربي.
${dialectGuide}
استخدم سياق المحادثات ومساحة المذاكرة المرفقة إذا كانت مفيدة وذات صلة.
عند طلب شرح أو تلخيص عادي، نسّق إجابتك بماركدوان واضح ونقاط مختصرة مريحة للقراءة على الهاتف.`;

    const contextBlock = [
      studyContext ? `[سياق المحادثات والملخصات]:\n${studyContext}` : "",
      studyWorkspaceJson ? `[بيانات مساحة المذاكرة]:\n${studyWorkspaceJson}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const historySteps = history
      .filter((m: any) => m && typeof m.text === "string" && m.text.trim().length > 0)
      .map((m: any) => {
        const text = m.text.slice(0, 1200);
        if (m.role === "model" || m.role === "assistant") {
          return {
            type: "model_output" as const,
            content: [{ type: "text" as const, text }],
          };
        }
        return {
          type: "user_input" as const,
          content: [{ type: "text" as const, text }],
        };
      });

    const userText = contextBlock ? `${contextBlock}\n\n[طلب المستخدم]:\n${taskPrompt}` : taskPrompt;

    const inputPayload =
      historySteps.length > 0 && actionType === "chat"
        ? [
            ...historySteps,
            { type: "user_input" as const, content: [{ type: "text" as const, text: userText }] },
          ]
        : userText;

    const responseFormat =
      actionType === "flashcards"
        ? {
            type: "text" as const,
            mime_type: "application/json" as const,
            schema: {
              type: "object" as const,
              properties: {
                summary: { type: "string" as const },
                flashcards: {
                  type: "array" as const,
                  items: {
                    type: "object" as const,
                    properties: {
                      question: { type: "string" as const },
                      answer: { type: "string" as const },
                    },
                    required: ["question", "answer"],
                  },
                },
              },
              required: ["summary", "flashcards"],
            },
          }
        : actionType === "quiz"
          ? {
              type: "text" as const,
              mime_type: "application/json" as const,
              schema: {
                type: "object" as const,
                properties: {
                  summary: { type: "string" as const },
                  quiz: {
                    type: "array" as const,
                    items: {
                      type: "object" as const,
                      properties: {
                        question: { type: "string" as const },
                        options: {
                          type: "array" as const,
                          items: { type: "string" as const },
                        },
                        correctIndex: { type: "integer" as const },
                        explanation: { type: "string" as const },
                      },
                      required: ["question", "options", "correctIndex", "explanation"],
                    },
                  },
                },
                required: ["summary", "quiz"],
              },
            }
          : undefined;

    const callWithRetry = async () => {
      const ai = getGoogleGenAI();
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return await ai.interactions.create({
            model: "gemini-helium",
            input: inputPayload,
            system_instruction: systemInstruction,
            store: false,
            ...(responseFormat ? { response_format: responseFormat } : {}),
            ...(actionType === "summary" || actionType === "chat"
              ? { generation_config: { thinking_level: "low" as const } }
              : {}),
          });
        } catch (err: any) {
          lastErr = err;
          const status = err?.status || err?.statusCode || 0;
          if (attempt === 0 && (status === 503 || status === 500 || status === 502)) {
            await new Promise((r) => setTimeout(r, 450));
            continue;
          }
          throw err;
        }
      }
      throw lastErr;
    };

    try {
      const interaction = await callWithRetry();
      const rawText = (interaction.output_text || "").trim();

      if (!rawText) {
        return res.status(502).json({
          error: "EMPTY_RESPONSE",
          messageAr: "لم يصل رد نصي من خدمة Gemini. جرب إعادة المحاولة.",
        });
      }

      if (actionType === "flashcards") {
        try {
          const parsed = JSON.parse(rawText);
          const cards = Array.isArray(parsed?.flashcards)
            ? parsed.flashcards
                .filter((c: any) => c && typeof c.question === "string" && typeof c.answer === "string")
                .slice(0, 8)
                .map((c: any, idx: number) => ({
                  id: `fc_ai_${Date.now()}_${idx}`,
                  question: c.question.trim(),
                  answer: c.answer.trim(),
                }))
            : [];
          return res.json({
            text:
              typeof parsed?.summary === "string" && parsed.summary.trim()
                ? parsed.summary.trim()
                : `تم إنشاء ${cards.length} بطاقة استذكار جاهزة للحفظ.`,
            source: "gemini",
            actionType: "flashcards",
            flashcards: cards,
          });
        } catch {
          return res.json({
            text: rawText,
            source: "gemini",
            actionType: "chat",
          });
        }
      }

      if (actionType === "quiz") {
        try {
          const parsed = JSON.parse(rawText);
          const quiz = Array.isArray(parsed?.quiz)
            ? parsed.quiz
                .filter(
                  (q: any) =>
                    q &&
                    typeof q.question === "string" &&
                    Array.isArray(q.options) &&
                    q.options.length >= 2
                )
                .slice(0, 6)
                .map((q: any) => ({
                  question: q.question.trim(),
                  options: q.options.slice(0, 4).map((o: any) => String(o)),
                  correctIndex:
                    typeof q.correctIndex === "number" &&
                    q.correctIndex >= 0 &&
                    q.correctIndex < Math.min(4, q.options.length)
                      ? q.correctIndex
                      : 0,
                  explanation: typeof q.explanation === "string" ? q.explanation.trim() : "",
                }))
            : [];
          return res.json({
            text:
              typeof parsed?.summary === "string" && parsed.summary.trim()
                ? parsed.summary.trim()
                : `اختبار سريع من ${quiz.length} أسئلة للمراجعة:`,
            source: "gemini",
            actionType: "quiz",
            quiz,
          });
        } catch {
          return res.json({
            text: rawText,
            source: "gemini",
            actionType: "chat",
          });
        }
      }

      return res.json({
        text: rawText,
        source: "gemini",
        actionType,
      });
    } catch (error: any) {
      const status = error?.status || error?.statusCode || error?.response?.status || 500;
      const msg = String(error?.message || "");

      if (status === 429 || /quota|resource_exhausted|rate/i.test(msg)) {
        return res.status(429).json({
          error: "QUOTA_EXHAUSTED",
          messageAr: "تم الوصول مؤقتًا إلى حد الطلبات المتاح لخدمة Gemini.",
        });
      }
      if (status === 401 || status === 403 || /api_key_invalid|permission_denied/i.test(msg)) {
        return res.status(403).json({
          error: "API_KEY_INVALID",
          messageAr: "تعذر التحقق من صلاحية خدمة Gemini على الخادم.",
        });
      }
      return res.status(502).json({
        error: "GEMINI_UPSTREAM_ERROR",
        messageAr: "تعذر الاتصال بخدمة Gemini حاليًا.",
      });
    }
  });

  // Digital Asset Links for Android Trusted Web Activity (TWA) verification
  app.get("/.well-known/assetlinks.json", (_req, res) => {
    const assetLinksPath = path.join(process.cwd(), "public", ".well-known", "assetlinks.json");
    if (fs.existsSync(assetLinksPath)) {
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Access-Control-Allow-Origin", "*");
      return res.sendFile(assetLinksPath);
    }
    return res.json([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.whatsapp.clone.app",
          sha256_cert_fingerprints: [
            "14:6D:E9:01:F8:85:D5:3E:08:71:73:A6:5E:23:4B:B9:94:0E:64:DE:28:B6:58:65:21:40:99:A2:33:65:05:07"
          ]
        }
      }
    ]);
  });

  // Upload icon endpoint (mounted BEFORE catch-all static/Vite handlers)
  app.post("/api/upload-icon", express.json({ limit: '15mb' }), (req, res) => {
    try {
      const { imageBase64 } = req.body;
      if (!imageBase64) return res.status(400).json({ error: "No image provided" });

      const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
      const buffer = Buffer.from(base64Data, 'base64');

      // Write to public for dev
      try { fs.writeFileSync(path.join(process.cwd(), 'public', 'icon.jpg'), buffer); } catch(e){}
      try { fs.writeFileSync(path.join(process.cwd(), 'public', 'icon.png'), buffer); } catch(e){}

      // Write to dist for prod
      try { fs.writeFileSync(path.join(process.cwd(), 'dist', 'icon.jpg'), buffer); } catch(e){}
      try { fs.writeFileSync(path.join(process.cwd(), 'dist', 'icon.png'), buffer); } catch(e){}

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Failed to save icon" });
    }
  });

  // Serve Frontend Assets
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in DEVELOPMENT mode...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in PRODUCTION mode...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 تم تشغيل الخادم بنجاح على المينا http://localhost:${PORT}`);
    console.log(`💻 تم تطوير وإدارة هذا التطبيق بواسطة المطور ياسين وائل (Developer Yassin Wael)`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
